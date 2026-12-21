import { useState, useCallback, useEffect, useRef } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { Client, Service, Coiffeur, RendezVous, Paiement, SalonSettings, AppPage, ServiceCategorie, AppUser, Avance, Produit } from '../types';
import { pushStatsDelta, pushLiveSnapshot, listenAppointmentRequests, deleteAppointmentRequest, listenCommands, deleteCommand, type AppointmentRequest } from '../lib/firebase';
import {
  initialClients,
  initialServices,
  initialCoiffeurs,
  initialRendezVous,
  initialPaiements,
  initialSettings,
  initialServiceCategories,
  initialUsers,
  initialAvances,
  initialProduits,
} from '../data/initialData';

const STORAGE_KEY = 'coiffeur_data_v1';
const SESSION_KEY = 'coiffeur_session_v1';

declare global {
  interface Window {
    electronAPI?: {
      isElectron: boolean;
      dbLoadAll: () => Promise<any>;
      dbSaveAll: (data: any) => Promise<{ ok: boolean }>;
      dbIsEmpty: () => Promise<boolean>;
      dbMigrateFromLocalStorage: (data: any) => Promise<{ ok: boolean }>;
    };
  }
}

interface PersistedData {
  clients: Client[];
  services: Service[];
  coiffeurs: Coiffeur[];
  rendezVous: RendezVous[];
  paiements: Paiement[];
  settings: SalonSettings;
  serviceCategories: ServiceCategorie[];
  users: AppUser[];
  avances: Avance[];
  produits: Produit[];
}

