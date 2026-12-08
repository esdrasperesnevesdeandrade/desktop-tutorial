// Funções do servidor: leitura do Oracle do MV e sincronização com o banco local.
// As consultas SQL ficam em server/sql/*.sql para a TI ajustar sem mexer no código.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as db from './db.js';
import { normalizeDocType, detectDocType } from './docType.js';

const SQL_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sql');

function readSql(file) {
  const raw = fs.readFileSync(path.join(SQL_DIR, file), 'utf-8');
  const configured = !/^\s*--\s*CONFIGURAR\s*$/m.test(raw);
  const sql = raw.split('\n').filter(l => !l.trim().startsWith('--')).join('\n').trim().replace(/;+\s*$/, '');
  // Evita mandar ao Oracle um texto que não é consulta (ex.: SELECT apagado ou dentro de comentário)
  if (configured && !/^(SELECT|WITH)\b/i.test(sql)) {
    throw new Error(`O arquivo sql/${file} precisa começar com SELECT (confira se o SELECT não ficou numa linha de comentário "--")`);
  }
  return { sql, configured };
}

// Procura o Oracle Instant Client (oci.dll / libclntsh) no computador.
// Ordem: ORACLE_CLIENT_LIB_DIR do .env, pastas do PATH, ORACLE_HOME e locais comuns no Windows.
export function findInstantClient() {
  const libName = process.platform === 'win32' ? 'oci.dll' : process.platform === 'darwin' ? 'libclntsh.dylib' : 'libclntsh.so';
  const has = (dir) => { try { return dir && fs.existsSync(path.join(dir, libName)); } catch { return false; } };
  const fromEnv = process.env.ORACLE_CLIENT_LIB_DIR;
  if (fromEnv) return { dir: fromEnv, found: has(fromEnv), source: '.env' };

  const candidates = [];
  for (const d of (process.env.PATH || '').split(path.delimiter)) candidates.push([d, 'PATH']);
  if (process.env.ORACLE_HOME) candidates.push([process.env.ORACLE_HOME, 'ORACLE_HOME'], [path.join(process.env.ORACLE_HOME, 'bin'), 'ORACLE_HOME']);
  if (process.platform === 'win32') {
    const roots = ['C:\\oracle', 'C:\\Oracle', 'C:\\', 'C:\\app', 'D:\\oracle', process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean);
    for (const root of roots) {
      let entries = [];
      try { entries = fs.readdirSync(root, { withFileTypes: true }); } catch { continue; }
      for (const e of entries) {
        if (!e.isDirectory() || !/instant|oracle|client/i.test(e.name)) continue;
        const d = path.join(root, e.name);
        candidates.push([d, 'busca'], [path.join(d, 'bin'), 'busca']);
        try {
          for (const sub of fs.readdirSync(d, { withFileTypes: true })) {
            if (sub.isDirectory() && /instant|client|product|bin/i.test(sub.name)) candidates.push([path.join(d, sub.name), 'busca'], [path.join(d, sub.name, 'bin'), 'busca']);
          }
        } catch { /* ignora */ }
      }
    }
  }
  for (const [d, source] of candidates) if (has(d)) return { dir: d, found: true, source };
  return { dir: null, found: false, source: null };
}

// Liga o modo "thick" (Instant Client) quando encontrado. Necessário para Oracle antigo
// ou usuários com senha no padrão antigo (erro NJS-116 / verifier 0x939).
let thickState = null;
export function initThick(oracledb) {
  if (thickState) return thickState;
  const ic = findInstantClient();
  if (!ic.found) { thickState = { mode: 'thin', ...ic }; return thickState; }
  try {
    oracledb.initOracleClient({ libDir: ic.dir });
    thickState = { mode: 'thick', ...ic };
  } catch (e) {
    thickState = { mode: 'thin', ...ic, error: e.message };
  }
  return thickState;
}
export const oracleMode = () => thickState;

export function oracleConfigured() {
  const { ORACLE_HOST, ORACLE_SERVICE_NAME, ORACLE_USER } = process.env;
  return !!(ORACLE_HOST && ORACLE_SERVICE_NAME && ORACLE_USER);
}

export function companionsFromMv() {
  return oracleConfigured() && readSql('acompanhantes.sql').configured;
}

