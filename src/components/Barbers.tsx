import { useState } from 'react';
import { Plus, Edit, Trash2, X, Phone, ToggleLeft, ToggleRight, Printer, Wallet, HandCoins } from 'lucide-react';
import { Avance, Client, Coiffeur, Paiement, RendezVous, SalonSettings, Service } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { useI18n } from '../i18n';
import { formatMoney } from '../utils/currency';
import { BarberPeriodReceiptModal, AdvanceReceiptModal } from './Receipt';
import { commissionableTotal } from '../utils/commission';

interface Props {
  coiffeurs: Coiffeur[];
  rendezVous: RendezVous[];
  clients?: Client[];
  services?: Service[];
  settings: SalonSettings;
  addCoiffeur: (c: Coiffeur) => void;
  updateCoiffeur: (c: Coiffeur) => void;
  deleteCoiffeur: (id: string) => void;
  updateRendezVous?: (r: RendezVous) => void;
  avances?: Avance[];
  addAvance?: (a: Avance) => void;
  updateAvance?: (a: Avance) => void;
  addPaiement?: (p: Paiement) => void;
}

const JOURS = ['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche'] as const;

const defaultHoraires = () => ({
  lundi: { debut: '09:00', fin: '19:00', actif: true },
  mardi: { debut: '09:00', fin: '19:00', actif: true },
  mercredi: { debut: '09:00', fin: '19:00', actif: true },
  jeudi: { debut: '09:00', fin: '19:00', actif: true },
  vendredi: { debut: '09:00', fin: '20:00', actif: true },
  samedi: { debut: '08:00', fin: '18:00', actif: true },
  dimanche: { debut: '10:00', fin: '14:00', actif: false },
});

const defaultForm = (): Partial<Coiffeur> => ({
  nom: '', prenom: '', telephone: '',
  specialites: [], horaires: defaultHoraires(),
  actif: true, commission: 50, totalRevenu: 0,
});

