// Integração com o banco do MV (Oracle). Só faz SELECT: nunca grava nada no MV.
// A configuração fica em mv.config.json (copie de mv.config.exemplo.json).
'use strict';
const fs = require('fs');
const path = require('path');

const ARQ_CONFIG = path.join(__dirname, 'mv.config.json');

// Consultas padrão nas tabelas do MV (esquema DBAMV). Confirme com o TI do hospital:
// cada instalação pode ter nomes ou regras diferentes. Para trocar, defina
// "consultas.internados" e "consultas.altas" no mv.config.json.
const PADRAO = {
  internados: `
    SELECT a.cd_atendimento AS atendimento,
           a.cd_paciente    AS prontuario,
           p.nm_paciente    AS nome,
           l.ds_resumo      AS leito,
           u.ds_unid_int    AS unidade,
           a.dt_atendimento AS dt_internacao
      FROM dbamv.atendime a
      JOIN dbamv.paciente p ON p.cd_paciente = a.cd_paciente
      LEFT JOIN dbamv.leito l ON l.cd_leito = a.cd_leito
      LEFT JOIN dbamv.unid_int u ON u.cd_unid_int = l.cd_unid_int
     WHERE a.tp_atendimento = 'I'
       AND a.dt_alta IS NULL`,
  altas: `
    SELECT a.cd_atendimento AS atendimento,
           a.dt_alta        AS dt_alta,
           a.hr_alta        AS hr_alta
      FROM dbamv.atendime a
     WHERE a.tp_atendimento = 'I'
       AND a.dt_alta >= TRUNC(SYSDATE) - 3`,
};

function lerConfig() {
  let c = {}, erroConfig = null;
  if (fs.existsSync(ARQ_CONFIG)) {
    try { c = JSON.parse(fs.readFileSync(ARQ_CONFIG, 'utf8').replace(/^\uFEFF/, '')); }
    catch (e) { erroConfig = 'o arquivo mv.config.json tem erro de digitação (confira aspas e vírgulas; no caminho do clienteOracle use \\\\ ou /): ' + e.message; }
  } else if (fs.existsSync(ARQ_CONFIG + '.txt')) {
    erroConfig = 'o arquivo foi salvo como "mv.config.json.txt". Renomeie para "mv.config.json" (no Explorer, ative Exibir > Extensões de nomes de arquivos).';
  } else {
    erroConfig = 'não existe o arquivo mv.config.json na pasta do sistema. Copie o mv.config.exemplo.json com esse nome e preencha usuário, senha e conexão.';
  }
  const e = process.env;
  const cfg = {
    ativo: e.MV_ATIVO ? e.MV_ATIVO === '1' : (fs.existsSync(ARQ_CONFIG) || fs.existsSync(ARQ_CONFIG + '.txt')) && c.ativo !== false,
    erroConfig,
    simulacao: e.MV_SIMULACAO === '1' || c.simulacao === true,
    usuario: e.MV_USUARIO || c.usuario,
    senha: e.MV_SENHA || c.senha,
    conexao: e.MV_CONEXAO || c.conexao, // ex.: 10.0.0.5:1521/PRD
    clienteOracle: e.MV_CLIENTE_ORACLE || c.clienteOracle, // só para Oracle 11g (modo thick)
    intervaloSegundos: Math.max(20, Number(e.MV_INTERVALO || c.intervaloSegundos) || 60),
    consultas: { ...PADRAO, ...(c.consultas || {}) },
  };
  return cfg;
}

const txt = v => (v === null || v === undefined ? '' : String(v).trim());
const data = v => (v instanceof Date && !isNaN(v) ? v.getTime() : null);

// Junta DT_ALTA (dia) com HR_ALTA (hora), como o MV costuma guardar.
function momentoAlta(r) {
  const d = r.DT_ALTA, h = r.HR_ALTA;
  if (d instanceof Date && h instanceof Date)
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h.getHours(), h.getMinutes()).getTime();
  return data(h) || data(d) || Date.now();
}

function normalizar(internados, altas) {
  return {
    internados: internados.map(r => ({
      atendimento: txt(r.ATENDIMENTO),
      prontuario: txt(r.PRONTUARIO),
      nome: txt(r.NOME),
      leito: [txt(r.UNIDADE), txt(r.LEITO)].filter(Boolean).join(' · '),
      internacao: data(r.DT_INTERNACAO),
    })).filter(i => i.atendimento && i.nome),
    altas: altas.map(r => ({ atendimento: txt(r.ATENDIMENTO), em: momentoAlta(r) })).filter(a => a.atendimento),
  };
}

let oracledb = null, pool = null;

