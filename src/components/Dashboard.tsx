import { useMemo } from 'react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
} from 'recharts';
import {
  TrendingUp, Users, CalendarCheck, Scissors, Clock, DollarSign,
  CheckCircle, AlertCircle, Star, ArrowUpRight,
} from 'lucide-react';
import { Client, Service, Coiffeur, RendezVous, Paiement, SalonSettings } from '../types';
import { useI18n } from '../i18n';
import { formatMoney } from '../utils/currency';

interface DashboardProps {
  clients: Client[];
  services: Service[];
  coiffeurs: Coiffeur[];
  rendezVous: RendezVous[];
  paiements: Paiement[];
  settings: SalonSettings;
  setCurrentPage: (p: any) => void;
}

const statutColors: Record<string, string> = {
  attente: '#f97316',
  confirme: '#3b82f6',
  en_cours: '#d4a843',
  termine: '#22c55e',
  annule: '#ef4444',
  absent: '#8b5cf6',
};

export default function Dashboard({ clients, services, coiffeurs, rendezVous, paiements, settings, setCurrentPage }: DashboardProps) {
  const { t, lang } = useI18n();
  const locale = lang === 'ar' ? 'ar' : 'fr-FR';

  const statutLabels: Record<string, string> = {
    attente: t('status_attente'), confirme: t('status_confirme'), en_cours: t('status_en_cours'),
    termine: t('status_termine'), annule: t('status_annule'), absent: t('status_absent'),
  };

  const today = new Date().toISOString().split('T')[0];

  const stats = useMemo(() => {
    const todayRdv = rendezVous.filter(r => r.date === today);
    const todayRevenu = paiements
      .filter(p => p.date === today && p.type === 'entree')
      .reduce((s, p) => s + p.montant, 0);
    const totalRevenu = paiements
      .filter(p => p.type === 'entree')
      .reduce((s, p) => s + p.montant, 0);
    const todayTermines = todayRdv.filter(r => r.statut === 'termine').length;
    const todayAttente = todayRdv.filter(r => r.statut === 'attente').length;
    const todayEnCours = todayRdv.filter(r => r.statut === 'en_cours').length;
    return { todayRdv: todayRdv.length, todayRevenu, totalRevenu, todayTermines, todayAttente, todayEnCours };
  }, [rendezVous, paiements, today]);

  // Generate last 7 days revenue data
  const weeklyData = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dayLabel = d.toLocaleDateString(locale, { weekday: 'short' });
      const revenue = paiements
        .filter(p => p.date === dateStr && p.type === 'entree')
        .reduce((s, p) => s + p.montant, 0);
      const rdvCount = rendezVous.filter(r => r.date === dateStr).length;
      days.push({ name: dayLabel, revenue, rdv: rdvCount });
    }
    return days;
  }, [paiements, rendezVous, locale]);

  // Services distribution
  const servicesDist = useMemo(() => {
    const counts: Record<string, number> = {};
    rendezVous.forEach(r => {
      r.serviceIds.forEach(sid => {
        counts[sid] = (counts[sid] || 0) + 1;
      });
    });
    return services.map(s => ({ name: s.nom, value: counts[s.id] || 0, couleur: s.couleur }))
      .filter(s => s.value > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
  }, [services, rendezVous]);

  const todayRdvList = useMemo(() =>
    rendezVous
      .filter(r => r.date === today)
      .sort((a, b) => a.heureDebut.localeCompare(b.heureDebut))
  , [rendezVous, today]);

  const topClients = useMemo(() =>
    [...clients].sort((a, b) => b.totalDepense - a.totalDepense).slice(0, 5)
  , [clients]);

  return (
    <div className="animate-fade-in" style={{ height: '100%', overflowY: 'auto', padding: '28px 32px' }}>
      {/* Header */}
      <div className="flex items-center justify-between" style={{ marginBottom: 28 }}>
        <div>
          <h1 className="page-title">{t('dashboard_title')}</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>
            {new Date().toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10, padding: '8px 16px', fontSize: 13, color: 'var(--text-nav)' }}>
            <span style={{ color: 'var(--accent)', fontWeight: 700 }}>✂ {settings.nom}</span>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 24 }}>
        <StatCard
          title={t('kpi_rdv_today')}
          value={stats.todayRdv}
          sub={`${stats.todayTermines} ${t('kpi_rdv_today_sub')}`}
          icon={<CalendarCheck size={20} />}
          color="#3b82f6"
          onClick={() => setCurrentPage('appointments')}
        />
        <StatCard
          title={t('kpi_revenue_today')}
          value={formatMoney(stats.todayRevenu, settings.devise)}
          sub={`${t('kpi_revenue_today_sub')}: ${formatMoney(stats.totalRevenu, settings.devise)}`}
          icon={<DollarSign size={20} />}
          color="#22c55e"
          onClick={() => setCurrentPage('caisse')}
        />
        <StatCard
          title={t('kpi_active_clients')}
          value={clients.length}
          sub={t('kpi_active_clients_sub')}
          icon={<Users size={20} />}
          color="var(--accent)"
          onClick={() => setCurrentPage('clients')}
        />
        <StatCard
          title={t('kpi_barbers')}
          value={coiffeurs.filter(c => c.actif).length}
          sub={`${services.filter(s => s.actif).length} ${t('kpi_barbers_sub')}`}
          icon={<Scissors size={20} />}
          color="#8b5cf6"
          onClick={() => setCurrentPage('barbers')}
        />
      </div>

      {/* Status row */}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 16, marginBottom: 24 }}>
        <MiniStatCard label={t('status_pending')} value={stats.todayAttente} color="#f97316" icon={<AlertCircle size={16} />} />
        <MiniStatCard label={t('status_in_progress')} value={stats.todayEnCours} color="var(--accent)" icon={<Clock size={16} />} />
        <MiniStatCard label={t('status_done')} value={stats.todayTermines} color="#22c55e" icon={<CheckCircle size={16} />} />
      </div>

      {/* Charts Row */}
      <div className="grid" style={{ gridTemplateColumns: '2fr 1fr', gap: 20, marginBottom: 24 }}>
        {/* Revenue Chart */}
        <div className="dark-card" style={{ borderRadius: 16, padding: 24 }}>
          <div className="flex items-center justify-between" style={{ marginBottom: 20 }}>
            <div>
              <div className="section-title">{t('weekly_revenue')}</div>
              <div className="text-muted" style={{ marginTop: 2 }}>{t('last_7_days')}</div>
            </div>
            <TrendingUp size={20} style={{ color: 'var(--accent)' }} />
          </div>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={weeklyData}>
              <defs>
                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#d4a843" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#d4a843" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
              <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 8, color: 'var(--text-primary)' }}
                formatter={(val: any) => [formatMoney(val, settings.devise), t('weekly_revenue')]}
              />
              <Area type="monotone" dataKey="revenue" stroke="#d4a843" strokeWidth={2} fill="url(#colorRevenue)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Services Pie */}
        <div className="dark-card" style={{ borderRadius: 16, padding: 24 }}>
          <div className="section-title" style={{ marginBottom: 4 }}>{t('popular_services')}</div>
          <div className="text-muted" style={{ marginBottom: 16 }}>{t('rdv_distribution')}</div>
          {servicesDist.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={130}>
                <PieChart>
                  <Pie data={servicesDist} cx="50%" cy="50%" innerRadius={35} outerRadius={60} dataKey="value" paddingAngle={3}>
                    {servicesDist.map((entry, i) => (
                      <Cell key={i} fill={entry.couleur} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 8, color: 'var(--text-primary)', fontSize: 12 }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ marginTop: 8 }}>
                {servicesDist.map((s, i) => (
                  <div key={i} className="flex items-center gap-2" style={{ marginBottom: 6 }}>
                    <div style={{ width: 10, height: 10, borderRadius: 3, background: s.couleur, flexShrink: 0 }} />
                    <span style={{ fontSize: 11, color: 'var(--text-nav)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
                    <span style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 700 }}>{s.value}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 140, color: 'var(--text-muted)', fontSize: 13 }}>
              {t('no_data')}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row */}
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        {/* Today's Appointments */}
        <div className="dark-card" style={{ borderRadius: 16, padding: 24 }}>
          <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
            <div className="section-title">{t('today_appointments')}</div>
            <button onClick={() => setCurrentPage('appointments')} style={{ fontSize: 12, color: 'var(--accent)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
              {t('view_all')} <ArrowUpRight size={13} />
            </button>
          </div>
          <div style={{ maxHeight: 240, overflowY: 'auto' }}>
            {todayRdvList.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center', padding: 20 }}>{t('no_appointments_today')}</div>
            ) : (
              todayRdvList.map(rdv => {
                const client = clients.find(c => c.id === rdv.clientId);
                const coiffeur = coiffeurs.find(c => c.id === rdv.coiffeurId);
                return (
                  <div key={rdv.id} className="flex items-center gap-12" style={{ padding: '10px 0', borderBottom: '1px solid var(--border-color)' }}>
                    <div style={{ width: 52, fontSize: 13, color: 'var(--accent)', fontWeight: 700, flexShrink: 0 }}>{rdv.heureDebut}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {rdv.clientId === 'passager' ? t('walk_in_client') : client ? `${client.prenom} ${client.nom}` : t('unknown_client')}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{coiffeur ? `${coiffeur.prenom} ${coiffeur.nom}` : ''}</div>
                    </div>
                    <div>
                      <span
                        className="status-badge"
                        style={{
                          background: `${statutColors[rdv.statut]}22`,
                          color: statutColors[rdv.statut],
                          border: `1px solid ${statutColors[rdv.statut]}44`,
                          fontSize: 10,
                        }}
                      >
                        {statutLabels[rdv.statut]}
                      </span>
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--accent)', fontWeight: 700, flexShrink: 0 }}>{formatMoney(rdv.prixTotal, settings.devise)}</div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Top Clients */}
        <div className="dark-card" style={{ borderRadius: 16, padding: 24 }}>
          <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
            <div className="section-title">{t('best_clients')}</div>
            <button onClick={() => setCurrentPage('clients')} style={{ fontSize: 12, color: 'var(--accent)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
              {t('view_all')} <ArrowUpRight size={13} />
            </button>
          </div>
          <div>
            {topClients.map((client, i) => (
              <div key={client.id} className="flex items-center gap-3" style={{ padding: '10px 0', borderBottom: '1px solid var(--border-color)' }}>
                <div style={{
                  width: 32, height: 32, borderRadius: 10, flexShrink: 0,
                  background: i === 0 ? 'linear-gradient(135deg, var(--accent), var(--accent-hover))' : 'var(--bg-input)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 13, fontWeight: 800, color: i === 0 ? 'var(--accent-contrast)' : 'var(--text-nav)',
                  border: i === 0 ? 'none' : '1px solid var(--border-color)',
                }}>
                  {i === 0 ? <Star size={14} /> : i + 1}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 600 }}>{client.prenom} {client.nom}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{client.totalVisites} {t('visits_count')}</div>
                </div>
                <div style={{ textAlign: 'end' }}>
                  <div style={{ fontSize: 14, color: 'var(--accent)', fontWeight: 800 }}>{formatMoney(client.totalDepense, settings.devise)}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{client.fidelitePoints} {t('pts_label')}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, sub, icon, color, onClick }: any) {
  return (
    <div className="stat-card" style={{ cursor: 'pointer' }} onClick={onClick}>
      <div className="flex items-start justify-between">
        <div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600, marginBottom: 10, letterSpacing: 0.3 }}>{title}</div>
          <div style={{ fontSize: 26, fontWeight: 900, color: 'var(--text-primary)', lineHeight: 1 }}>{value}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>{sub}</div>
        </div>
        <div style={{
          width: 44, height: 44, borderRadius: 12,
          background: `${color}20`,
          border: `1px solid ${color}40`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color,
        }}>
          {icon}
        </div>
      </div>
    </div>
  );
}

function MiniStatCard({ label, value, color, icon }: any) {
  return (
    <div style={{
      background: `${color}0d`, border: `1px solid ${color}30`,
      borderRadius: 12, padding: '14px 18px',
      display: 'flex', alignItems: 'center', gap: 12,
    }}>
      <div style={{ color, opacity: 0.8 }}>{icon}</div>
      <div>
        <div style={{ fontSize: 22, fontWeight: 900, color }}>{value}</div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>{label}</div>
      </div>
    </div>
  );
}
