// Remote tracking layer — completely separate from the local SQLite
// database, which stays the single source of truth for the app itself.
// This file only ever *sends a copy* of high-level numbers (revenue,
// expenses, appointment count) to Firebase so the owner can check them
// from a phone. If there's no internet, Firestore's built-in offline
// persistence queues the writes locally (in the browser's IndexedDB) and
// flushes them automatically once the connection comes back — nothing
// here ever blocks or depends on the network to keep working.

import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentSingleTabManager,
  doc,
  setDoc,
  increment,
  serverTimestamp,
  collection,
  onSnapshot,
  deleteDoc,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import { getAuth, signInAnonymously, type Auth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: 'AIzaSyA9QoRRpENCy-JJADMJNXkFnuG6CGVSuz8',
  authDomain: 'barberpro-tracking.firebaseapp.com',
  projectId: 'barberpro-tracking',
  storageBucket: 'barberpro-tracking.firebasestorage.app',
  messagingSenderId: '598208417215',
  appId: '1:598208417215:web:d8f3667407f96e8140650a',
  measurementId: 'G-R4RGDDXLFM',
};

let app: FirebaseApp | null = null;
let firestoreDb: Firestore | null = null;
let auth: Auth | null = null;
let signedIn = false;

function getInstances() {
  if (!app) {
    app = initializeApp(firebaseConfig);
    // Offline persistence: writes made with no internet are queued on disk
    // (IndexedDB) and automatically resent the next time the app is online,
    // in order, without any custom retry code needed here.
    firestoreDb = initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentSingleTabManager({}) }),
    });
    auth = getAuth(app);
  }
  return { app, db: firestoreDb!, auth: auth! };
}

// The desktop app writes stats anonymously — it never needs a login
// screen. Real (email/password) sign-in is only used by the separate
// remote dashboard that *reads* this data, so the two stay independent.
async function ensureSignedIn() {
  const { auth } = getInstances();
  if (signedIn || auth.currentUser) {
    signedIn = true;
    return;
  }
  try {
    await signInAnonymously(auth);
    signedIn = true;
  } catch (err) {
    // No internet, or Firebase not reachable — perfectly fine, the app
    // keeps working locally and this will just retry on the next call.
    console.warn('Remote tracking: anonymous sign-in not available yet:', err);
  }
}

function todayKey(): string {
  return new Date().toISOString().split('T')[0];
}

interface StatsDelta {
  revenueDelta?: number;
  expensesDelta?: number;
  appointmentsDelta?: number;
}