export async function withOracle(fn) {
  if (!oracleConfigured()) {
    throw new Error('Oracle não configurado. Preencha ORACLE_HOST, ORACLE_SERVICE_NAME, ORACLE_USER e ORACLE_PASSWORD no arquivo .env');
  }
  const oracledb = (await import('oracledb')).default;
  initThick(oracledb);
  const { ORACLE_HOST, ORACLE_PORT = '1521', ORACLE_SERVICE_NAME, ORACLE_USER, ORACLE_PASSWORD } = process.env;
  // Desiste em ORACLE_TIMEOUT segundos (padrão 15) em vez de ficar parado se a rede não alcança o servidor
  const timeout = Number(process.env.ORACLE_TIMEOUT || 15);
  const connection = await oracledb.getConnection({
    user: ORACLE_USER,
    password: ORACLE_PASSWORD,
    connectString: `(DESCRIPTION=(CONNECT_TIMEOUT=${timeout})(TRANSPORT_CONNECT_TIMEOUT=${timeout})(ADDRESS=(PROTOCOL=TCP)(HOST=${ORACLE_HOST})(PORT=${ORACLE_PORT}))(CONNECT_DATA=(SERVICE_NAME=${ORACLE_SERVICE_NAME})))`,
    connectTimeout: timeout,
    transportConnectTimeout: timeout,
  });
  try {
    return await fn(connection, oracledb);
  } finally {
    await connection.close();
  }
}

const str = (v) => (v === null || v === undefined ? '' : String(v).trim());
const isoDate = (v) => (v instanceof Date && !isNaN(v) ? v.toISOString().slice(0, 10) : '');

// Pacientes internados no MV, separados por unidade e leito
export async function oraclePatients() {
  return withOracle(async (conn, oracledb) => {
    const { sql } = readSql('pacientes.sql');
    const result = await conn.execute(sql, [], { outFormat: oracledb.OUT_FORMAT_OBJECT });
    const patients = result.rows.map(r => ({
      code: str(r.CD_ATENDIMENTO),
      attendance_number: str(r.CD_ATENDIMENTO),
      mv_patient_code: str(r.CD_PACIENTE),
      name: str(r.NM_PACIENTE),
      birth_date: isoDate(r.DT_NASCIMENTO) || undefined,
      room: str(r.DS_LEITO) || str(r.CD_LEITO),
      unit: str(r.DS_UNID_INT) || 'SEM UNIDADE',
      health_insurance: str(r.NM_CONVENIO) || undefined,
      doctor: str(r.NM_PRESTADOR) || undefined,
      status: 'internado',
    }));
    // Remove linhas repetidas do mesmo atendimento (ex.: leitos com nome igual em
    // unidades diferentes podem multiplicar linhas). Mantém uma linha por atendimento,
    // preferindo a que tem unidade preenchida.
    const porAtendimento = new Map();
    for (const p of patients) {
      const k = p.code || `${p.name}|${p.room}|${p.unit}`;
      const atual = porAtendimento.get(k);
      if (!atual || (atual.unit === 'SEM UNIDADE' && p.unit !== 'SEM UNIDADE')) porAtendimento.set(k, p);
    }
    const unicos = [...porAtendimento.values()];
    return { success: true, count: unicos.length, patients: unicos };
  });
}

// Acompanhantes presentes cadastrados na Portaria do MV (um por atendimento, o mais recente)
export async function oracleCompanions() {
  const { sql, configured } = readSql('acompanhantes.sql');
  if (!configured) return { success: false, error: 'Consulta de acompanhantes (server/sql/acompanhantes.sql) ainda não configurada' };
  return withOracle(async (conn, oracledb) => {
    const result = await conn.execute(sql, [], { outFormat: oracledb.OUT_FORMAT_OBJECT });
    const byAttendance = {};
    for (const r of result.rows) {
      const code = str(r.CD_ATENDIMENTO);
      const entry = {
        companion_name: str(r.NM_ACOMPANHANTE),
        companion_document: str(r.NR_DOCUMENTO),
        companion_document_type: normalizeDocType(r.DS_TIPO_DOCUMENTO) || detectDocType(r.NR_DOCUMENTO),
        companion_relationship: str(r.DS_PARENTESCO),
        companion_phone: str(r.NR_TELEFONE),
        entered_at: r.DT_ENTRADA instanceof Date ? r.DT_ENTRADA.toISOString() : '',
      };
      if (!entry.companion_name) continue;
      if (!byAttendance[code] || entry.entered_at > byAttendance[code].entered_at) byAttendance[code] = entry;
    }
    return { success: true, count: Object.keys(byAttendance).length, companions: byAttendance };
  });
}

