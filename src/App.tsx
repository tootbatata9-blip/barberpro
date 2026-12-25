import { useMemo, useEffect, useState } from 'react';
import { useStore } from './store/useStore';
import { I18nProvider } from './i18n';
import Sidebar from './components/Sidebar';
import Login from './components/Login';
import Dashboard from './components/Dashboard';
import QuickSale from './components/QuickSale';
import Appointments from './components/Appointments';
import Clients from './components/Clients';
import Services from './components/Services';
import Barbers from './components/Barbers';
import Caisse from './components/Caisse';
import Inventory from './components/Inventory';
import Reports from './components/Reports';
import SettingsPage from './components/SettingsPage';
import { AppPage } from './types';

// Pages a "caisse" (cashier) account is allowed to open. Admin sees everything.
const CAISSE_ALLOWED_PAGES: AppPage[] = ['dashboard', 'quickSale', 'appointments', 'clients', 'caisse'];

export default function App() {
  const store = useStore();

  const today = new Date().toISOString().split('T')[0];

  const rdvToday = useMemo(() =>
    store.rendezVous.filter(r => r.date === today).length,
    [store.rendezVous, today]
  );

  const rdvAttente = useMemo(() =>
    store.rendezVous.filter(r => r.date === today && r.statut === 'attente').length,
    [store.rendezVous, today]
  );

  // When the user picks "system", follow the OS color scheme automatically
  // and keep reacting live if it changes (e.g. day/night auto-switch).
  const [prefersDark, setPrefersDark] = useState(
    () => typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  );

  useEffect(() => {
    if (!window.matchMedia) return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setPrefersDark(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme = store.settings.theme === 'system'
    ? (prefersDark ? 'dark' : 'light')
    : store.settings.theme;
  const isLight = resolvedTheme === 'light';
  const dir = store.settings.langue === 'ar' ? 'rtl' : 'ltr';

  // Keep the <html> element in sync so global/scrollbar styles also respect
  // the theme and text direction.
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedTheme);
    document.documentElement.setAttribute('dir', dir);
    document.documentElement.setAttribute('lang', store.settings.langue);
  }, [resolvedTheme, dir, store.settings.langue]);

  // A cashier account can only reach a limited set of pages. If the stored
  // page isn't one of them (e.g. switched account, or an old session),
  // fall back to the dashboard instead of showing a restricted page.
  useEffect(() => {
    if (store.currentUser && store.currentUser.role === 'caisse' && !CAISSE_ALLOWED_PAGES.includes(store.currentPage)) {
      store.setCurrentPage('dashboard');
    }
  }, [store.currentUser, store.currentPage]);

  if (!store.dbReady) {
    return (
      <div style={{
        height: '100vh', width: '100vw', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: '#101216', color: '#eef0f3', fontFamily: "'Inter', sans-serif",
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{
            width: 40, height: 40, borderRadius: '50%', border: '3px solid #ffffff20', borderTopColor: '#d4a843',
            margin: '0 auto 14px', animation: 'spin 0.8s linear infinite',
          }} />
          <style>{'@keyframes spin { to { transform: rotate(360deg); } }'}</style>
        </div>
      </div>
    );
  }

  if (!store.currentUser) {
    return (
      <I18nProvider lang={store.settings.langue}>
        <div
          dir={dir}
          className={`${isLight ? 'theme-light' : 'theme-dark'} no-print`}
          style={{
            height: '100vh',
            width: '100vw',
            background: 'var(--bg-app)',
            color: 'var(--text-primary)',
            overflow: 'hidden',
            fontFamily: "'Inter', sans-serif",
          }}
        >
          <Login settings={store.settings} login={store.login} />
        </div>
      </I18nProvider>
    );
  }

  return (
    <I18nProvider lang={store.settings.langue}>
      <div
        dir={dir}
        className={`${isLight ? 'theme-light' : 'theme-dark'} no-print`}
        style={{
          display: 'flex',
          height: '100vh',
          width: '100vw',
          background: 'var(--bg-app)',
          color: 'var(--text-primary)',
          overflow: 'hidden',
          fontFamily: "'Inter', sans-serif",
        }}
      >
        {/* Sidebar */}
        <Sidebar
          currentPage={store.currentPage}
          setCurrentPage={store.setCurrentPage}
          settings={store.settings}
          rdvToday={rdvToday}
          rdvAttente={rdvAttente}
          currentUser={store.currentUser}
          logout={store.logout}
        />

        {/* Main Content */}
        <main
          style={{
            flex: 1,
            height: '100vh',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            background: 'var(--bg-app)',
          }}
        >
          {store.currentPage === 'dashboard' && (
            <Dashboard
              clients={store.clients}
              services={store.services}
              coiffeurs={store.coiffeurs}
              rendezVous={store.rendezVous}
              paiements={store.paiements}
              settings={store.settings}
              setCurrentPage={store.setCurrentPage}
              produits={store.produits}
              isAdmin={store.currentUser.role === 'admin'}
            />
          )}
          {store.currentPage === 'quickSale' && (
            <QuickSale
              services={store.services}
              serviceCategories={store.serviceCategories}
              coiffeurs={store.coiffeurs}
              settings={store.settings}
              addRendezVous={store.addRendezVous}
              addPaiement={store.addPaiement}
              produits={store.produits}
              updateProduit={store.updateProduit}
            />
          )}
          {store.currentPage === 'appointments' && (
            <Appointments
              clients={store.clients}
              services={store.services}
              coiffeurs={store.coiffeurs}
              rendezVous={store.rendezVous}
              settings={store.settings}
              addRendezVous={store.addRendezVous}
              updateRendezVous={store.updateRendezVous}
              deleteRendezVous={store.deleteRendezVous}
              addPaiement={store.addPaiement}
              updateClient={store.updateClient}
              produits={store.produits}
              updateProduit={store.updateProduit}
            />
          )}
          {store.currentPage === 'clients' && (
            <Clients
              clients={store.clients}
              rendezVous={store.rendezVous}
              settings={store.settings}
              addClient={store.addClient}
              updateClient={store.updateClient}
              deleteClient={store.deleteClient}
            />
          )}
          {store.currentPage === 'services' && store.currentUser.role === 'admin' && (
            <Services
              services={store.services}
              serviceCategories={store.serviceCategories}
              settings={store.settings}
              produits={store.produits}
              addService={store.addService}
              updateService={store.updateService}
              deleteService={store.deleteService}
              addServiceCategory={store.addServiceCategory}
              updateServiceCategory={store.updateServiceCategory}
              deleteServiceCategory={store.deleteServiceCategory}
            />
          )}
          {store.currentPage === 'barbers' && store.currentUser.role === 'admin' && (
            <Barbers
              coiffeurs={store.coiffeurs}
              rendezVous={store.rendezVous}
              clients={store.clients}
              services={store.services}
              settings={store.settings}
              addCoiffeur={store.addCoiffeur}
              updateCoiffeur={store.updateCoiffeur}
              deleteCoiffeur={store.deleteCoiffeur}
              updateRendezVous={store.updateRendezVous}
              avances={store.avances}
              addAvance={store.addAvance}
              updateAvance={store.updateAvance}
              addPaiement={store.addPaiement}
            />
          )}
          {store.currentPage === 'caisse' && (
            <Caisse
              paiements={store.paiements}
              clients={store.clients}
              rendezVous={store.rendezVous}
              coiffeurs={store.coiffeurs}
              services={store.services}
              settings={store.settings}
              addPaiement={store.addPaiement}
              deletePaiement={store.deletePaiement}
            />
          )}
          {store.currentPage === 'inventory' && store.currentUser.role === 'admin' && (
            <Inventory
              produits={store.produits}
              settings={store.settings}
              addProduit={store.addProduit}
              updateProduit={store.updateProduit}
              deleteProduit={store.deleteProduit}
            />
          )}
          {store.currentPage === 'reports' && store.currentUser.role === 'admin' && (
            <Reports
              clients={store.clients}
              services={store.services}
              coiffeurs={store.coiffeurs}
              rendezVous={store.rendezVous}
              paiements={store.paiements}
              settings={store.settings}
            />
          )}
          {store.currentPage === 'settings' && store.currentUser.role === 'admin' && (
            <SettingsPage
              settings={store.settings}
              updateSettings={store.updateSettings}
              users={store.users}
              currentUser={store.currentUser}
              updateUser={store.updateUser}
            />
          )}
        </main>
      </div>
    </I18nProvider>
  );
}