// Fire-and-forget: never throws, never awaited by callers, never touches
// local state. Safe to call from anywhere, any number of times.
export function pushStatsDelta(salonId: string, salonName: string, delta: StatsDelta) {
  if (!salonId) return;
  (async () => {
    try {
      await ensureSignedIn();
      const { db } = getInstances();

      await setDoc(
        doc(db, 'salons', salonId),
        { nom: salonName, lastSyncAt: serverTimestamp() },
        { merge: true }
      );

      await setDoc(
        doc(db, 'salons', salonId, 'stats', todayKey()),
        {
          revenue: increment(delta.revenueDelta ?? 0),
          expenses: increment(delta.expensesDelta ?? 0),
          appointments: increment(delta.appointmentsDelta ?? 0),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (err) {
      // Offline persistence already handles the "no internet" case by
      // queueing the write; this only catches genuinely unexpected errors,
      // and we deliberately swallow them so remote tracking can never
      // affect the salon's actual day-to-day use of the app.
      console.warn('Remote tracking sync skipped:', err);
    }
  })();
}

// ---------------------------------------------------------------------
// Mobile booking layer. Two one-way flows on top of the same "fire and
// forget, never block the local app" principle as above:
//   1) The desktop app pushes a *copy* of its services/coiffeurs (so the
//      phone knows what can be booked) and the list of upcoming busy
//      slots (so the phone can avoid double-booking).
//   2) The desktop app listens for appointment requests written by the
//      phone page and inserts them into local SQLite, then deletes the
//      request from Firestore. If the desktop is offline, the requests
//      simply queue in Firestore until it reconnects.
// ---------------------------------------------------------------------

export interface LiveBarber {
  id: string;
  nom: string;
  prenom: string;
  horaires: unknown;
}

export interface LiveService {
  id: string;
  nom: string;
  prix: number;
  duree: number;
  categorie: string;
}

export interface LiveAppointment {
  id: string;
  date: string;
  start: string;
  end: string;
  status: string;
  client: string;
  barberId: string;
  barber: string;
  services: string[];
  price: number;
  paid: boolean;
  method: string;
}

export interface LivePayment {
  date: string;
  amount: number;
  type: 'in' | 'out';
  category: string;
  method: string;
}

export interface LiveSnapshot {
  nom: string;
  devise: string;
  coiffeurs: LiveBarber[];
  services: LiveService[];
  rendezVous: LiveAppointment[];
  paiements: LivePayment[];
}

export function pushLiveSnapshot(salonId: string, snapshot: LiveSnapshot) {
  if (!salonId) return;
  (async () => {
    try {
      await ensureSignedIn();
      const { db } = getInstances();
      await setDoc(doc(db, 'salons', salonId, 'live', 'snapshot'), {
        ...snapshot,
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'salons', salonId), { nom: snapshot.nom, lastSyncAt: serverTimestamp() }, { merge: true });
    } catch (err) {
      console.warn('Live snapshot sync skipped:', err);
    }
  })();
}

export interface AppointmentRequest {
  requestId: string;
  clientNom: string;
  clientTelephone: string;
  coiffeurId: string;
  serviceIds: string[];
  date: string;
  heureDebut: string;
  notes?: string;
}

// Called once, in Electron only, after we know the salonId. Returns an
// unsubscribe function. Every new request document gets handed to
// `onRequest`; the caller is responsible for inserting it locally and
// then calling `deleteAppointmentRequest` once it's safely saved.
export function listenAppointmentRequests(
  salonId: string,
  onRequest: (req: AppointmentRequest) => void
): Unsubscribe | null {
  if (!salonId) return null;
  let unsub: Unsubscribe | null = null;
  (async () => {
    try {
      await ensureSignedIn();
      const { db } = getInstances();
      unsub = onSnapshot(
        collection(db, 'salons', salonId, 'appointmentRequests'),
        snap => {
          snap.docChanges().forEach(change => {
            if (change.type !== 'added') return;
            const data = change.doc.data() as Omit<AppointmentRequest, 'requestId'>;
            onRequest({ ...data, requestId: change.doc.id });
          });
        },
        err => console.warn('Appointment requests listener error:', err)
      );
    } catch (err) {
      console.warn('Could not start appointment requests listener:', err);
    }
  })();
  return () => unsub?.();
}

export function deleteAppointmentRequest(salonId: string, requestId: string) {
  (async () => {
    try {
      const { db } = getInstances();
      await deleteDoc(doc(db, 'salons', salonId, 'appointmentRequests', requestId));
    } catch (err) {
      console.warn('Could not clear processed appointment request:', err);
    }
  })();
}

// --- Remote commands (phone -> desktop, one way) --------------------------
// The phone dashboard only ever *sends* small commands (e.g. "add barber").
// The desktop stays the single source of truth: it applies each command to
// its own local database and then deletes it from the cloud queue.
export interface RemoteCommand {
  commandId: string;
  type: string;
  payload: Record<string, any>;
}

export function listenCommands(
  salonId: string,
  onCommand: (cmd: RemoteCommand) => void
): Unsubscribe | null {
  if (!salonId) return null;
  let unsub: Unsubscribe | null = null;
  (async () => {
    try {
      await ensureSignedIn();
      const { db } = getInstances();
      unsub = onSnapshot(
        collection(db, 'salons', salonId, 'commands'),
        snap => {
          snap.docChanges().forEach(change => {
            if (change.type !== 'added') return;
            const data = change.doc.data() as { type?: string; payload?: Record<string, any> };
            onCommand({ commandId: change.doc.id, type: data.type || '', payload: data.payload || {} });
          });
        },
        err => console.warn('Commands listener error:', err)
      );
    } catch (err) {
      console.warn('Could not start commands listener:', err);
    }
  })();
  return () => unsub?.();
}

export function deleteCommand(salonId: string, commandId: string) {
  (async () => {
    try {
      const { db } = getInstances();
      await deleteDoc(doc(db, 'salons', salonId, 'commands', commandId));
    } catch (err) {
      console.warn('Could not clear processed command:', err);
    }
  })();
}
