import { useState, useEffect } from 'react';
import { Save, Clock, Building, Palette, ShieldCheck, Eye, EyeOff, Upload, X, Archive, Wifi, Usb, CheckCircle2, AlertCircle } from 'lucide-react';
import { AppUser, SalonSettings } from '../types';
import { useI18n } from '../i18n';

interface Props {
  settings: SalonSettings;
  updateSettings: (s: SalonSettings) => void;
  users?: AppUser[];
  currentUser?: AppUser | null;
  updateUser?: (u: AppUser) => void;
}

const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

export default function SettingsPage({ settings, updateSettings, users = [], currentUser, updateUser }: Props) {
  const { t, lang } = useI18n();
  const [form, setForm] = useState<SalonSettings>({ ...settings });
  const [saved, setSaved] = useState(false);
  const [activeTab, setActiveTab] = useState<'salon' | 'horaires' | 'personnalisation' | 'materiel' | 'comptes'>('salon');
  const isAdmin = currentUser?.role === 'admin';

  const JOURS_LABELS: Record<string, string> = lang === 'ar'
    ? { lundi: 'الإثنين', mardi: 'الثلاثاء', mercredi: 'الأربعاء', jeudi: 'الخميس', vendredi: 'الجمعة', samedi: 'السبت', dimanche: 'الأحد' }
    : { lundi: 'Lundi', mardi: 'Mardi', mercredi: 'Mercredi', jeudi: 'Jeudi', vendredi: 'Vendredi', samedi: 'Samedi', dimanche: 'Dimanche' };

  // Keep the local draft in sync if settings change from elsewhere
  // (e.g. on first load once localStorage data is read).
  useEffect(() => {
    setForm({ ...settings });
  }, [settings]);

  const handleSave = () => {
    updateSettings(form);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setForm(f => ({ ...f, logo: reader.result as string }));
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const updateHoraire = (jour: string, field: string, value: any) => {
    setForm(f => ({
      ...f,
      horaires: { ...f.horaires, [jour]: { ...f.horaires[jour], [field]: value } },
    }));
  };

  const TABS = [
    { id: 'salon', label: t('tab_salon_info'), icon: Building },
    { id: 'horaires', label: t('tab_hours'), icon: Clock },
    { id: 'personnalisation', label: t('tab_customization'), icon: Palette },
    { id: 'materiel', label: t('tab_hardware'), icon: Archive },
    ...(isAdmin ? [{ id: 'comptes' as const, label: t('tab_accounts'), icon: ShieldCheck }] : []),
  ] as const;

  const cashDrawerConfig = form.cashDrawer || { enabled: false, connectionType: 'network' as const, ip: '', port: 9100, comPort: '', baudRate: 9600 };
  const [drawerTest, setDrawerTest] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [drawerTestMsg, setDrawerTestMsg] = useState('');

  const handleTestDrawer = async () => {
    const api = (window as any).electronAPI;
    if (!api?.openCashDrawer) {
      setDrawerTest('error');
      setDrawerTestMsg(t('hardware_electron_only'));
      return;
    }
    setDrawerTest('testing');
    const res = await api.openCashDrawer({ ...cashDrawerConfig, enabled: true });
    if (res?.ok) {
      setDrawerTest('ok');
      setDrawerTestMsg('');
    } else {
      setDrawerTest('error');
      setDrawerTestMsg(res?.reason || '');
    }
    setTimeout(() => setDrawerTest('idle'), 4000);
  };

  return (
    <div className="animate-fade-in" style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '24px 28px', borderBottom: '1px solid var(--border-color)', flexShrink: 0 }}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="page-title">{t('settings_title')}</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>{t('settings_subtitle')}</p>
          </div>
          <button className="btn-gold" onClick={handleSave} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Save size={16} /> {saved ? `✓ ${t('saved')}` : t('save')}
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* Sidebar Tabs */}
        <div style={{ width: 220, borderInlineEnd: '1px solid var(--border-color)', padding: '16px 12px', background: 'var(--bg-card)' }}>
          {TABS.map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id as any)} style={{
              width: '100%', textAlign: 'start', padding: '12px 14px', borderRadius: 10, marginBottom: 4,
              border: `1px solid ${activeTab === tab.id ? 'var(--accent-soft-border)' : 'transparent'}`,
              background: activeTab === tab.id ? 'var(--accent-soft-bg)' : 'transparent',
              color: activeTab === tab.id ? 'var(--accent)' : 'var(--text-muted)', cursor: 'pointer',
              fontSize: 13, fontWeight: 600, transition: 'all 0.15s',
            }}>
              {tab.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '28px 32px' }}>
          {activeTab === 'salon' && (
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 20 }}>{t('salon_info_header')}</div>
              <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
                {[
                  { label: t('field_salon_name'), key: 'nom', placeholder: t('name_placeholder') },
                  { label: t('field_phone_settings'), key: 'telephone', placeholder: t('write_here') },
                  { label: t('field_email_settings'), key: 'email', placeholder: t('write_here') },
                  { label: t('field_siret'), key: 'siret', placeholder: t('write_here') },
                  { label: t('field_currency'), key: 'devise', placeholder: 'DA' },
                ].map(field => (
                  <div key={field.key}>
                    <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 8 }}>{field.label}</label>
                    <input
                      type={field.type || 'text'}
                      value={field.type === 'number' ? (form as any)[field.key] ?? 0 : (form as any)[field.key] || ''}
                      onChange={e => setForm(f => ({ ...f, [field.key]: field.type === 'number' ? Number(e.target.value) : e.target.value }))}
                      placeholder={field.placeholder}
                      style={{ width: '100%', height: 42 }}
                    />
                  </div>
                ))}
              </div>
              <div style={{ marginBottom: 16 }}>
                <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 8 }}>{t('field_full_address')}</label>
                <input type="text" value={form.adresse || ''} onChange={e => setForm(f => ({ ...f, adresse: e.target.value }))} placeholder={t('address_placeholder')} style={{ width: '100%', height: 42 }} />
              </div>
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 8 }}>{t('field_welcome_message')}</label>
                <textarea value={form.messageAccueil || ''} onChange={e => setForm(f => ({ ...f, messageAccueil: e.target.value }))} placeholder={t('welcome_message_placeholder')} style={{ width: '100%', height: 80, resize: 'vertical' }} />
              </div>

              {/* Preview Card */}
              <div style={{ marginTop: 24 }}>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 600, marginBottom: 12 }}>{t('salon_preview')}</div>
                <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 16, padding: 24 }}>
                  <div className="flex items-center gap-4" style={{ marginBottom: 16 }}>
                    <div style={{ width: 56, height: 56, borderRadius: 16, background: 'linear-gradient(135deg, var(--accent), var(--accent-hover))', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 }}>
                      {form.logoText || '✂'}
                    </div>
                    <div>
                      <div style={{ fontSize: 20, fontWeight: 900, color: 'var(--text-primary)' }}>{form.nom || t('field_salon_name')}</div>
                      <div style={{ fontSize: 12, color: 'var(--accent)' }}>{form.email}</div>
                    </div>
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--text-nav)', marginBottom: 6 }}>📍 {form.adresse}</div>
                  <div style={{ fontSize: 13, color: 'var(--text-nav)', marginBottom: 6 }}>📞 {form.telephone}</div>
                  {form.siret && <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('field_siret')}: {form.siret}</div>}
                  {form.messageAccueil && (
                    <div style={{ marginTop: 12, padding: '10px 14px', background: 'var(--accent-soft-bg)', borderRadius: 8, fontSize: 13, color: 'var(--accent)', fontStyle: 'italic' }}>
                      "{form.messageAccueil}"
                    </div>
                  )}
                </div>
              </div>

              {/* Salon ID — needed once, when linking this install to a
                  dashboard login account for remote tracking / booking. */}
              <div style={{ marginTop: 24, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 16, padding: 20 }}>
                <div style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 600, marginBottom: 8 }}>
                  معرّف الصالون (Salon ID)
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 10 }}>
                  تحتاج هذا الرمز لربط حساب الدخول الخاص بالمتابعة عن بعد بهذا الصالون تحديدًا.
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <code style={{ flex: 1, fontSize: 13, padding: '10px 12px', background: 'var(--bg-input, #0f1115)', border: '1px solid var(--border-color)', borderRadius: 8, color: 'var(--text-primary)', userSelect: 'all', overflowWrap: 'anywhere' }}>
                    {settings.salonId || '—'}
                  </code>
                  <button
                    type="button"
                    onClick={() => settings.salonId && navigator.clipboard?.writeText(settings.salonId)}
                    style={{ height: 40, padding: '0 14px', borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: 13 }}
                  >
                    نسخ
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'horaires' && (
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 20 }}>{t('opening_hours_header')}</div>
              <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 16, padding: 24 }}>
                {JOURS.map(jour => {
                  const h = form.horaires[jour] || { debut: '09:00', fin: '19:00', actif: true };
                  return (
                    <div key={jour} className="flex items-center gap-4" style={{ padding: '14px 0', borderBottom: '1px solid var(--border-color)' }}>
                      <div style={{ width: 100, fontSize: 14, fontWeight: 600, color: h.actif ? 'var(--text-primary)' : 'var(--text-muted)' }}>{JOURS_LABELS[jour]}</div>
                      <button
                        onClick={() => updateHoraire(jour, 'actif', !h.actif)}
                        style={{
                           padding: '5px 14px', borderRadius: 20, cursor: 'pointer', fontWeight: 700, fontSize: 12,
                           background: h.actif ? '#22c55e20' : '#ef444420',
                           color: h.actif ? '#22c55e' : '#ef4444',
                           outline: `1px solid ${h.actif ? '#22c55e40' : '#ef444440'}`,
                           border: 'none',
                           width: 80, transition: 'all 0.15s',
                        }}
                      >
                        {h.actif ? t('open_label') : t('closed_label')}
                      </button>
                      {h.actif ? (
                        <>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('opening_label')}</span>
                            <input type="time" value={h.debut} onChange={e => updateHoraire(jour, 'debut', e.target.value)} style={{ width: 100, height: 36, fontSize: 13 }} />
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('closing_label')}</span>
                            <input type="time" value={h.fin} onChange={e => updateHoraire(jour, 'fin', e.target.value)} style={{ width: 100, height: 36, fontSize: 13 }} />
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            ({(() => {
                              const [dh, dm] = h.debut.split(':').map(Number);
                              const [fh, fm] = h.fin.split(':').map(Number);
                              const total = (fh * 60 + fm) - (dh * 60 + dm);
                              return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, '0')}`;
                            })()})
                          </div>
                        </>
                      ) : (
                        <span style={{ fontSize: 13, color: 'var(--text-muted)', fontStyle: 'italic' }}>{t('closed_today')}</span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Weekly Summary */}
              <div style={{ marginTop: 20, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 16, padding: 20 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 12 }}>{t('weekly_summary')}</div>
                <div className="flex gap-2">
                  {JOURS.map(jour => {
                    const h = form.horaires[jour];
                    return (
                      <div key={jour} style={{
                        flex: 1, textAlign: 'center', padding: '10px 4px', borderRadius: 10,
                        background: h?.actif ? 'var(--accent-soft-bg)' : 'var(--bg-calendar-day)',
                        border: `1px solid ${h?.actif ? 'var(--accent-soft-border)' : 'var(--border-color)'}`,
                      }}>
                        <div style={{ fontSize: 10, color: h?.actif ? 'var(--accent)' : 'var(--text-muted)', fontWeight: 700, marginBottom: 4 }}>
                          {jour.slice(0, 3).toUpperCase()}
                        </div>
                        {h?.actif ? (
                          <>
                            <div style={{ fontSize: 9, color: 'var(--text-nav)' }}>{h.debut}</div>
                            <div style={{ fontSize: 9, color: 'var(--text-nav)' }}>{h.fin}</div>
                          </>
                        ) : (
                          <div style={{ fontSize: 9, color: 'var(--text-muted)' }}>{t('closed_label')}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'personnalisation' && (
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 20 }}>{t('customization_header')}</div>

              {/* Language & Theme */}
              <div className="dark-card" style={{ borderRadius: 16, padding: 20, marginBottom: 20 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 14 }}>{t('appearance_header')}</div>
                <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                  <div>
                    <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 8 }}>{t('field_language')}</label>
                    <select value={form.langue} onChange={e => setForm(f => ({ ...f, langue: e.target.value as 'fr' | 'ar' }))} style={{ width: '100%', height: 42 }}>
                      <option value="fr">{t('lang_fr')}</option>
                      <option value="ar">{t('lang_ar')}</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 8 }}>{t('field_theme')}</label>
                    <select value={form.theme} onChange={e => setForm(f => ({ ...f, theme: e.target.value as 'dark' | 'light' | 'system' }))} style={{ width: '100%', height: 42 }}>
                      <option value="system">{t('theme_system')}</option>
                      <option value="dark">{t('theme_dark')}</option>
                      <option value="light">{t('theme_light')}</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 20 }}>
                <div className="dark-card" style={{ borderRadius: 16, padding: 20 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 14 }}>{t('logo_identity')}</div>

                  <div style={{ marginBottom: 14 }}>
                    <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 8 }}>{t('logo_upload_label')}</label>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 10 }}>{t('logo_upload_hint')}</p>
                    <div className="flex gap-2">
                      <label className="btn-outline" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 12 }}>
                        <Upload size={14} /> {t('logo_upload_btn')}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleLogoUpload}
                          style={{ display: 'none' }}
                        />
                      </label>
                      {form.logo && (
                        <button className="btn-outline" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#ef4444' }} onClick={() => setForm(f => ({ ...f, logo: undefined }))}>
                          <X size={14} /> {t('logo_remove_btn')}
                        </button>
                      )}
                    </div>
                  </div>

                  {!form.logo && (
                    <div style={{ marginBottom: 14 }}>
                      <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 8 }}>{t('field_logo_icon')}</label>
                      <input type="text" value={form.logoText || '✂'} onChange={e => setForm(f => ({ ...f, logoText: e.target.value }))} placeholder="✂" style={{ width: '100%', height: 42, fontSize: 24, textAlign: 'center' }} />
                    </div>
                  )}

                  <div style={{ textAlign: 'center', padding: 20 }}>
                    <div style={{
                      width: 64, height: 64, borderRadius: 16, overflow: 'hidden',
                      background: form.logo ? 'var(--bg-input)' : 'linear-gradient(135deg, var(--accent), var(--accent-hover))',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, margin: '0 auto 8px',
                    }}>
                      {form.logo ? <img src={form.logo} alt="logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (form.logoText || '✂')}
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{form.nom}</div>
                  </div>
                </div>

                <div className="dark-card" style={{ borderRadius: 16, padding: 20 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 14 }}>{t('legal_info')}</div>
                  <div style={{ background: 'var(--bg-input)', borderRadius: 12, padding: 16 }}>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>{t('legal_info_note')}</div>
                    {[
                      { label: t('legal_company_name'), value: form.nom },
                      { label: t('legal_address'), value: form.adresse },
                      { label: t('legal_phone'), value: form.telephone },
                      { label: t('legal_email'), value: form.email },
                      { label: t('legal_siret'), value: form.siret },
                    ].map((item, i) => (
                      <div key={i} style={{ padding: '6px 0', borderBottom: '1px solid var(--border-color)', display: 'flex', gap: 8 }}>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)', width: 100, flexShrink: 0 }}>{item.label}:</span>
                        <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{item.value || '—'}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* App Info */}
              <div style={{ marginTop: 20, background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 16, padding: 24 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16 }}>{t('about_app')}</div>
                <div className="grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                  {[
                    { label: t('about_application'), value: 'Système de Coiffeur' },
                    { label: t('about_version'), value: '1.1.0' },
                    { label: t('about_language'), value: form.langue === 'ar' ? t('lang_ar') : t('lang_fr') },
                    { label: t('about_system'), value: t('about_system_value') },
                    { label: t('about_framework'), value: 'Electron + React' },
                    { label: t('about_interface'), value: form.theme === 'system' ? t('theme_system') : (form.theme === 'light' ? t('about_theme_light') : t('about_theme_dark')) },
                  ].map((item, i) => (
                    <div key={i} style={{ background: 'var(--bg-input)', borderRadius: 10, padding: '10px 14px' }}>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>{item.label}</div>
                      <div style={{ fontSize: 13, color: 'var(--accent)', fontWeight: 700 }}>{item.value}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'materiel' && (
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>{t('cash_drawer_header')}</div>
              <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 20 }}>{t('cash_drawer_subtitle')}</p>

              <div className="dark-card" style={{ borderRadius: 16, padding: 20, marginBottom: 20 }}>
                <div className="flex items-center justify-between" style={{ marginBottom: cashDrawerConfig.enabled ? 20 : 0 }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>{t('cash_drawer_enable')}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{t('cash_drawer_enable_hint')}</div>
                  </div>
                  <button
                    onClick={() => setForm(f => ({ ...f, cashDrawer: { ...cashDrawerConfig, enabled: !cashDrawerConfig.enabled } }))}
                    style={{
                      width: 46, height: 26, borderRadius: 13, border: 'none', cursor: 'pointer', position: 'relative', flexShrink: 0,
                      background: cashDrawerConfig.enabled ? 'var(--accent)' : 'var(--bg-input)', transition: 'all 0.15s',
                    }}
                  >
                    <div style={{
                      width: 20, height: 20, borderRadius: '50%', background: '#fff', position: 'absolute', top: 3,
                      insetInlineStart: cashDrawerConfig.enabled ? 23 : 3, transition: 'all 0.15s',
                    }} />
                  </button>
                </div>

                {cashDrawerConfig.enabled && (
                  <>
                    <div className="flex gap-2" style={{ marginBottom: 16 }}>
                      <button onClick={() => setForm(f => ({ ...f, cashDrawer: { ...cashDrawerConfig, connectionType: 'network' } }))} style={{
                        flex: 1, padding: '10px 14px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                        border: `2px solid ${cashDrawerConfig.connectionType === 'network' ? 'var(--accent)' : 'var(--border-color)'}`,
                        background: cashDrawerConfig.connectionType === 'network' ? 'var(--accent-soft-bg)' : 'transparent',
                        color: cashDrawerConfig.connectionType === 'network' ? 'var(--accent)' : 'var(--text-muted)',
                      }}>
                        <Wifi size={14} /> {t('cash_drawer_network')}
                      </button>
                      <button onClick={() => setForm(f => ({ ...f, cashDrawer: { ...cashDrawerConfig, connectionType: 'serial' } }))} style={{
                        flex: 1, padding: '10px 14px', borderRadius: 10, fontSize: 13, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                        border: `2px solid ${cashDrawerConfig.connectionType === 'serial' ? 'var(--accent)' : 'var(--border-color)'}`,
                        background: cashDrawerConfig.connectionType === 'serial' ? 'var(--accent-soft-bg)' : 'transparent',
                        color: cashDrawerConfig.connectionType === 'serial' ? 'var(--accent)' : 'var(--text-muted)',
                      }}>
                        <Usb size={14} /> {t('cash_drawer_serial')}
                      </button>
                    </div>

                    {cashDrawerConfig.connectionType === 'network' ? (
                      <div className="grid" style={{ gridTemplateColumns: '2fr 1fr', gap: 16, marginBottom: 16 }}>
                        <div>
                          <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 8 }}>{t('cash_drawer_ip')}</label>
                          <input type="text" value={cashDrawerConfig.ip || ''} onChange={e => setForm(f => ({ ...f, cashDrawer: { ...cashDrawerConfig, ip: e.target.value } }))} placeholder="192.168.1.100" style={{ width: '100%', height: 42 }} />
                        </div>
                        <div>
                          <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 8 }}>{t('cash_drawer_port')}</label>
                          <input type="number" value={cashDrawerConfig.port ?? 9100} onChange={e => setForm(f => ({ ...f, cashDrawer: { ...cashDrawerConfig, port: Number(e.target.value) } }))} style={{ width: '100%', height: 42 }} />
                        </div>
                      </div>
                    ) : (
                      <div className="grid" style={{ gridTemplateColumns: '2fr 1fr', gap: 16, marginBottom: 16 }}>
                        <div>
                          <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 8 }}>{t('cash_drawer_com_port')}</label>
                          <input type="text" value={cashDrawerConfig.comPort || ''} onChange={e => setForm(f => ({ ...f, cashDrawer: { ...cashDrawerConfig, comPort: e.target.value } }))} placeholder="COM3" style={{ width: '100%', height: 42 }} />
                        </div>
                        <div>
                          <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 8 }}>{t('cash_drawer_baud')}</label>
                          <input type="number" value={cashDrawerConfig.baudRate ?? 9600} onChange={e => setForm(f => ({ ...f, cashDrawer: { ...cashDrawerConfig, baudRate: Number(e.target.value) } }))} style={{ width: '100%', height: 42 }} />
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-3">
                      <button className="btn-outline" onClick={handleTestDrawer} disabled={drawerTest === 'testing'} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {drawerTest === 'testing' ? t('cash_drawer_testing') : t('cash_drawer_test_btn')}
                      </button>
                      {drawerTest === 'ok' && (
                        <span style={{ fontSize: 12, color: '#22c55e', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <CheckCircle2 size={14} /> {t('cash_drawer_test_ok')}
                        </span>
                      )}
                      {drawerTest === 'error' && (
                        <span style={{ fontSize: 12, color: '#ef4444', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <AlertCircle size={14} /> {t('cash_drawer_test_fail')}{drawerTestMsg ? ` (${drawerTestMsg})` : ''}
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div style={{ background: 'var(--bg-input)', borderRadius: 12, padding: 16, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                {t('cash_drawer_help')}
              </div>
            </div>
          )}

          {activeTab === 'comptes' && isAdmin && (
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>{t('tab_accounts')}</div>
              <p style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 20 }}>{t('accounts_subtitle')}</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {users.map(u => (
                  <AccountRow key={u.id} user={u} onSave={updateUser} t={t} />
                ))}
              </div>
            </div>
          )}

          {/* Save Button */}
          {activeTab !== 'comptes' && (
          <div style={{ marginTop: 32, paddingTop: 20, borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
            <button className="btn-outline" onClick={() => setForm({ ...settings })}>{t('discard_changes')}</button>
            <button className="btn-gold" onClick={handleSave} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Save size={16} /> {saved ? `✓ ${t('settings_saved')}` : t('save_settings')}
            </button>
          </div>
          )}
        </div>
      </div>
    </div>
  );
}

function AccountRow({ user, onSave, t }: { user: AppUser; onSave?: (u: AppUser) => void; t: (k: any) => string }) {
  const [username, setUsername] = useState(user.username);
  const [password, setPassword] = useState(user.password);
  const [showPassword, setShowPassword] = useState(false);
  const [saved, setSaved] = useState(false);
  const dirty = username !== user.username || password !== user.password;

  const handleSave = () => {
    if (!username.trim() || !password) return;
    onSave?.({ ...user, username: username.trim(), password });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="dark-card" style={{ borderRadius: 16, padding: 20 }}>
      <div className="flex items-center justify-between" style={{ marginBottom: 14 }}>
        <div className="flex items-center gap-2">
          <div style={{
            width: 30, height: 30, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: user.role === 'admin' ? 'var(--accent-soft-bg)' : '#3b82f620',
            color: user.role === 'admin' ? 'var(--accent)' : '#3b82f6', fontWeight: 800, fontSize: 12,
          }}>
            {user.role === 'admin' ? 'A' : 'C'}
          </div>
          <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>
            {user.role === 'admin' ? t('role_admin') : t('role_caisse')}
          </span>
        </div>
      </div>
      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 14 }}>
        <div>
          <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('login_username')}</label>
          <input type="text" value={username} onChange={e => setUsername(e.target.value)} style={{ width: '100%', height: 40 }} />
        </div>
        <div>
          <label style={{ fontSize: 12, color: 'var(--text-nav)', fontWeight: 600, display: 'block', marginBottom: 6 }}>{t('login_password')}</label>
          <div style={{ position: 'relative' }}>
            <input type={showPassword ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} style={{ width: '100%', height: 40, paddingInlineEnd: 38 }} />
            <button type="button" onClick={() => setShowPassword(s => !s)} style={{ position: 'absolute', insetInlineEnd: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--placeholder-color)', display: 'flex' }}>
              {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
        </div>
      </div>
      {dirty && (
        <button className="btn-gold" onClick={handleSave} style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Save size={14} /> {saved ? `✓ ${t('saved')}` : t('save')}
        </button>
      )}
    </div>
  );
}
