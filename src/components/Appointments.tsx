import { useState, useMemo } from 'react';
import {
  CalendarDays, Plus, Search, ChevronLeft, ChevronRight, Clock, User, Scissors, Check, X, Play, Edit, Trash2, CreditCard, Phone,
} from 'lucide-react';
import { Client, Service, Coiffeur, RendezVous, StatutRDV, Paiement, SalonSettings, Produit } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { useI18n } from '../i18n';
import { formatMoney } from '../utils/currency';
import { ReceiptModal } from './Receipt';
import CashDrawer from './CashDrawer';
import { commissionAmount } from '../utils/commission';
import { openCashDrawerHardware } from '../utils/cashDrawer';

interface Props {
  clients: Client[];
  services: Service[];
  coiffeurs: Coiffeur[];
  rendezVous: RendezVous[];
  settings: SalonSettings;
  addRendezVous: (r: RendezVous) => void;
  updateRendezVous: (r: RendezVous) => void;
  deleteRendezVous: (id: string) => void;
  addPaiement: (p: Paiement) => void;
  updateClient: (c: Client) => void;
  produits?: Produit[];
  updateProduit?: (p: Produit) => void;
}

const statutColors: Record<string, string> = {
  attente: '#f97316', confirme: '#3b82f6', en_cours: '#d4a843',
  termine: '#22c55e', annule: '#ef4444', absent: '#8b5cf6',
};

