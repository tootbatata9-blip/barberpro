// Real, on-disk SQLite database for BarberPro.
//
// Design goals:
//  - A genuine relational database (real tables, real columns, a real .db
//    file on disk) — not just a JSON blob wearing a SQLite costume.
//  - Zero risk to the rest of the app: the renderer (React/useStore.ts)
//    keeps working with the exact same in-memory shape it always has.
//    Every mutation just re-syncs the full snapshot into these tables
//    inside a single transaction, so nothing can end up half-written.
//  - Safe upgrade path: if a customer already has data in localStorage
//    from before this update, it gets imported into SQLite automatically
//    the first time the new version runs (see migrateFromLocalStorage).

const path = require('path');
const fs = require('fs');
const { app } = require('electron');
const Database = require('better-sqlite3');

let db = null;

function getDbPath() {
  const dir = app.getPath('userData');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'barberpro.db');
}

// Declarative per-table config: which JS object keys become columns, which
// of those columns hold nested data (arrays/objects) that must be
// JSON-encoded to fit in a SQLite column, and which are booleans (SQLite
// has no boolean type, so they're stored as 0/1).
const TABLES = {
  clients: {
    columns: ['id', 'nom', 'prenom', 'telephone', 'email', 'notes', 'totalVisites', 'totalDepense', 'fidelitePoints', 'dateCreation'],
    json: [],
    bool: [],
  },
  service_categories: {
    columns: ['id', 'nom', 'ordre'],
    json: [],
    bool: [],
  },
  services: {
    columns: ['id', 'nom', 'description', 'prix', 'duree', 'categorie', 'couleur', 'actif', 'consommeStock', 'produitsConsommes', 'partCommission', 'commissionService'],
    json: ['produitsConsommes'],
    bool: ['actif', 'consommeStock'],
    nullableBool: ['partCommission'],
  },
  coiffeurs: {
    columns: ['id', 'nom', 'prenom', 'telephone', 'specialites', 'horaires', 'photo', 'commission', 'actif'],
    json: ['specialites', 'horaires'],
    bool: ['actif'],
  },
  rendez_vous: {
    columns: ['id', 'clientId', 'coiffeurId', 'serviceIds', 'date', 'heureDebut', 'heureFin', 'statut', 'notes', 'prixTotal', 'paye', 'methodePaiement', 'dateCreation', 'coiffeurPaye'],
    json: ['serviceIds'],
    bool: ['paye', 'coiffeurPaye'],
  },
  paiements: {
    columns: ['id', 'rendezVousId', 'clientId', 'montant', 'methode', 'date', 'description', 'type', 'categorie'],
    json: [],
    bool: [],
  },
  avances: {
    columns: ['id', 'coiffeurId', 'montant', 'date', 'motif', 'reglee'],
    json: [],
    bool: ['reglee'],
  },
  produits: {
    columns: ['id', 'nom', 'quantiteStock', 'unite', 'seuilAlerte', 'actif'],
    json: [],
    bool: ['actif'],
  },
  users: {
    columns: ['id', 'username', 'password', 'role', 'nom'],
    json: [],
    bool: [],
  },
};

// Maps the camelCase keys used in the app's JS data blob to the snake_case
// SQLite table names above.
const DATA_KEY_TO_TABLE = {
  clients: 'clients',
  serviceCategories: 'service_categories',
  services: 'services',
  coiffeurs: 'coiffeurs',
  rendezVous: 'rendez_vous',
  paiements: 'paiements',
  avances: 'avances',
  produits: 'produits',
  users: 'users',
};

