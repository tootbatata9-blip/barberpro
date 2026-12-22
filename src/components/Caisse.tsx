import { useState, useMemo, useEffect, useCallback } from 'react';
import { CreditCard, Plus, TrendingUp, TrendingDown, DollarSign, Printer, X, Search } from 'lucide-react';
import { Paiement, Client, Coiffeur, RendezVous, Service, SalonSettings } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { useI18n } from '../i18n';
import { formatMoney } from '../utils/currency';
import { ReceiptModal } from './Receipt';
import CashDrawer from './CashDrawer';
import { openCashDrawerHardware } from '../utils/cashDrawer';

interface Props {
  paiements: Paiement[];
  clients?: Client[];
  rendezVous?: RendezVous[];
  coiffeurs?: Coiffeur[];
  services?: Service[];
  settings: SalonSettings;
  addPaiement: (p: Paiement) => void;
  deletePaiement: (id: string) => void;
}

const METHODES = ['especes'] as const;
const PAGE_SIZE = 50;

export default function Caisse({ paiements, clients = [], rendezVous = [], coiffeurs = [], services = [], settings, addPaiement, deletePaiement }: Props) {
  const { t, lang } = useI18n();
  const locale = lang === 'ar' ? 'ar' : 'fr-FR';
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }), [locale]);
  const formatDate = (value: string) => {
    const date = new Date(value + 'T00:00:00');
    return Number.isNaN(date.getTime()) ? value : dateFormat.format(date);
  };

  const METHODE_LABELS: Record<string, string> = {
    especes: `💵 ${t('pay_cash')}`,
  };
  const CATEGORIES_ENTREE = [t('cat_service'), t('cat_product'), t('cat_other')];
  const CATEGORIES_SORTIE = [t('cat_rent'), t('cat_supplies'), t('cat_salary'), t('cat_commission'), t('cat_advance'), t('cat_charges'), t('cat_equipment'), t('cat_other')];

  const [showModal, setShowModal] = useState(false);
  const [filterDate, setFilterDate] = useState('');
  const [filterType, setFilterType] = useState<'tous' | 'entree' | 'sortie'>('tous');
  const [filterMethode, setFilterMethode] = useState('tous');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [showReceipt, setShowReceipt] = useState<Paiement | null>(null);
  const [showCashDrawer, setShowCashDrawer] = useState(false);
  const todayStr = () => new Date().toISOString().split('T')[0];
  const [cashDate, setCashDate] = useState(todayStr());
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [wAmount, setWAmount] = useState('');
  const [wNote, setWNote] = useState('');
  const [wError, setWError] = useState('');

  const cash = useMemo(() => {
    const cashPays = paiements.filter(p => p.methode === 'especes');
    const net = (list: Paiement[]) => list.reduce((s, p) => s + (p.type === 'entree' ? p.montant : -p.montant), 0);
    const day = cashPays.filter(p => p.date === cashDate);
    const inn = day.filter(p => p.type === 'entree').reduce((s, p) => s + p.montant, 0);
    const out = day.filter(p => p.type === 'sortie').reduce((s, p) => s + p.montant, 0);
    const taken = day.filter(p => p.type === 'retrait').reduce((s, p) => s + p.montant, 0);
    const opening = net(cashPays.filter(p => p.date < cashDate));
    const withdrawals = day.filter(p => p.type === 'retrait');
    return { opening, inn, out, taken, withdrawals, closing: opening + inn - out - taken };
  }, [paiements, cashDate]);

  const handleWithdraw = () => {
    const amount = Math.round(Number(wAmount) * 100) / 100;
    if (!(amount > 0)) return;
    if (amount > cash.closing) { setWError(t('cash_withdraw_too_much')); return; }
    addPaiement({
      id: uuidv4(), montant: amount, methode: 'especes', date: cashDate,
      description: wNote.trim() || t('cash_withdraw_cat'), type: 'retrait', categorie: t('cash_withdraw_cat'),
    });
    setShowWithdraw(false); setWAmount(''); setWNote(''); setWError('');
  };
  const [form, setForm] = useState<Partial<Paiement>>({
    montant: 0, methode: 'especes', type: 'entree', categorie: CATEGORIES_ENTREE[0],
    description: '', date: new Date().toISOString().split('T')[0],
  });

  const today = new Date().toISOString().split('T')[0];

  const filtered = useMemo(() => {
    return paiements
      .filter(p => {
        if (filterType !== 'tous' && p.type !== filterType) return false;
        if (filterDate && p.date !== filterDate) return false;
        if (filterMethode !== 'tous' && p.methode !== filterMethode) return false;
        if (search && !(p.description ?? '').toLowerCase().includes(search.toLowerCase())) return false;
        return true;
      })
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.id.localeCompare(a.id));
  }, [paiements, filterType, filterDate, filterMethode, search]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);

  useEffect(() => { setPage(0); }, [filterDate, filterType, filterMethode, search]);

  const closeDrawer = useCallback(() => setShowCashDrawer(false), []);

  const stats = useMemo(() => {
    const entrees = paiements.filter(p => p.type === 'entree');
    const sorties = paiements.filter(p => p.type === 'sortie');
    const todayEntrees = entrees.filter(p => p.date === today);
    const todaySorties = sorties.filter(p => p.date === today);
    return {
      totalEntrees: entrees.reduce((s, p) => s + p.montant, 0),
      totalSorties: sorties.reduce((s, p) => s + p.montant, 0),
      todayEntrees: todayEntrees.reduce((s, p) => s + p.montant, 0),
      todaySorties: todaySorties.reduce((s, p) => s + p.montant, 0),
      parMethode: METHODES.map(m => ({
        methode: m,
        total: entrees.filter(p => p.methode === m).reduce((s, p) => s + p.montant, 0),
      })),
    };
  }, [paiements, today]);

  const solde = stats.totalEntrees - stats.totalSorties;

  const handleSave = () => {
    if (!form.montant || form.montant <= 0 || !form.description) return;
    const isEntree = form.type === 'entree';
    addPaiement({ ...form, id: uuidv4() } as Paiement);
    setShowModal(false);
    setForm({ montant: 0, methode: 'especes', type: 'entree', categorie: CATEGORIES_ENTREE[0], description: '', date: new Date().toISOString().split('T')[0] });
    if (isEntree) { openCashDrawerHardware(settings); setShowCashDrawer(true); }
  };

  return (
    <div className="animate-fade-in" style={{ height: '100%', overflowY: 'auto' }}>
      <div style={{ padding: '24px 28px', borderBottom: '1px solid var(--border-color)' }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
          <div>
            <h1 className="page-title">{t('caisse_title')}</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>{t('caisse_subtitle')}</p>
          </div>
          <button className="btn-gold" onClick={() => setShowModal(true)} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Plus size={16} /> {t('new_transaction')}
          </button>
        </div>

        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 14, padding: '16px 20px', marginBottom: 16 }}>
          <div className="flex items-center justify-between" style={{ marginBottom: 12, gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <DollarSign size={18} style={{ color: 'var(--accent)' }} />
              <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>{t('cash_panel_title')}</span>
              <input type="date" className="input-field" value={cashDate} onChange={e => e.target.value && setCashDate(e.target.value)} style={{ height: 34, width: 160 }} />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn-outline" disabled={cash.closing <= 0}
                onClick={() => { setShowWithdraw(true); setWAmount(String(Math.round(cash.closing * 100) / 100)); setWError(''); }}>{t('cash_withdraw_all')}</button>
              <button className="btn-gold" onClick={() => { setShowWithdraw(v => !v); setWError(''); }}>{t('cash_withdraw')}</button>
            </div>
          </div>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(5, 1fr)', gap: 12 }}>
            {[
              [t('cash_opening'), cash.opening, 'var(--text-primary)'],
              [t('cash_in_day'), cash.inn, '#22c55e'],
              [t('cash_out_day'), cash.out, '#ef4444'],
              [t('cash_taken_day'), cash.taken, '#f59e0b'],
              [t('cash_closing'), cash.closing, 'var(--accent)'],
            ].map(([label, val, color]) => (
              <div key={label as string} style={{ background: 'var(--bg-input)', borderRadius: 10, padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{label}</div>
                <div style={{ fontSize: 20, fontWeight: 900, color: color as string, marginTop: 2 }}>{formatMoney(val as number, settings.devise)}</div>
              </div>
            ))}
          </div>
          {cash.withdrawals.length > 0 && (
            <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#f59e0b' }}>{t('cash_taken_day')}:</span>
              {cash.withdrawals.map(w => (
                <span key={w.id} style={{ fontSize: 12, fontWeight: 700, padding: '4px 10px', borderRadius: 8, background: '#f59e0b20', color: '#f59e0b', border: '1px solid #f59e0b40' }}>
                  {formatMoney(w.montant, settings.devise)}{w.description && w.description !== t('cash_withdraw_cat') ? ` · ${w.description}` : ''}
                </span>
              ))}
            </div>
          )}
          {showWithdraw && (
            <div style={{ marginTop: 14, display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700 }}>{t('cash_withdraw_amount')}</label>
                <input className="input-field" type="number" min={0} value={wAmount} onChange={e => { setWAmount(e.target.value); setWError(''); }} style={{ display: 'block', marginTop: 4, width: 160 }} />
              </div>
              <div style={{ flex: 1, minWidth: 180 }}>
                <label style={{ fontSize: 12, fontWeight: 700 }}>{t('cash_withdraw_note')}</label>
                <input className="input-field" value={wNote} onChange={e => setWNote(e.target.value)} style={{ display: 'block', marginTop: 4, width: '100%' }} />
              </div>
              <button className="btn-gold" onClick={handleWithdraw}>{t('cash_withdraw_confirm')}</button>
              {wError && <span style={{ color: '#ef4444', fontSize: 12, width: '100%' }}>{wError}</span>}
            </div>
          )}
        </div>

        <div className="grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 16 }}>
          <div style={{ background: 'var(--bg-card)', border: '1px solid #22c55e40', borderRadius: 14, padding: '16px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <TrendingUp size={16} style={{ color: '#22c55e' }} />
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('kpi_entries_total')}</span>
            </div>
            <div style={{ fontSize: 24, fontWeight: 900, color: '#22c55e' }}>{formatMoney(stats.totalEntrees, settings.devise)}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{t('today_prefix')}: +{formatMoney(stats.todayEntrees, settings.devise)}</div>
          </div>
          <div style={{ background: 'var(--bg-card)', border: '1px solid #ef444440', borderRadius: 14, padding: '16px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <TrendingDown size={16} style={{ color: '#ef4444' }} />
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('kpi_exits_total')}</span>
            </div>
            <div style={{ fontSize: 24, fontWeight: 900, color: '#ef4444' }}>{formatMoney(stats.totalSorties, settings.devise)}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{t('today_prefix')}: -{formatMoney(stats.todaySorties, settings.devise)}</div>
          </div>
          <div style={{ background: 'var(--bg-card)', border: `1px solid ${solde >= 0 ? 'var(--accent-soft-border)' : '#ef444440'}`, borderRadius: 14, padding: '16px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <DollarSign size={16} style={{ color: 'var(--accent)' }} />
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('kpi_net_balance')}</span>
            </div>
            <div style={{ fontSize: 24, fontWeight: 900, color: solde >= 0 ? 'var(--accent)' : '#ef4444' }}>
              {solde >= 0 ? '+' : ''}{formatMoney(solde, settings.devise)}
            </div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{t('kpi_net_balance_sub')}</div>
          </div>
          <div style={{ background: 'var(--bg-card)', border: '1px solid #3b82f640', borderRadius: 14, padding: '16px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <CreditCard size={16} style={{ color: '#3b82f6' }} />
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('kpi_transactions')}</span>
            </div>
            <div style={{ fontSize: 24, fontWeight: 900, color: '#3b82f6' }}>{paiements.length}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{t('kpi_transactions_sub')}</div>
          </div>
        </div>

        <div className="flex gap-3" style={{ marginBottom: 16 }}>
          {stats.parMethode.map(m => (
            <div key={m.methode} style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 10, padding: '8px 14px', fontSize: 12 }}>
              <span style={{ color: 'var(--text-muted)' }}>{METHODE_LABELS[m.methode]}</span>
              <span style={{ color: 'var(--accent)', fontWeight: 700, marginInlineStart: 8 }}>{formatMoney(m.total, settings.devise)}</span>
            </div>
          ))}
        </div>

        <div className="flex gap-3">
          <div style={{ position: 'relative' }}>
            <Search size={13} style={{ position: 'absolute', insetInlineStart: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--placeholder-color)' }} />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder={t('search')} style={{ paddingInlineStart: 30, height: 36, width: 180, fontSize: 13 }} />
          </div>
          <input type="date" value={filterDate} onChange={e => setFilterDate(e.target.value)} style={{ height: 36, fontSize: 13, width: 150 }} />
          <div className="flex gap-1">
            {(['tous', 'entree', 'sortie'] as const).map(ft => (
              <button key={ft} onClick={() => setFilterType(ft)} style={{ padding: '0 14px', height: 36, borderRadius: 8, border: `2px solid ${filterType === ft ? (ft === 'entree' ? '#22c55e' : ft === 'sortie' ? '#ef4444' : 'var(--accent)') : 'var(--border-color)'}`, background: filterType === ft ? (ft === 'entree' ? '#22c55e15' : ft === 'sortie' ? '#ef444415' : 'var(--accent-soft-bg)') : 'transparent', color: filterType === ft ? (ft === 'entree' ? '#22c55e' : ft === 'sortie' ? '#ef4444' : 'var(--accent)') : 'var(--text-muted)', fontSize: 12, fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s' }}>
                {ft === 'tous' ? t('all') : ft === 'entree' ? `↑ ${t('entry_type')}` : `↓ ${t('exit_type')}`}
              </button>
            ))}
          </div>

          {filterDate && <button onClick={() => setFilterDate('')} className="btn-outline" style={{ height: 36, padding: '0 12px', fontSize: 12 }}>{t('cancel')}</button>}
        </div>
      </div>

      <div style={{ padding: '16px 28px' }}>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 16, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                {[t('field_date_caisse'), t('field_description_caisse'), t('field_category_caisse'), t('payment_method'), t('transaction_type'), t('field_amount'), t('col_actions')].map(h => (
                  <th key={h} style={{ padding: '14px 16px', textAlign: 'start', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>{h.toUpperCase()}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map(p => (
                <tr key={p.id} className="table-row-hover" style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-nav)' }}>
                    {formatDate(p.date)}
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>{p.description}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ fontSize: 11, padding: '3px 8px', borderRadius: 6, background: 'var(--bg-input)', color: 'var(--text-nav)', border: '1px solid var(--border-color)' }}>{p.categorie}</span>
                  </td>
                  <td style={{ padding: '12px 16px', fontSize: 12, color: 'var(--text-nav)' }}>{METHODE_LABELS[p.methode]}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 6, background: p.type === 'entree' ? '#22c55e20' : '#ef444420', color: p.type === 'entree' ? '#22c55e' : '#ef4444', border: `1px solid ${p.type === 'entree' ? '#22c55e40' : '#ef444440'}` }}>
                      {p.type === 'entree' ? `↑ ${t('entry_type')}` : p.type === 'retrait' ? `↓ ${t('cash_withdraw_cat')}` : `↓ ${t('exit_type')}`}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ fontSize: 16, fontWeight: 800, color: p.type === 'entree' ? '#22c55e' : '#ef4444' }}>
                      {p.type === 'entree' ? '+' : '-'}{formatMoney(p.montant, settings.devise)}
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <div className="flex gap-2">
                      <button onClick={() => setShowReceipt(p)} title={t('receipt_title')} style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid #3b82f640', background: '#3b82f615', color: '#3b82f6', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Printer size={12} />
                      </button>
                      <button onClick={() => deletePaiement(p.id)} title={t('delete')} style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid #ef444440', background: '#ef444415', color: '#ef4444', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <X size={12} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
              <CreditCard size={40} style={{ margin: '0 auto 12px', opacity: 0.3 }} />
              <div>{t('no_transaction_found')}</div>
            </div>
          )}
        </div>
        {pageCount > 1 && (
          <div className="flex items-center gap-3" style={{ justifyContent: 'center', marginTop: 16 }}>
            <button className="btn-outline" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>{lang === 'ar' ? '→' : '←'}</button>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)' }}>{currentPage + 1} / {pageCount}</span>
            <button className="btn-outline" disabled={currentPage === pageCount - 1} onClick={() => setPage(currentPage + 1)}>{lang === 'ar' ? '←' : '→'}</button>
          </div>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div className="modal-content dark-card" style={{ borderRadius: 20, padding: 28, width: 480 }}>
            <div className="flex items-center justify-between" style={{ marginBottom: 24 }}>
              <h3 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-primary)' }}>💰 {t('modal_new_transaction')}</h3>
              <button onClick={() => setShowModal(false)} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-nav)' }}>
                <X size={16} />
              </button>
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 8 }}>{t('transaction_type')}</label>
              <div className="flex gap-3">
                <button onClick={() => setForm(f => ({ ...f, type: 'entree', categorie: CATEGORIES_ENTREE[0] }))} style={{ flex: 1, padding: '12px 0', borderRadius: 10, border: `2px solid ${form.type === 'entree' ? '#22c55e' : 'var(--border-color)'}`, background: form.type === 'entree' ? '#22c55e15' : 'transparent', color: form.type === 'entree' ? '#22c55e' : 'var(--text-muted)', cursor: 'pointer', fontWeight: 700, fontSize: 14, transition: 'all 0.15s' }}>
                  ↑ {t('entry_type')}
                </button>
                <button onClick={() => setForm(f => ({ ...f, type: 'sortie', categorie: CATEGORIES_SORTIE[0] }))} style={{ flex: 1, padding: '12px 0', borderRadius: 10, border: `2px solid ${form.type === 'sortie' ? '#ef4444' : 'var(--border-color)'}`, background: form.type === 'sortie' ? '#ef444415' : 'transparent', color: form.type === 'sortie' ? '#ef4444' : 'var(--text-muted)', cursor: 'pointer', fontWeight: 700, fontSize: 14, transition: 'all 0.15s' }}>
                  ↓ {t('exit_type')}
                </button>
              </div>
            </div>

            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('field_amount')} ({settings.devise}) *</label>
                <input type="number" value={form.montant || ''} onChange={e => setForm(f => ({ ...f, montant: Number(e.target.value) }))} placeholder="0.00" min="0" step="0.01" style={{ width: '100%', height: 40 }} />
              </div>
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('field_date_caisse')} *</label>
                <input type="date" value={form.date || today} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} style={{ width: '100%', height: 40 }} />
              </div>
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('payment_method')}</label>
                <div style={{ height: 40, background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 10, display: 'flex', alignItems: 'center', paddingInline: 12, fontSize: 13, color: 'var(--accent)', fontWeight: 600 }}>
                  💵 {t('pay_cash')}
                </div>
              </div>
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('field_category_caisse')}</label>
                <select value={form.categorie} onChange={e => setForm(f => ({ ...f, categorie: e.target.value }))} style={{ width: '100%', height: 40 }}>
                  {(form.type === 'entree' ? CATEGORIES_ENTREE : CATEGORIES_SORTIE).map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>

            <div style={{ marginBottom: 20 }}>
              <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('field_description_caisse')} *</label>
              <input type="text" value={form.description || ''} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder={t('description_caisse_placeholder')} style={{ width: '100%', height: 40 }} />
            </div>

            <div className="flex gap-3">
              <button className="btn-outline flex-1" onClick={() => setShowModal(false)}>{t('cancel')}</button>
              <button className="btn-gold flex-1" onClick={handleSave}>{t('save')}</button>
            </div>
          </div>
        </div>
      )}

      {showReceipt && (() => {
        const rdv = showReceipt.rendezVousId ? rendezVous.find(r => r.id === showReceipt.rendezVousId) : null;
        const client = showReceipt.clientId
          ? clients.find(c => c.id === showReceipt.clientId)
          : (rdv && rdv.clientId !== 'passager' ? clients.find(c => c.id === rdv.clientId) : null);
        const coiffeur = rdv ? coiffeurs.find(c => c.id === rdv.coiffeurId) : undefined;
        const rdvServices = rdv ? services.filter(s => rdv.serviceIds.includes(s.id)) : [];
        return (
          <ReceiptModal
            settings={settings}
            paiement={showReceipt}
            rdv={rdv}
            client={client}
            coiffeur={coiffeur}
            rdvServices={rdvServices}
            onClose={() => setShowReceipt(null)}
          />
        );
      })()}

      <CashDrawer show={showCashDrawer} onDone={closeDrawer} />
    </div>
  );
}