const MONTHS_FR = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre'];
const DAYS_FR = ['Dim','Lun','Mar','Mer','Jeu','Ven','Sam'];
const MONTHS_AR = ['جانفي','فيفري','مارس','أفريل','ماي','جوان','جويلية','أوت','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const DAYS_AR = ['أح','إث','ثل','أر','خم','جم','سب'];

export default function Appointments({ clients, services, coiffeurs, rendezVous, settings, addRendezVous, updateRendezVous, deleteRendezVous, addPaiement, updateClient, produits = [], updateProduit }: Props) {
  const { t, lang } = useI18n();
  const locale = lang === 'ar' ? 'ar' : 'fr-FR';
  const MONTHS = lang === 'ar' ? MONTHS_AR : MONTHS_FR;
  const DAYS = lang === 'ar' ? DAYS_AR : DAYS_FR;

  const statutLabels: Record<string, string> = {
    attente: t('status_attente'), confirme: t('status_confirme'), en_cours: t('status_en_cours'),
    termine: t('status_termine'), annule: t('status_annule'), absent: t('status_absent'),
  };

  const today = new Date();
  const [selectedDate, setSelectedDate] = useState(today.toISOString().split('T')[0]);
  const [viewMonth, setViewMonth] = useState({ year: today.getFullYear(), month: today.getMonth() });
  const [showModal, setShowModal] = useState(false);
  const [editRdv, setEditRdv] = useState<RendezVous | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatut, setFilterStatut] = useState('tous');
  const [showPayModal, setShowPayModal] = useState<RendezVous | null>(null);
  const [payMethod] = useState<'especes'>('especes');
  const [showReceipt, setShowReceipt] = useState<{ rdv: RendezVous; paiement: Paiement } | null>(null);
  const [showCashDrawer, setShowCashDrawer] = useState(false);
  const [pendingReceipt, setPendingReceipt] = useState<{ rdv: RendezVous; paiement: Paiement } | null>(null);

  // Calendar
  const calDays = useMemo(() => {
    const { year, month } = viewMonth;
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const days = [];
    for (let i = 0; i < firstDay; i++) days.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const rdvCount = rendezVous.filter(r => r.date === dateStr).length;
      days.push({ day: d, dateStr, rdvCount });
    }
    return days;
  }, [viewMonth, rendezVous]);

  const filteredRdv = useMemo(() => {
    return rendezVous
      .filter(r => r.date === selectedDate)
      .filter(r => {
        if (filterStatut !== 'tous' && r.statut !== filterStatut) return false;
        if (searchTerm) {
          const client = clients.find(c => c.id === r.clientId);
          const search = searchTerm.toLowerCase();
          return client && (client.nom.toLowerCase().includes(search) || client.prenom.toLowerCase().includes(search));
        }
        return true;
      })
      .sort((a, b) => a.heureDebut.localeCompare(b.heureDebut));
  }, [rendezVous, selectedDate, filterStatut, searchTerm, clients]);

  const handleStatusChange = (rdv: RendezVous, newStatut: StatutRDV) => {
    updateRendezVous({ ...rdv, statut: newStatut });
  };

  const handlePay = () => {
    if (!showPayModal) return;
    const rdv = showPayModal;
    const rdvPaye = { ...rdv, paye: true, methodePaiement: payMethod, statut: 'termine' as StatutRDV };
    updateRendezVous(rdvPaye);
    const client = rdv.clientId !== 'passager' ? clients.find(c => c.id === rdv.clientId) : null;
    const paiement: Paiement = {
      id: uuidv4(),
      rendezVousId: rdv.id,
      clientId: rdv.clientId !== 'passager' ? rdv.clientId : undefined,
      montant: rdv.prixTotal,
      methode: payMethod,
      date: new Date().toISOString().split('T')[0],
      description: `${t('cat_service')} - ${client ? client.prenom + ' ' + client.nom : t('walk_in_client')}`,
      type: 'entree',
      categorie: t('cat_service'),
    };
    addPaiement(paiement);
    const coiffeur = coiffeurs.find((c: Coiffeur) => c.id === rdv.coiffeurId);
    if (coiffeur && (coiffeur.commission > 0 || settings.commissionMode === 'service')) {
      const partCoiffeur = commissionAmount(rdv, services, coiffeur, settings.commissionMode);
      if (partCoiffeur > 0) {
        addPaiement({
          id: uuidv4(),
          rendezVousId: rdv.id,
          montant: partCoiffeur,
          methode: payMethod,
          date: new Date().toISOString().split('T')[0],
          description: `${t('cat_commission')} - ${coiffeur.prenom} ${coiffeur.nom}`,
          type: 'sortie',
          categorie: t('cat_commission'),
        });
      }
    }
    if (client) {
      updateClient({
        ...client,
        totalVisites: client.totalVisites + 1,
        totalDepense: client.totalDepense + rdv.prixTotal,
        fidelitePoints: client.fidelitePoints + rdv.prixTotal,
      });
    }
    // Deduct inventory for any service in this appointment that consumes stock
    // (e.g. a protein treatment uses product, a plain haircut usually doesn't).
    // If several services in the same appointment consume the same product,
    // it's only actually used once, so we deduct the highest quantity
    // requested for that product instead of stacking every service's amount.
    if (updateProduit && produits.length > 0) {
      const rdvServices = services.filter(s => rdv.serviceIds.includes(s.id));
      const neededByProduit = new Map<string, number>();
      rdvServices.forEach(svc => {
        if (svc.consommeStock && svc.produitsConsommes) {
          svc.produitsConsommes.forEach(pc => {
            const current = neededByProduit.get(pc.produitId) ?? 0;
            neededByProduit.set(pc.produitId, Math.max(current, pc.quantite));
          });
        }
      });
      neededByProduit.forEach((quantite, produitId) => {
        const produit = produits.find(p => p.id === produitId);
        if (produit) {
          updateProduit({ ...produit, quantiteStock: Math.max(0, produit.quantiteStock - quantite) });
        }
      });
    }
    setShowPayModal(null);
    setPendingReceipt({ rdv: rdvPaye, paiement });
    openCashDrawerHardware(settings);
    setShowCashDrawer(true);
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', height: '100%', overflow: 'hidden' }}>
      {/* Calendar Panel */}
      <div style={{ width: 300, minWidth: 300, borderInlineEnd: '1px solid var(--border-color)', padding: '24px 16px', overflowY: 'auto', background: 'var(--bg-card)' }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>
            {MONTHS[viewMonth.month]} {viewMonth.year}
          </span>
          <div className="flex gap-1">
            <button onClick={() => setViewMonth(m => {
              const d = new Date(m.year, m.month - 1);
              return { year: d.getFullYear(), month: d.getMonth() };
            })} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 8, padding: '4px 8px', color: 'var(--text-nav)', cursor: 'pointer' }}>
              <ChevronLeft size={14} />
            </button>
            <button onClick={() => setViewMonth(m => {
              const d = new Date(m.year, m.month + 1);
              return { year: d.getFullYear(), month: d.getMonth() };
            })} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 8, padding: '4px 8px', color: 'var(--text-nav)', cursor: 'pointer' }}>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        {/* Day headers */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2, marginBottom: 4 }}>
          {DAYS.map(d => (
            <div key={d} style={{ textAlign: 'center', fontSize: 10, color: 'var(--text-muted)', fontWeight: 700, padding: '4px 0' }}>{d}</div>
          ))}
        </div>

        {/* Calendar Days */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 2 }}>
          {calDays.map((day, i) => {
            if (!day) return <div key={i} style={{ aspectRatio: '1', minWidth: 0 }} />;
            const isToday = day.dateStr === today.toISOString().split('T')[0];
            const isSelected = day.dateStr === selectedDate;
            return (
              <div
                key={i}
                className={`calendar-day ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}`}
                onClick={() => setSelectedDate(day.dateStr)}
              >
                <span style={{ fontSize: 12, fontWeight: isToday || isSelected ? 700 : 400 }}>{day.day}</span>
                {day.rdvCount > 0 && (
                  <div style={{
                    width: 16, height: 16, borderRadius: '50%', marginTop: 2,
                    background: isSelected ? 'rgba(255,255,255,0.3)' : 'var(--accent)',
                    fontSize: 9, fontWeight: 700, color: isSelected ? '#fff' : 'var(--accent-contrast)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    {day.rdvCount}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Selected date summary */}
        <div style={{ marginTop: 16, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 12, padding: 14 }}>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
            {new Date(selectedDate + 'T00:00:00').toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}
          </div>
          {['attente', 'confirme', 'en_cours', 'termine', 'annule'].map(s => {
            const count = rendezVous.filter(r => r.date === selectedDate && r.statut === s).length;
            if (count === 0) return null;
            return (
              <div key={s} className="flex items-center justify-between" style={{ marginBottom: 4 }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{statutLabels[s]}</span>
                <span style={{ fontSize: 11, fontWeight: 700, color: statutColors[s] }}>{count}</span>
              </div>
            );
          })}
          {rendezVous.filter(r => r.date === selectedDate).length === 0 && (
            <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center' }}>{t('no_rdv_for_day')}</div>
          )}
        </div>
      </div>

      {/* Main Panel */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Toolbar */}
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0 }}>
          <CalendarDays size={20} style={{ color: 'var(--accent)' }} />
          <span style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>
            {new Date(selectedDate + 'T00:00:00').toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </span>
          <div style={{ flex: 1 }} />
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', insetInlineStart: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--placeholder-color)' }} />
            <input value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder={t('search_client')} style={{ paddingInlineStart: 32, width: 200, height: 36, fontSize: 13 }} />
          </div>
          <select value={filterStatut} onChange={e => setFilterStatut(e.target.value)} style={{ height: 36, fontSize: 13, width: 140 }}>
            <option value="tous">{t('all_statuses')}</option>
            {Object.entries(statutLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button className="btn-gold" onClick={() => { setEditRdv(null); setShowModal(true); }} style={{ display: 'flex', alignItems: 'center', gap: 6, height: 36, padding: '0 16px' }}>
            <Plus size={15} /> {t('new_appointment')}
          </button>
        </div>

        {/* RDV List */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px' }}>
          {filteredRdv.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 300, color: 'var(--text-muted)' }}>
              <CalendarDays size={48} style={{ marginBottom: 12, opacity: 0.4 }} />
              <div style={{ fontSize: 15, fontWeight: 600 }}>{t('no_appointment')}</div>
              <div style={{ fontSize: 13, marginTop: 4 }}>{t('click_new_rdv')}</div>
            </div>
          ) : (
            filteredRdv.map(rdv => {
              const client = clients.find(c => c.id === rdv.clientId);
              const coiffeur = coiffeurs.find(c => c.id === rdv.coiffeurId);
              const rdvServices = services.filter(s => rdv.serviceIds.includes(s.id));
              return (
                <div key={rdv.id} className="dark-card" style={{ borderRadius: 14, padding: '16px 20px', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 16 }}>
                  {/* Time */}
                  <div style={{ textAlign: 'center', width: 56, flexShrink: 0 }}>
                    <div style={{ fontSize: 17, fontWeight: 800, color: 'var(--accent)' }}>{rdv.heureDebut}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{rdv.heureFin}</div>
                  </div>
                  {/* Divider */}
                  <div style={{ width: 3, height: 50, borderRadius: 2, background: statutColors[rdv.statut] || '#333', flexShrink: 0 }} />
                  {/* Client info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="flex items-center gap-2" style={{ marginBottom: 4 }}>
                      <User size={13} style={{ color: 'var(--text-nav)' }} />
                      <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>
                        {rdv.clientId === 'passager' ? `👤 ${t('walk_in_client')}` : client ? `${client.prenom} ${client.nom}` : t('unknown_client_label')}
                      </span>
                      <span className="status-badge" style={{ background: `${statutColors[rdv.statut]}22`, color: statutColors[rdv.statut], border: `1px solid ${statutColors[rdv.statut]}44`, fontSize: 10 }}>
                        {statutLabels[rdv.statut]}
                      </span>
                      {rdv.paye && (
                        <span className="status-badge" style={{ background: '#22c55e22', color: '#22c55e', border: '1px solid #22c55e44', fontSize: 10 }}>✓ {t('paid_badge')}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-4">
                      <span style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Scissors size={11} /> {coiffeur ? `${coiffeur.prenom} ${coiffeur.nom}` : ''}
                      </span>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={11} /> {rdvServices.map(s => s.nom).join(', ')}
                      </span>
                      {client?.telephone && (
                        <span style={{ fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <Phone size={11} /> {client.telephone}
                        </span>
                      )}
                    </div>
                    {rdv.notes && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4, fontStyle: 'italic' }}>💬 {rdv.notes}</div>}
                  </div>
                  {/* Price */}
                  <div style={{ textAlign: 'end', flexShrink: 0 }}>
                    <div style={{ fontSize: 20, fontWeight: 900, color: 'var(--accent)' }}>{formatMoney(rdv.prixTotal, settings.devise)}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{rdvServices.length} {rdvServices.length > 1 ? t('service_count_many') : t('service_count_one')}</div>
                  </div>
                  {/* Actions */}
                  <div className="flex gap-1" style={{ flexShrink: 0 }}>
                    {rdv.statut === 'attente' && (
                      <ActionBtn title={t('confirm_action')} color="#3b82f6" onClick={() => handleStatusChange(rdv, 'confirme')}><Check size={13} /></ActionBtn>
                    )}
                    {(rdv.statut === 'confirme' || rdv.statut === 'attente') && (
                      <ActionBtn title={t('start_action')} color="var(--accent)" onClick={() => handleStatusChange(rdv, 'en_cours')}><Play size={13} /></ActionBtn>
                    )}
                    {rdv.statut === 'en_cours' && !rdv.paye && (
                      <ActionBtn title={t('pay_action')} color="#22c55e" onClick={() => setShowPayModal(rdv)}><CreditCard size={13} /></ActionBtn>
                    )}
                    {rdv.statut !== 'termine' && rdv.statut !== 'annule' && (
                      <ActionBtn title={t('cancel_action')} color="#ef4444" onClick={() => handleStatusChange(rdv, 'annule')}><X size={13} /></ActionBtn>
                    )}
                    <ActionBtn title={t('edit_action')} color="var(--text-nav)" onClick={() => { setEditRdv(rdv); setShowModal(true); }}><Edit size={13} /></ActionBtn>
                    <ActionBtn title={t('delete_action')} color="#ef4444" onClick={() => deleteRendezVous(rdv.id)}><Trash2 size={13} /></ActionBtn>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Modal Add/Edit RDV */}
      {showModal && (
        <RdvModal
          rdv={editRdv}
          clients={clients}
          services={services}
          coiffeurs={coiffeurs}
          settings={settings}
          selectedDate={selectedDate}
          statutLabels={statutLabels}
          t={t}
          onClose={() => setShowModal(false)}
          onSave={(rdv: RendezVous) => {
            if (editRdv) updateRendezVous(rdv);
            else addRendezVous(rdv);
            setShowModal(false);
          }}
        />
      )}

      {/* Payment Modal */}
      {showPayModal && (
        <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div className="modal-content dark-card" style={{ borderRadius: 20, padding: 28, width: 380 }}>
            <h3 style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 20 }}>💳 {t('checkout_title')}</h3>
            <div style={{ background: 'var(--bg-input)', borderRadius: 12, padding: 16, marginBottom: 20 }}>
              <div style={{ fontSize: 13, color: 'var(--text-nav)', marginBottom: 4 }}>{t('amount_to_collect')}</div>
              <div style={{ fontSize: 32, fontWeight: 900, color: 'var(--accent)' }}>{formatMoney(showPayModal.prixTotal, settings.devise)}</div>
            </div>
            <div style={{ marginBottom: 20 }}>
              <div style={{ background: 'var(--bg-input)', borderRadius: 10, padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 20 }}>💵</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent)' }}>{t('pay_cash')}</span>
              </div>
            </div>
            <div className="flex gap-3">
              <button className="btn-outline flex-1" onClick={() => setShowPayModal(null)}>{t('cancel')}</button>
              <button className="btn-gold flex-1" onClick={handlePay}>{t('collect_btn')}</button>
            </div>
          </div>
        </div>
      )}

      {/* Cash drawer animation plays right after collecting payment, then reveals the receipt */}
      <CashDrawer
        show={showCashDrawer}
        onDone={() => {
          setShowCashDrawer(false);
          if (pendingReceipt) {
            setShowReceipt(pendingReceipt);
            setPendingReceipt(null);
          }
        }}
      />

      {/* Receipt Modal - shown right after payment confirmation, no need to go to Caisse to print */}
      {showReceipt && (() => {
        const { rdv, paiement } = showReceipt;
        const client = rdv.clientId !== 'passager' ? clients.find(c => c.id === rdv.clientId) : null;
        const coiffeur = coiffeurs.find(c => c.id === rdv.coiffeurId);
        const rdvServices = services.filter(s => rdv.serviceIds.includes(s.id));
        return (
          <ReceiptModal
            settings={settings}
            paiement={paiement}
            rdv={rdv}
            client={client}
            coiffeur={coiffeur}
            rdvServices={rdvServices}
            onClose={() => setShowReceipt(null)}
          />
        );
      })()}
    </div>
  );
}

function ActionBtn({ children, color, onClick, title }: any) {
  return (
    <button onClick={onClick} title={title} style={{
      width: 30, height: 30, borderRadius: 8, border: `1px solid ${color}40`,
      background: `${color}15`, color, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s',
    }}>
      {children}
    </button>
  );
}

function RdvModal({ rdv, clients, services, coiffeurs, settings, selectedDate, statutLabels, t, onClose, onSave }: any) {
  const [form, setForm] = useState<Partial<RendezVous>>(rdv || (() => {
    const now = new Date();
    const heureDebut = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    let fh = now.getHours(), fm = now.getMinutes() + 30;
    fh += Math.floor(fm / 60);
    fm = fm % 60;
    const heureFin = `${String(fh % 24).padStart(2, '0')}:${String(fm).padStart(2, '0')}`;
    return {
      clientId: '',
      coiffeurId: '',
      serviceIds: [],
      date: selectedDate,
      heureDebut,
      heureFin,
      statut: 'attente',
      notes: '',
      prixTotal: 0,
      paye: false,
      dateCreation: new Date().toISOString().split('T')[0],
    };
  })());
  const [error, setError] = useState('');

  const selectedServices = services.filter((s: Service) => (form.serviceIds || []).includes(s.id));
  const totalPrice = selectedServices.reduce((sum: number, s: Service) => sum + s.prix, 0);
  const totalDuration = selectedServices.reduce((sum: number, s: Service) => sum + s.duree, 0);

  const toggleService = (sid: string) => {
    const current = form.serviceIds || [];
    if (current.includes(sid)) {
      setForm((f: Partial<RendezVous>) => ({ ...f, serviceIds: current.filter((id: string) => id !== sid) }));
    } else {
      setForm((f: Partial<RendezVous>) => ({ ...f, serviceIds: [...current, sid] }));
    }
  };

  const handleSave = () => {
    // Every required field is validated explicitly and shown to the user,
    // instead of silently doing nothing when something is missing.
    if (!form.clientId) { setError(t('error_select_client')); return; }
    if (!form.coiffeurId) { setError(t('error_select_barber')); return; }
    if ((form.serviceIds || []).length === 0) { setError(t('error_select_service')); return; }
    setError('');
    // Calculate heureFin from heureDebut + totalDuration
    let [h, m] = (form.heureDebut || '09:00').split(':').map(Number);
    m += totalDuration;
    h += Math.floor(m / 60);
    m = m % 60;
    const heureFin = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    onSave({ ...form, id: rdv?.id || uuidv4(), prixTotal: totalPrice, heureFin });
  };

  return (
    <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20 }}>
      <div className="modal-content dark-card" style={{ borderRadius: 20, padding: 28, width: 580, maxHeight: '90vh', overflowY: 'auto' }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 24 }}>
          <h3 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-primary)' }}>
            {rdv ? `✏️ ${t('modal_edit_rdv')}` : `📅 ${t('modal_new_rdv')}`}
          </h3>
          <button onClick={onClose} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-nav)' }}>
            <X size={16} />
          </button>
        </div>

        {error && (
          <div style={{ marginBottom: 16, padding: '10px 14px', borderRadius: 10, background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444', fontSize: 13, fontWeight: 600 }}>
            ⚠ {error}
          </div>
        )}

        <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('field_client')} *</label>
            <select value={form.clientId} onChange={e => setForm((f: Partial<RendezVous>) => ({ ...f, clientId: e.target.value }))} style={{ width: '100%', height: 40 }}>
              <option value="">{t('select_client')}</option>
              <option value="passager">👤 {t('walk_in_client')}</option>
              {clients.map((c: Client) => <option key={c.id} value={c.id}>{c.prenom} {c.nom}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('field_barber')} *</label>
            <select value={form.coiffeurId} onChange={e => setForm((f: Partial<RendezVous>) => ({ ...f, coiffeurId: e.target.value }))} style={{ width: '100%', height: 40 }}>
              <option value="">{t('select_barber')}</option>
              {coiffeurs.filter((c: Coiffeur) => c.actif).map((c: Coiffeur) => <option key={c.id} value={c.id}>{c.prenom} {c.nom}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('field_date')} *</label>
            <input type="date" value={form.date} onChange={e => setForm((f: Partial<RendezVous>) => ({ ...f, date: e.target.value }))} style={{ width: '100%', height: 40 }} />
          </div>
          <div>
            <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('field_start_time')} *</label>
            <input type="time" value={form.heureDebut} onChange={e => setForm((f: Partial<RendezVous>) => ({ ...f, heureDebut: e.target.value }))} style={{ width: '100%', height: 40 }} />
          </div>
        </div>

        <div style={{ marginTop: 16 }}>
          <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 8 }}>{t('field_services')} *</label>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
            {services.filter((s: Service) => s.actif).map((s: Service) => {
              const selected = (form.serviceIds || []).includes(s.id);
              return (
                <div key={s.id} onClick={() => toggleService(s.id)} style={{
                  padding: '10px 14px', borderRadius: 10, cursor: 'pointer', transition: 'all 0.15s',
                  border: `2px solid ${selected ? s.couleur : 'var(--border-color)'}`,
                  background: selected ? `${s.couleur}15` : 'var(--bg-input)',
                }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: selected ? s.couleur : 'var(--text-secondary)' }}>{s.nom}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.duree}{t('minutes_short')} • {formatMoney(s.prix, settings.devise)}</div>
                </div>
              );
            })}
          </div>
        </div>

        {totalPrice > 0 && (
          <div style={{ marginTop: 16, background: 'var(--accent-soft-bg)', border: '1px solid var(--accent-soft-border)', borderRadius: 10, padding: '12px 16px', display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 13, color: 'var(--text-nav)' }}>{t('total_label')}: {totalDuration} {t('minutes_short')}</span>
            <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent)' }}>{formatMoney(totalPrice, settings.devise)}</span>
          </div>
        )}

        <div style={{ marginTop: 16 }}>
          <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('field_notes')}</label>
          <textarea value={form.notes} onChange={e => setForm((f: Partial<RendezVous>) => ({ ...f, notes: e.target.value }))} placeholder={t('notes_placeholder')} style={{ width: '100%', height: 70, resize: 'vertical' }} />
        </div>

        {rdv && (
          <div style={{ marginTop: 16 }}>
            <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('field_status')}</label>
            <select value={form.statut} onChange={e => setForm((f: Partial<RendezVous>) => ({ ...f, statut: e.target.value as StatutRDV }))} style={{ width: '100%', height: 40 }}>
              {Object.entries(statutLabels).map(([k, v]) => <option key={k} value={k}>{v as string}</option>)}
            </select>
          </div>
        )}

        <div className="flex gap-3" style={{ marginTop: 24 }}>
          <button className="btn-outline flex-1" onClick={onClose}>{t('cancel')}</button>
          <button className="btn-gold flex-1" onClick={handleSave}>
            {rdv ? t('save') : t('create_rdv_btn')}
          </button>
        </div>
      </div>
    </div>
  );
}
