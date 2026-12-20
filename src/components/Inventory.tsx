import { useState, useMemo } from 'react';
import { Package, Plus, Search, Edit, Trash2, X, AlertTriangle, PackagePlus } from 'lucide-react';
import { Produit, SalonSettings } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { useI18n } from '../i18n';

interface Props {
  produits: Produit[];
  settings: SalonSettings;
  addProduit: (p: Produit) => void;
  updateProduit: (p: Produit) => void;
  deleteProduit: (id: string) => void;
}

const defaultForm = (): Partial<Produit> => ({
  nom: '', quantiteStock: 0, unite: '', seuilAlerte: 5, actif: true,
});

export default function Inventory({ produits, addProduit, updateProduit, deleteProduit }: Props) {
  const { t } = useI18n();
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editProduit, setEditProduit] = useState<Produit | null>(null);
  const [restockProduit, setRestockProduit] = useState<Produit | null>(null);
  const [restockAmount, setRestockAmount] = useState(0);
  const [form, setForm] = useState<Partial<Produit>>(defaultForm());

  const filtered = useMemo(() => {
    return produits.filter(p => !search || p.nom.toLowerCase().includes(search.toLowerCase()));
  }, [produits, search]);

  const lowStockCount = produits.filter(p => p.actif && p.quantiteStock <= p.seuilAlerte).length;

  const openAdd = () => { setForm(defaultForm()); setEditProduit(null); setShowModal(true); };
  const openEdit = (p: Produit) => { setForm({ ...p }); setEditProduit(p); setShowModal(true); };

  const handleSave = () => {
    if (!form.nom || !form.unite) return;
    if (editProduit) {
      updateProduit({ ...editProduit, ...form } as Produit);
    } else {
      addProduit({ ...form, id: uuidv4() } as Produit);
    }
    setShowModal(false);
  };

  const handleDelete = (id: string) => {
    if (confirm(t('delete_product_confirm'))) deleteProduit(id);
  };

  const handleRestock = () => {
    if (!restockProduit || restockAmount <= 0) return;
    updateProduit({ ...restockProduit, quantiteStock: restockProduit.quantiteStock + restockAmount });
    setRestockProduit(null);
    setRestockAmount(0);
  };

  const stockStatus = (p: Produit) => {
    if (p.quantiteStock <= 0) return { label: t('stock_out'), color: '#ef4444' };
    if (p.quantiteStock <= p.seuilAlerte) return { label: t('stock_low'), color: '#f59e0b' };
    return { label: t('stock_ok'), color: '#22c55e' };
  };

  return (
    <div className="animate-fade-in" style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '24px 28px', borderBottom: '1px solid var(--border-color)', flexShrink: 0 }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
          <div>
            <h1 className="page-title">{t('inventory_title')}</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>{t('inventory_subtitle')}</p>
          </div>
          <button className="btn-gold" onClick={openAdd} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Plus size={16} /> {t('add_product_btn')}
          </button>
        </div>
        <div style={{ position: 'relative' }}>
          <Search size={14} style={{ position: 'absolute', insetInlineStart: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--placeholder-color)' }} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder={t('product_search_placeholder')} style={{ width: '100%', paddingInlineStart: 36, height: 40, fontSize: 13 }} />
        </div>
      </div>

      {/* Low stock banner */}
      {lowStockCount > 0 && (
        <div style={{ margin: '16px 28px 0', padding: '10px 16px', borderRadius: 10, background: '#f59e0b15', border: '1px solid #f59e0b40', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <AlertTriangle size={16} color="#f59e0b" />
          <span style={{ fontSize: 13, color: '#f59e0b', fontWeight: 700 }}>{lowStockCount} {t('low_stock_warning_dashboard')}</span>
        </div>
      )}

      {/* Table */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 28px' }}>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 16, overflow: 'hidden' }}>
          {filtered.length > 0 ? (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <th style={{ padding: '12px 16px', textAlign: 'start', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>{t('col_product')}</th>
                  <th style={{ padding: '12px 16px', textAlign: 'start', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>{t('col_stock')}</th>
                  <th style={{ padding: '12px 16px', textAlign: 'start', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}>{t('col_status')}</th>
                  <th style={{ padding: '12px 16px', textAlign: 'start', fontSize: 11, color: 'var(--text-muted)', fontWeight: 700 }}></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(p => {
                  const status = stockStatus(p);
                  return (
                    <tr key={p.id} style={{ borderBottom: '1px solid var(--border-color)', opacity: p.actif ? 1 : 0.5 }}>
                      <td style={{ padding: '12px 16px', fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
                        <div className="flex items-center gap-2">
                          <Package size={14} style={{ color: 'var(--text-muted)' }} /> {p.nom}
                        </div>
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: 13, color: 'var(--text-secondary)' }}>{p.quantiteStock} {p.unite}</td>
                      <td style={{ padding: '12px 16px' }}>
                        <span className="status-badge" style={{ background: `${status.color}20`, color: status.color }}>{status.label}</span>
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <div className="flex items-center gap-2">
                          <button onClick={() => setRestockProduit(p)} title={t('adjust_stock_btn')} style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: '#22c55e', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <PackagePlus size={14} />
                          </button>
                          <button onClick={() => openEdit(p)} style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-nav)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Edit size={14} />
                          </button>
                          <button onClick={() => handleDelete(p.id)} style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: '#ef4444', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>{t('no_products')}</div>
          )}
        </div>
      </div>

      {/* Add/Edit modal */}
      {showModal && (
        <div className="modal-overlay no-print" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20 }}>
          <div className="modal-content dark-card" style={{ borderRadius: 20, padding: 28, width: 420 }}>
            <div className="flex items-center justify-between" style={{ marginBottom: 20 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}>{editProduit ? t('edit_product_title') : t('add_product_title')}</h3>
              <button onClick={() => setShowModal(false)} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-nav)' }}>
                <X size={16} />
              </button>
            </div>
            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('product_name_label')}</label>
              <input type="text" value={form.nom || ''} onChange={e => setForm(f => ({ ...f, nom: e.target.value }))} placeholder={t('product_name_placeholder')} style={{ width: '100%', height: 42 }} autoFocus />
            </div>
            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('product_stock_label')}</label>
                <input type="number" min={0} value={form.quantiteStock ?? 0} onChange={e => setForm(f => ({ ...f, quantiteStock: Number(e.target.value) }))} style={{ width: '100%', height: 42 }} />
              </div>
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('product_unit_label')}</label>
                <input type="text" value={form.unite || ''} onChange={e => setForm(f => ({ ...f, unite: e.target.value }))} placeholder={t('product_unit_placeholder')} style={{ width: '100%', height: 42 }} />
              </div>
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('product_alert_threshold_label')}</label>
              <input type="number" min={0} value={form.seuilAlerte ?? 0} onChange={e => setForm(f => ({ ...f, seuilAlerte: Number(e.target.value) }))} style={{ width: '100%', height: 42 }} />
            </div>
            <label className="flex items-center gap-2" style={{ marginBottom: 20, cursor: 'pointer' }}>
              <input type="checkbox" checked={form.actif ?? true} onChange={e => setForm(f => ({ ...f, actif: e.target.checked }))} />
              <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{t('product_active_label')}</span>
            </label>
            <div className="flex gap-3">
              <button className="btn-outline flex-1" onClick={() => setShowModal(false)}>{t('cancel')}</button>
              <button className="btn-gold flex-1" onClick={handleSave}>{t('save')}</button>
            </div>
          </div>
        </div>
      )}

      {/* Restock modal */}
      {restockProduit && (
        <div className="modal-overlay no-print" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20 }}>
          <div className="modal-content dark-card" style={{ borderRadius: 20, padding: 28, width: 360 }}>
            <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
              <h3 style={{ fontSize: 17, fontWeight: 800, color: 'var(--text-primary)' }}>{t('restock_label')}</h3>
              <button onClick={() => setRestockProduit(null)} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-nav)' }}>
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 16 }}>{restockProduit.nom}</p>
            <div style={{ marginBottom: 20 }}>
              <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('restock_amount_label')} ({restockProduit.unite})</label>
              <input type="number" min={0} value={restockAmount || ''} onChange={e => setRestockAmount(Number(e.target.value))} style={{ width: '100%', height: 42 }} autoFocus />
            </div>
            <div className="flex gap-3">
              <button className="btn-outline flex-1" onClick={() => setRestockProduit(null)}>{t('cancel')}</button>
              <button className="btn-gold flex-1" disabled={restockAmount <= 0} onClick={handleRestock}>{t('restock_action')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