// Identifica o acompanhante como veio do MV (documento, ou nome se não houver documento).
// Comparamos por essa chave, e não pelos dados atuais do paciente, porque a assistente social
// pode ter corrigido nome/documento localmente.
const mvKey = (c) => (str(c.companion_document) || str(c.companion_name)).toUpperCase();
const sameCompanion = (p, c) => {
  if (p.mv_companion_key) {
    if (p.mv_companion_key === mvKey(c)) return true;
    // Mesmo nome no MV, mas o documento só apareceu agora: é a mesma pessoa, não uma troca
    const prev = p.companion_mv_data || {};
    return !str(prev.companion_document) && str(prev.companion_name).toUpperCase() === str(c.companion_name).toUpperCase();
  }
  if (p.companion_document && c.companion_document) return p.companion_document === c.companion_document;
  return str(p.companion_name).toUpperCase() === str(c.companion_name).toUpperCase();
};

// Dados do MV + correções feitas pela assistente social (as correções têm prioridade;
// campo vazio na correção mantém o valor do MV).
const COMPANION_FIELDS = ['companion_name', 'companion_document', 'companion_document_type', 'companion_relationship', 'companion_phone'];
const withOverrides = (c, overrides) => {
  const out = {};
  for (const f of COMPANION_FIELDS) out[f] = str(overrides?.[f]) || c[f] || '';
  return out;
};

// Aplica os acompanhantes do MV nos pacientes locais e registra entrada/troca/saída no histórico
// Marca no paciente que houve troca de acompanhante (fica em destaque até alguém clicar em "Ciente")
export const swapMark = (previous, current) => ({
  companion_swapped_at: new Date().toISOString(),
  companion_previous_name: previous || '',
  companion_swap_new_name: current || '',
  companion_swap_seen: false,
});

// Cria a notificação de troca de acompanhante
export function notifySwap(patient, previous, current, origem) {
  db.create('Notification', {
    type: 'troca_acompanhante',
    priority: 'alta',
    title: `Troca de acompanhante — Leito ${patient.room} (${patient.unit})`,
    message: `Paciente ${patient.name}: saiu ${previous || '(sem nome)'} e entrou ${current || '(sem nome)'}. Origem: ${origem}.`,
    related_entity_type: 'patient',
    related_entity_id: patient.id,
    is_read: false,
  });
}

export function applyCompanions(companions) {
  let changed = 0;
  const patients = db.list('Patient', { query: { status: 'internado' } });
  for (const p of patients) {
    const c = companions[p.code];
    const log = (type, data, previous) => db.create('CompanionLog', {
      patient_id: p.id, patient_name: p.name, type,
      companion_name: data.companion_name, companion_document: data.companion_document,
      companion_relationship: data.companion_relationship,
      previous_companion_name: previous || undefined,
      room: p.room, unit: p.unit, source: 'MV',
    });
    // Novo acompanhante: começa sem correções locais
    const fresh = c && {
      has_companion: true,
      ...withOverrides(c, null),
      mv_companion_key: mvKey(c),
      companion_mv_data: c,
      companion_overrides: null,
      companion_edited_by: '',
      companion_edited_at: '',
      companion_since: c.entered_at || undefined,
    };

    if (c && !p.has_companion) {
      db.update('Patient', p.id, fresh); log('entrada', c); changed++;
    } else if (c && !sameCompanion(p, c)) {
      db.update('Patient', p.id, { ...fresh, ...swapMark(p.companion_name, c.companion_name) });
      log('troca', c, p.companion_name);
      notifySwap(p, p.companion_name, c.companion_name, 'Portaria do MV');
      changed++;
    } else if (c) {
      // Mesmo acompanhante: atualiza com o MV, preservando as correções da assistente social
      const effective = withOverrides(c, p.companion_overrides);
      const differs = COMPANION_FIELDS.some(f => (p[f] || '') !== effective[f]) || !p.mv_companion_key;
      if (differs) db.update('Patient', p.id, { ...effective, mv_companion_key: mvKey(c), companion_mv_data: c });
    } else if (!c && p.has_companion) {
      log('saida', p);
      db.update('Patient', p.id, {
        has_companion: false, companion_name: '', companion_document: '', companion_document_type: '',
        companion_relationship: '', companion_phone: '', companion_since: '',
        mv_companion_key: '', companion_mv_data: null, companion_overrides: null,
        companion_edited_by: '', companion_edited_at: '',
      });
      changed++;
    }
  }
  return changed;
}

