import { useMemo } from 'react';
import { AreaChart, Area, XAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Zap, CalendarPlus, UserPlus, BarChart3, Settings, Circle } from 'lucide-react';
import { Client, Service, Coiffeur, RendezVous, Paiement, SalonSettings, Produit, AppPage } from '../types';
import { useI18n } from '../i18n';
import { formatMoney } from '../utils/currency';

interface DashboardProps {
  clients: Client[];
  services: Service[];
  coiffeurs: Coiffeur[];
  rendezVous: RendezVous[];
  paiements: Paiement[];
  produits: Produit[];
  settings: SalonSettings;
  isAdmin: boolean;
  setCurrentPage: (p: AppPage) => void;
}

export default function Dashboard({ clients, coiffeurs, rendezVous, paiements, produits, settings, isAdmin, setCurrentPage }: DashboardProps) {
  const { t, lang } = useI18n();
  const ar = lang === 'ar';
  const locale = ar ? 'ar' : 'fr-FR';
  const L = (a: string, f: string) => (ar ? a : f);
  const money = (n: number) => formatMoney(n, settings.devise);
  const today = new Date().toISOString().split('T')[0];

  const data = useMemo(() => {
    const byMonth = new Map<string, number>();
    let todayRevenue = 0;
    let todayOut = 0;
    for (const p of paiements) {
      if (p.date === today && p.type === 'entree') todayRevenue += p.montant;
      if (p.date === today && p.type === 'sortie') todayOut += p.montant;
      if (p.type === 'entree') byMonth.set(p.date.slice(0, 7), (byMonth.get(p.date.slice(0, 7)) ?? 0) + p.montant);
    }
    const format = new Intl.DateTimeFormat(locale, { month: 'short' });
    const now = new Date();
    const months = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      return { name: format.format(d), total: byMonth.get(key) ?? 0 };
    });
    return { todayRevenue, todayOut, months };
  }, [paiements, today, locale]);

  const todayList = rendezVous.filter(r => r.date === today);
  const open = todayList.filter(r => ['attente', 'confirme', 'en_cours'].includes(r.statut)).sort((a, b) => a.heureDebut.localeCompare(b.heureDebut));
  const lowStock = isAdmin ? produits.filter(p => p.actif && p.quantiteStock <= p.seuilAlerte) : [];
  const clientName = (id: string) => {
    const c = clients.find(x => x.id === id);
    return c ? `${c.prenom} ${c.nom}` : t('walk_in_client');
  };
  const actions = [
    ...open.map(r => ({ id: r.id, label: `${r.heureDebut} ${clientName(r.clientId)}`, side: money(r.prixTotal), page: 'appointments' as AppPage })),
    ...lowStock.map(p => ({ id: p.id, label: `${L('مخزون منخفض', 'Stock bas')}: ${p.nom}`, side: `${p.quantiteStock} ${p.unite}`, page: 'inventory' as AppPage })),
  ];
  const quick = [
    { page: 'quickSale' as AppPage, label: t('nav_quick_sale'), icon: Zap },
    { page: 'appointments' as AppPage, label: t('nav_appointments'), icon: CalendarPlus },
    { page: 'clients' as AppPage, label: t('nav_clients'), icon: UserPlus },
    ...(isAdmin ? [{ page: 'reports' as AppPage, label: t('nav_reports'), icon: BarChart3 }, { page: 'settings' as AppPage, label: t('nav_settings'), icon: Settings }] : []),
  ];
  const cards = [
    { label: t('kpi_revenue_today'), value: money(data.todayRevenue), sub: new Date().toLocaleDateString(locale, { day: 'numeric', month: 'long' }) },
    { label: t('kpi_rdv_today'), value: todayList.length, sub: `${open.length} ${L('في الانتظار', 'à traiter')}` },
    { label: L('مصاريف اليوم', 'Dépenses du jour'), value: money(data.todayOut), sub: `${L('الصافي', 'Net')}: ${money(data.todayRevenue - data.todayOut)}` },
  ];

  return (
    <div style={{ height: '100%', overflowY: 'auto', padding: '22px 26px' }}>
      <div style={{ maxWidth: 1100, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="flex items-center justify-between">
          <h1 className="page-title">{t('dashboard_title')}</h1>
          <button className="btn-gold" onClick={() => setCurrentPage('quickSale')}>{t('nav_quick_sale')}</button>
        </div>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {cards.map(c => (
            <div key={c.label} className="panel">
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{c.label}</div>
              <div style={{ fontSize: 26, fontWeight: 800 }}>{c.value}</div>
              <div style={{ fontSize: 12, color: 'var(--accent)' }}>{c.sub}</div>
            </div>
          ))}
        </div>
        <div className="panel flex gap-2" style={{ flexWrap: 'wrap', padding: 8 }}>
          {quick.map(q => (
            <button key={q.page} className="chip" onClick={() => setCurrentPage(q.page)}><q.icon size={14} />{q.label}</button>
          ))}
        </div>
        <div className="cols">
          <div className="stack">
        <div className="panel">
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>{L('المداخيل خلال 12 شهرا', 'Revenus sur 12 mois')}</div>
          <ResponsiveContainer width="100%" height={170}>
            <AreaChart data={data.months} margin={{ left: 12, right: 12, top: 8 }}>
              <XAxis dataKey="name" reversed={ar} axisLine={false} tickLine={false} />
              <Tooltip formatter={v => money(Number(v))} contentStyle={{ background: 'var(--bg-solid)', border: '1px solid var(--border-color)', borderRadius: 10 }} />
              <Area dataKey="total" name={t('kpi_revenue_today')} stroke="var(--accent)" strokeWidth={2} fill="transparent" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="panel">
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>{L('للإنجاز', 'À faire')} ({actions.length})</div>
          {actions.slice(0, 6).map(a => (
            <div key={a.id} className="line" style={{ cursor: 'pointer' }} onClick={() => setCurrentPage(a.page)}>
              <span className="flex items-center gap-2"><Circle size={13} />{a.label}</span>
              <span style={{ color: 'var(--text-muted)' }}>{a.side}</span>
            </div>
          ))}
          {actions.length === 0 && <div className="line" style={{ color: 'var(--text-muted)' }}>{L('لا توجد مهام الآن', 'Rien à faire pour le moment')}</div>}
        </div>
          </div>
          <div className="stack">
        <details className="panel" open>
          <summary>{t('nav_barbers')}<span>{coiffeurs.filter(c => c.actif).length}</span></summary>
          {coiffeurs.filter(c => c.actif).map(c => (
            <div key={c.id} className="line">
              <span>{c.prenom} {c.nom}</span>
              <span>{todayList.filter(r => r.coiffeurId === c.id).length} {L('خدمة اليوم', "aujourd'hui")}</span>
            </div>
          ))}
        </details>
        <details className="panel">
          <summary>{t('nav_clients')}<span>{clients.length}</span></summary>
          {[...clients].sort((a, b) => b.totalDepense - a.totalDepense).slice(0, 5).map(c => (
            <div key={c.id} className="line"><span>{c.prenom} {c.nom}</span><span>{money(c.totalDepense)}</span></div>
          ))}
        </details>
          </div>
        </div>
      </div>
    </div>
  );
}