function initDb() {
  if (db) return db;
  db = new Database(getDbPath());
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS clients (
      id TEXT PRIMARY KEY, nom TEXT, prenom TEXT, telephone TEXT, email TEXT,
      notes TEXT, totalVisites INTEGER, totalDepense REAL, fidelitePoints REAL,
      dateCreation TEXT
    );
    CREATE TABLE IF NOT EXISTS service_categories (
      id TEXT PRIMARY KEY, nom TEXT, ordre INTEGER
    );
    CREATE TABLE IF NOT EXISTS services (
      id TEXT PRIMARY KEY, nom TEXT, description TEXT, prix REAL, duree INTEGER,
      categorie TEXT, couleur TEXT, actif INTEGER, consommeStock INTEGER,
      produitsConsommes TEXT, partCommission INTEGER, commissionService REAL
    );
    CREATE TABLE IF NOT EXISTS coiffeurs (
      id TEXT PRIMARY KEY, nom TEXT, prenom TEXT, telephone TEXT,
      specialites TEXT, horaires TEXT, photo TEXT, commission REAL, actif INTEGER
    );
    CREATE TABLE IF NOT EXISTS rendez_vous (
      id TEXT PRIMARY KEY, clientId TEXT, coiffeurId TEXT, serviceIds TEXT,
      date TEXT, heureDebut TEXT, heureFin TEXT, statut TEXT, notes TEXT,
      prixTotal REAL, paye INTEGER, methodePaiement TEXT, dateCreation TEXT,
      coiffeurPaye INTEGER
    );
    CREATE TABLE IF NOT EXISTS paiements (
      id TEXT PRIMARY KEY, rendezVousId TEXT, clientId TEXT, montant REAL,
      methode TEXT, date TEXT, description TEXT, type TEXT, categorie TEXT
    );
    CREATE TABLE IF NOT EXISTS avances (
      id TEXT PRIMARY KEY, coiffeurId TEXT, montant REAL, date TEXT, motif TEXT, reglee INTEGER
    );
    CREATE TABLE IF NOT EXISTS produits (
      id TEXT PRIMARY KEY, nom TEXT, quantiteStock REAL, unite TEXT, seuilAlerte REAL, actif INTEGER
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, username TEXT, password TEXT, role TEXT, nom TEXT
    );
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_rdv_date ON rendez_vous(date);
    CREATE INDEX IF NOT EXISTS idx_rdv_coiffeur ON rendez_vous(coiffeurId);
    CREATE INDEX IF NOT EXISTS idx_paiements_date ON paiements(date);
  `);

  const existingCols = db.prepare(`PRAGMA table_info(services)`).all().map(c => c.name);
  if (!existingCols.includes('partCommission')) {
    db.exec(`ALTER TABLE services ADD COLUMN partCommission INTEGER`);
  }
  if (!existingCols.includes('commissionService')) {
    db.exec(`ALTER TABLE services ADD COLUMN commissionService REAL`);
  }

  return db;
}

function getDb() {
  return db || initDb();
}

function toRow(obj, cfg) {
  const row = {};
  cfg.columns.forEach(col => {
    let v = obj[col];
    if (cfg.json.includes(col)) {
      v = JSON.stringify(v ?? null);
    } else if (cfg.bool.includes(col)) {
      v = v ? 1 : 0;
    } else if (cfg.nullableBool && cfg.nullableBool.includes(col)) {
      v = v === undefined ? null : (v ? 1 : 0);
    }
    row[col] = v === undefined ? null : v;
  });
  return row;
}

function fromRow(row, cfg) {
  const obj = { ...row };
  cfg.json.forEach(col => {
    try { obj[col] = row[col] ? JSON.parse(row[col]) : undefined; } catch { obj[col] = undefined; }
  });
  cfg.bool.forEach(col => { obj[col] = !!row[col]; });
  if (cfg.nullableBool) {
    cfg.nullableBool.forEach(col => { obj[col] = row[col] === null ? undefined : !!row[col]; });
  }
  return obj;
}

function saveTable(database, tableName, rows) {
  const cfg = TABLES[tableName];
  database.prepare(`DELETE FROM ${tableName}`).run();
  if (!rows || !rows.length) return;
  const stmt = database.prepare(
    `INSERT INTO ${tableName} (${cfg.columns.join(',')}) VALUES (${cfg.columns.map(c => '@' + c).join(',')})`
  );
  rows.forEach(r => stmt.run(toRow(r, cfg)));
}

function loadTable(database, tableName) {
  const cfg = TABLES[tableName];
  return database.prepare(`SELECT * FROM ${tableName}`).all().map(r => fromRow(r, cfg));
}

// Replaces the full contents of every table with the given snapshot, all
// inside one transaction (so a crash mid-save can never leave a half
// written / inconsistent database).
function saveAll(data) {
  const database = getDb();
  const tx = database.transaction(() => {
    Object.entries(DATA_KEY_TO_TABLE).forEach(([dataKey, tableName]) => {
      saveTable(database, tableName, data[dataKey]);
    });
    database.prepare(
      'INSERT INTO settings (id, data) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data'
    ).run(JSON.stringify(data.settings || {}));
  });
  tx();
  return { ok: true };
}

function loadAll() {
  const database = getDb();
  const settingsRow = database.prepare('SELECT data FROM settings WHERE id = 1').get();
  const result = { settings: settingsRow ? JSON.parse(settingsRow.data) : null };
  Object.entries(DATA_KEY_TO_TABLE).forEach(([dataKey, tableName]) => {
    result[dataKey] = loadTable(database, tableName);
  });
  return result;
}

// True only if the database has never been written to (fresh install) —
// used to decide whether an old localStorage blob should be migrated in.
function isEmpty() {
  const database = getDb();
  const clientCount = database.prepare('SELECT COUNT(*) as n FROM clients').get().n;
  const userCount = database.prepare('SELECT COUNT(*) as n FROM users').get().n;
  const settingsCount = database.prepare('SELECT COUNT(*) as n FROM settings').get().n;
  return clientCount === 0 && userCount === 0 && settingsCount === 0;
}

function migrateFromLocalStorage(oldData) {
  if (!oldData || typeof oldData !== 'object') return { ok: false };
  saveAll(oldData);
  return { ok: true };
}

function closeDb() {
  if (db) {
    db.close();
    db = null;
  }
}

module.exports = { initDb, getDb, getDbPath, saveAll, loadAll, isEmpty, migrateFromLocalStorage, closeDb };