async function buscar(cfg) {
  if (cfg.simulacao) {
    // Modo de teste sem MV: lê mv.simulacao.json. Para simular uma alta, preencha DT_ALTA de um paciente.
    const lista = JSON.parse(fs.readFileSync(path.join(__dirname, 'mv.simulacao.json'), 'utf8'));
    const conv = r => ({ ...r, DT_ALTA: r.DT_ALTA ? new Date(r.DT_ALTA) : null, DT_INTERNACAO: r.DT_INTERNACAO ? new Date(r.DT_INTERNACAO) : null });
    const todos = lista.map(conv);
    return normalizar(todos.filter(r => !r.DT_ALTA), todos.filter(r => r.DT_ALTA));
  }
  if (!cfg.usuario || !cfg.senha || !cfg.conexao) throw new Error('mv.config.json sem usuario, senha ou conexao');
  if (!oracledb) {
    try { oracledb = require('oracledb'); } catch (e) { throw new Error('driver Oracle não instalado: rode "npm install" na pasta do sistema'); }
    if (cfg.clienteOracle) oracledb.initOracleClient({ libDir: cfg.clienteOracle });
    oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;
  }
  if (!pool) pool = await oracledb.createPool({ user: cfg.usuario, password: cfg.senha, connectString: cfg.conexao, poolMin: 0, poolMax: 2, poolTimeout: 120 });
  const con = await pool.getConnection();
  try {
    con.callTimeout = 30000;
    const i = await con.execute(cfg.consultas.internados, [], { maxRows: 5000 });
    const a = await con.execute(cfg.consultas.altas, [], { maxRows: 5000 });
    return normalizar(i.rows, a.rows);
  } finally {
    await con.close();
  }
}

// Traduz os erros mais comuns do Oracle para o que fazer.
function explicar(e) {
  const m = String((e && e.message) || e);
  const regras = [
    [/ORA-01017/, 'usuário ou senha do MV incorretos.'],
    [/ORA-28000/, 'o usuário do MV está bloqueado. Peça ao TI para desbloquear.'],
    [/ORA-28001/, 'a senha do usuário do MV expirou. Peça ao TI para trocar.'],
    [/NJS-138|NJS-116|unsupported.*version|not supported by node-oracledb in Thin mode/i, 'o Oracle do MV é antigo (11g ou anterior). Instale o Oracle Instant Client e informe a pasta em "clienteOracle" no mv.config.json.'],
    [/ORA-12514|NJS-518|service.*not registered/i, 'o nome do serviço na "conexao" está errado (a parte depois da barra, ex.: IP:1521/PRD). Confirme com o TI.'],
    [/ORA-12505|SID/i, 'o banco usa SID em vez de nome de serviço. Use na "conexao": (DESCRIPTION=(ADDRESS=(PROTOCOL=TCP)(HOST=IP)(PORT=1521))(CONNECT_DATA=(SID=NOME)))'],
    [/ORA-12541|ORA-12543|NJS-503|NJS-500|ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|ENOTFOUND|NJS-510|timed out/i, 'não consegui chegar no servidor do banco. Confira o IP e a porta na "conexao" e se este computador está na rede do hospital (firewall/VPN).'],
    [/ORA-00942/, 'a tabela não existe ou o usuário não tem permissão de leitura nela. Peça ao TI: GRANT SELECT nas tabelas DBAMV.ATENDIME, PACIENTE, LEITO e UNID_INT.'],
    [/ORA-00904/, 'uma coluna da consulta não existe neste MV. Peça ao TI os nomes corretos e ajuste "consultas" no mv.config.json.'],
    [/driver Oracle não instalado/, 'o driver do Oracle não está instalado. Rode "npm install" na pasta do sistema (o iniciar.bat faz isso).'],
  ];
  for (const [re, txt] of regras) if (re.test(m)) return txt + ' [' + m.split('\n')[0].slice(0, 160) + ']';
  return m.split('\n')[0].slice(0, 300);
}

// Grava o mv.config.json a partir da tela "Configurar MV". Mantém o que não veio
// (consultas personalizadas, e a senha quando o campo vem em branco).
function salvarConfig(d) {
  let c = {};
  try { c = JSON.parse(fs.readFileSync(ARQ_CONFIG, 'utf8').replace(/^\uFEFF/, '')); } catch (e) {}
  const novo = { ...c, ativo: true, simulacao: false, usuario: d.usuario, conexao: d.conexao };
  if (d.senha) novo.senha = d.senha;
  if (d.clienteOracle) novo.clienteOracle = d.clienteOracle; else delete novo.clienteOracle;
  fs.writeFileSync(ARQ_CONFIG, JSON.stringify(novo, null, 2));
}

async function fechar() { if (pool) { try { await pool.close(0); } catch (e) {} pool = null; } }

module.exports = { lerConfig, buscar, fechar, explicar, salvarConfig };
