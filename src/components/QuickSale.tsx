import { useState, useMemo } from 'react';
import { Zap, Coffee, Check, ArrowLeft, ArrowRight, User, ShoppingCart, Plus, X } from 'lucide-react';
import { Service, Coiffeur, RendezVous, Paiement, SalonSettings, Produit, ServiceCategorie } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { useI18n } from '../i18n';
import { formatMoney } from '../utils/currency';
import { commissionableTotal } from '../utils/commission';
import { ReceiptModal } from './Receipt';
import CashDrawer from './CashDrawer';
import { openCashDrawerHardware } from '../utils/cashDrawer';
import ServiceIcon from './ServiceIcons';

interface Props {
  services: Service[];
  serviceCategories: ServiceCategorie[];
  coiffeurs: Coiffeur[];
  settings: SalonSettings;
  addRendezVous: (r: RendezVous) => void;
  addPaiement: (p: Paiement) => void;
  produits?: Produit[];
  updateProduit?: (p: Produit) => void;
}

type Tab = 'quick' | 'cafeteria';
type Step = 'services' | 'barber';

// One independent "ticket" — its own selected services (with quantities),
// barber, and step. Several of these can be open at once so the barber
// can start a new customer's order without losing progress on another one
// already in flight (e.g. mid-haircut, waiting to be finalized).
interface SaleSession {
  id: string;
  tab: Tab;
  step: Step;
  // serviceId -> quantity. Clicking a service again adds another unit of
  // it (e.g. two "Protéine" treatments) instead of needing two separate
  // sales/receipts for the same customer.
  items: Record<string, number>;
  selectedCoiffeurId: string;
}

function createEmptySession(): SaleSession {
  return { id: uuidv4(), tab: 'quick', step: 'services', items: {}, selectedCoiffeurId: '' };
}

function sessionTotalPrice(items: Record<string, number>, services: Service[]): number {
  return Object.entries(items).reduce((sum, [id, qty]) => {
    const s = services.find(sv => sv.id === id);
    return s ? sum + s.prix * qty : sum;
  }, 0);
}

function sessionItemCount(items: Record<string, number>): number {
  return Object.values(items).reduce((sum, qty) => sum + qty, 0);
}

