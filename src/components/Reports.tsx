import { useMemo, useState } from 'react';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts';
import { BarChart3, TrendingUp, Users, Scissors, CreditCard, Award, CalendarDays, X } from 'lucide-react';
import { Client, Service, Coiffeur, RendezVous, Paiement, SalonSettings } from '../types';
import { useI18n } from '../i18n';
import { formatMoney } from '../utils/currency';

interface Props {
  clients?: Client[];
  services: Service[];
  coiffeurs: Coiffeur[];
  rendezVous: RendezVous[];
  paiements: Paiement[];
  settings: SalonSettings;
}

const MONTHS_FR = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aoû', 'Sep', 'Oct', 'Nov', 'Déc'];
const MONTHS_AR = ['جان', 'فيف', 'مار', 'أفر', 'ماي', 'جوا', 'جوي', 'أوت', 'سبت', 'أكت', 'نوف', 'ديس'];

export default function Reports({ services, coiffeurs, rendezVous, paiements, settings }: Props) {
  const { t, lang } = useI18n();
  const locale = lang === 'ar' ? 'ar' : 'fr-FR';
  const MONTHS = lang === 'ar' ? MONTHS_AR : MONTHS_FR;
  const now = new Date();

  // When set (YYYY-MM-DD), every stat below is scoped to that single day only
  const [filterDate, setFilterDate] = useState<string>('');
  const filteredRendezVous = useMemo(
    () => (filterDate ? rendezVous.filter(r => r.date === filterDate) : rendezVous),
    [rendezVous, filterDate]
  );
  const filteredPaiements = useMemo(
    () => (filterDate ? paiements.filter(p => p.date === filterDate) : paiements),
    [paiements, filterDate]
  );
  const filterDateLabel = filterDate
    ? new Date(filterDate + 'T00:00:00').toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : '';

  const statutLabels: Record<string, string> = {
    attente: t('status_attente'), confirme: t('status_confirme'), en_cours: t('status_en_cours'),
    termine: t('status_termine'), annule: t('status_annule'), absent: t('status_absent'),
  };

  const METHODE_LABELS: Record<string, string> = {
    especes: t('pay_cash'), virement: t('pay_transfer'), cheque: t('pay_check'),
  };

  // Monthly revenue for last 6 months
  const monthlyData = useMemo(() => {
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const entrees = paiements.filter(p => p.date.startsWith(monthStr) && p.type === 'entree').reduce((s, p) => s + p.montant, 0);
      const sorties = paiements.filter(p => p.date.startsWith(monthStr) && p.type === 'sortie').reduce((s, p) => s + p.montant, 0);
      const rdvCount = rendezVous.filter(r => r.date.startsWith(monthStr)).length;
      months.push({ name: MONTHS[d.getMonth()], entrees, sorties, benefice: entrees - sorties, rdv: rdvCount });
    }
    return months;
  }, [paiements, rendezVous, lang]);

  // Service popularity
  const serviceStats = useMemo(() => {
    const counts: Record<string, { count: number; revenu: number }> = {};
    filteredRendezVous.forEach(r => {
      r.serviceIds.forEach(sid => {
        if (!counts[sid]) counts[sid] = { count: 0, revenu: 0 };
        counts[sid].count++;
      });
    });
    filteredRendezVous.filter(r => r.statut === 'termine').forEach(r => {
      r.serviceIds.forEach(sid => {
        if (!counts[sid]) counts[sid] = { count: 0, revenu: 0 };
        const svc = services.find(s => s.id === sid);
        if (svc) counts[sid].revenu += svc.prix;
      });
    });
    return services.map(s => ({
      name: s.nom, count: counts[s.id]?.count || 0, revenu: counts[s.id]?.revenu || 0, couleur: s.couleur,
    })).sort((a, b) => b.count - a.count);
  }, [services, filteredRendezVous]);

  // Coiffeur performance
  const coiffeurStats = useMemo(() => {
    return coiffeurs.map(c => {
      const rdvs = filteredRendezVous.filter(r => r.coiffeurId === c.id);
      const termines = rdvs.filter(r => r.statut === 'termine');
      const revenu = termines.reduce((s, r) => s + r.prixTotal, 0);
      return {
        name: `${c.prenom} ${c.nom}`,
        rdv: rdvs.length, termines: termines.length, revenu,
        txCompletion: rdvs.length > 0 ? Math.round((termines.length / rdvs.length) * 100) : 0,
      };
    }).sort((a, b) => b.revenu - a.revenu);
  }, [coiffeurs, filteredRendezVous]);

  // Statut breakdown
  const statutData = useMemo(() => {
    const statutColors: Record<string, string> = {
      attente: '#f97316', confirme: '#3b82f6', en_cours: '#d4a843',
      termine: '#22c55e', annule: '#ef4444', absent: '#8b5cf6',
    };
    const counts: Record<string, number> = {};
    filteredRendezVous.forEach(r => { counts[r.statut] = (counts[r.statut] || 0) + 1; });
    return Object.entries(counts).map(([k, v]) => ({ name: statutLabels[k] || k, value: v, color: statutColors[k] || '#888' }));
  }, [filteredRendezVous, lang]);

  // Payment methods (card payment removed — not available in Algeria)
  const payMethodData = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredPaiements.filter(p => p.type === 'entree').forEach(p => {
      counts[p.methode] = (counts[p.methode] || 0) + p.montant;
    });
    const colors: Record<string, string> = { especes: '#22c55e', virement: '#8b5cf6', cheque: '#f97316' };
    return Object.entries(counts).map(([k, v]) => ({ name: METHODE_LABELS[k] || k, value: v, color: colors[k] || '#888' }));
  }, [filteredPaiements, lang]);

  // Global KPIs
  const kpis = useMemo(() => {
    const totalEntrees = filteredPaiements.filter(p => p.type === 'entree').reduce((s, p) => s + p.montant, 0);
    const totalSorties = filteredPaiements.filter(p => p.type === 'sortie').reduce((s, p) => s + p.montant, 0);
    const rdvTermines = filteredRendezVous.filter(r => r.statut === 'termine').length;
    const txAnnulation = filteredRendezVous.length > 0 ? Math.round((filteredRendezVous.filter(r => r.statut === 'annule').length / filteredRendezVous.length) * 100) : 0;
    const panierMoyen = rdvTermines > 0 ? Math.round(totalEntrees / rdvTermines) : 0;
    return { totalEntrees, totalSorties, benefice: totalEntrees - totalSorties, rdvTermines, txAnnulation, panierMoyen };
  }, [filteredPaiements, filteredRendezVous]);

  const tooltipStyle = { background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 8, color: 'var(--text-primary)', fontSize: 12 };

  return (
    <div className="animate-fade-in" style={{ height: '100%', overflowY: 'auto', padding: '28px 32px' }}>
      <div style={{ marginBottom: 28 }}>
        <div className="flex items-center justify-between" style={{ flexWrap: 'wrap', gap: 16 }}>
          <div className="flex items-center gap-3">
            <BarChart3 size={24} style={{ color: 'var(--accent)' }} />
            <div>
              <h1 className="page-title">{t('reports_title')}</h1>
              <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>
                {filterDate ? `${t('stats_for_date')} ${filterDateLabel}` : t('reports_subtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div style={{ position: 'relative' }}>
              <CalendarDays size={16} style={{ position: 'absolute', top: '50%', transform: 'translateY(-50%)', insetInlineStart: 12, color: 'var(--text-muted)', pointerEvents: 'none' }} />
              <input
                type="date"
                value={filterDate}
                onChange={e => setFilterDate(e.target.value)}
                style={{ height: 40, paddingInlineStart: 36, paddingInlineEnd: 14, borderRadius: 10 }}
                aria-label={t('filter_by_date')}
              />
            </div>
            {filterDate && (
              <button className="btn-outline" onClick={() => setFilterDate('')} style={{ display: 'flex', alignItems: 'center', gap: 6, height: 40, padding: '0 14px' }}>
                <X size={14} />
                {t('clear_filter')}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Global KPIs */}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 24 }}>
        {[
          { label: t('kpi_total_revenue'), value: formatMoney(kpis.totalEntrees, settings.devise), color: '#22c55e', icon: <TrendingUp size={18} /> },
          { label: t('kpi_total_charges'), value: formatMoney(kpis.totalSorties, settings.devise), color: '#ef4444', icon: <CreditCard size={18} /> },
          { label: t('kpi_net_profit'), value: formatMoney(kpis.benefice, settings.devise), color: kpis.benefice >= 0 ? 'var(--accent)' : '#ef4444', icon: <Award size={18} /> },
          { label: t('kpi_rdv_done'), value: kpis.rdvTermines, color: '#3b82f6', icon: <Scissors size={18} /> },
          { label: t('kpi_avg_basket'), value: formatMoney(kpis.panierMoyen, settings.devise), color: '#8b5cf6', icon: <Users size={18} /> },
          { label: t('kpi_cancel_rate'), value: `${kpis.txAnnulation}%`, color: '#f97316', icon: <BarChart3 size={18} /> },
        ].map((k, i) => (
          <div key={i} style={{ background: 'var(--bg-card)', border: `1px solid ${k.color}30`, borderRadius: 14, padding: '18px 22px', display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: `${k.color}20`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: k.color }}>
              {k.icon}
            </div>
            <div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>{k.label}</div>
              <div style={{ fontSize: 22, fontWeight: 900, color: k.color }}>{k.value}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Monthly Revenue */}
      <div className="grid" style={{ gridTemplateColumns: '2fr 1fr', gap: 20, marginBottom: 20 }}>
        {/* This chart is inherently a multi-month trend, so it always stays global, even while a single day is selected */}
        <div className="dark-card" style={{ borderRadius: 16, padding: 24, opacity: filterDate ? 0.5 : 1 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>{t('monthly_revenue')}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 20 }}>{filterDate ? t('unaffected_by_filter') : t('last_6_months')}</div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={monthlyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
              <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v: any, name: any) => [formatMoney(v, settings.devise), name === 'entrees' ? t('entry_type') : name === 'sorties' ? t('exit_type') : t('kpi_net_profit')]} />
              <Legend formatter={(v) => v === 'entrees' ? t('entry_type') : v === 'sorties' ? t('exit_type') : t('kpi_net_profit')} />
              <Bar dataKey="entrees" fill="#22c55e" radius={[4, 4, 0, 0]} name="entrees" />
              <Bar dataKey="sorties" fill="#ef4444" radius={[4, 4, 0, 0]} name="sorties" />
              <Bar dataKey="benefice" fill="#d4a843" radius={[4, 4, 0, 0]} name="benefice" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="dark-card" style={{ borderRadius: 16, padding: 24 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>{t('rdv_statuses')}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>{t('global_distribution')}</div>
          {statutData.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={150}>
                <PieChart>
                  <Pie data={statutData} cx="50%" cy="50%" innerRadius={40} outerRadius={65} dataKey="value" paddingAngle={3}>
                    {statutData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ marginTop: 8 }}>
                {statutData.map((s, i) => (
                  <div key={i} className="flex items-center justify-between" style={{ marginBottom: 4 }}>
                    <div className="flex items-center gap-2">
                      <div style={{ width: 8, height: 8, borderRadius: 2, background: s.color }} />
                      <span style={{ fontSize: 11, color: 'var(--text-nav)' }}>{s.name}</span>
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: s.color }}>{s.value}</span>
                  </div>
                ))}
              </div>
            </>
          ) : <div style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center', padding: 20 }}>{t('no_data')}</div>}
        </div>
      </div>

      {/* RDV trend + Payment methods */}
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 20 }}>
        {/* Also a multi-month trend — always global, unaffected by the day filter */}
        <div className="dark-card" style={{ borderRadius: 16, padding: 24, opacity: filterDate ? 0.5 : 1 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>{t('rdv_trend')}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 20 }}>{filterDate ? t('unaffected_by_filter') : t('rdv_per_month')}</div>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={monthlyData}>
              <defs>
                <linearGradient id="gradRdv" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" />
              <XAxis dataKey="name" tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: 'var(--text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [v, t('col_rdv')]} />
              <Area type="monotone" dataKey="rdv" stroke="#3b82f6" strokeWidth={2} fill="url(#gradRdv)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="dark-card" style={{ borderRadius: 16, padding: 24 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>{t('payment_methods')}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>{t('payment_distribution')}</div>
          {payMethodData.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={150}>
                <PieChart>
                  <Pie data={payMethodData} cx="50%" cy="50%" outerRadius={60} dataKey="value" paddingAngle={3}>
                    {payMethodData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [formatMoney(v, settings.devise)]} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ marginTop: 8 }}>
                {payMethodData.map((p, i) => (
                  <div key={i} className="flex items-center justify-between" style={{ marginBottom: 4 }}>
                    <div className="flex items-center gap-2">
                      <div style={{ width: 8, height: 8, borderRadius: 2, background: p.color }} />
                      <span style={{ fontSize: 11, color: 'var(--text-nav)' }}>{p.name}</span>
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: p.color }}>{formatMoney(p.value, settings.devise)}</span>
                  </div>
                ))}
              </div>
            </>
          ) : <div style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center', padding: 20 }}>{t('no_data')}</div>}
        </div>
      </div>

      {/* Tables */}
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        {/* Services */}
        <div className="dark-card" style={{ borderRadius: 16, padding: 24 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16 }}>{t('service_performance')}</div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                {[t('col_service'), t('col_rdv'), t('col_revenue')].map(h => (
                  <th key={h} style={{ padding: '8px 0', textAlign: 'start', fontSize: 10, color: 'var(--text-muted)', fontWeight: 700 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {serviceStats.filter(s => s.count > 0).map((s, i) => (
                <tr key={i} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '10px 0' }}>
                    <div className="flex items-center gap-2">
                      <div style={{ width: 8, height: 8, borderRadius: 2, background: s.couleur, flexShrink: 0 }} />
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{s.name}</span>
                    </div>
                  </td>
                  <td style={{ padding: '10px 0', fontSize: 13, fontWeight: 700, color: '#3b82f6' }}>{s.count}</td>
                  <td style={{ padding: '10px 0', fontSize: 13, fontWeight: 700, color: 'var(--accent)' }}>{formatMoney(s.revenu, settings.devise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Coiffeurs */}
        <div className="dark-card" style={{ borderRadius: 16, padding: 24 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16 }}>{t('barber_performance')}</div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                {[t('col_barber'), t('col_rdv'), t('col_revenue'), t('col_rate')].map(h => (
                  <th key={h} style={{ padding: '8px 0', textAlign: 'start', fontSize: 10, color: 'var(--text-muted)', fontWeight: 700 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {coiffeurStats.map((c, i) => (
                <tr key={i} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '10px 0', fontSize: 12, color: 'var(--text-secondary)' }}>{c.name}</td>
                  <td style={{ padding: '10px 0', fontSize: 13, fontWeight: 700, color: '#3b82f6' }}>{c.rdv}</td>
                  <td style={{ padding: '10px 0', fontSize: 13, fontWeight: 700, color: 'var(--accent)' }}>{formatMoney(c.revenu, settings.devise)}</td>
                  <td style={{ padding: '10px 0' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div style={{ flex: 1, height: 4, background: 'var(--bg-input)', borderRadius: 2, overflow: 'hidden' }}>
                        <div style={{ width: `${c.txCompletion}%`, height: '100%', background: '#22c55e', borderRadius: 2 }} />
                      </div>
                      <span style={{ fontSize: 11, color: '#22c55e', fontWeight: 700, flexShrink: 0 }}>{c.txCompletion}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
