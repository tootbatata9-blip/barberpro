import { AppPage, AppUser, SalonSettings } from '../types';
import { useI18n } from '../i18n';
import {
  LayoutDashboard,
  CalendarDays,
  Users,
  Scissors,
  UserCheck,
  CreditCard,
  Package,
  BarChart3,
  Settings,
  Zap,
  LogOut,
  X,
} from 'lucide-react';

interface SidebarProps {
  currentPage: AppPage;
  setCurrentPage: (page: AppPage) => void;
  settings: SalonSettings;
  rdvToday: number;
  rdvAttente: number;
  currentUser: AppUser;
  logout: () => void;
  isOpen?: boolean;
  onClose?: () => void;
}

export default function Sidebar({ currentPage, setCurrentPage, settings, rdvToday, rdvAttente, currentUser, logout, isOpen = false, onClose }: SidebarProps) {
  const { t, lang } = useI18n();
  const locale = lang === 'ar' ? 'ar' : 'fr-FR';

  const allNavItems = [
    { id: 'dashboard' as AppPage, label: t('nav_dashboard'), icon: LayoutDashboard },
    { id: 'quickSale' as AppPage, label: t('nav_quick_sale'), icon: Zap },
    { id: 'appointments' as AppPage, label: t('nav_appointments'), icon: CalendarDays },
    { id: 'clients' as AppPage, label: t('nav_clients'), icon: Users },
    { id: 'services' as AppPage, label: t('nav_services'), icon: Scissors },
    { id: 'barbers' as AppPage, label: t('nav_barbers'), icon: UserCheck },
    { id: 'caisse' as AppPage, label: t('nav_caisse'), icon: CreditCard },
    { id: 'inventory' as AppPage, label: t('nav_inventory'), icon: Package },
    { id: 'reports' as AppPage, label: t('nav_reports'), icon: BarChart3 },
    { id: 'settings' as AppPage, label: t('nav_settings'), icon: Settings },
  ];
  const CAISSE_ALLOWED: AppPage[] = ['dashboard', 'quickSale', 'appointments', 'clients', 'caisse'];
  const navItems = currentUser.role === 'admin' ? allNavItems : allNavItems.filter(i => CAISSE_ALLOWED.includes(i.id));

  const groups: { label: string; ids: AppPage[] }[] = [
    { label: lang === 'ar' ? 'العمل' : 'Travail', ids: ['dashboard', 'quickSale', 'appointments', 'clients'] },
    { label: lang === 'ar' ? 'المال' : 'Argent', ids: ['caisse', 'reports', 'inventory'] },
    { label: lang === 'ar' ? 'الإدارة' : 'Gestion', ids: ['services', 'barbers', 'settings'] },
  ].filter(g => navItems.some(i => g.ids.includes(i.id as AppPage))) as { label: string; ids: AppPage[] }[];


  const mobileDisplay = isOpen ? 'flex fixed inset-y-0 start-0 z-50' : 'hidden';

  return (
    <>
      {isOpen && (
        <div
          className="md:hidden fixed inset-0 z-40"
          style={{ background: 'rgba(0,0,0,0.6)' }}
          onClick={onClose}
        />
      )}
      <aside
        className={`${mobileDisplay} md:flex md:static md:inset-auto flex-col`}
        style={{
          width: 240,
          minWidth: 240,
          height: '100vh',
          background: 'rgba(0,0,0,0.14)',
          borderInlineEnd: '1px solid var(--border-color)',
          padding: '0',
          overflow: 'hidden',
        }}
      >
      <div style={{ padding: '24px 20px 20px', borderBottom: '1px solid var(--border-color)' }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="flex items-center justify-center"
              style={{
                width: 42,
                height: 42,
                borderRadius: 12,
                overflow: 'hidden',
                background: settings.logo ? 'var(--bg-input)' : 'linear-gradient(135deg, var(--accent), var(--accent-hover))',
                fontSize: 20,
                fontWeight: 900,
                color: 'var(--accent-contrast)',
                flexShrink: 0,
              }}
            >
              {settings.logo ? <img src={settings.logo} alt="logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : (settings.logoText || '✂')}
            </div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.2 }}>
                {settings.nom}
              </div>
              <div style={{ fontSize: 11, color: 'var(--accent)', fontWeight: 600, marginTop: 2 }}>
                {t('app_subtitle')}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="md:hidden"
            style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-nav)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
          >
            <X size={15} />
          </button>
        </div>
      </div>

      <nav style={{ padding: '12px 10px', flex: 1, overflowY: 'auto' }}>
        {groups.map(group => (
          <div key={group.label} style={{ marginBottom: 14 }}>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 700, padding: '0 12px', marginBottom: 4 }}>{group.label}</div>
            {navItems.filter(i => group.ids.includes(i.id)).map((item) => {
          const Icon = item.icon;
          const isActive = currentPage === item.id;
          return (
            <button
              key={item.id}
              className="nav-item w-full"
              style={{
                background: isActive ? 'var(--accent-soft-bg)' : 'transparent',
                color: isActive ? 'var(--accent)' : 'var(--text-nav)',
                borderColor: isActive ? 'var(--accent-soft-border)' : 'transparent',
                textAlign: 'start',
              }}
              onClick={() => setCurrentPage(item.id)}
            >
              <Icon size={17} style={{ flexShrink: 0 }} />
              <span>{item.label}</span>
              {item.id === 'appointments' && rdvToday > 0 && (
                <span style={{ marginInlineStart: 'auto', fontSize: 11, padding: '1px 8px', borderRadius: 20, background: rdvAttente > 0 ? '#f9731655' : 'var(--bg-input)' }}>{rdvToday}</span>
              )}
            </button>
          );
            })}
          </div>
        ))}
      </nav>

      <div style={{ padding: '14px 20px', borderTop: '1px solid var(--border-color)' }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 10 }}>
          <div className="flex items-center gap-2" style={{ minWidth: 0 }}>
            <div style={{
              width: 26, height: 26, borderRadius: 8, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: currentUser.role === 'admin' ? 'var(--accent-soft-bg)' : '#3b82f620',
              color: currentUser.role === 'admin' ? 'var(--accent)' : '#3b82f6', fontWeight: 800, fontSize: 11,
            }}>
              {currentUser.role === 'admin' ? 'A' : 'C'}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{currentUser.nom}</div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{currentUser.role === 'admin' ? t('role_admin') : t('role_caisse')}</div>
            </div>
          </div>
          <button
            onClick={logout}
            title={t('logout')}
            style={{ width: 30, height: 30, borderRadius: 8, border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-nav)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
          >
            <LogOut size={14} />
          </button>
        </div>
        <div className="flex items-center gap-2">
          <Zap size={13} style={{ color: 'var(--accent)' }} />
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t('footer_version')}</span>
        </div>
      </div>
    </aside>
    </>
  );
}