export default function Barbers({ coiffeurs, rendezVous, clients = [], services = [], settings, addCoiffeur, updateCoiffeur, deleteCoiffeur, updateRendezVous, avances = [], addAvance, updateAvance, addPaiement }: Props) {
  const { t, lang } = useI18n();
  const locale = lang === 'ar' ? 'ar' : 'fr-FR';
  const JOURS_LABEL: Record<string, string> = lang === 'ar'
    ? { lundi: 'إث', mardi: 'ثل', mercredi: 'أر', jeudi: 'خم', vendredi: 'جم', samedi: 'سب', dimanche: 'أح' }
    : { lundi: 'Lun', mardi: 'Mar', mercredi: 'Mer', jeudi: 'Jeu', vendredi: 'Ven', samedi: 'Sam', dimanche: 'Dim' };

  const [showModal, setShowModal] = useState(false);
  const [editCoiffeur, setEditCoiffeur] = useState<Coiffeur | null>(null);
  const [viewCoiffeur, setViewCoiffeur] = useState<Coiffeur | null>(null);
  const [form, setForm] = useState<Partial<Coiffeur>>(defaultForm());
  const [periodReceipt, setPeriodReceipt] = useState<{
    coiffeur: Coiffeur;
    periodLabel: string;
    titleKey: 'receipt_barber_day_title' | 'receipt_barber_week_title' | 'receipt_barber_month_title' | 'receipt_withdrawal_title';
    rdvs: RendezVous[];
    isWithdrawal?: boolean;
    advancesDeducted?: number;
  } | null>(null);
  const [confirmWithdraw, setConfirmWithdraw] = useState<Coiffeur | null>(null);
  const [showAdvanceModal, setShowAdvanceModal] = useState<Coiffeur | null>(null);
  const [advanceForm, setAdvanceForm] = useState<{ montant: number; motif: string; periode: 'jour' | 'semaine' | 'mois' }>({ montant: 0, motif: '', periode: 'jour' });
  const [advanceReceipt, setAdvanceReceipt] = useState<{ coiffeur: Coiffeur; avance: Avance } | null>(null);

  const openAdd = () => { setForm(defaultForm()); setEditCoiffeur(null); setShowModal(true); };
  const openEdit = (c: Coiffeur) => { setForm({ ...c }); setEditCoiffeur(c); setShowModal(true); };

  const handleSave = () => {
    if (!form.nom || !form.prenom || !form.telephone) return;
    if (editCoiffeur) {
      updateCoiffeur({ ...editCoiffeur, ...form } as Coiffeur);
    } else {
      addCoiffeur({ ...form, id: uuidv4() } as Coiffeur);
    }
    setShowModal(false);
  };

  const getCoiffeurStats = (coiffeurId: string) => {
    const rdvs = rendezVous.filter(r => r.coiffeurId === coiffeurId);
    const termines = rdvs.filter(r => r.statut === 'termine');
    const revenu = termines.reduce((s, r) => s + r.prixTotal, 0);
    return { total: rdvs.length, termines: termines.length, revenu };
  };

  const todayStr = () => new Date().toISOString().split('T')[0];

  // Amount the barber actually takes home for a given day (defaults to today)
  const getCoiffeurTodayTake = (coiffeur: Coiffeur, date: string = todayStr()) => {
    const commissionable = rendezVous
      .filter(r => r.coiffeurId === coiffeur.id && r.statut === 'termine' && r.paye && r.date === date)
      .reduce((s, r) => s + commissionableTotal(r, services), 0);
    return Math.round(commissionable * (coiffeur.commission / 100));
  };

  // Full history of the barber's earnings grouped by date (most recent first)
  const getCoiffeurEarningsByDate = (coiffeur: Coiffeur) => {
    const rdvs = rendezVous.filter(r => r.coiffeurId === coiffeur.id && r.statut === 'termine' && r.paye);
    const byDate: Record<string, number> = {};
    const byDateCommissionable: Record<string, number> = {};
    rdvs.forEach(r => {
      byDate[r.date] = (byDate[r.date] || 0) + r.prixTotal;
      byDateCommissionable[r.date] = (byDateCommissionable[r.date] || 0) + commissionableTotal(r, services);
    });
    return Object.entries(byDate)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, total]) => ({ date, total, part: Math.round((byDateCommissionable[date] || 0) * (coiffeur.commission / 100)) }));
  };

  // Monday -> Sunday range containing the given date
  const getWeekRange = (dateStr: string) => {
    const d = new Date(dateStr + 'T00:00:00');
    const day = d.getDay(); // 0 = Sunday
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const monday = new Date(d);
    monday.setDate(d.getDate() + diffToMonday);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return { start: monday.toISOString().split('T')[0], end: sunday.toISOString().split('T')[0] };
  };

  // First -> last day of the month containing the given date
  const getMonthRange = (dateStr: string) => {
    const d = new Date(dateStr + 'T00:00:00');
    const first = new Date(d.getFullYear(), d.getMonth(), 1);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return { start: first.toISOString().split('T')[0], end: last.toISOString().split('T')[0] };
  };

  const getRangeRdvs = (coiffeur: Coiffeur, start: string, end: string) =>
    rendezVous.filter(r => r.coiffeurId === coiffeur.id && r.statut === 'termine' && r.paye && r.date >= start && r.date <= end);

  const fmtDate = (dateStr: string) => new Date(dateStr + 'T00:00:00').toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });

  const openDayReceipt = (coiffeur: Coiffeur, date: string) => {
    setPeriodReceipt({ coiffeur, periodLabel: fmtDate(date), titleKey: 'receipt_barber_day_title', rdvs: getRangeRdvs(coiffeur, date, date) });
  };
  const openWeekReceipt = (coiffeur: Coiffeur) => {
    const { start, end } = getWeekRange(todayStr());
    setPeriodReceipt({ coiffeur, periodLabel: `${fmtDate(start)} — ${fmtDate(end)}`, titleKey: 'receipt_barber_week_title', rdvs: getRangeRdvs(coiffeur, start, end) });
  };
  const openMonthReceipt = (coiffeur: Coiffeur) => {
    const { start, end } = getMonthRange(todayStr());
    setPeriodReceipt({ coiffeur, periodLabel: `${fmtDate(start)} — ${fmtDate(end)}`, titleKey: 'receipt_barber_month_title', rdvs: getRangeRdvs(coiffeur, start, end) });
  };

  // Appointments whose commission hasn't been physically handed over yet
  const getPendingRdvs = (coiffeur: Coiffeur) =>
    rendezVous.filter(r => r.coiffeurId === coiffeur.id && r.statut === 'termine' && r.paye && !r.coiffeurPaye);
  const getPendingCommissionTotal = (coiffeur: Coiffeur) =>
    Math.round(getPendingRdvs(coiffeur).reduce((s, r) => s + commissionableTotal(r, services) * (coiffeur.commission / 100), 0) * 100) / 100;

  // Advances given but not yet deducted from a commission settlement
  const getOutstandingAdvances = (coiffeur: Coiffeur) =>
    avances.filter(a => a.coiffeurId === coiffeur.id && !a.reglee);
  const getOutstandingAdvancesTotal = (coiffeur: Coiffeur) =>
    Math.round(getOutstandingAdvances(coiffeur).reduce((s, a) => s + a.montant, 0) * 100) / 100;

  // What's actually left to hand over once outstanding advances are deducted
  // from the commission earned (can go negative if advances exceed earnings)
  const getPendingTotal = (coiffeur: Coiffeur) =>
    Math.round((getPendingCommissionTotal(coiffeur) - getOutstandingAdvancesTotal(coiffeur)) * 100) / 100;

  const handleGiveAdvance = () => {
    if (!showAdvanceModal || !addAvance || advanceForm.montant <= 0) return;
    const avance: Avance = {
      id: uuidv4(),
      coiffeurId: showAdvanceModal.id,
      montant: advanceForm.montant,
      date: todayStr(),
      motif: advanceForm.motif,
      reglee: false,
      periode: advanceForm.periode,
    };
    addAvance(avance);
    if (addPaiement) {
      addPaiement({
        id: uuidv4(),
        montant: advanceForm.montant,
        methode: 'especes',
        date: todayStr(),
        description: `${t('cat_advance')} - ${showAdvanceModal.prenom} ${showAdvanceModal.nom}`,
        type: 'sortie',
        categorie: t('cat_advance'),
      });
    }
    setAdvanceReceipt({ coiffeur: showAdvanceModal, avance });
    setShowAdvanceModal(null);
    setAdvanceForm({ montant: 0, motif: '', periode: 'jour' });
  };

  const handleConfirmWithdraw = () => {
    if (!confirmWithdraw || !updateRendezVous) return;
    const pending = getPendingRdvs(confirmWithdraw);
    const advancesTotal = getOutstandingAdvancesTotal(confirmWithdraw);
    pending.forEach(r => updateRendezVous({ ...r, coiffeurPaye: true }));
    if (updateAvance) {
      getOutstandingAdvances(confirmWithdraw).forEach(a => updateAvance({ ...a, reglee: true }));
    }
    setPeriodReceipt({
      coiffeur: confirmWithdraw,
      periodLabel: fmtDate(todayStr()),
      titleKey: 'receipt_withdrawal_title',
      rdvs: pending,
      isWithdrawal: true,
      advancesDeducted: advancesTotal,
    });
    setConfirmWithdraw(null);
  };

  const COLORS = ['#d4a843', '#8b5cf6', '#06b6d4', '#f43f5e', '#10b981', '#f97316'];

  return (
    <div className="animate-fade-in" style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '24px 28px', borderBottom: '1px solid var(--border-color)', flexShrink: 0 }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
          <div>
            <h1 className="page-title">{t('barbers_title')}</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>{coiffeurs.filter(c => c.actif).length} {t('active_barbers')}</p>
          </div>
          <button className="btn-gold" onClick={openAdd} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Plus size={16} /> {t('new_barber')}
          </button>
        </div>

        {/* Stats */}
        <div className="flex gap-4">
          {[
            { label: t('stat_total_barbers'), value: coiffeurs.length, color: 'var(--accent)' },
            { label: t('stat_total_rdv'), value: rendezVous.length, color: '#3b82f6' },
            { label: t('stat_total_revenue'), value: formatMoney(coiffeurs.reduce((s, c) => s + c.totalRevenu, 0), settings.devise), color: '#22c55e' },
            { label: t('barbers_take_today'), value: formatMoney(coiffeurs.reduce((s, c) => s + getCoiffeurTodayTake(c), 0), settings.devise), color: '#8b5cf6' },
          ].map((s, i) => (
            <div key={i} style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 12, padding: '12px 20px', flex: 1 }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>{s.label}</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: s.color }}>{s.value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Cards */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 28px' }}>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 20 }}>
          {coiffeurs.map((coiffeur, ci) => {
            const stats = getCoiffeurStats(coiffeur.id);
            const color = COLORS[ci % COLORS.length];
            return (
              <div key={coiffeur.id} style={{
                background: 'var(--bg-card)', border: `1px solid ${coiffeur.actif ? color + '40' : 'var(--border-color)'}`,
                borderRadius: 18, padding: 22, opacity: coiffeur.actif ? 1 : 0.7, transition: 'all 0.2s',
              }}>
                {/* Header */}
                <div className="flex items-start justify-between" style={{ marginBottom: 16 }}>
                  <div className="flex items-center gap-3">
                    <div style={{
                      width: 52, height: 52, borderRadius: 16,
                      background: `${color}20`, border: `2px solid ${color}50`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 18, fontWeight: 900, color,
                    }}>
                      {coiffeur.prenom[0]}{coiffeur.nom[0]}
                    </div>
                    <div>
                      <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>{coiffeur.prenom} {coiffeur.nom}</div>
                      <div style={{ fontSize: 11, color: coiffeur.actif ? '#22c55e' : '#ef4444', marginTop: 2, fontWeight: 600 }}>
                        ● {coiffeur.actif ? t('active') : t('inactive')}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button onClick={() => updateCoiffeur({ ...coiffeur, actif: !coiffeur.actif })} style={{ background: 'none', border: 'none', cursor: 'pointer', color: coiffeur.actif ? '#22c55e' : 'var(--text-muted)' }}>
                      {coiffeur.actif ? <ToggleRight size={22} /> : <ToggleLeft size={22} />}
                    </button>
                    <button onClick={() => openEdit(coiffeur)} style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-nav)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Edit size={12} />
                    </button>
                    <button onClick={() => deleteCoiffeur(coiffeur.id)} style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid #ef444430', background: '#ef444410', color: '#ef4444', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                {/* Contact */}
                <div className="flex flex-col gap-1" style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-nav)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Phone size={10} /> {coiffeur.telephone}
                  </div>
                </div>

                {/* Stats */}
                <div className="grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 14 }}>
                  {[
                    { label: t('col_rdv'), value: stats.total },
                    { label: t('done_stat'), value: stats.termines },
                    { label: t('col_revenue'), value: formatMoney(stats.revenu, settings.devise) },
                  ].map((s, i) => (
                    <div key={i} style={{ background: 'var(--bg-input)', borderRadius: 10, padding: '8px 10px', textAlign: 'center' }}>
                      <div style={{ fontSize: 14, fontWeight: 800, color }}>{s.value}</div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{s.label}</div>
                    </div>
                  ))}
                </div>

                {/* Commission */}
                <div style={{ background: 'var(--bg-input)', borderRadius: 10, padding: '8px 12px', marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('field_commission')}</span>
                  <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--accent)' }}>{coiffeur.commission}%</span>
                </div>

                {/* Today's take */}
                <div style={{ background: 'var(--bg-input)', borderRadius: 10, padding: '8px 12px', marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('barber_take_today')}</span>
                  <span style={{ fontSize: 14, fontWeight: 800, color: '#22c55e' }}>{formatMoney(getCoiffeurTodayTake(coiffeur), settings.devise)}</span>
                </div>

                {/* Horaires */}
                <div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 6, fontWeight: 700 }}>{t('hours_header')}</div>
                  <div className="flex gap-1">
                    {JOURS.map(jour => {
                      const h = coiffeur.horaires[jour];
                      return (
                        <div key={jour} style={{
                          flex: 1, textAlign: 'center', padding: '4px 2px', borderRadius: 6, fontSize: 9, fontWeight: 700,
                          background: h.actif ? `${color}20` : 'var(--bg-calendar-day)',
                          color: h.actif ? color : 'var(--text-muted)',
                          border: `1px solid ${h.actif ? color + '40' : 'var(--border-color)'}`,
                        }}>
                          {JOURS_LABEL[jour]}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <button onClick={() => setViewCoiffeur(coiffeur)} style={{ width: '100%', marginTop: 14, padding: '8px 0', borderRadius: 10, border: `1px solid ${color}40`, background: 'transparent', color, fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s' }}>
                  {t('barber_profile')}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Modal Add/Edit */}
      {showModal && (
        <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20 }}>
          <div className="modal-content dark-card" style={{ borderRadius: 20, padding: 28, width: 600, maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="flex items-center justify-between" style={{ marginBottom: 24 }}>
              <h3 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-primary)' }}>
                {editCoiffeur ? `✏️ ${t('modal_edit_barber')}` : `💈 ${t('modal_new_barber')}`}
              </h3>
              <button onClick={() => setShowModal(false)} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-nav)' }}>
                <X size={16} />
              </button>
            </div>

            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
              {[
                { label: `${t('field_firstname')} *`, key: 'prenom' },
                { label: `${t('field_lastname')} *`, key: 'nom' },
                { label: `${t('field_phone')} *`, key: 'telephone' },
              ].map(field => (
                <div key={field.key}>
                  <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{field.label}</label>
                  <input type="text" value={(form as any)[field.key] || ''} onChange={e => setForm(f => ({ ...f, [field.key]: e.target.value }))} placeholder={field.key === 'telephone' ? t('phone_placeholder') : t('name_placeholder')} style={{ width: '100%', height: 40 }} />
                </div>
              ))}
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('field_commission_amount')}</label>
                <input type="number" value={form.commission ?? 50} onChange={e => setForm(f => ({ ...f, commission: Math.min(100, Math.max(0, Number(e.target.value))) }))} min="0" max="100" step="1" style={{ width: '100%', height: 40 }} />
              </div>
            </div>

            {/* Horaires */}
            <div style={{ marginBottom: 20 }}>
              <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 10 }}>{t('working_hours')}</label>
              {JOURS.map(jour => {
                const h = (form.horaires as any)?.[jour] || { debut: '09:00', fin: '19:00', actif: true };
                return (
                  <div key={jour} className="flex items-center gap-3" style={{ marginBottom: 8 }}>
                    <div style={{ width: 70, fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, textTransform: 'capitalize' }}>{jour}</div>
                    <button onClick={() => setForm(f => ({ ...f, horaires: { ...(f.horaires as any), [jour]: { ...h, actif: !h.actif } } }))}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: h.actif ? '#22c55e' : 'var(--text-muted)', flexShrink: 0 }}>
                      {h.actif ? <ToggleRight size={20} /> : <ToggleLeft size={20} />}
                    </button>
                    {h.actif && (
                      <>
                        <input type="time" value={h.debut} onChange={e => setForm(f => ({ ...f, horaires: { ...(f.horaires as any), [jour]: { ...h, debut: e.target.value } } }))} style={{ width: 90, height: 32, fontSize: 12 }} />
                        <span style={{ color: 'var(--text-muted)' }}>—</span>
                        <input type="time" value={h.fin} onChange={e => setForm(f => ({ ...f, horaires: { ...(f.horaires as any), [jour]: { ...h, fin: e.target.value } } }))} style={{ width: 90, height: 32, fontSize: 12 }} />
                      </>
                    )}
                    {!h.actif && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('rest_day')}</span>}
                  </div>
                );
              })}
            </div>

            <div className="flex gap-3">
              <button className="btn-outline flex-1" onClick={() => setShowModal(false)}>{t('cancel')}</button>
              <button className="btn-gold flex-1" onClick={handleSave}>{editCoiffeur ? t('save') : t('create_barber_btn')}</button>
            </div>
          </div>
        </div>
      )}

      {/* View Modal */}
      {viewCoiffeur && (
        <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20 }}>
          <div className="modal-content dark-card" style={{ borderRadius: 20, padding: 28, width: 500, maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="flex items-center justify-between" style={{ marginBottom: 20 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}>{t('barber_profile')}</h3>
              <button onClick={() => setViewCoiffeur(null)} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-nav)' }}>
                <X size={16} />
              </button>
            </div>
            <div style={{ textAlign: 'center', marginBottom: 20 }}>
              <div style={{ width: 72, height: 72, borderRadius: 20, background: 'linear-gradient(135deg, var(--accent), var(--accent-hover))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24, fontWeight: 900, color: 'var(--accent-contrast)', margin: '0 auto 12px' }}>
                {viewCoiffeur.prenom[0]}{viewCoiffeur.nom[0]}
              </div>
              <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-primary)' }}>{viewCoiffeur.prenom} {viewCoiffeur.nom}</div>
              <div style={{ fontSize: 13, color: viewCoiffeur.actif ? '#22c55e' : '#ef4444', marginTop: 4 }}>{viewCoiffeur.actif ? `● ${t('active')}` : `● ${t('inactive')}`}</div>
            </div>
            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 20 }}>
              {[
                { label: t('rdv_total_stat'), value: getCoiffeurStats(viewCoiffeur.id).total },
                { label: t('done_stat'), value: getCoiffeurStats(viewCoiffeur.id).termines },
                { label: t('revenue_generated_stat'), value: formatMoney(getCoiffeurStats(viewCoiffeur.id).revenu, settings.devise) },
                { label: t('commission_stat'), value: `${viewCoiffeur.commission}%` },
              ].map((s, i) => (
                <div key={i} style={{ background: 'var(--bg-input)', borderRadius: 10, padding: '12px 14px', textAlign: 'center' }}>
                  <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--accent)' }}>{s.value}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.label}</div>
                </div>
              ))}
            </div>
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 700, marginBottom: 8 }}>{t('hours_header')}</div>
              {JOURS.map(jour => {
                const h = viewCoiffeur.horaires[jour];
                return (
                  <div key={jour} className="flex items-center justify-between" style={{ padding: '6px 0', borderBottom: '1px solid var(--border-color)' }}>
                    <span style={{ fontSize: 13, color: 'var(--text-nav)', textTransform: 'capitalize', width: 90 }}>{jour}</span>
                    {h.actif ? (
                      <span style={{ fontSize: 13, color: 'var(--accent)', fontWeight: 600 }}>{h.debut} — {h.fin}</span>
                    ) : (
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('rest_day')}</span>
                    )}
                  </div>
                );
              })}
            </div>
            {/* Pending commission, outstanding advances & withdrawal */}
            {(() => {
              const grossCommission = getPendingCommissionTotal(viewCoiffeur);
              const advancesTotal = getOutstandingAdvancesTotal(viewCoiffeur);
              const netTotal = getPendingTotal(viewCoiffeur);
              const outstandingAdvances = getOutstandingAdvances(viewCoiffeur);
              return (
                <div style={{
                  marginBottom: 20, padding: 16, borderRadius: 14,
                  background: netTotal > 0 ? 'var(--accent-soft-bg)' : 'var(--bg-input)',
                  border: `1px solid ${netTotal > 0 ? 'var(--accent-soft-border)' : 'var(--border-color)'}`,
                }}>
                  <div className="flex items-center justify-between" style={{ gap: 12, flexWrap: 'wrap', marginBottom: advancesTotal > 0 ? 12 : 0 }}>
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>
                        {netTotal < 0 ? t('barber_owes_label') : t('net_due_label')}
                      </div>
                      <div style={{ fontSize: 22, fontWeight: 900, color: netTotal > 0 ? 'var(--accent)' : netTotal < 0 ? '#ef4444' : 'var(--text-primary)' }}>
                        {formatMoney(Math.abs(netTotal), settings.devise)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2" style={{ flexWrap: 'wrap' }}>
                      {addAvance && (
                        <button
                          onClick={() => { setShowAdvanceModal(viewCoiffeur); setAdvanceForm({ montant: 0, motif: '', periode: 'jour' }); }}
                          className="btn-outline"
                          style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                        >
                          <HandCoins size={15} /> {t('request_advance_btn')}
                        </button>
                      )}
                      {netTotal !== 0 && updateRendezVous && (
                        <button
                          onClick={() => setConfirmWithdraw(viewCoiffeur)}
                          className="btn-gold"
                          style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                        >
                          <Wallet size={15} /> {netTotal < 0 ? t('settle_action') : t('withdraw_earnings_btn')}
                        </button>
                      )}
                    </div>
                  </div>

                  {advancesTotal > 0 && (
                    <div style={{ borderTop: '1px dashed var(--border-color)', paddingTop: 12, fontSize: 12 }}>
                      <div className="flex items-center justify-between" style={{ color: 'var(--text-muted)', marginBottom: 2 }}>
                        <span>{t('earned_commission_label')}</span>
                        <span>{formatMoney(grossCommission, settings.devise)}</span>
                      </div>
                      <div className="flex items-center justify-between" style={{ color: '#ef4444', marginBottom: 6 }}>
                        <span>{t('advances_deducted_label')}</span>
                        <span>- {formatMoney(advancesTotal, settings.devise)}</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, marginBottom: 4 }}>{t('outstanding_advances_label')}</div>
                      {outstandingAdvances.map(a => (
                        <div key={a.id} className="flex items-center justify-between" style={{ padding: '3px 0', color: 'var(--text-secondary)' }}>
                          <span className="flex items-center gap-1.5">
                            {new Date(a.date + 'T00:00:00').toLocaleDateString(lang === 'ar' ? 'ar' : 'fr-FR', { day: 'numeric', month: 'short' })}{a.motif ? ` — ${a.motif}` : ''}
                            {a.periode && (
                              <span style={{
                                fontSize: 10, fontWeight: 700, padding: '1px 7px', borderRadius: 10,
                                background: a.periode === 'jour' ? '#ef444420' : a.periode === 'semaine' ? '#f59e0b20' : '#3b82f620',
                                color: a.periode === 'jour' ? '#ef4444' : a.periode === 'semaine' ? '#f59e0b' : '#3b82f6',
                              }}>
                                {a.periode === 'jour' ? t('period_today') : a.periode === 'semaine' ? t('period_week') : t('period_month')}
                              </span>
                            )}
                          </span>
                          <span>{formatMoney(a.montant, settings.devise)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Barber earnings by date */}
            <div style={{ marginBottom: 20 }}>
              <div className="flex items-center justify-between" style={{ marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 700 }}>{t('barber_earnings_by_date')}</div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => openDayReceipt(viewCoiffeur, todayStr())}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: 'var(--accent)', background: 'var(--accent-soft-bg)', border: '1px solid var(--accent-soft-border)', borderRadius: 8, padding: '5px 10px', cursor: 'pointer' }}
                  >
                    <Printer size={12} /> {t('period_today')}
                  </button>
                  <button
                    onClick={() => openWeekReceipt(viewCoiffeur)}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: 'var(--accent)', background: 'var(--accent-soft-bg)', border: '1px solid var(--accent-soft-border)', borderRadius: 8, padding: '5px 10px', cursor: 'pointer' }}
                  >
                    <Printer size={12} /> {t('period_week')}
                  </button>
                  <button
                    onClick={() => openMonthReceipt(viewCoiffeur)}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: 'var(--accent)', background: 'var(--accent-soft-bg)', border: '1px solid var(--accent-soft-border)', borderRadius: 8, padding: '5px 10px', cursor: 'pointer' }}
                  >
                    <Printer size={12} /> {t('period_month')}
                  </button>
                </div>
              </div>
              <div style={{ maxHeight: 220, overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: 10 }}>
                {getCoiffeurEarningsByDate(viewCoiffeur).length > 0 ? (
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-color)', position: 'sticky', top: 0, background: 'var(--bg-card)' }}>
                        <th style={{ padding: '8px 10px', textAlign: 'start', fontSize: 10, color: 'var(--text-muted)', fontWeight: 700 }}>{t('receipt_date')}</th>
                        <th style={{ padding: '8px 10px', textAlign: 'start', fontSize: 10, color: 'var(--text-muted)', fontWeight: 700 }}>{t('col_revenue')}</th>
                        <th style={{ padding: '8px 10px', textAlign: 'start', fontSize: 10, color: 'var(--text-muted)', fontWeight: 700 }}>{t('barber_share')}</th>
                        <th style={{ padding: '8px 10px', textAlign: 'start', fontSize: 10, color: 'var(--text-muted)', fontWeight: 700 }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {getCoiffeurEarningsByDate(viewCoiffeur).map((row, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '8px 10px', fontSize: 12, color: 'var(--text-secondary)' }}>
                            {new Date(row.date + 'T00:00:00').toLocaleDateString(lang === 'ar' ? 'ar' : 'fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </td>
                          <td style={{ padding: '8px 10px', fontSize: 12, color: 'var(--text-secondary)' }}>{formatMoney(row.total, settings.devise)}</td>
                          <td style={{ padding: '8px 10px', fontSize: 13, fontWeight: 800, color: '#22c55e' }}>{formatMoney(row.part, settings.devise)}</td>
                          <td style={{ padding: '8px 10px' }}>
                            <button
                              onClick={() => openDayReceipt(viewCoiffeur, row.date)}
                              title={t('period_today')}
                              style={{ width: 26, height: 26, borderRadius: 7, border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-nav)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                            >
                              <Printer size={12} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div style={{ color: 'var(--text-muted)', fontSize: 13, textAlign: 'center', padding: 20 }}>{t('no_data')}</div>
                )}
              </div>
            </div>

            <button className="btn-gold w-full" onClick={() => { setViewCoiffeur(null); openEdit(viewCoiffeur); }} style={{ width: '100%' }}>
              ✏️ {t('edit_profile_btn')}
            </button>
          </div>
        </div>
      )}
      {/* Barber period receipt (day / week / month / withdrawal) */}
      {periodReceipt && (
        <BarberPeriodReceiptModal
          settings={settings}
          coiffeur={periodReceipt.coiffeur}
          periodLabel={periodReceipt.periodLabel}
          titleKey={periodReceipt.titleKey}
          rdvs={periodReceipt.rdvs}
          clients={clients}
          services={services}
          isWithdrawal={periodReceipt.isWithdrawal}
          advancesDeducted={periodReceipt.advancesDeducted}
          onClose={() => setPeriodReceipt(null)}
        />
      )}

      {/* Withdrawal confirmation */}
      {confirmWithdraw && (() => {
        const netTotal = getPendingTotal(confirmWithdraw);
        const owesSalon = netTotal < 0;
        return (
          <div className="modal-overlay no-print" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20 }}>
            <div className="modal-content dark-card" style={{ borderRadius: 20, padding: 28, width: 380 }}>
              <div style={{ textAlign: 'center', marginBottom: 16 }}>
                <div style={{
                  width: 52, height: 52, borderRadius: 14, background: 'var(--accent-soft-bg)', color: 'var(--accent)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px',
                }}>
                  <Wallet size={24} />
                </div>
                <h3 style={{ fontSize: 17, fontWeight: 800, color: 'var(--text-primary)' }}>{t('confirm_withdraw_title')}</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 8 }}>
                  {t('confirm_withdraw_body')} <strong style={{ color: 'var(--accent)' }}>{confirmWithdraw.prenom} {confirmWithdraw.nom}</strong>
                </p>
                <div style={{ fontSize: 26, fontWeight: 900, color: owesSalon ? '#ef4444' : 'var(--accent)', marginTop: 10 }}>
                  {formatMoney(Math.abs(netTotal), settings.devise)}
                </div>
                {owesSalon && (
                  <div style={{ fontSize: 12, color: '#ef4444', marginTop: 4 }}>{t('barber_owes_label')}</div>
                )}
              </div>
              <div className="flex gap-3">
                <button className="btn-outline flex-1" onClick={() => setConfirmWithdraw(null)}>{t('cancel')}</button>
                <button className="btn-gold flex-1" onClick={handleConfirmWithdraw}>
                  {owesSalon ? t('settle_action') : t('confirm_withdraw_action')}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Give salary advance */}
      {showAdvanceModal && (
        <div className="modal-overlay no-print" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20 }}>
          <div className="modal-content dark-card" style={{ borderRadius: 20, padding: 28, width: 380 }}>
            <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
              <h3 style={{ fontSize: 17, fontWeight: 800, color: 'var(--text-primary)' }}>💵 {t('advance_modal_title')}</h3>
              <button onClick={() => setShowAdvanceModal(null)} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-nav)' }}>
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 16 }}>
              {showAdvanceModal.prenom} {showAdvanceModal.nom}
            </p>
            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('advance_amount_label')}</label>
              <input
                type="number"
                min={0}
                value={advanceForm.montant || ''}
                onChange={e => setAdvanceForm(f => ({ ...f, montant: Number(e.target.value) }))}
                style={{ width: '100%', height: 42 }}
                autoFocus
              />
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('advance_period_label')}</label>
              <div className="flex gap-2">
                {(['jour', 'semaine', 'mois'] as const).map(p => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setAdvanceForm(f => ({ ...f, periode: p }))}
                    style={{
                      flex: 1, padding: '9px 0', borderRadius: 10, cursor: 'pointer', fontSize: 12, fontWeight: 700,
                      border: `2px solid ${advanceForm.periode === p ? 'var(--accent)' : 'var(--border-color)'}`,
                      background: advanceForm.periode === p ? 'var(--accent-soft-bg)' : 'transparent',
                      color: advanceForm.periode === p ? 'var(--accent)' : 'var(--text-muted)',
                    }}
                  >
                    {p === 'jour' ? t('period_today') : p === 'semaine' ? t('period_week') : t('period_month')}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ marginBottom: 20 }}>
              <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('advance_reason_label')}</label>
              <input
                type="text"
                value={advanceForm.motif}
                onChange={e => setAdvanceForm(f => ({ ...f, motif: e.target.value }))}
                placeholder={t('advance_reason_placeholder')}
                style={{ width: '100%', height: 42 }}
              />
            </div>
            <div className="flex gap-3">
              <button className="btn-outline flex-1" onClick={() => setShowAdvanceModal(null)}>{t('cancel')}</button>
              <button className="btn-gold flex-1" disabled={advanceForm.montant <= 0} onClick={handleGiveAdvance}>{t('give_advance_action')}</button>
            </div>
          </div>
        </div>
      )}

      {/* Advance receipt */}
      {advanceReceipt && (
        <AdvanceReceiptModal
          settings={settings}
          coiffeur={advanceReceipt.coiffeur}
          avance={advanceReceipt.avance}
          onClose={() => setAdvanceReceipt(null)}
        />
      )}
    </div>
  );

}
