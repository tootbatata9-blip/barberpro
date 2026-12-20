import { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, User, Scissors } from 'lucide-react';
import { Avance, Client, Coiffeur, Paiement, RendezVous, SalonSettings, Service } from '../types';
import { useI18n } from '../i18n';
import { formatMoney } from '../utils/currency';
import { commissionableTotal, commissionAmount } from '../utils/commission';
import fr from '../i18n/fr';

const tInvoice = (key: keyof typeof fr) => fr[key] ?? key;

type ReceiptMode = 'client' | 'barber';

interface ReceiptModalProps {
  settings: SalonSettings;
  paiement: Paiement;
  rdv?: RendezVous | null;
  client?: Client | null;
  coiffeur?: Coiffeur | null;
  rdvServices?: Service[];
  onClose: () => void;
}

export function ReceiptModal({ settings, paiement, rdv, client, coiffeur, rdvServices = [], onClose }: ReceiptModalProps) {
  const { t } = useI18n();
  const canToggle = !!coiffeur && coiffeur.commission > 0;
  const [mode, setMode] = useState<ReceiptMode>('client');

  const partCoiffeur = coiffeur
    ? (rdv
        ? commissionAmount(rdv, rdvServices, coiffeur, settings.commissionMode)
        : Math.round(paiement.montant * (coiffeur.commission / 100) * 100) / 100)
    : 0;
  const commissionBase = rdv ? commissionableTotal(rdv, rdvServices) : paiement.montant;
  const effectivePercent = coiffeur
    ? (settings.commissionMode === 'service' && commissionBase > 0 ? Math.round(partCoiffeur / commissionBase * 1000) / 10 : coiffeur.commission)
    : 0;

  const dateLabel = new Date(paiement.date + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const refLabel = `#${paiement.id.slice(0, 8).toUpperCase()}`;

  const body = (
    <ReceiptPaper
      mode={mode}
      settings={settings}
      dateLabel={dateLabel}
      refLabel={refLabel}
      clientName={client ? `${client.prenom} ${client.nom}` : tInvoice('walk_in_client')}
      coiffeurName={coiffeur ? `${coiffeur.prenom} ${coiffeur.nom}` : ''}
      services={rdvServices}
      totalAmount={paiement.montant}
      commissionPercent={effectivePercent}
      partCoiffeur={partCoiffeur}
      t={tInvoice}
    />
  );

  return (
    <div className="modal-overlay no-print" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
      <div className="modal-content dark-card" style={{ borderRadius: 20, padding: 28, width: 400 }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
          <h3 style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}>🧾 {t('receipt_title')}</h3>
          <button onClick={onClose} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-nav)' }}>
            <X size={16} />
          </button>
        </div>

        {canToggle && (
          <div className="flex gap-2" style={{ marginBottom: 16 }}>
            <button
              onClick={() => setMode('client')}
              style={{
                flex: 1, padding: '10px 0', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                border: `2px solid ${mode === 'client' ? 'var(--accent)' : 'var(--border-color)'}`,
                background: mode === 'client' ? 'var(--accent-soft-bg)' : 'transparent',
                color: mode === 'client' ? 'var(--accent)' : 'var(--text-muted)',
                cursor: 'pointer', fontWeight: 700, fontSize: 13,
              }}
            >
              <User size={14} /> {t('receipt_toggle_client')}
            </button>
            <button
              onClick={() => setMode('barber')}
              style={{
                flex: 1, padding: '10px 0', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                border: `2px solid ${mode === 'barber' ? 'var(--accent)' : 'var(--border-color)'}`,
                background: mode === 'barber' ? 'var(--accent-soft-bg)' : 'transparent',
                color: mode === 'barber' ? 'var(--accent)' : 'var(--text-muted)',
                cursor: 'pointer', fontWeight: 700, fontSize: 13,
              }}
            >
              <Scissors size={14} /> {t('receipt_toggle_barber')}
            </button>
          </div>
        )}

        {body}

        <button className="btn-gold" onClick={() => window.print()} style={{ width: '100%', marginTop: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Printer size={15} /> {mode === 'barber' ? t('print_barber_receipt') : t('print_receipt')}
        </button>
      </div>

      {createPortal(<div className="print-area">{body}</div>, document.body)}
    </div>
  );
}

interface BarberPeriodReceiptModalProps {
  settings: SalonSettings;
  coiffeur: Coiffeur;
  periodLabel: string;
  titleKey: 'receipt_barber_day_title' | 'receipt_barber_week_title' | 'receipt_barber_month_title' | 'receipt_withdrawal_title';
  rdvs: RendezVous[];
  clients: Client[];
  services: Service[];
  isWithdrawal?: boolean;
  advancesDeducted?: number;
  onClose: () => void;
}

// Summary receipt for one barber over a period (day / week / month), or a
// withdrawal proof when the barber cashes out their accumulated commission.
// Lists every paid appointment in scope plus the total commission owed.
export function BarberPeriodReceiptModal({ settings, coiffeur, periodLabel, titleKey, rdvs, clients, services, isWithdrawal, advancesDeducted = 0, onClose }: BarberPeriodReceiptModalProps) {
  const { t } = useI18n();

  const rows = rdvs.map(r => {
    const client = r.clientId !== 'passager' ? clients.find(c => c.id === r.clientId) : null;
    const serviceCounts = new Map<string, number>();
    r.serviceIds.forEach(id => serviceCounts.set(id, (serviceCounts.get(id) ?? 0) + 1));
    const names = Array.from(serviceCounts.entries())
      .map(([id, qty]) => {
        const s = services.find(sv => sv.id === id);
        if (!s) return null;
        return qty > 1 ? `${s.nom} x${qty}` : s.nom;
      })
      .filter(Boolean)
      .join(', ');
    const part = commissionAmount(r, services, coiffeur, settings.commissionMode);
    return {
      id: r.id,
      date: r.date,
      time: r.heureDebut,
      clientName: client ? `${client.prenom} ${client.nom}` : tInvoice('walk_in_client'),
      services: names,
      total: r.prixTotal,
      part,
    };
  }).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  const totalRevenue = rows.reduce((s, r) => s + r.total, 0);
  const grossPart = rows.reduce((s, r) => s + r.part, 0);
  const netPart = Math.round((grossPart - advancesDeducted) * 100) / 100;
  const titleText = t(titleKey);
  const titleTextInvoice = tInvoice(titleKey);

  const body = (
    <div className="receipt-paper">
      <div style={{ textAlign: 'center', marginBottom: 12 }}>
        {settings.logo && (
          <img src={settings.logo} alt="logo" style={{ width: 44, height: 44, borderRadius: 10, objectFit: 'cover', margin: '0 auto 6px', display: 'block' }} />
        )}
        <div style={{ fontSize: 18, fontWeight: 900 }}>{settings.logo ? '' : '✂ '}{settings.nom}</div>
        <div style={{ fontSize: 12 }}>{settings.adresse}</div>
        <div style={{ fontSize: 12 }}>Tél: {settings.telephone}</div>
        <div style={{
          display: 'inline-block', marginTop: 8, padding: '3px 12px', borderRadius: 20,
          border: '1px solid #000', fontSize: 11, fontWeight: 700, letterSpacing: 0.5,
        }}>
          {isWithdrawal ? '💸' : '✂'} {titleTextInvoice}
        </div>
        <div style={{ borderBottom: '1px dashed #000', margin: '10px 0' }} />
      </div>
      <div style={{ fontSize: 12 }}>
        <div><strong>{tInvoice('field_barber')}:</strong> {coiffeur.prenom} {coiffeur.nom}</div>
        <div><strong>{tInvoice('receipt_date')}:</strong> {periodLabel}</div>
        <div><strong>{tInvoice('receipt_commission_rate')}:</strong> {coiffeur.commission}%</div>
        <div style={{ borderBottom: '1px dashed #000', margin: '8px 0' }} />

        {rows.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '10px 0', color: '#555' }}>{tInvoice('no_data')}</div>
        ) : (
          rows.map(r => (
            <div key={r.id} style={{ marginBottom: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                <span>{r.date} {r.time} — {r.clientName}</span>
                <span>{formatMoney(r.total, settings.devise)}</span>
              </div>
              <div style={{ fontSize: 11, color: '#444' }}>{r.services}</div>
              <div style={{ fontSize: 11, display: 'flex', justifyContent: 'space-between' }}>
                <span>{tInvoice('receipt_barber_share')}</span>
                <span>{formatMoney(r.part, settings.devise)}</span>
              </div>
            </div>
          ))
        )}

        <div style={{ borderBottom: '1px dashed #000', margin: '8px 0' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>{tInvoice('receipt_service_total')}:</span>
          <span>{formatMoney(totalRevenue, settings.devise)}</span>
        </div>
        <div style={{ borderBottom: '1px dashed #000', margin: '8px 0' }} />
        {isWithdrawal && advancesDeducted > 0 ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{tInvoice('earned_commission_label')}:</span>
              <span>{formatMoney(grossPart, settings.devise)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#b91c1c' }}>
              <span>{tInvoice('advances_deducted_label')}:</span>
              <span>- {formatMoney(advancesDeducted, settings.devise)}</span>
            </div>
            <div style={{ borderBottom: '1px dashed #000', margin: '8px 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 17, fontWeight: 900 }}>
              <span>{tInvoice('receipt_withdrawn_amount')}:</span>
              <span>{formatMoney(netPart, settings.devise)}</span>
            </div>
          </>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 17, fontWeight: 900 }}>
            <span>{isWithdrawal ? tInvoice('receipt_withdrawn_amount') : tInvoice('receipt_barber_share_total')}:</span>
            <span>{formatMoney(netPart, settings.devise)}</span>
          </div>
        )}
        <div style={{ borderBottom: '1px dashed #000', margin: '8px 0' }} />
        <div style={{ textAlign: 'center', fontSize: 11, color: '#444', marginTop: 8 }}>
          {isWithdrawal ? tInvoice('receipt_withdrawal_thanks') : tInvoice('receipt_barber_thanks')}
        </div>
      </div>
    </div>
  );

  return (
    <div className="modal-overlay no-print" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20 }}>
      <div className="modal-content dark-card" style={{ borderRadius: 20, padding: 28, width: 420, maxHeight: '90vh', overflowY: 'auto' }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
          <h3 style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}>{isWithdrawal ? '💸' : '✂'} {titleText}</h3>
          <button onClick={onClose} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-nav)' }}>
            <X size={16} />
          </button>
        </div>
        {body}
        <button className="btn-gold" onClick={() => window.print()} style={{ width: '100%', marginTop: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Printer size={15} /> {t('print_barber_receipt')}
        </button>
      </div>
      {createPortal(<div className="print-area">{body}</div>, document.body)}
    </div>
  );
}

interface ReceiptPaperProps {
  mode: ReceiptMode;
  settings: SalonSettings;
  dateLabel: string;
  refLabel: string;
  clientName: string;
  coiffeurName: string;
  services: Service[];
  totalAmount: number;
  commissionPercent: number;
  partCoiffeur: number;
  t: (k: any) => string;
}

function ReceiptPaper({ mode, settings, dateLabel, refLabel, clientName, coiffeurName, services, totalAmount, commissionPercent, partCoiffeur, t }: ReceiptPaperProps) {
  const isBarber = mode === 'barber';
  return (
    <div className="receipt-paper">
      <div style={{ textAlign: 'center', marginBottom: 12 }}>
        {settings.logo && (
          <img src={settings.logo} alt="logo" style={{ width: 44, height: 44, borderRadius: 10, objectFit: 'cover', margin: '0 auto 6px', display: 'block' }} />
        )}
        <div style={{ fontSize: 18, fontWeight: 900 }}>{settings.logo ? '' : '✂ '}{settings.nom}</div>
        <div style={{ fontSize: 12 }}>{settings.adresse}</div>
        <div style={{ fontSize: 12 }}>Tél: {settings.telephone}</div>
        {settings.siret && <div style={{ fontSize: 11, color: '#444' }}>SIRET: {settings.siret}</div>}
        <div style={{
          display: 'inline-block', marginTop: 8, padding: '3px 12px', borderRadius: 20,
          border: '1px solid #000', fontSize: 11, fontWeight: 700, letterSpacing: 0.5,
        }}>
          {isBarber ? `✂ ${t('receipt_barber_copy')}` : `🧾 ${t('receipt_client_copy')}`}
        </div>
        <div style={{ borderBottom: '1px dashed #000', margin: '10px 0' }} />
      </div>
      <div style={{ fontSize: 12 }}>
        <div><strong>{t('receipt_date')}:</strong> {dateLabel}</div>
        <div><strong>{t('receipt_ref')}:</strong> {refLabel}</div>
        {!isBarber && <div><strong>{t('field_client')}:</strong> {clientName}</div>}
        {coiffeurName && <div><strong>{t('field_barber')}:</strong> {coiffeurName}</div>}
        <div style={{ borderBottom: '1px dashed #000', margin: '8px 0' }} />

        {services.length > 0 && (() => {
          // Group repeated entries (e.g. two "Protéine" units) into one
          // line with a x2 quantity instead of printing the same service
          // twice — cosmetic only, the totals below are already correct
          // either way.
          const grouped: { service: Service; qty: number }[] = [];
          services.forEach(s => {
            const existing = grouped.find(g => g.service.id === s.id);
            if (existing) existing.qty += 1;
            else grouped.push({ service: s, qty: 1 });
          });
          return (
            <>
              {grouped.map(({ service: s, qty }) => (
                <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                  <span>{s.nom}{qty > 1 ? ` x${qty}` : ''}</span>
                  <span>{formatMoney(s.prix * qty, settings.devise)}</span>
                </div>
              ))}
              <div style={{ borderBottom: '1px dashed #000', margin: '8px 0' }} />
            </>
          );
        })()}

        {!isBarber && (
          <>
            <div><strong>{t('receipt_method')}:</strong> 💵 {t('pay_cash')}</div>
            <div style={{ borderBottom: '1px dashed #000', margin: '8px 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 16, fontWeight: 900 }}>
              <span>{t('receipt_total')}:</span>
              <span>{formatMoney(totalAmount, settings.devise)}</span>
            </div>
          </>
        )}

        {isBarber && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{t('receipt_service_total')}:</span>
              <span>{formatMoney(totalAmount, settings.devise)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>{t('receipt_commission_rate')}:</span>
              <span>{commissionPercent}%</span>
            </div>
            <div style={{ borderBottom: '1px dashed #000', margin: '8px 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 16, fontWeight: 900 }}>
              <span>{t('receipt_barber_share')}:</span>
              <span>{formatMoney(partCoiffeur, settings.devise)}</span>
            </div>
          </>
        )}

        <div style={{ borderBottom: '1px dashed #000', margin: '8px 0' }} />
        <div style={{ textAlign: 'center', fontSize: 11, color: '#444', marginTop: 8 }}>
          {isBarber ? t('receipt_barber_thanks') : t('receipt_thanks')}<br />{settings.email}
        </div>
      </div>
    </div>
  );
}

interface AdvanceReceiptModalProps {
  settings: SalonSettings;
  coiffeur: Coiffeur;
  avance: Avance;
  onClose: () => void;
}

// Proof-of-advance slip: printed the moment a barber is given money against
// their future/earned commission, so both sides have a paper trail.
export function AdvanceReceiptModal({ settings, coiffeur, avance, onClose }: AdvanceReceiptModalProps) {
  const { t } = useI18n();
  const dateLabel = new Date(avance.date + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

  const body = (
    <div className="receipt-paper">
      <div style={{ textAlign: 'center', marginBottom: 12 }}>
        {settings.logo && (
          <img src={settings.logo} alt="logo" style={{ width: 44, height: 44, borderRadius: 10, objectFit: 'cover', margin: '0 auto 6px', display: 'block' }} />
        )}
        <div style={{ fontSize: 18, fontWeight: 900 }}>{settings.logo ? '' : '✂ '}{settings.nom}</div>
        <div style={{ fontSize: 12 }}>{settings.adresse}</div>
        <div style={{ fontSize: 12 }}>Tél: {settings.telephone}</div>
        <div style={{
          display: 'inline-block', marginTop: 8, padding: '3px 12px', borderRadius: 20,
          border: '1px solid #000', fontSize: 11, fontWeight: 700, letterSpacing: 0.5,
        }}>
          💵 {tInvoice('advance_receipt_title')}
        </div>
        <div style={{ borderBottom: '1px dashed #000', margin: '10px 0' }} />
      </div>
      <div style={{ fontSize: 12 }}>
        <div><strong>{tInvoice('field_barber')}:</strong> {coiffeur.prenom} {coiffeur.nom}</div>
        <div><strong>{tInvoice('receipt_date')}:</strong> {dateLabel}</div>
        <div><strong>{tInvoice('receipt_ref')}:</strong> #{avance.id.slice(0, 8).toUpperCase()}</div>
        {avance.motif && <div><strong>{tInvoice('advance_reason_label')}:</strong> {avance.motif}</div>}
        {avance.periode && (
          <div><strong>{tInvoice('advance_period_label')}:</strong> {avance.periode === 'jour' ? tInvoice('period_today') : avance.periode === 'semaine' ? tInvoice('period_week') : tInvoice('period_month')}</div>
        )}
        <div style={{ borderBottom: '1px dashed #000', margin: '8px 0' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 17, fontWeight: 900 }}>
          <span>{tInvoice('advance_amount_label')}:</span>
          <span>{formatMoney(avance.montant, settings.devise)}</span>
        </div>
        <div style={{ borderBottom: '1px dashed #000', margin: '8px 0' }} />
        <div style={{ textAlign: 'center', fontSize: 11, color: '#444', marginTop: 8 }}>
          {tInvoice('advance_receipt_thanks')}
        </div>
      </div>
    </div>
  );

  return (
    <div className="modal-overlay no-print" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20 }}>
      <div className="modal-content dark-card" style={{ borderRadius: 20, padding: 28, width: 400 }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
          <h3 style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}>💵 {t('advance_receipt_title')}</h3>
          <button onClick={onClose} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-nav)' }}>
            <X size={16} />
          </button>
        </div>
        {body}
        <button className="btn-gold" onClick={() => window.print()} style={{ width: '100%', marginTop: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Printer size={15} /> {t('print_receipt')}
        </button>
      </div>
      {createPortal(<div className="print-area">{body}</div>, document.body)}
    </div>
  );
}