// Sincroniza pacientes (e acompanhantes, se configurado) do MV com o banco local
// Configurações guardadas na tabela AdminSettings
export function getSetting(key, fallback = null) {
  const row = db.list('AdminSettings', { query: { key } })[0];
  if (!row) return fallback;
  try { return JSON.parse(row.value); } catch { return row.value; }
}
export function setSetting(key, value, label) {
  const row = db.list('AdminSettings', { query: { key } })[0];
  const data = { key, value: JSON.stringify(value), label: label || key };
  return row ? db.update('AdminSettings', row.id, data) : db.create('AdminSettings', data);
}

// Unidades escolhidas na tela de Sincronização. Lista vazia = todas ativas.
export const activeUnits = () => {
  const list = getSetting('sync_active_units', []);
  return Array.isArray(list) ? list : [];
};

export async function syncPatients() {
  const startTime = Date.now();
  try {
    const oracle = await oraclePatients();
    const allMv = oracle.patients;

    // Guarda todas as unidades vistas no MV (para a tela de escolher as ativas)
    const seen = new Set(getSetting('mv_units_seen', []));
    allMv.forEach(p => seen.add(p.unit));
    setSetting('mv_units_seen', [...seen].sort(), 'Unidades encontradas no MV');

    const active = activeUnits();
    const isActiveUnit = (u) => !active.length || active.includes(u);
    const mvPatients = allMv.filter(p => isActiveUnit(p.unit));
    const inactiveCodes = new Set(allMv.filter(p => !isActiveUnit(p.unit)).map(p => p.code));

    // Autocura: remove pacientes locais repetidos com o mesmo atendimento (código),
    // mantendo o registro mais recente — resolve duplicados vindos de sincronizações antigas.
    let deduped = 0;
    {
      const porCodigo = {};
      for (const p of db.list('Patient')) {
        if (!p.code) continue;
        (porCodigo[p.code] ||= []).push(p);
      }
      for (const lista of Object.values(porCodigo)) {
        if (lista.length < 2) continue;
        lista.sort((a, b) => new Date(b.updated_date) - new Date(a.updated_date));
        for (const extra of lista.slice(1)) { db.remove('Patient', extra.id); deduped++; }
      }
    }

    const localPatients = db.list('Patient');
    let created = 0, updated = 0, errors = 0, discharged = 0, hidden = 0;

    // Pacientes de unidades desativadas: ficam ocultos (não é alta)
    for (const p of localPatients) {
      if (p.code && inactiveCodes.has(p.code) && p.status !== 'unidade_inativa') {
        db.update('Patient', p.id, { status: 'unidade_inativa' }); hidden++;
      }
    }

    for (const op of mvPatients) {
      try {
        const existing = localPatients.find(p => p.code === op.code);
        if (existing) {
          const changed = ['name', 'room', 'unit', 'status', 'health_insurance', 'doctor', 'birth_date']
            .some(k => op[k] !== undefined && existing[k] !== op[k]);
          if (changed) { db.update('Patient', existing.id, op); updated++; }
        } else {
          db.create('Patient', op);
          created++;
        }
      } catch (err) {
        console.error(`Erro ao sincronizar paciente ${op.code}:`, err.message);
        errors++;
      }
    }

    const codes = new Set(mvPatients.map(p => p.code));
    for (const p of localPatients) {
      if (p.status === 'internado' && p.code && !codes.has(p.code) && !inactiveCodes.has(p.code)) {
        try { db.update('Patient', p.id, { status: 'alta' }); discharged++; } catch { errors++; }
      }
    }

    let companionsChanged = null;
    let companionsNote = '';
    const comp = readSql('acompanhantes.sql').configured ? await oracleCompanions().catch(e => ({ success: false, error: e.message })) : null;
    if (comp?.success) companionsChanged = applyCompanions(comp.companions);
    else if (comp) { companionsNote = `Acompanhantes: ${comp.error}`; errors++; }

    const summary = { total_oracle: mvPatients.length, total_mv: allMv.length, hidden_inactive: hidden, deduplicados: deduped, created, updated, discharged, errors, companions_changed: companionsChanged };
    db.create('SyncHistory', {
      ...summary,
      status: errors > 0 ? 'partial' : 'success',
      error_message: companionsNote || undefined,
      duration_ms: Date.now() - startTime,
    });
    return { success: true, summary, timestamp: new Date().toISOString() };
  } catch (error) {
    console.error('Erro na sincronização:', error.message);
    db.create('SyncHistory', {
      total_oracle: 0, created: 0, updated: 0, discharged: 0, errors: 1,
      status: 'error', error_message: error.message, duration_ms: Date.now() - startTime,
    });
    return { success: false, error: error.message };
  }
}

