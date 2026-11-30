// Banco de dados SQLite local (arquivo dados/guarda-volumes.db)
'use strict';

const fs = require('node:fs');
const path = require('node:path');

// Esconde o aviso "SQLite is an experimental feature" em versões do Node que ainda o mostram.
const emitir = process.emitWarning;
process.emitWarning = (w, ...a) =>
  String(w && w.message ? w.message : w).includes('SQLite') ? undefined : emitir.call(process, w, ...a);
const { DatabaseSync } = require('node:sqlite');
process.emitWarning = emitir;

const TOTAL_ARMARIOS = 104;

const arquivo =
  process.env.DB_FILE || path.join(__dirname, 'dados', 'guarda-volumes.db');
if (arquivo !== ':memory:') fs.mkdirSync(path.dirname(arquivo), { recursive: true });

const db = new DatabaseSync(arquivo);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    senha_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );

  CREATE TABLE IF NOT EXISTS sessoes (
    token TEXT PRIMARY KEY,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    expira_em TEXT NOT NULL
  );

  -- Locker: cada um dos 104 armários
  CREATE TABLE IF NOT EXISTS lockers (
    numero INTEGER PRIMARY KEY,
    status TEXT NOT NULL DEFAULT 'livre' CHECK (status IN ('livre','ocupado')),
    colaborador_atual TEXT,
    setor_atual TEXT,
    telefone_atual TEXT,
    hora_inicio TEXT
  );

  -- LockerUsage: histórico de uso (gravado quando o armário é liberado)
  CREATE TABLE IF NOT EXISTS usos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    numero_armario INTEGER NOT NULL,
    colaborador TEXT NOT NULL,
    setor TEXT,
    telefone TEXT,
    hora_entrada TEXT NOT NULL,
    hora_saida TEXT,
    tempo_uso TEXT,
    registrado_por TEXT,
    criado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  CREATE INDEX IF NOT EXISTS idx_usos_entrada ON usos (hora_entrada);
`);

// Garante os armários de 1 a 104
const inserir = db.prepare('INSERT OR IGNORE INTO lockers (numero) VALUES (?)');
for (let n = 1; n <= TOTAL_ARMARIOS; n++) inserir.run(n);

db.arquivo = arquivo;
db.TOTAL_ARMARIOS = TOTAL_ARMARIOS;
module.exports = db;
