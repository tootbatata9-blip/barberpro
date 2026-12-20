// Browser-native storage for the web/PWA version of the app. IndexedDB is
// used instead of SQLite (which needed Electron/Node) or localStorage
// (which caps out around 5-10MB): it works fully offline, has no
// meaningful size limit for an app like this, and is supported by every
// modern mobile and desktop browser — exactly what's needed for "works
// on the phone, works without internet".
//
// The whole app's data is kept as a single JSON blob under one key, the
// same way the SQLite version did a full-snapshot replace on every save.
// This keeps the rest of the app (useStore.ts and every component) not
// having to know or care how persistence works underneath.

const DB_NAME = 'barberpro';
const DB_VERSION = 1;
const STORE_NAME = 'appdata';
const DATA_KEY = 'main';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadAppData<T>(): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(DATA_KEY);
    req.onsuccess = () => resolve((req.result as T) ?? null);
    req.onerror = () => reject(req.error);
  });
}

export async function saveAppData<T>(data: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(data, DATA_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function isIndexedDbAvailable(): boolean {
  return typeof window !== 'undefined' && 'indexedDB' in window;
}