// Remove pacientes duplicados (mesmo código de atendimento), mantendo o mais recente
export async function removeDuplicates() {
  const groups = {};
  for (const p of db.list('Patient')) {
    if (!p.code) continue;
    (groups[p.code] ||= []).push(p);
  }
  let removed = 0, duplicates = 0;
  for (const list of Object.values(groups)) {
    if (list.length < 2) continue;
    duplicates++;
    list.sort((a, b) => new Date(b.updated_date) - new Date(a.updated_date));
    for (const p of list.slice(1)) { db.remove('Patient', p.id); removed++; }
  }
  return { success: true, removed, duplicates };
}

// Testa a conexão com o Oracle e as duas consultas, sem gravar nada
export async function testOracle() {
  const out = { oracle: false, patients: null, companions: null };
  try {
    const p = await oraclePatients();
    out.oracle = true;
    out.patients = { ok: true, count: p.count, sample: p.patients.slice(0, 3) };
  } catch (e) {
    out.patients = { ok: false, error: e.message };
    return out;
  }
  try {
    const c = await oracleCompanions();
    out.companions = c.success ? { ok: true, count: c.count, sample: Object.entries(c.companions).slice(0, 3) } : { ok: false, error: c.error };
  } catch (e) {
    out.companions = { ok: false, error: e.message };
  }
  return out;
}

export const FUNCTIONS = { oraclePatients, syncPatients, removeDuplicates, testOracle };