export default function QuickSale({ services, serviceCategories, coiffeurs, settings, addRendezVous, addPaiement, produits = [], updateProduit }: Props) {
  const { t } = useI18n();

  const [sessions, setSessions] = useState<SaleSession[]>([createEmptySession()]);
  const [activeSessionId, setActiveSessionId] = useState<string>(sessions[0].id);

  const [showCashDrawer, setShowCashDrawer] = useState(false);
  const [pendingReceipt, setPendingReceipt] = useState<{ rdv: RendezVous; paiement: Paiement } | null>(null);
  const [showReceipt, setShowReceipt] = useState<{ rdv: RendezVous; paiement: Paiement } | null>(null);

  const activeSession = sessions.find(s => s.id === activeSessionId) ?? sessions[0];

  const updateActiveSession = (patch: Partial<SaleSession>) => {
    setSessions(prev => prev.map(s => s.id === activeSession.id ? { ...s, ...patch } : s));
  };

  const openNewTab = () => {
    const session = createEmptySession();
    setSessions(prev => [...prev, session]);
    setActiveSessionId(session.id);
  };

  const closeTab = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const session = sessions.find(s => s.id === id);
    if (session && (Object.keys(session.items).length > 0 || session.selectedCoiffeurId)) {
      if (!confirm(t('quick_sale_close_tab_confirm'))) return;
    }
    setSessions(prev => {
      const remaining = prev.filter(s => s.id !== id);
      const next = remaining.length > 0 ? remaining : [createEmptySession()];
      if (id === activeSessionId) setActiveSessionId(next[0].id);
      return next;
    });
  };

  // Two independent lists: regular commission-eligible services (the "quick
  // sale" list) vs. cafeteria/products the barber takes no cut from. Same
  // click-to-select flow for both — only the source list differs. Items
  // picked from either tab stay in the same cart, so a haircut (quick tab)
  // and a coffee (cafeteria tab) can be combined into one sale.
  const quickServices = useMemo(() => services.filter(s => s.actif && s.partCommission !== false), [services]);
  const cafeteriaServices = useMemo(() => services.filter(s => s.actif && s.partCommission === false), [services]);
  const activeList = activeSession.tab === 'quick' ? quickServices : cafeteriaServices;

  const totalPrice = sessionTotalPrice(activeSession.items, services);
  const itemCount = sessionItemCount(activeSession.items);

  // Every click adds one more unit of that service — so pressing "Protéine"
  // twice charges (and later credits commission on) it twice, in the same
  // sale. Use the small "-" control on the card to remove a unit.
  const addServiceUnit = (id: string) => {
    const cur = activeSession.items;
    updateActiveSession({ items: { ...cur, [id]: (cur[id] ?? 0) + 1 } });
  };
  const removeServiceUnit = (id: string) => {
    const cur = activeSession.items;
    const nextQty = (cur[id] ?? 0) - 1;
    const next = { ...cur };
    if (nextQty <= 0) delete next[id];
    else next[id] = nextQty;
    updateActiveSession({ items: next });
  };

  // Switching between "Services" and "Cafétéria" no longer clears the
  // cart — items picked in one tab stay selected while browsing the other,
  // so they don't silently disappear when you go back and forth.
  const switchTab = (next: Tab) => {
    updateActiveSession({ tab: next });
  };

  // Same business logic as before: create a finished, paid walk-in
  // appointment, log the payment, log the barber's commission (services
  // with partCommission false are already excluded, and each unit of a
  // service picked more than once counts separately), and deduct stock —
  // then close this ticket and move to whichever session is left.
  const finalizeSale = () => {
    const session = activeSession;
    const itemEntries = Object.entries(session.items).filter(([, qty]) => qty > 0);
    if (itemEntries.length === 0 || !session.selectedCoiffeurId) return;

    // One entry per unit, so a service picked twice appears twice — this
    // is what makes commissionableTotal(), the receipt, and stock
    // deduction all naturally account for the quantity.
    const sessionServiceIds = itemEntries.flatMap(([id, qty]) => Array(qty).fill(id));
    const sessionServices = sessionServiceIds.map(id => services.find(s => s.id === id)).filter((s): s is Service => !!s);
    const sessionTotal = sessionTotalPrice(session.items, services);

    const now = new Date();
    const heureDebut = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const totalDuration = sessionServices.reduce((sum, s) => sum + s.duree, 0);
    let fh = now.getHours(), fm = now.getMinutes() + totalDuration;
    fh += Math.floor(fm / 60);
    fm = fm % 60;
    const heureFin = `${String(fh % 24).padStart(2, '0')}:${String(fm).padStart(2, '0')}`;
    const dateStr = now.toISOString().split('T')[0];

    const rdv: RendezVous = {
      id: uuidv4(),
      clientId: 'passager',
      coiffeurId: session.selectedCoiffeurId,
      serviceIds: sessionServiceIds,
      date: dateStr,
      heureDebut,
      heureFin,
      statut: 'termine',
      notes: '',
      prixTotal: sessionTotal,
      paye: true,
      methodePaiement: 'especes',
      dateCreation: dateStr,
    };
    addRendezVous(rdv);

    const paiement: Paiement = {
      id: uuidv4(),
      rendezVousId: rdv.id,
      montant: sessionTotal,
      methode: 'especes',
      date: dateStr,
      description: `${t('cat_service')} - ${t('walk_in_client')}`,
      type: 'entree',
      categorie: t('cat_service'),
    };
    addPaiement(paiement);

    const coiffeur = coiffeurs.find(c => c.id === session.selectedCoiffeurId);
    if (coiffeur && coiffeur.commission > 0) {
      const partCoiffeur = Math.round(commissionableTotal(rdv, services) * (coiffeur.commission / 100) * 100) / 100;
      if (partCoiffeur > 0) {
        addPaiement({
          id: uuidv4(),
          rendezVousId: rdv.id,
          montant: partCoiffeur,
          methode: 'especes',
          date: dateStr,
          description: `${t('cat_commission')} - ${coiffeur.prenom} ${coiffeur.nom}`,
          type: 'sortie',
          categorie: t('cat_commission'),
        });
      }
    }

    if (updateProduit && produits.length > 0) {
      const neededByProduit = new Map<string, number>();
      itemEntries.forEach(([svcId, qty]) => {
        const svc = services.find(s => s.id === svcId);
        if (svc?.consommeStock && svc.produitsConsommes) {
          svc.produitsConsommes.forEach(pc => {
            const current = neededByProduit.get(pc.produitId) ?? 0;
            neededByProduit.set(pc.produitId, current + pc.quantite * qty);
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

    // Close this ticket now that it's paid — the others (if any) stay
    // exactly as they were, untouched.
    setSessions(prev => {
      const remaining = prev.filter(s => s.id !== session.id);
      const next = remaining.length > 0 ? remaining : [createEmptySession()];
      setActiveSessionId(next[0].id);
      return next;
    });

    setPendingReceipt({ rdv, paiement });
    openCashDrawerHardware(settings);
    setShowCashDrawer(true);
  };

  const activeCoiffeurs = coiffeurs.filter(c => c.actif);

  return (
    <div className="animate-fade-in" style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '24px 28px', borderBottom: '1px solid var(--border-color)', flexShrink: 0 }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
          <div className="flex items-center gap-3">
            <Zap size={24} style={{ color: 'var(--accent)' }} />
            <div>
              <h1 className="page-title">{t('nav_quick_sale')}</h1>
              <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>
                {activeSession.step === 'services' ? t('quick_sale_pick_services') : t('quick_sale_pick_barber')}
              </p>
            </div>
          </div>
          {itemCount > 0 && (
            <div style={{ background: 'var(--accent-soft-bg)', border: '1px solid var(--accent-soft-border)', borderRadius: 12, padding: '10px 18px', display: 'flex', alignItems: 'center', gap: 10 }}>
              <ShoppingCart size={16} style={{ color: 'var(--accent)' }} />
              <span style={{ fontSize: 13, color: 'var(--text-nav)' }}>{itemCount} {t('quick_sale_items_count')}</span>
              <span style={{ fontSize: 18, fontWeight: 900, color: 'var(--accent)' }}>{formatMoney(totalPrice, settings.devise)}</span>
            </div>
          )}
        </div>

        {/* Customer tabs — each one is an independent, in-progress ticket */}
        <div className="flex items-center gap-2" style={{ marginBottom: 14, overflowX: 'auto', paddingBottom: 2 }}>
          {sessions.map((s, i) => {
            const isActive = s.id === activeSession.id;
            const sTotal = sessionTotalPrice(s.items, services);
            return (
              <button
                key={s.id}
                onClick={() => setActiveSessionId(s.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0,
                  padding: '8px 10px 8px 14px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer',
                  border: `2px solid ${isActive ? 'var(--accent)' : 'var(--border-color)'}`,
                  background: isActive ? 'var(--accent-soft-bg)' : 'var(--bg-card)',
                  color: isActive ? 'var(--accent)' : 'var(--text-muted)', transition: 'all 0.15s', whiteSpace: 'nowrap',
                }}
              >
                <User size={13} />
                {t('client_tab_prefix')} {i + 1}
                {sTotal > 0 && <span style={{ opacity: 0.8 }}>· {formatMoney(sTotal, settings.devise)}</span>}
                <span
                  onClick={(e) => closeTab(s.id, e)}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18, borderRadius: 6, marginInlineStart: 2 }}
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <X size={12} />
                </span>
              </button>
            );
          })}
          <button
            onClick={openNewTab}
            title={t('quick_sale_new_tab_btn')}
            style={{
              display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0, padding: '8px 12px', borderRadius: 10,
              fontSize: 13, fontWeight: 700, cursor: 'pointer', border: '2px dashed var(--border-color)',
              background: 'transparent', color: 'var(--text-muted)',
            }}
          >
            <Plus size={14} /> {t('quick_sale_new_tab_btn')}
          </button>
        </div>

        {activeSession.step === 'services' && (
          <div className="flex gap-2">
            <button onClick={() => switchTab('quick')} style={{
              padding: '8px 16px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
              border: `2px solid ${activeSession.tab === 'quick' ? 'var(--accent)' : 'var(--border-color)'}`,
              background: activeSession.tab === 'quick' ? 'var(--accent-soft-bg)' : 'transparent',
              color: activeSession.tab === 'quick' ? 'var(--accent)' : 'var(--text-muted)', transition: 'all 0.15s',
            }}>
              <Zap size={14} /> {t('quick_sale_tab_services')}
            </button>
            <button onClick={() => switchTab('cafeteria')} style={{
              padding: '8px 16px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6,
              border: `2px solid ${activeSession.tab === 'cafeteria' ? '#f97316' : 'var(--border-color)'}`,
              background: activeSession.tab === 'cafeteria' ? '#f9731615' : 'transparent',
              color: activeSession.tab === 'cafeteria' ? '#f97316' : 'var(--text-muted)', transition: 'all 0.15s',
            }}>
              <Coffee size={14} /> {t('quick_sale_tab_cafeteria')}
            </button>
          </div>
        )}
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 28px' }}>
        {activeSession.step === 'services' ? (
          activeList.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 300, color: 'var(--text-muted)' }}>
              {activeSession.tab === 'quick' ? <Zap size={40} style={{ marginBottom: 12, opacity: 0.3 }} /> : <Coffee size={40} style={{ marginBottom: 12, opacity: 0.3 }} />}
              <div>{t('no_service_in_category')}</div>
            </div>
          ) : (
            <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 14 }}>
              {activeList.map(service => {
                const cat = serviceCategories.find(c => c.id === service.categorie);
                const qty = activeSession.items[service.id] ?? 0;
                const selected = qty > 0;
                return (
                  <div
                    key={service.id}
                    onClick={() => addServiceUnit(service.id)}
                    style={{
                      background: selected ? `${service.couleur}15` : 'var(--bg-card)',
                      border: `2px solid ${selected ? service.couleur : 'var(--border-color)'}`,
                      borderRadius: 16, padding: 18, cursor: 'pointer', transition: 'all 0.15s', position: 'relative',
                    }}
                  >
                    {selected && (
                      <div style={{ position: 'absolute', top: 10, insetInlineEnd: 10, display: 'flex', alignItems: 'center', gap: 4 }}>
                        <button
                          onClick={(e) => { e.stopPropagation(); removeServiceUnit(service.id); }}
                          style={{
                            width: 22, height: 22, borderRadius: '50%', border: 'none', cursor: 'pointer',
                            background: 'var(--bg-input)', color: service.couleur, display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 14, fontWeight: 900, lineHeight: 1,
                          }}
                        >
                          −
                        </button>
                        <div style={{
                          minWidth: 22, height: 22, padding: '0 5px', borderRadius: 11,
                          background: service.couleur, color: '#fff', fontSize: 12, fontWeight: 900,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}>
                          {qty}
                        </div>
                      </div>
                    )}
                    <div style={{
                      width: 42, height: 42, borderRadius: 12, marginBottom: 12,
                      background: `${service.couleur}20`, border: `1px solid ${service.couleur}40`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <ServiceIcon name={cat?.emoji || 'scissors'} size={19} color={service.couleur} />
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>{service.nom}</div>
                    <div style={{ fontSize: 17, fontWeight: 900, color: service.couleur }}>
                      {formatMoney(selected ? service.prix * qty : service.prix, settings.devise)}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : (
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 14 }}>
            {activeCoiffeurs.map((c, ci) => {
              const colors = ['#d4a843', '#06b6d4', '#f43f5e', '#f97316', '#8b5cf6', '#10b981', '#a78bfa', '#fb923c', '#3b82f6', '#22c55e'];
              const color = colors[ci % colors.length];
              const selected = activeSession.selectedCoiffeurId === c.id;
              return (
                <div
                  key={c.id}
                  onClick={() => updateActiveSession({ selectedCoiffeurId: c.id })}
                  style={{
                    background: selected ? `${color}15` : 'var(--bg-card)',
                    border: `2px solid ${selected ? color : 'var(--border-color)'}`,
                    borderRadius: 16, padding: 18, cursor: 'pointer', transition: 'all 0.15s',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 10, position: 'relative',
                  }}
                >
                  {selected && (
                    <div style={{
                      position: 'absolute', top: 10, insetInlineEnd: 10, width: 22, height: 22, borderRadius: '50%',
                      background: color, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <Check size={13} color="#fff" strokeWidth={3} />
                    </div>
                  )}
                  <div style={{
                    width: 52, height: 52, borderRadius: 16,
                    background: `${color}20`, border: `2px solid ${color}50`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 17, fontWeight: 900, color,
                  }}>
                    {c.prenom[0]}{c.nom[0]}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{c.prenom} {c.nom}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.commission}% {t('field_commission').toLowerCase()}</div>
                </div>
              );
            })}
            {activeCoiffeurs.length === 0 && (
              <div style={{ gridColumn: '1/-1', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 200, color: 'var(--text-muted)' }}>
                <User size={40} style={{ marginBottom: 12, opacity: 0.3 }} />
                <div>{t('select_barber')}</div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer actions */}
      <div style={{ padding: '16px 28px', borderTop: '1px solid var(--border-color)', flexShrink: 0, display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
        {activeSession.step === 'barber' && (
          <button className="btn-outline" onClick={() => updateActiveSession({ step: 'services' })} style={{ display: 'flex', alignItems: 'center', gap: 6, height: 40, padding: '0 18px' }}>
            <ArrowLeft size={15} /> {t('cancel')}
          </button>
        )}
        {activeSession.step === 'services' ? (
          <button
            className="btn-gold"
            disabled={itemCount === 0}
            onClick={() => updateActiveSession({ step: 'barber' })}
            style={{ display: 'flex', alignItems: 'center', gap: 6, height: 40, padding: '0 22px', opacity: itemCount === 0 ? 0.5 : 1, cursor: itemCount === 0 ? 'not-allowed' : 'pointer' }}
          >
            {t('quick_sale_next_btn')} <ArrowRight size={15} />
          </button>
        ) : (
          <button
            className="btn-gold"
            disabled={!activeSession.selectedCoiffeurId}
            onClick={finalizeSale}
            style={{ display: 'flex', alignItems: 'center', gap: 6, height: 40, padding: '0 22px', opacity: !activeSession.selectedCoiffeurId ? 0.5 : 1, cursor: !activeSession.selectedCoiffeurId ? 'not-allowed' : 'pointer' }}
          >
            {t('collect_btn')} <Check size={15} />
          </button>
        )}
      </div>

      {/* Cash drawer animation, then receipt — same UX as Appointments' quick sale */}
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

      {showReceipt && (() => {
        const { rdv, paiement } = showReceipt;
        const coiffeur = coiffeurs.find(c => c.id === rdv.coiffeurId);
        const rdvServices = rdv.serviceIds.map(id => services.find(s => s.id === id)).filter((s): s is Service => !!s);
        return (
          <ReceiptModal
            settings={settings}
            paiement={paiement}
            rdv={rdv}
            client={null}
            coiffeur={coiffeur}
            rdvServices={rdvServices}
            onClose={() => setShowReceipt(null)}
          />
        );
      })()}
    </div>
  );
}
