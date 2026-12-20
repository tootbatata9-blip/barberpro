import { useState } from 'react';
import { Scissors, Plus, Edit, Trash2, X, Clock, Tag, ToggleLeft, ToggleRight, Settings2, Package } from 'lucide-react';
import { Produit, Service, ServiceCategorie, SalonSettings } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { useI18n } from '../i18n';
import { formatMoney } from '../utils/currency';
import ServiceIcon, { ICON_NAMES } from './ServiceIcons';

interface Props {
  services: Service[];
  serviceCategories: ServiceCategorie[];
  settings: SalonSettings;
  updateSettings: (s: SalonSettings) => void;
  produits?: Produit[];
  addService: (s: Service) => void;
  updateService: (s: Service) => void;
  deleteService: (id: string) => void;
  addServiceCategory: (c: ServiceCategorie) => void;
  updateServiceCategory: (c: ServiceCategorie) => void;
  deleteServiceCategory: (id: string) => void;
}

const COLORS = ['#d4a843', '#06b6d4', '#f43f5e', '#f97316', '#8b5cf6', '#10b981', '#a78bfa', '#fb923c', '#3b82f6', '#22c55e'];
const EMOJIS = ICON_NAMES;

const defaultForm = (firstCatId: string): Partial<Service> => ({
  nom: '', description: '', prix: 25, duree: 30, categorie: firstCatId, couleur: '#d4a843', actif: true,
});

