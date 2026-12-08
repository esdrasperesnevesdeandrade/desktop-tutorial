// Banco local (SQLite embutido no Node.js). Cada entidade é uma tabela de documentos JSON,
// imitando o funcionamento das entidades do Base44 (id, created_date, updated_date + campos livres).
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// Usuários NÃO ficam aqui: têm tabela própria em auth.js (com senha criptografada).
const ENTITIES = [
  'AdminSettings', 'AnesthesiaTerm', 'CompanionDeclaration', 'CompanionLog', 'CompanionTerm', 'Notification',
  'Patient', 'SectorVisitorLog', 'SwapAuthorization', 'SyncHistory', 'VisitLog', 'Visitor',
];

const dbFile = path.resolve(process.env.DB_FILE || './data/hmp.db');
fs.mkdirSync(path.dirname(dbFile), { recursive: true });
const db = new DatabaseSync(dbFile);
db.exec('PRAGMA journal_mode = WAL;');

for (const name of ENTITIES) {
  db.exec(`CREATE TABLE IF NOT EXISTS "${name}" (
    id TEXT PRIMARY KEY,
    created_date TEXT NOT NULL,
    updated_date TEXT NOT NULL,
    data TEXT NOT NULL
  )`);
}

export const isEntity = (name) => ENTITIES.includes(name);

const toRecord = (row) => ({ ...JSON.parse(row.data), id: row.id, created_date: row.created_date, updated_date: row.updated_date });

const SYSTEM = new Set(['id', 'created_date', 'updated_date', 'created_by']);
const clean = (obj) => Object.fromEntries(Object.entries(obj || {}).filter(([k]) => !SYSTEM.has(k)));

function sortRecords(records, sort) {
  if (!sort) return records;
  const desc = sort.startsWith('-');
  const field = desc ? sort.slice(1) : sort;
  return records.sort((a, b) => {
    const x = a[field] ?? '';
    const y = b[field] ?? '';
    const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'pt-BR', { numeric: true });
    return desc ? -r : r;
  });
}

const matches = (rec, query) => Object.entries(query || {}).every(([k, v]) => {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    if ('$in' in v) return v.$in.map(String).includes(String(rec[k]));
    if ('$ne' in v) return rec[k] !== v.$ne;
  }
  if (typeof v === 'boolean') return !!rec[k] === v;
  return String(rec[k] ?? '') === String(v ?? '');
});

export function list(name, { sort = '-created_date', limit, skip = 0, query } = {}) {
  let records = db.prepare(`SELECT * FROM "${name}"`).all().map(toRecord);
  if (query) records = records.filter(r => matches(r, query));
  records = sortRecords(records, sort);
  const start = Number(skip) || 0;
  return limit ? records.slice(start, start + Number(limit)) : records.slice(start);
}

export function get(name, id) {
  const row = db.prepare(`SELECT * FROM "${name}" WHERE id = ?`).get(id);
  return row ? toRecord(row) : null;
}

export function create(name, data) {
  const now = new Date().toISOString();
  const id = randomUUID();
  db.prepare(`INSERT INTO "${name}" (id, created_date, updated_date, data) VALUES (?, ?, ?, ?)`)
    .run(id, now, now, JSON.stringify(clean(data)));
  return get(name, id);
}

export function update(name, id, data) {
  const current = get(name, id);
  if (!current) return null;
  const merged = { ...clean(current), ...clean(data) };
  db.prepare(`UPDATE "${name}" SET data = ?, updated_date = ? WHERE id = ?`)
    .run(JSON.stringify(merged), new Date().toISOString(), id);
  return get(name, id);
}

export function remove(name, id) {
  const r = db.prepare(`DELETE FROM "${name}" WHERE id = ?`).run(id);
  return r.changes > 0;
}

// Garante que tudo foi gravado no arquivo .db (esvazia o WAL) — usar antes de copiar o banco
export function checkpoint() {
  try { db.exec('PRAGMA wal_checkpoint(TRUNCATE);'); } catch { /* ignora */ }
}

export { dbFile, db as rawDb };