function loadPersisted(): Partial<PersistedData> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function loadSession(): string | null {
  try {
    return localStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

// When running inside the packaged desktop app, window.electronAPI is
// injected by electron/preload.js and everything is backed by a real
// SQLite database file on disk. When running in a plain browser (e.g.
// `npm run dev` without Electron), it's undefined and the app transparently
// falls back to localStorage.
function isElectron(): boolean {
  return typeof window !== 'undefined' && !!window.electronAPI?.isElectron;
}

export function useStore() {
  // Seed the very first render from localStorage (if anything was ever
  // saved there, e.g. by a previous version of the app). This is only a
  // starting point for a fast, flicker-free first paint — if we're running
  // in Electron, it gets replaced by the authoritative SQLite copy a
  // moment later (see the effect below), and any leftover localStorage
  // data from before this update gets migrated into SQLite automatically
  // instead of being discarded.
  const persisted = loadPersisted();

  const [currentPage, setCurrentPage] = useState<AppPage>('dashboard');
  const [clients, setClients] = useState<Client[]>(persisted.clients ?? initialClients);
  const [services, setServices] = useState<Service[]>(persisted.services ?? initialServices);
  const [coiffeurs, setCoiffeurs] = useState<Coiffeur[]>(persisted.coiffeurs ?? initialCoiffeurs);
  const [rendezVous, setRendezVous] = useState<RendezVous[]>(persisted.rendezVous ?? initialRendezVous);
  const [paiements, setPaiements] = useState<Paiement[]>(persisted.paiements ?? initialPaiements);
  const [settings, setSettings] = useState<SalonSettings>({ ...initialSettings, ...(persisted.settings ?? {}) });
  const [serviceCategories, setServiceCategories] = useState<ServiceCategorie[]>(
    persisted.serviceCategories ?? initialServiceCategories
  );
  const [users, setUsers] = useState<AppUser[]>(persisted.users ?? initialUsers);
  const [avances, setAvances] = useState<Avance[]>(persisted.avances ?? initialAvances);
  const [produits, setProduits] = useState<Produit[]>(persisted.produits ?? initialProduits);

  // True once we know we have the real, authoritative copy of the data
  // (either "we're in the browser and localStorage IS the source of
  // truth", or "we're in Electron and we've finished reading/migrating
  // SQLite"). Persistence writes are held off until this is true so we
  // never overwrite the database with incomplete startup state.
  const [dbReady, setDbReady] = useState(!isElectron());

  // Auth session: kept separate from the app-data blob so a logout doesn't
  // ever risk touching the salon's actual data.
  const [currentUserId, setCurrentUserId] = useState<string | null>(() => loadSession());
  const currentUser = users.find(u => u.id === currentUserId) ?? null;

  // One-time startup: on Electron, load (and if needed, migrate) the real
  // SQLite database, then hand its contents to React state.
  useEffect(() => {
    if (!isElectron()) return;
    let cancelled = false;

    (async () => {
      try {
        const empty = await window.electronAPI!.dbIsEmpty();
        if (empty && persisted && Object.keys(persisted).length > 0) {
          // First run after upgrading from the localStorage-only version:
          // carry the salon's existing data into SQLite instead of losing it.
          await window.electronAPI!.dbMigrateFromLocalStorage(persisted);
        }
        const data = await window.electronAPI!.dbLoadAll();
        if (cancelled) return;

        if (data.settings) {
          setClients(data.clients ?? []);
          setServices(data.services ?? []);
          setCoiffeurs(data.coiffeurs ?? []);
          setRendezVous(data.rendezVous ?? []);
          setPaiements(data.paiements ?? []);
          setSettings({ ...initialSettings, ...data.settings });
          setServiceCategories(data.serviceCategories ?? []);
          setUsers(data.users && data.users.length > 0 ? data.users : initialUsers);
          setAvances(data.avances ?? []);
          setProduits(data.produits ?? []);
        } else {
          // Brand new install, nothing to migrate: write the current
          // (default) state into SQLite so the database isn't left empty.
          await window.electronAPI!.dbSaveAll({
            clients, services, coiffeurs, rendezVous, paiements, settings,
            serviceCategories, users, avances, produits,
          });
        }
      } catch (err) {
        console.error('Failed to load SQLite database, falling back to in-memory state:', err);
      } finally {
        if (!cancelled) setDbReady(true);
      }
    })();

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist whenever data changes: to the SQLite database via IPC when
  // running in Electron, or to localStorage as a fallback in the browser.
  useEffect(() => {
    if (!dbReady) return;
    const data: PersistedData = { clients, services, coiffeurs, rendezVous, paiements, settings, serviceCategories, users, avances, produits };
    if (isElectron()) {
      window.electronAPI!.dbSaveAll(data).catch(err => console.error('Failed to save to SQLite:', err));
    } else {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch {
        // ignore storage errors (e.g. quota exceeded)
      }
    }
  }, [dbReady, clients, services, coiffeurs, rendezVous, paiements, settings, serviceCategories, users, avances, produits]);

  // Generate a stable salon ID once, purely for the optional remote
  // tracking dashboard (see src/lib/firebase.ts). This never affects the
  // local database — if it's never set, remote sync is simply skipped.
  useEffect(() => {
    if (dbReady && !settings.salonId) {
      setSettings(s => (s.salonId ? s : { ...s, salonId: uuidv4() }));
    }
  }, [dbReady, settings.salonId]);

  useEffect(() => {
    try {
      if (currentUserId) localStorage.setItem(SESSION_KEY, currentUserId);
      else localStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore storage errors
    }
  }, [currentUserId]);

  // Auth
  const login = useCallback((username: string, password: string): boolean => {
    const found = users.find(u => u.username.trim().toLowerCase() === username.trim().toLowerCase() && u.password === password);
    if (found) {
      setCurrentUserId(found.id);
      return true;
    }
    return false;
  }, [users]);
  const logout = useCallback(() => {
    setCurrentUserId(null);
    setCurrentPage('dashboard');
  }, []);
  const addUser = useCallback((user: AppUser) => {
    setUsers(prev => [...prev, user]);
  }, []);
  const updateUser = useCallback((user: AppUser) => {
    setUsers(prev => prev.map(u => u.id === user.id ? user : u));
  }, []);
  const deleteUser = useCallback((id: string) => {
    setUsers(prev => prev.filter(u => u.id !== id));
  }, []);

  // Clients
  const addClient = useCallback((client: Client) => {
    setClients(prev => [...prev, client]);
  }, []);
  const updateClient = useCallback((client: Client) => {
    setClients(prev => prev.map(c => c.id === client.id ? client : c));
  }, []);
  const deleteClient = useCallback((id: string) => {
    setClients(prev => prev.filter(c => c.id !== id));
  }, []);

  // Services
  const addService = useCallback((service: Service) => {
    setServices(prev => [...prev, service]);
  }, []);
  const updateService = useCallback((service: Service) => {
    setServices(prev => prev.map(s => s.id === service.id ? service : s));
  }, []);
  const deleteService = useCallback((id: string) => {
    setServices(prev => prev.filter(s => s.id !== id));
  }, []);

  // Service Categories
  const addServiceCategory = useCallback((categorie: ServiceCategorie) => {
    setServiceCategories(prev => [...prev, categorie]);
  }, []);
  const updateServiceCategory = useCallback((categorie: ServiceCategorie) => {
    setServiceCategories(prev => prev.map(c => c.id === categorie.id ? categorie : c));
  }, []);
  const deleteServiceCategory = useCallback((id: string) => {
    setServiceCategories(prev => prev.filter(c => c.id !== id));
  }, []);

  // Coiffeurs
  const addCoiffeur = useCallback((coiffeur: Coiffeur) => {
    setCoiffeurs(prev => [...prev, coiffeur]);
  }, []);
  const updateCoiffeur = useCallback((coiffeur: Coiffeur) => {
    setCoiffeurs(prev => prev.map(c => c.id === coiffeur.id ? coiffeur : c));
  }, []);
  const deleteCoiffeur = useCallback((id: string) => {
    setCoiffeurs(prev => prev.filter(c => c.id !== id));
  }, []);

  // RendezVous
  const addRendezVous = useCallback((rdv: RendezVous) => {
    setRendezVous(prev => [...prev, rdv]);
    if (settings.salonId) pushStatsDelta(settings.salonId, settings.nom, { appointmentsDelta: 1 });
  }, [settings.salonId, settings.nom]);
  const updateRendezVous = useCallback((rdv: RendezVous) => {
    setRendezVous(prev => prev.map(r => r.id === rdv.id ? rdv : r));
  }, []);
  const deleteRendezVous = useCallback((id: string) => {
    setRendezVous(prev => prev.filter(r => r.id !== id));
  }, []);

  // Paiements
  const addPaiement = useCallback((paiement: Paiement) => {
    setPaiements(prev => [...prev, paiement]);
    if (settings.salonId) {
      pushStatsDelta(settings.salonId, settings.nom, {
        revenueDelta: paiement.type === 'entree' ? paiement.montant : 0,
        expensesDelta: paiement.type === 'sortie' ? paiement.montant : 0,
      });
    }
  }, [settings.salonId, settings.nom]);
  const updatePaiement = useCallback((paiement: Paiement) => {
    setPaiements(prev => prev.map(p => p.id === paiement.id ? paiement : p));
  }, []);
  const deletePaiement = useCallback((id: string) => {
    setPaiements(prev => prev.filter(p => p.id !== id));
  }, []);

  // Avances (salary advances given to barbers)
  const addAvance = useCallback((avance: Avance) => {
    setAvances(prev => [...prev, avance]);
  }, []);
  const updateAvance = useCallback((avance: Avance) => {
    setAvances(prev => prev.map(a => a.id === avance.id ? avance : a));
  }, []);
  const deleteAvance = useCallback((id: string) => {
    setAvances(prev => prev.filter(a => a.id !== id));
  }, []);

  // Produits (inventory)
  const addProduit = useCallback((produit: Produit) => {
    setProduits(prev => [...prev, produit]);
  }, []);
  const updateProduit = useCallback((produit: Produit) => {
    setProduits(prev => prev.map(p => p.id === produit.id ? produit : p));
  }, []);
  const deleteProduit = useCallback((id: string) => {
    setProduits(prev => prev.filter(p => p.id !== id));
  }, []);

  // Settings
  const updateSettings = useCallback((newSettings: SalonSettings) => {
    setSettings(newSettings);
  }, []);

  // --- Mobile booking sync -------------------------------------------
  // 1) Keep Firestore's copy of "what can be booked + what's already
  //    taken" up to date so the phone page can render a working form
  //    without double-booking. Debounced so rapid local edits (e.g.
  //    typing in a settings field) don't spam Firestore.
  useEffect(() => {
    if (!dbReady || !settings.salonId) return;
    const salonId = settings.salonId;
    const timer = setTimeout(() => {
      const iso = (ms: number) => new Date(ms).toISOString().split('T')[0];
      const now = Date.now();
      const rdvFrom = iso(now - 7 * 86400000);
      const payFrom = iso(now - 45 * 86400000);
      const barberOf = (id: string) => coiffeurs.find(c => c.id === id);
      const clientName = (id: string) => {
        if (id === 'passager') return 'زبون عابر';
        const c = clients.find(x => x.id === id);
        return c ? `${c.prenom} ${c.nom}`.trim() : 'زبون';
      };
      const appointments = rendezVous
        .filter(r => r.date >= rdvFrom)
        .sort((a, b) => `${a.date}${a.heureDebut}`.localeCompare(`${b.date}${b.heureDebut}`))
        .slice(-400)
        .map(r => {
          const b = barberOf(r.coiffeurId);
          return {
            id: r.id,
            date: r.date,
            start: r.heureDebut,
            end: r.heureFin,
            status: r.statut,
            client: clientName(r.clientId),
            barberId: r.coiffeurId,
            barber: b ? `${b.prenom} ${b.nom}`.trim() : '',
            services: r.serviceIds.map(id => services.find(s => s.id === id)?.nom ?? '').filter(Boolean),
            price: r.prixTotal,
            paid: r.paye,
            method: r.methodePaiement ?? '',
          };
        });
      const payments = paiements
        .filter(p => p.date >= payFrom && p.type !== 'retrait')
        .slice(-1000)
        .map(p => ({
          date: p.date,
          amount: p.montant,
          type: p.type === 'entree' ? ('in' as const) : ('out' as const),
          category: p.categorie ?? '',
          method: p.methode ?? '',
        }));
      pushLiveSnapshot(salonId, {
        nom: settings.nom,
        devise: settings.devise,
        coiffeurs: coiffeurs
          .filter(c => c.actif)
          .map(c => ({ id: c.id, nom: c.nom, prenom: c.prenom, horaires: c.horaires })),
        services: services
          .filter(s => s.actif)
          .map(s => ({ id: s.id, nom: s.nom, prix: s.prix, duree: s.duree, categorie: s.categorie })),
        rendezVous: appointments,
        paiements: payments,
      });
    }, 3000);
    return () => clearTimeout(timer);
  }, [dbReady, settings.salonId, settings.nom, settings.devise, services, coiffeurs, rendezVous, clients, paiements]);

  // 2) Listen for appointments booked from the phone and insert them
  //    locally, exactly like a staff member adding them from the
  //    desktop UI would — same client/appointment records, no separate
  //    "pending" state. Only runs in the packaged desktop app so a dev
  //    browser tab and the real app never race to process the same
  //    request twice.
  useEffect(() => {
    if (!dbReady || !settings.salonId || !isElectron()) return;
    const salonId = settings.salonId;

    const addMinutes = (time: string, minutes: number) => {
      const [h, m] = time.split(':').map(Number);
      const total = h * 60 + m + minutes;
      const fh = Math.floor(total / 60) % 24;
      const fm = total % 60;
      return `${String(fh).padStart(2, '0')}:${String(fm).padStart(2, '0')}`;
    };

    const handleRequest = (req: AppointmentRequest) => {
      setClients(prevClients => {
        let client = prevClients.find(c => c.telephone.trim() === req.clientTelephone.trim());
        let nextClients = prevClients;
        if (!client) {
          const [prenom, ...rest] = req.clientNom.trim().split(' ');
          client = {
            id: uuidv4(),
            nom: rest.join(' ') || prenom,
            prenom: rest.length ? prenom : '',
            telephone: req.clientTelephone,
            dateInscription: new Date().toISOString(),
            totalVisites: 0,
            totalDepense: 0,
            fidelitePoints: 0,
          };
          nextClients = [...prevClients, client];
        }

        setServices(prevServices => {
          const chosen = prevServices.filter(s => req.serviceIds.includes(s.id));
          const dureeTotale = chosen.reduce((sum, s) => sum + s.duree, 0) || 30;
          const prixTotal = chosen.reduce((sum, s) => sum + s.prix, 0);

          const rdv: RendezVous = {
            id: uuidv4(),
            clientId: client!.id,
            coiffeurId: req.coiffeurId,
            serviceIds: req.serviceIds,
            date: req.date,
            heureDebut: req.heureDebut,
            heureFin: addMinutes(req.heureDebut, dureeTotale),
            statut: 'confirme',
            notes: req.notes ? `${req.notes} (حجز من الهاتف)` : 'حجز من الهاتف',
            prixTotal,
            paye: false,
            dateCreation: new Date().toISOString(),
          };

          setRendezVous(prevRdv => [...prevRdv, rdv]);
          if (salonId) pushStatsDelta(salonId, settings.nom, { appointmentsDelta: 1 });
          deleteAppointmentRequest(salonId, req.requestId);

          return prevServices;
        });

        return nextClients;
      });
    };

    const unsubscribe = listenAppointmentRequests(salonId, handleRequest);
    return () => unsubscribe?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dbReady, settings.salonId]);

  // Commands sent from the phone dashboard (one way: phone -> desktop).
  // Each command becomes a normal local record, then is removed from the
  // cloud queue. The command id doubles as the record id so a command that
  // gets delivered twice can never create a duplicate.
  const categoriesRef = useRef(serviceCategories);
  categoriesRef.current = serviceCategories;
  useEffect(() => {
    if (!dbReady) return;
    const salonId = settings.salonId;
    if (!salonId) return;
    const day = { debut: '09:00', fin: '19:00', actif: true };
    const unsubscribe = listenCommands(salonId, cmd => {
      const p = cmd.payload;
      const id = `cmd-${cmd.commandId}`;
      if (cmd.type === 'addCoiffeur') {
        const coiffeur: Coiffeur = {
          id,
          nom: String(p.nom || '').slice(0, 80),
          prenom: String(p.prenom || '').slice(0, 80),
          telephone: String(p.telephone || '').slice(0, 30),
          specialites: [],
          horaires: {
            lundi: day, mardi: day, mercredi: day, jeudi: day, vendredi: day,
            samedi: day, dimanche: { ...day, actif: false },
          },
          actif: true,
          commission: Math.min(100, Math.max(0, Number(p.commission) || 0)),
          totalRevenu: 0,
        };
        setCoiffeurs(prev => (prev.some(c => c.id === id) ? prev : [...prev, coiffeur]));
      } else if (cmd.type === 'addService') {
        const service: Service = {
          id,
          nom: String(p.nom || '').slice(0, 120),
          description: String(p.description || '').slice(0, 300),
          prix: Math.max(0, Number(p.prix) || 0),
          duree: Math.max(5, Number(p.duree) || 30),
          categorie: categoriesRef.current[0]?.id ?? '',
          couleur: '#d4a843',
          actif: true,
          ...(p.commissionService !== undefined && p.commissionService !== '' && Number.isFinite(Number(p.commissionService))
            ? { commissionService: Math.min(100, Math.max(0, Number(p.commissionService))) }
            : {}),
        };
        setServices(prev => (prev.some(s => s.id === id) ? prev : [...prev, service]));
      }
      deleteCommand(salonId, cmd.commandId);
    });
    return () => unsubscribe?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dbReady, settings.salonId]);

  return {
    dbReady,
    currentPage,
    setCurrentPage,
    clients,
    addClient,
    updateClient,
    deleteClient,
    services,
    addService,
    updateService,
    deleteService,
    serviceCategories,
    addServiceCategory,
    updateServiceCategory,
    deleteServiceCategory,
    coiffeurs,
    addCoiffeur,
    updateCoiffeur,
    deleteCoiffeur,
    rendezVous,
    addRendezVous,
    updateRendezVous,
    deleteRendezVous,
    paiements,
    addPaiement,
    updatePaiement,
    deletePaiement,
    avances,
    addAvance,
    updateAvance,
    deleteAvance,
    produits,
    addProduit,
    updateProduit,
    deleteProduit,
    settings,
    updateSettings,
    users,
    currentUser,
    login,
    logout,
    addUser,
    updateUser,
    deleteUser,
  };
}
