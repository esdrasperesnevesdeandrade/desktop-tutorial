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

const { PASTA_DADOS } = require('./caminhos');
const arquivo = process.env.DB_FILE || path.join(PASTA_DADOS, 'guarda-volumes.db');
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

  -- Configurações do sistema (bloqueio, licença, senha do proprietário)
  CREATE TABLE IF NOT EXISTS config (
    chave TEXT PRIMARY KEY,
    valor TEXT
  );

  -- Sessões do Painel do Proprietário (separadas das sessões dos usuários)
  CREATE TABLE IF NOT EXISTS sessoes_dono (
    token TEXT PRIMARY KEY,
    expira_em TEXT NOT NULL
  );
`);

// Migração: status do cadastro (pendente / aprovado / recusado).
// Contas que já existiam antes desta versão continuam aprovadas.
const colunas = db.prepare('PRAGMA table_info(usuarios)').all().map((c) => c.name);
if (!colunas.includes('status')) {
  db.exec("ALTER TABLE usuarios ADD COLUMN status TEXT NOT NULL DEFAULT 'aprovado'");
}
if (!colunas.includes('revisado_em')) {
  db.exec('ALTER TABLE usuarios ADD COLUMN revisado_em TEXT');
}

// Garante os armários de 1 a 104
const inserir = db.prepare('INSERT OR IGNORE INTO lockers (numero) VALUES (?)');
for (let n = 1; n <= TOTAL_ARMARIOS; n++) inserir.run(n);

function getConfig(chave, padrao = null) {
  const r = db.prepare('SELECT valor FROM config WHERE chave = ?').get(chave);
  return r ? r.valor : padrao;
}
function setConfig(chave, valor) {
  if (valor === null || valor === undefined) {
    db.prepare('DELETE FROM config WHERE chave = ?').run(chave);
  } else {
    db.prepare(
      'INSERT INTO config (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor'
    ).run(chave, String(valor));
  }
}

// Situação da licença: bloqueio manual ou vencimento da data "pago até".
function hojeLocal(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function situacao(agora = new Date()) {
  const manual = getConfig('bloqueado') === '1';
  const licencaAte = getConfig('licenca_ate') || null; // AAAA-MM-DD, válida até o fim do dia
  const hoje = hojeLocal(agora);
  const vencida = Boolean(licencaAte && hoje > licencaAte);
  let diasRestantes = null;
  if (licencaAte) {
    const [a, m, d] = licencaAte.split('-').map(Number);
    const fim = new Date(a, m - 1, d);
    const [ha, hm, hd] = hoje.split('-').map(Number);
    diasRestantes = Math.round((fim - new Date(ha, hm - 1, hd)) / 86400000);
  }
  const padrao = 'O acesso ao sistema está suspenso. Entre em contato com o responsável pelo sistema para regularizar.';
  return {
    bloqueado: manual || vencida,
    motivo: manual ? 'manual' : vencida ? 'licenca_vencida' : null,
    mensagem: manual || vencida ? getConfig('mensagem_bloqueio') || padrao : null,
    licenca_ate: licencaAte,
    dias_restantes: diasRestantes,
    contato: getConfig('contato') || null,
  };
}

db.arquivo = arquivo;
db.TOTAL_ARMARIOS = TOTAL_ARMARIOS;
db.getConfig = getConfig;
db.setConfig = setConfig;
db.situacao = situacao;
module.exports = db;
