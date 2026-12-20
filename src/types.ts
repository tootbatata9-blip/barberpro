export type AppPage = 
  | 'dashboard'
  | 'quickSale'
  | 'appointments'
  | 'clients'
  | 'services'
  | 'barbers'
  | 'caisse'
  | 'inventory'
  | 'reports'
  | 'settings';

export type Langue = 'fr' | 'ar';
export type Theme = 'dark' | 'light' | 'system';

export type UserRole = 'admin' | 'caisse';

export interface AppUser {
  id: string;
  username: string;
  password: string;
  role: UserRole;
  nom: string;
}

export interface Client {
  id: string;
  nom: string;
  prenom: string;
  telephone: string;
  dateNaissance?: string;
  notes?: string;
  dateInscription: string;
  totalVisites: number;
  totalDepense: number;
  fidelitePoints: number;
}

export interface ServiceCategorie {
  id: string;
  label: string;
  color: string;
  emoji: string;
}

export interface Service {
  id: string;
  nom: string;
  description: string;
  prix: number;
  duree: number; // minutes
  categorie: string;
  couleur: string;
  actif: boolean;
  // Optional: some services consume stock from inventory (e.g. a protein
  // treatment uses product), others don't (e.g. a plain haircut). Off by
  // default so this never affects services that don't use products.
  consommeStock?: boolean;
  // Optional commission rate (%) specific to this service. Only used when
  // the salon's commission mode is 'service'; otherwise the barber's rate applies.
  commissionService?: number;
  produitsConsommes?: { produitId: string; quantite: number }[];
  // When false, this service/product's price is excluded from the
  // barber's commission calculation (e.g. drinks/coffee the barber sells
  // on the side — they keep the full price, no commission split). Defaults
  // to true (commission applies) so existing services are unaffected.
  partCommission?: boolean;
}

// A physical product tracked in inventory (shampoo, coloring, wax, etc.)
export interface Produit {
  id: string;
  nom: string;
  quantiteStock: number;
  unite: string; // e.g. 'ml', 'g', 'pièce'
  seuilAlerte: number; // low-stock warning threshold
  actif: boolean;
}

export interface Coiffeur {
  id: string;
  nom: string;
  prenom: string;
  telephone: string;
  specialites: string[];
  horaires: {
    lundi: { debut: string; fin: string; actif: boolean };
    mardi: { debut: string; fin: string; actif: boolean };
    mercredi: { debut: string; fin: string; actif: boolean };
    jeudi: { debut: string; fin: string; actif: boolean };
    vendredi: { debut: string; fin: string; actif: boolean };
    samedi: { debut: string; fin: string; actif: boolean };
    dimanche: { debut: string; fin: string; actif: boolean };
  };
  photo?: string;
  actif: boolean;
  commission: number; // percentage of the service price the barber takes (e.g. 50 = 50%)
  totalRevenu: number;
}

export type StatutRDV = 'attente' | 'confirme' | 'en_cours' | 'termine' | 'annule' | 'absent';

export interface RendezVous {
  id: string;
  clientId: string;
  coiffeurId: string;
  serviceIds: string[];
  date: string;
  heureDebut: string;
  heureFin: string;
  statut: StatutRDV;
  notes?: string;
  prixTotal: number;
  paye: boolean;
  methodePaiement?: 'especes' | 'virement' | 'cheque';
  dateCreation: string;
  // Whether the barber has already physically withdrawn/collected their
  // commission cut for this specific appointment. Separate from `paye`
  // (which only means the client has paid), so the salon can track what
  // is still owed to the barber vs. what has already been handed over.
  coiffeurPaye?: boolean;
}

export interface Paiement {
  id: string;
  rendezVousId?: string;
  clientId?: string;
  montant: number;
  methode: 'especes' | 'virement' | 'cheque';
  date: string;
  description: string;
  type: 'entree' | 'sortie';
  categorie: string;
}

// A cash advance given to a barber against future/already-earned commission
// (e.g. they need money before payday). It's deducted from what they're
// owed the next time their earnings are settled/withdrawn.
export interface Avance {
  id: string;
  coiffeurId: string;
  montant: number;
  date: string;
  motif: string;
  // Set to true once this advance has been factored into a withdrawal
  // settlement (i.e. deducted from the barber's commission payout).
  reglee: boolean;
  // How urgently this advance is expected to be settled — purely
  // informational (the actual deduction logic is unaffected), so the
  // owner can tell "must be settled today" apart from "can wait a month".
  periode?: 'jour' | 'semaine' | 'mois';
}

export interface SalonSettings {
  nom: string;
  adresse: string;
  telephone: string;
  email: string;
  siret: string;
  devise: string;
  langue: Langue;
  theme: Theme;
  horaires: {
    [key: string]: { debut: string; fin: string; actif: boolean };
  };
  couleurPrimaire: string;
  logoText: string;
  // Custom uploaded logo (base64 data URL). When set, this replaces the
  // scissors icon everywhere the salon's mark is shown.
  logo?: string;
  messageAccueil: string;
  // Stable, random ID generated once per installation, used only to group
  // this salon's data in the optional remote-tracking dashboard. Never
  // used for anything local — the app works identically with or without it.
  salonId?: string;
  // Which rate decides the barber's cut: the barber's own rate (default)
  // or the rate set on each service.
  commissionMode?: 'barber' | 'service';
  // Electronic cash drawer, opened automatically on "Collect". Connects
  // either through a network receipt printer (raw ESC/POS over TCP, the
  // usual setup) or a serial/USB COM port.
  cashDrawer?: {
    enabled: boolean;
    connectionType: 'network' | 'serial';
    ip?: string;
    port?: number;
    comPort?: string;
    baudRate?: number;
  };
}
