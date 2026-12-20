import { Client, Service, Coiffeur, RendezVous, Paiement, SalonSettings, ServiceCategorie, AppUser, Avance, Produit } from '../types';

// All demo/fake data has been removed. The app now starts completely empty
// so the salon owner only ever sees their own real data.

export const initialClients: Client[] = [];

export const initialServiceCategories: ServiceCategorie[] = [];

export const initialServices: Service[] = [];

export const initialCoiffeurs: Coiffeur[] = [];

export const initialRendezVous: RendezVous[] = [];

export const initialPaiements: Paiement[] = [];

export const initialAvances: Avance[] = [];

export const initialProduits: Produit[] = [];

// Two default accounts: one full-access admin, one restricted cashier
// account for staff who only handle appointments/checkout/cash register.
// The admin can change these credentials at any time from Settings.
export const initialUsers: AppUser[] = [
  { id: 'admin-default', username: 'admin', password: 'admin123', role: 'admin', nom: 'Administrateur' },
  { id: 'caisse-default', username: 'caisse', password: 'caisse123', role: 'caisse', nom: 'Caissier' },
];

const defaultHoraires = {
  lundi: { debut: '09:00', fin: '19:00', actif: true },
  mardi: { debut: '09:00', fin: '19:00', actif: true },
  mercredi: { debut: '09:00', fin: '19:00', actif: true },
  jeudi: { debut: '09:00', fin: '19:00', actif: true },
  vendredi: { debut: '09:00', fin: '19:00', actif: true },
  samedi: { debut: '09:00', fin: '19:00', actif: true },
  dimanche: { debut: '09:00', fin: '13:00', actif: false },
};

export const initialSettings: SalonSettings = {
  nom: 'Système de Coiffeur',
  adresse: '',
  telephone: '',
  email: '',
  siret: '',
  devise: 'DA',
  langue: 'fr',
  theme: 'system',
  horaires: defaultHoraires,
  couleurPrimaire: '#3b82f6',
  logoText: '✂️',
  messageAccueil: 'Bienvenue chez nous !',
};