export default function Services({
  services, serviceCategories, settings, updateSettings, produits = [],
  addService, updateService, deleteService,
  addServiceCategory, updateServiceCategory, deleteServiceCategory,
}: Props) {
  const { t } = useI18n();
  const [filterCat, setFilterCat] = useState<string>('tous');
  const [showModal, setShowModal] = useState(false);
  const [showCatModal, setShowCatModal] = useState(false);
  const [editService, setEditService] = useState<Service | null>(null);
  const [form, setForm] = useState<Partial<Service>>(defaultForm(serviceCategories[0]?.id || ''));
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatColor, setNewCatColor] = useState(COLORS[0]);
  const [newCatEmoji, setNewCatEmoji] = useState(EMOJIS[0]);
  const [catError, setCatError] = useState('');

  const filtered = services.filter(s => filterCat === 'tous' || s.categorie === filterCat);

  const openAdd = () => { setForm(defaultForm(serviceCategories[0]?.id || '')); setEditService(null); setShowModal(true); };
  const openEdit = (s: Service) => { setForm({ ...s }); setEditService(s); setShowModal(true); };

  const handleSave = () => {
    if (!form.nom || !form.prix) return;
    if (editService) {
      updateService({ ...editService, ...form } as Service);
    } else {
      addService({ ...form, id: uuidv4() } as Service);
    }
    setShowModal(false);
  };

  const handleAddCategory = () => {
    if (!newCatLabel.trim()) return;
    addServiceCategory({ id: uuidv4(), label: newCatLabel.trim(), color: newCatColor, emoji: newCatEmoji });
    setNewCatLabel('');
    setNewCatColor(COLORS[0]);
    setNewCatEmoji(EMOJIS[0]);
  };

  const handleDeleteCategory = (id: string) => {
    const inUse = services.some(s => s.categorie === id);
    if (inUse) {
      setCatError(t('category_in_use'));
      setTimeout(() => setCatError(''), 3000);
      return;
    }
    deleteServiceCategory(id);
  };

  const totalRevenuEstime = services.filter(s => s.actif).reduce((s, svc) => s + svc.prix, 0);

  return (
    <div className="animate-fade-in" style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '24px 28px', borderBottom: '1px solid var(--border-color)', flexShrink: 0 }}>
        <div style={{ marginBottom: 16, padding: 14, borderRadius: 12, background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>{t('commission_mode_title')}</div>
          <div style={{ display: 'flex', gap: 8 }}>
            {(['barber', 'service'] as const).map(m => {
              const on = (settings.commissionMode ?? 'barber') === m;
              return (
                <button key={m} type="button" onClick={() => updateSettings({ ...settings, commissionMode: m })}
                  style={{ flex: 1, padding: '10px 12px', borderRadius: 10, cursor: 'pointer', fontWeight: 700, fontSize: 13,
                    border: `2px solid ${on ? 'var(--accent)' : 'var(--border-color)'}`, background: on ? 'var(--accent)' : 'transparent', color: on ? '#fff' : 'var(--text-primary)' }}>
                  {t(m === 'barber' ? 'commission_mode_barber' : 'commission_mode_service')}
                </button>
              );
            })}
          </div>
          <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>{t('commission_mode_hint')}</p>
        </div>
        <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
          <div>
            <h1 className="page-title">{t('services_title')}</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>{services.filter(s => s.actif).length} {t('services_active_of')} {services.length}</p>
          </div>
          <div className="flex gap-2">
            <button className="btn-outline" onClick={() => setShowCatModal(true)} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Settings2 size={16} /> {t('manage_categories_btn')}
            </button>
            <button className="btn-gold" onClick={openAdd} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Plus size={16} /> {t('new_service')}
            </button>
          </div>
        </div>

        {/* Stats */}
        <div className="flex gap-4" style={{ marginBottom: 16 }}>
          {[
            { label: t('stat_active_services'), value: services.filter(s => s.actif).length, color: '#22c55e' },
            { label: t('stat_avg_price'), value: formatMoney(services.length > 0 ? Math.round(services.reduce((s, svc) => s + svc.prix, 0) / services.length) : 0, settings.devise), color: 'var(--accent)' },
            { label: t('stat_avg_duration'), value: `${services.length > 0 ? Math.round(services.reduce((s, svc) => s + svc.duree, 0) / services.length) : 0} ${t('minutes_short')}`, color: '#3b82f6' },
            { label: t('stat_estimated_basket'), value: formatMoney(totalRevenuEstime, settings.devise), color: '#8b5cf6' },
          ].map((s, i) => (
            <div key={i} style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 12, padding: '12px 20px', flex: 1 }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>{s.label}</div>
              <div style={{ fontSize: 20, fontWeight: 800, color: s.color }}>{s.value}</div>
            </div>
          ))}
        </div>

        {/* Category Filter */}
        <div className="flex gap-2 flex-wrap">
          <button onClick={() => setFilterCat('tous')} style={{ padding: '6px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', border: `2px solid ${filterCat === 'tous' ? 'var(--accent)' : 'var(--border-color)'}`, background: filterCat === 'tous' ? 'var(--accent-soft-bg)' : 'transparent', color: filterCat === 'tous' ? 'var(--accent)' : 'var(--text-muted)', transition: 'all 0.15s' }}>
            {t('all')}
          </button>
          {serviceCategories.map(cat => (
            <button key={cat.id} onClick={() => setFilterCat(cat.id)} style={{ padding: '6px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600, cursor: 'pointer', border: `2px solid ${filterCat === cat.id ? cat.color : 'var(--border-color)'}`, background: filterCat === cat.id ? `${cat.color}15` : 'transparent', color: filterCat === cat.id ? cat.color : 'var(--text-muted)', transition: 'all 0.15s', display: 'flex', alignItems: 'center', gap: 4 }}>
              <ServiceIcon name={cat.emoji} size={14} /> {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Services Grid */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 28px' }}>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
          {filtered.map(service => {
            const cat = serviceCategories.find(c => c.id === service.categorie);
            return (
              <div key={service.id} style={{
                background: 'var(--bg-card)', border: `1px solid ${service.actif ? service.couleur + '40' : 'var(--border-color)'}`,
                borderRadius: 16, padding: 20, transition: 'all 0.2s',
                opacity: service.actif ? 1 : 0.6,
              }}>
                {/* Top */}
                <div className="flex items-start justify-between" style={{ marginBottom: 14 }}>
                  <div style={{
                    width: 48, height: 48, borderRadius: 14,
                    background: `${service.couleur}20`,
                    border: `1px solid ${service.couleur}40`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <ServiceIcon name={cat?.emoji || 'scissors'} size={22} color={service.couleur} />
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => updateService({ ...service, actif: !service.actif })} style={{ background: 'none', border: 'none', cursor: 'pointer', color: service.actif ? '#22c55e' : 'var(--text-muted)' }}>
                      {service.actif ? <ToggleRight size={22} /> : <ToggleLeft size={22} />}
                    </button>
                    <button onClick={() => openEdit(service)} style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-nav)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Edit size={12} />
                    </button>
                    <button onClick={() => deleteService(service.id)} style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid #ef444430', background: '#ef444410', color: '#ef4444', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 4 }}>{service.nom}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14, lineHeight: 1.4 }}>{service.description}</div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span style={{ fontSize: 11, color: 'var(--text-nav)', display: 'flex', alignItems: 'center', gap: 3 }}>
                      <Clock size={10} /> {service.duree} {t('minutes_short')}
                    </span>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 6, background: `${cat?.color || 'var(--accent)'}20`, color: cat?.color || 'var(--accent)', border: `1px solid ${cat?.color || 'var(--accent)'}40` }}>
                      <Tag size={9} style={{ display: 'inline', marginInlineEnd: 2 }} />{cat?.label || service.categorie}
                    </span>
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 900, color: service.couleur }}>{formatMoney(service.prix, settings.devise)}</div>
                </div>

                {/* Color dot */}
                <div style={{ display: 'flex', gap: 4, marginTop: 12 }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: service.couleur }} />
                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{t('agenda_color')}</span>
                </div>
              </div>
            );
          })}
        </div>
        {filtered.length === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 300, color: 'var(--text-muted)' }}>
            <Scissors size={40} style={{ marginBottom: 12, opacity: 0.3 }} />
            <div>{t('no_service_in_category')}</div>
          </div>
        )}
      </div>

      {/* Service Modal */}
      {showModal && (
        <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: 20 }}>
          <div className="modal-content dark-card" style={{ borderRadius: 20, padding: 28, width: 520, maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="flex items-center justify-between" style={{ marginBottom: 24 }}>
              <h3 style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <ServiceIcon name={editService ? 'edit' : 'scissors'} size={18} />
                {editService ? t('modal_edit_service') : t('modal_new_service')}
              </h3>
              <button onClick={() => setShowModal(false)} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-nav)' }}>
                <X size={16} />
              </button>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('field_service_name')} *</label>
              <input type="text" value={form.nom || ''} onChange={e => setForm(f => ({ ...f, nom: e.target.value }))} placeholder={t('name_placeholder')} style={{ width: '100%', height: 40 }} />
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('field_description')}</label>
              <textarea value={form.description || ''} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder={t('write_here')} style={{ width: '100%', height: 70, resize: 'vertical' }} />
            </div>

            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('field_price')} ({settings.devise}) *</label>
                <input type="number" value={form.prix || 0} onChange={e => setForm(f => ({ ...f, prix: Number(e.target.value) }))} min="0" style={{ width: '100%', height: 40 }} />
              </div>
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('field_duration')} *</label>
                <input type="number" value={form.duree || 30} onChange={e => setForm(f => ({ ...f, duree: Number(e.target.value) }))} min="5" step="5" style={{ width: '100%', height: 40 }} />
              </div>
            </div>

            <div style={{ marginBottom: 14 }}>
              <div className="flex items-center justify-between" style={{ marginBottom: 8 }}>
                <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600 }}>{t('field_category')}</label>
                <button onClick={() => setShowCatModal(true)} style={{ background: 'none', border: 'none', color: 'var(--accent)', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>{t('manage_categories')}</button>
              </div>
              <div className="flex gap-2 flex-wrap">
                {serviceCategories.map(cat => (
                  <button key={cat.id} onClick={() => setForm(f => ({ ...f, categorie: cat.id }))} style={{
                    padding: '6px 12px', borderRadius: 8, cursor: 'pointer', fontSize: 12, fontWeight: 600,
                    border: `2px solid ${form.categorie === cat.id ? cat.color : 'var(--border-color)'}`,
                    background: form.categorie === cat.id ? `${cat.color}15` : 'transparent',
                    color: form.categorie === cat.id ? cat.color : 'var(--text-muted)', transition: 'all 0.15s',
                    display: 'inline-flex', alignItems: 'center', gap: 4,
                  }}>
                    <ServiceIcon name={cat.emoji} size={14} /> {cat.label}
                  </button>
                ))}
                {serviceCategories.length === 0 && (
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('no_categories')}</span>
                )}
              </div>
            </div>

            <div style={{ marginBottom: 20 }}>
              <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 8 }}>{t('field_color')}</label>
              <div className="flex gap-2 flex-wrap">
                {COLORS.map(color => (
                  <div key={color} onClick={() => setForm(f => ({ ...f, couleur: color }))} style={{
                    width: 28, height: 28, borderRadius: 8, background: color, cursor: 'pointer',
                    border: form.couleur === color ? '3px solid var(--text-primary)' : '2px solid transparent',
                    transition: 'all 0.15s',
                  }} />
                ))}
              </div>
            </div>

            {/* Commission eligibility */}
            <div style={{ marginBottom: 20, padding: 14, borderRadius: 12, background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
              <button
                type="button"
                onClick={() => setForm(f => ({ ...f, partCommission: f.partCommission === false ? true : false }))}
                style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: 'pointer', padding: 0, width: '100%', textAlign: 'start' }}
              >
                {form.partCommission !== false ? <ToggleRight size={22} color="var(--accent)" /> : <ToggleLeft size={22} color="var(--text-muted)" />}
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{t('service_commission_label')}</span>
              </button>
              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6, marginInlineStart: 30 }}>{t('service_commission_hint')}</p>
              {form.partCommission !== false && (
                <div style={{ marginTop: 12, marginInlineStart: 30 }}>
                  <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)' }}>{t('service_commission_rate')}</label>
                  <input className="input-field" type="number" min={0} max={100} placeholder="%" value={form.commissionService ?? ''}
                    onChange={e => setForm(f => ({ ...f, commissionService: e.target.value === '' ? undefined : Math.min(100, Math.max(0, Number(e.target.value))) }))}
                    style={{ marginTop: 6, maxWidth: 140 }} />
                  <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>{t('service_commission_rate_hint')}</p>
                </div>
              )}
            </div>

            {/* Inventory consumption */}
            <div style={{ marginBottom: 20, padding: 14, borderRadius: 12, background: 'var(--bg-input)', border: '1px solid var(--border-color)' }}>
              <button
                type="button"
                onClick={() => setForm(f => ({ ...f, consommeStock: !f.consommeStock }))}
                style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: 'pointer', padding: 0, width: '100%', textAlign: 'start' }}
              >
                {form.consommeStock ? <ToggleRight size={22} color="var(--accent)" /> : <ToggleLeft size={22} color="var(--text-muted)" />}
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{t('service_consumes_stock_label')}</span>
              </button>
              <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6, marginInlineStart: 30 }}>{t('service_consumes_stock_hint')}</p>

              {form.consommeStock && (
                <div style={{ marginTop: 14, marginInlineStart: 30 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-nav)', fontWeight: 700, marginBottom: 8 }}>{t('products_used_label')}</div>
                  {(form.produitsConsommes || []).map((pu, i) => (
                    <div key={i} className="flex items-center gap-2" style={{ marginBottom: 8 }}>
                      <select
                        value={pu.produitId}
                        onChange={e => setForm(f => ({
                          ...f,
                          produitsConsommes: (f.produitsConsommes || []).map((x, xi) => xi === i ? { ...x, produitId: e.target.value } : x),
                        }))}
                        style={{ flex: 1, height: 36, fontSize: 12 }}
                      >
                        <option value="">{t('select_product_placeholder')}</option>
                        {produits.map(p => <option key={p.id} value={p.id}>{p.nom} ({p.unite})</option>)}
                      </select>
                      <input
                        type="number"
                        min={0}
                        value={pu.quantite}
                        onChange={e => setForm(f => ({
                          ...f,
                          produitsConsommes: (f.produitsConsommes || []).map((x, xi) => xi === i ? { ...x, quantite: Number(e.target.value) } : x),
                        }))}
                        placeholder={t('quantity_used_label')}
                        style={{ width: 90, height: 36, fontSize: 12 }}
                      />
                      <button
                        type="button"
                        onClick={() => setForm(f => ({ ...f, produitsConsommes: (f.produitsConsommes || []).filter((_, xi) => xi !== i) }))}
                        style={{ width: 32, height: 32, borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: '#ef4444', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setForm(f => ({ ...f, produitsConsommes: [...(f.produitsConsommes || []), { produitId: produits[0]?.id || '', quantite: 1 }] }))}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--accent)', background: 'var(--accent-soft-bg)', border: '1px solid var(--accent-soft-border)', borderRadius: 8, padding: '6px 12px', cursor: 'pointer' }}
                  >
                    <Package size={12} /> {t('add_product_usage_btn')}
                  </button>
                  {produits.length === 0 && (
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>{t('no_products')}</p>
                  )}
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <button className="btn-outline flex-1" onClick={() => setShowModal(false)}>{t('cancel')}</button>
              <button className="btn-gold flex-1" onClick={handleSave}>{editService ? t('save') : t('create_service_btn')}</button>
            </div>
          </div>
        </div>
      )}

      {/* Categories Management Modal */}
      {showCatModal && (
        <div className="modal-overlay" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, padding: 20 }}>
          <div className="modal-content dark-card" style={{ borderRadius: 20, padding: 28, width: 480, maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="flex items-center justify-between" style={{ marginBottom: 20 }}>
              <h3 style={{ fontSize: 18, fontWeight: 800, color: 'var(--text-primary)' }}>{t('categories_title')}</h3>
              <button onClick={() => setShowCatModal(false)} style={{ background: 'var(--bg-input)', border: '1px solid var(--border-color)', borderRadius: 8, width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-nav)' }}>
                <X size={16} />
              </button>
            </div>

            {/* Existing categories list */}
            <div style={{ marginBottom: 20 }}>
              {serviceCategories.map(cat => (
                <div key={cat.id} className="flex items-center gap-2" style={{ padding: '8px 10px', borderRadius: 10, border: '1px solid var(--border-color)', marginBottom: 8 }}>
                  <ServiceIcon name={cat.emoji} size={18} />
                  <input
                    type="text"
                    value={cat.label}
                    onChange={e => updateServiceCategory({ ...cat, label: e.target.value })}
                    style={{ flex: 1, height: 34, fontSize: 13 }}
                  />
                  <div style={{ width: 18, height: 18, borderRadius: 5, background: cat.color, flexShrink: 0 }} />
                  <button onClick={() => handleDeleteCategory(cat.id)} style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid #ef444430', background: '#ef444410', color: '#ef4444', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
              {serviceCategories.length === 0 && (
                <div style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '12px 0' }}>{t('no_categories')}</div>
              )}
            </div>

            {catError && (
              <div style={{ fontSize: 12, color: '#ef4444', marginBottom: 12, padding: '8px 12px', background: 'rgba(239,68,68,0.1)', borderRadius: 8 }}>{catError}</div>
            )}

            {/* Add new category */}
            <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 16 }}>
              <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 8 }}>{t('add_category')}</label>
              <div className="flex gap-2" style={{ marginBottom: 10 }}>
                <input
                  type="text"
                  value={newCatLabel}
                  onChange={e => setNewCatLabel(e.target.value)}
                  placeholder={t('category_name_placeholder')}
                  style={{ flex: 1, height: 38, fontSize: 13 }}
                />
              </div>
              <div className="flex gap-2 flex-wrap" style={{ marginBottom: 10 }}>
                {EMOJIS.map(em => (
                  <div key={em} onClick={() => setNewCatEmoji(em)} style={{
                    width: 30, height: 30, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    cursor: 'pointer', border: newCatEmoji === em ? '2px solid var(--accent)' : '1px solid var(--border-color)',
                    background: newCatEmoji === em ? 'var(--accent-soft-bg)' : 'transparent',
                    color: newCatEmoji === em ? 'var(--accent)' : 'var(--text-nav)',
                  }}>
                    <ServiceIcon name={em} size={15} />
                  </div>
                ))}
              </div>
              <div className="flex gap-2 flex-wrap" style={{ marginBottom: 14 }}>
                {COLORS.map(color => (
                  <div key={color} onClick={() => setNewCatColor(color)} style={{
                    width: 24, height: 24, borderRadius: 7, background: color, cursor: 'pointer',
                    border: newCatColor === color ? '3px solid var(--text-primary)' : '2px solid transparent',
                  }} />
                ))}
              </div>
              <button className="btn-gold" style={{ width: '100%' }} onClick={handleAddCategory}>
                <Plus size={14} style={{ display: 'inline', marginInlineEnd: 6 }} />{t('add_category')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
