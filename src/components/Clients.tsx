import { useState, useMemo } from 'react';
import { Users, Plus, Search, Edit, Trash2, X, Phone, Calendar, Eye } from 'lucide-react';
import { Client, RendezVous, SalonSettings } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { useI18n } from '../i18n';
import { formatMoney } from '../utils/currency';

interface Props {
  clients: Client[];
  rendezVous: RendezVous[];
  settings: SalonSettings;
  addClient: (c: Client) => void;
  updateClient: (c: Client) => void;
  deleteClient: (id: string) => void;
}

const defaultForm = (): Partial<Client> => ({
  nom: '', prenom: '', telephone: '', notes: '',
  dateInscription: new Date().toISOString().split('T')[0],
  totalVisites: 0, totalDepense: 0, fidelitePoints: 0,
});

export default function Clients({ clients, rendezVous, settings, addClient, updateClient, deleteClient }: Props) {
  const { t, lang } = useI18n();
  const locale = lang === 'ar' ? 'ar' : 'fr-FR';
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editClient, setEditClient] = useState<Client | null>(null);
  const [viewClient, setViewClient] = useState<Client | null>(null);
  const [sortBy, setSortBy] = useState<'nom' | 'depense' | 'visites' | 'date'>('nom');
  const [form, setForm] = useState<Partial<Client>>(defaultForm());

  const filtered = useMemo(() => {
    return clients
      .filter(c => {
        if (!search) return true;
        const s = search.toLowerCase();
        return c.nom.toLowerCase().includes(s) || c.prenom.toLowerCase().includes(s) ||
          c.telephone.includes(s);
      })
      .sort((a, b) => {
        if (sortBy === 'nom') return a.nom.localeCompare(b.nom);
        if (sortBy === 'depense') return b.totalDepense - a.totalDepense;
        if (sortBy === 'visites') return b.totalVisites - a.totalVisites;
        return b.dateInscription.localeCompare(a.dateInscription);
      });
  }, [clients, search, sortBy]);

  const openAdd = () => { setForm(defaultForm()); setEditClient(null); setShowModal(true); };
  const openEdit = (c: Client) => { setForm({ ...c }); setEditClient(c); setShowModal(true); };

  const handleSave = () => {
    if (!form.nom || !form.prenom || !form.telephone) return;
    if (editClient) {
      updateClient({ ...editClient, ...form } as Client);
    } else {
      addClient({ ...form, id: uuidv4() } as Client);
    }
    setShowModal(false);
  };

  const clientRdvHistory = (clientId: string) => rendezVous.filter(r => r.clientId === clientId).sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="animate-fade-in" style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '24px 28px', borderBottom: '1px solid var(--border-color)', flexShrink: 0 }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
          <div>
            <h1 className="page-title">{t('clients_title')}</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>{clients.length} {t('clients_registered')}</p>
          </div>
          <button className="btn-gold" onClick={openAdd} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Plus size={16} /> {t('new_client')}
          </button>
        </div>
        <div className="flex gap-3">
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={14} style={{ position: 'absolute', insetInlineStart: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--placeholder-color)' }} />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder={t('search_client_placeholder')} style={{ width: '100%', paddingInlineStart: 36, height: 40, fontSize: 13 }} />
          </div>
          <select value={sortBy} onChange={e => setSortBy(e.target.value as any)} style={{ height: 40, fontSize: 13, width: 180 }}>
            <option value="nom">{t('sort_by_name')}</option>
            <option value="depense">{t('sort_by_spending')}</option>
            <option value="visites">{t('sort_by_visits')}</option>
            <option value="date">{t('sort_by_date')}</option>
          </select>
        </div>
      </div>

      {/* Stats Row */}
      <div className="flex gap-4" style={{ padding: '16px 28px', borderBottom: '1px solid var(--border-color)', flexShrink: 0 }}>
        {[
          { label: t('total_clients'), value: clients.length, color: 'var(--accent)' },
          { label: t('total_revenue'), value: formatMoney(clients.reduce((s, c) => s + c.totalDepense, 0), settings.devise), color: '#22c55e' },
          { label: t('total_visits'), value: clients.reduce((s, c) => s + c.totalVisites, 0), color: '#3b82f6' },
        ].map((s, i) => (
          <div key={i} style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 12, padding: '12px 20px', flex: 1 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>{s.label}</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: s.color }}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Table */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 28px' }}>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 16, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                {[t('col_client'), t('col_contact'), t('col_visits'), t('col_total_spend'), t('col_registered_on'), t('col_actions')].map(h => (
                  <th key={h} style={{ padding: '14px 16px', textAlign: 'start', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, letterSpacing: 0.5 }}>{h.toUpperCase()}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((client, i) => (
                <tr key={client.id} className="table-row-hover" style={{ borderBottom: '1px solid var(--border-color)', transition: 'background 0.15s' }}>
                  <td style={{ padding: '14px 16px' }}>
                    <div className="flex items-center gap-3">
                      <div style={{
                        width: 38, height: 38, borderRadius: 12, flexShrink: 0,
                        background: 'var(--accent-soft-bg)',
                        border: '1px solid var(--accent-soft-border)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 14, fontWeight: 800, color: 'var(--accent)',
                      }}>
                        {client.prenom[0]}{client.nom[0]}
                      </div>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{client.prenom} {client.nom}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>#{i + 1}</div>
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: '14px 16px' }}>
                    <div style={{ fontSize: 12, color: 'var(--text-nav)', display: 'flex', alignItems: 'center', gap: 4, marginBottom: 2 }}>
                      <Phone size={10} /> {client.telephone}
                    </div>
                  </td>
                  <td style={{ padding: '14px 16px', fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>{client.totalVisites}</td>
                  <td style={{ padding: '14px 16px' }}>
                    <span style={{ fontSize: 16, fontWeight: 800, color: 'var(--accent)' }}>{formatMoney(client.totalDepense, settings.devise)}</span>
                  </td>
                  <td style={{ padding: '14px 16px', fontSize: 12, color: 'var(--text-muted)' }}>
                    {new Date(client.dateInscription).toLocaleDateString(locale)}
                  </td>
                  <td style={{ padding: '14px 16px' }}>
                    <div className="flex gap-2">
                      <button onClick={() => setViewClient(client)} title={t('client_profile')} style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid #3b82f640', background: '#3b82f615', color: '#3b82f6', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Eye size={13} />
                      </button>
                      <button onClick={() => openEdit(client)} title={t('edit')} style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid var(--accent-soft-border)', background: 'var(--accent-soft-bg)', color: 'var(--accent)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Edit size={13} />
                      </button>
                      <button onClick={() => deleteClient(client.id)} title={t('delete')} style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid #ef444440', background: '#ef444415', color: '#ef4444', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)' }}>
              <Users size={40} style={{ margin: '0 auto 12px', opacity: 0.3 }} />
              <div>{t('no_data')}</div>
            </div>
          )}
        </div>
      </div>

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20 }}>
          <div className="modal-content dark-card" style={{ borderRadius: 20, padding: 28, width: 560, maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="flex items-center justify-between" style={{ marginBottom: 24 }}>
              <h3 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-primary)' }}>
                {editClient ? `✏️ ${t('modal_edit_client')}` : `👤 ${t('modal_new_client')}`}
              </h3>
              <button onClick={() => setShowModal(false)} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-nav)' }}>
                <X size={16} />
              </button>
            </div>
            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              {[
                { label: `${t('field_firstname')} *`, key: 'prenom', type: 'text' },
                { label: `${t('field_lastname')} *`, key: 'nom', type: 'text' },
                { label: `${t('field_phone')} *`, key: 'telephone', type: 'tel' },
              ].map(field => (
                <div key={field.key}>
                  <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{field.label}</label>
                  <input
                    type={field.type}
                    value={(form as any)[field.key] || ''}
                    onChange={e => setForm(f => ({ ...f, [field.key]: e.target.value }))}
                    placeholder={field.type === 'date' ? '' : field.type === 'tel' ? t('phone_placeholder') : t('name_placeholder')}
                    style={{ width: '100%', height: 40 }}
                  />
                </div>
              ))}
            </div>
            <div style={{ marginTop: 14 }}>
              <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('field_notes')}</label>
              <textarea value={form.notes || ''} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder={t('field_notes_client')} style={{ width: '100%', height: 70, resize: 'vertical' }} />
            </div>
            <div className="flex gap-3" style={{ marginTop: 24 }}>
              <button className="btn-outline flex-1" onClick={() => setShowModal(false)}>{t('cancel')}</button>
              <button className="btn-gold flex-1" onClick={handleSave}>{editClient ? t('save') : t('create_client_btn')}</button>
            </div>
          </div>
        </div>
      )}

      {/* View Client Modal */}
      {viewClient && (
        <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20 }}>
          <div className="modal-content dark-card" style={{ borderRadius: 20, padding: 0, width: 600, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ background: 'linear-gradient(135deg, var(--accent-soft-bg), transparent)', padding: '28px 28px 24px', borderBottom: '1px solid var(--border-color)', position: 'relative' }}>
              <button onClick={() => setViewClient(null)} style={{ position: 'absolute', top: 16, insetInlineEnd: 16, background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-nav)' }}>
                <X size={16} />
              </button>
              <div className="flex items-center gap-4">
                <div style={{ width: 64, height: 64, borderRadius: 16, background: 'linear-gradient(135deg, var(--accent), var(--accent-hover))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, fontWeight: 900, color: 'var(--accent-contrast)' }}>
                  {viewClient.prenom[0]}{viewClient.nom[0]}
                </div>
                <div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)' }}>{viewClient.prenom} {viewClient.nom}</div>
                  <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>{t('client_since')} {new Date(viewClient.dateInscription).toLocaleDateString(locale)}</div>
                </div>
              </div>
            </div>

            <div style={{ padding: 24 }}>
              <div className="grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 20 }}>
                <div style={{ background: 'var(--bg-input)', borderRadius: 12, padding: '14px 16px', textAlign: 'center' }}>
                  <div style={{ fontSize: 24, fontWeight: 900, color: '#3b82f6' }}>{viewClient.totalVisites}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t('visits_stat')}</div>
                </div>
                <div style={{ background: 'var(--bg-input)', borderRadius: 12, padding: '14px 16px', textAlign: 'center' }}>
                  <div style={{ fontSize: 24, fontWeight: 900, color: 'var(--accent)' }}>{formatMoney(viewClient.totalDepense, settings.devise)}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t('total_spend_stat')}</div>
                </div>
                <div style={{ background: 'var(--bg-input)', borderRadius: 12, padding: '14px 16px', textAlign: 'center' }}>
                  <div style={{ fontSize: 24, fontWeight: 900, color: '#22c55e' }}>{formatMoney(viewClient.totalVisites > 0 ? Math.round(viewClient.totalDepense / viewClient.totalVisites) : 0, settings.devise)}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t('avg_basket_stat')}</div>
                </div>
              </div>

              <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
                {viewClient.telephone && (
                  <div className="flex items-center gap-3" style={{ background: 'var(--bg-input)', borderRadius: 10, padding: '12px 14px' }}>
                    <Phone size={14} style={{ color: 'var(--accent)' }} />
                    <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{viewClient.telephone}</span>
                  </div>
                )}
                {viewClient.dateNaissance && (
                  <div className="flex items-center gap-3" style={{ background: 'var(--bg-input)', borderRadius: 10, padding: '12px 14px' }}>
                    <Calendar size={14} style={{ color: 'var(--accent)' }} />
                    <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{new Date(viewClient.dateNaissance).toLocaleDateString(locale)}</span>
                  </div>
                )}
              </div>

              {viewClient.notes && (
                <div style={{ background: 'var(--bg-input)', borderRadius: 10, padding: '12px 14px', marginBottom: 20 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>{t('notes_label')}</div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', fontStyle: 'italic' }}>{viewClient.notes}</div>
                </div>
              )}

              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 12 }}>{t('rdv_history')}</div>
                {clientRdvHistory(viewClient.id).length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>{t('no_history')}</div>
                ) : (
                  clientRdvHistory(viewClient.id).slice(0, 5).map(r => (
                    <div key={r.id} style={{ background: 'var(--bg-input)', borderRadius: 10, padding: '10px 14px', marginBottom: 8, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-secondary)' }}>{new Date(r.date + 'T00:00:00').toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{r.heureDebut} - {r.heureFin}</div>
                      </div>
                      <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--accent)' }}>{formatMoney(r.prixTotal, settings.devise)}</div>
                    </div>
                  ))
                )}
              </div>

              <div className="flex gap-3" style={{ marginTop: 20 }}>
                <button className="btn-outline flex-1" onClick={() => setViewClient(null)}>{t('close')}</button>
                <button className="btn-gold flex-1" onClick={() => { setViewClient(null); openEdit(viewClient); }}>✏️ {t('edit')}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