// Data/hora do Oracle (DATE sem fuso, já no horário do hospital) -> "AAAA-MM-DDTHH:MM"
const localDateTime = (v) => {
  if (!(v instanceof Date) || isNaN(v)) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())}T${p(v.getHours())}:${p(v.getMinutes())}`;
};

// Cirurgias (avisos) de um atendimento no MV, para o Termo de Consentimento Anestésico.
// Uma entrada por aviso, com o cirurgião (ou o primeiro médico, se não houver cirurgião).
export async function oracleSurgeries(atendimento) {
  if (!oracleConfigured()) return { available: false, reason: 'MV não configurado neste computador', surgeries: [] };
  const { sql, configured } = readSql('cirurgias.sql');
  if (!configured) return { available: false, reason: 'Consulta de cirurgias ainda não configurada (cirurgias.sql)', surgeries: [] };
  return withOracle(async (conn, oracledb) => {
    // Autoajuste: se uma coluna do SELECT não existir neste MV (ORA-00904), ela vira NULL e tenta de novo
    let atual = sql;
    const missing = [];
    let result;
    for (let tentativa = 0; ; tentativa++) {
      try {
        result = await conn.execute(atual, { atendimento: String(atendimento) }, { outFormat: oracledb.OUT_FORMAT_OBJECT });
        break;
      } catch (e) {
        const corrigido = tentativa < 8 ? nullifyMissingColumn(atual, e.message) : null;
        if (!corrigido) throw e;
        missing.push(corrigido.column);
        atual = corrigido.sql;
      }
    }
    const porAviso = new Map();
    for (const r of result.rows) {
      const k = str(r.CD_AVISO) || `${localDateTime(r.DT_CIRURGIA)}|${str(r.DS_CIRURGIA)}`;
      if (!porAviso.has(k)) {
        porAviso.set(k, {
          cd_aviso: str(r.CD_AVISO), surgery_datetime: localDateTime(r.DT_CIRURGIA),
          surgery_description: str(r.DS_CIRURGIA), anesthesia_description: str(r.DS_ANESTESIA).replace(/\s+$/, ''),
          anesthesia_type_mv: str(r.DS_TIPO_ANESTESIA),
          medicos: [],
        });
      }
      const a = porAviso.get(k);
      if (!a.anesthesia_description && str(r.DS_ANESTESIA)) a.anesthesia_description = str(r.DS_ANESTESIA);
      if (!a.anesthesia_type_mv && str(r.DS_TIPO_ANESTESIA)) a.anesthesia_type_mv = str(r.DS_TIPO_ANESTESIA);
      if (str(r.NM_PRESTADOR)) a.medicos.push({ nome: str(r.NM_PRESTADOR), crm: str(r.NR_CRM), atividade: str(r.DS_ATIVIDADE).toUpperCase() });
    }
    const surgeries = [...porAviso.values()].map(({ medicos, ...a }) => {
      const cir = medicos.find(m => /CIRURGI/.test(m.atividade)) || medicos.find(m => !/ANEST/.test(m.atividade)) || medicos[0];
      const anest = medicos.find(m => /ANEST/.test(m.atividade));
      // "PORTE ANESTESICO " sem número (coluna vazia no MV) não serve
      const anestesia = /^PORTE ANESTESICO\s*0*$/i.test(a.anesthesia_description) ? '' : a.anesthesia_description;
      const { types, other } = mapAnesthesiaType(a.anesthesia_type_mv);
      return {
        ...a, anesthesia_description: anestesia, anesthesia_types: types, anesthesia_other: other,
        surgeon_name: cir?.nome || '', surgeon_crm: cir?.crm || '',
        anesthetist_name: anest?.nome || '', anesthetist_crm: anest?.crm || '',
      };
    });
    return { available: true, surgeries, missing_columns: missing };
  });
}

// Tipo de anestesia do MV -> quadrinhos do termo (o que não reconhecer vai em "Outra")
function mapAnesthesiaType(ds) {
  const t = String(ds || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  if (!t) return { types: [], other: '' };
  const map = [[/GERAL/, 'Geral'], [/RAQUI|ESPINHAL|SUBARACN/, 'Raquidiana'], [/PERIDU|EPIDU/, 'Peridural'],
    [/PLEXO|BLOQUEIO/, 'Bloqueio de plexo'], [/SEDA/, 'Sedação'], [/LOCAL/, 'Local assistida']];
  const types = map.filter(([re]) => re.test(t)).map(([, v]) => v);
  return { types, other: types.length ? '' : String(ds).trim() };
}

// ORA-00904: "CI"."CD_POR_ANE": invalid identifier -> troca a linha do SELECT que usa essa coluna por NULL
function nullifyMissingColumn(sql, message) {
  const m = /ORA-00904:\s*"?([A-Za-z0-9_$#]+)"?(?:\s*\.\s*"?([A-Za-z0-9_$#]+)"?)?/.exec(String(message || ''));
  if (!m) return null;
  const ident = m[2] ? `${m[1]}.${m[2]}` : m[1];
  const fromIdx = sql.search(/\n\s*FROM\s/i);
  if (fromIdx < 0) return null;
  const head = sql.slice(0, fromIdx), tail = sql.slice(fromIdx);
  const parts = ident.split('.').map(x => x.replace(/[$#]/g, '\\$&'));
  const re = new RegExp(parts.length === 2 ? `\\b${parts[0]}\\s*\\.\\s*${parts[1]}\\b` : `\\b${parts[0]}\\b`, 'i');
  let changed = false;
  const lines = head.split('\n').map(line => {
    if (changed || !re.test(line) || /^\s*SELECT\s*$/i.test(line)) return line;
    const as = /^(\s*)(.*?)(\s+AS\s+[A-Za-z0-9_]+\s*,?)(\s*--.*)?$/i.exec(line);
    if (!as) return line;
    changed = true;
    return `${as[1]}NULL${as[3]}`;
  });
  return changed ? { sql: lines.join('\n') + tail, column: ident } : null;
}
