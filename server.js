// Guarda-volumes da portaria — servidor local, sem dependências.
// Uso: node server.js          (abre em http://localhost:3001)
//      PORT=4000 node server.js (outra porta)
//      HOST=0.0.0.0 node server.js (aceita outros computadores da rede)
//      node server.js --testar-mv   (só testa a conexão com o MV e mostra o que encontrou)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const mv = require('./mv');

const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '127.0.0.1';
const DIR = path.join(__dirname, 'dados');
const ARQ = path.join(DIR, 'pacientes.json');
const BKP = path.join(DIR, 'backups');
const PAGINA = path.join(__dirname, 'index.html');
const LIMITE = 5 * 1024 * 1024;

fs.mkdirSync(BKP, { recursive: true });

let pacientes = new Map();
try {
  for (const p of JSON.parse(fs.readFileSync(ARQ, 'utf8'))) pacientes.set(p.id, p);
} catch (e) {
  if (e.code !== 'ENOENT') { console.error('Não consegui ler', ARQ, '-', e.message); process.exit(1); }
}

const hoje = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };

function gravar() {
  const json = JSON.stringify([...pacientes.values()], null, 1);
  const tmp = ARQ + '.tmp';
  fs.writeFileSync(tmp, json);
  fs.renameSync(tmp, ARQ); // troca atômica: o arquivo nunca fica pela metade
  const diario = path.join(BKP, `pacientes-${hoje()}.json`);
  fs.writeFileSync(diario, json); // uma cópia por dia, sempre com o último estado do dia
}

const fmt = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const RANK = { internado: 0, alta: 1, finalizado: 2 };

// A tela pode mandar uma cópia antiga de um paciente que o MV já deu alta.
// Nesse caso a situação mais avançada vence e os históricos são unidos.
function mesclar(antigo, novo) {
  if (!antigo || (RANK[antigo.status] || 0) <= (RANK[novo.status] || 0)) return novo;
  const m = { ...novo, status: antigo.status, altaEm: antigo.altaEm, altaOrigem: antigo.altaOrigem, finalizadoEm: antigo.finalizadoEm };
  const vistos = new Set(), hist = [];
  for (const h of [...antigo.historico, ...novo.historico]) { const k = h.t + '|' + h.msg; if (!vistos.has(k)) { vistos.add(k); hist.push(h); } }
  m.historico = hist.sort((a, b) => b.t - a.t);
  return m;
}

// ---- MV ----
const cfgMV = mv.lerConfig();
const usaMV = cfgMV.ativo || cfgMV.simulacao;
let estadoMV = { ativo: usaMV, simulacao: cfgMV.simulacao, ultimaSync: null, erro: usaMV ? null : cfgMV.erroConfig, internados: [] };

async function sincronizarMV() {
  try {
    if (cfgMV.erroConfig && !cfgMV.simulacao) throw new Error(cfgMV.erroConfig);
    const { internados, altas } = await mv.buscar(cfgMV);
    estadoMV = { ...estadoMV, ultimaSync: Date.now(), erro: null, internados };
    const porAt = new Map(internados.map(i => [i.atendimento, i]));
    const altaAt = new Map(altas.map(a => [a.atendimento, a]));
    let mudou = false;
    for (const p of pacientes.values()) {
      if (!p.mv || p.status !== 'internado') continue;
      const i = porAt.get(p.mv.atendimento), a = altaAt.get(p.mv.atendimento);
      const antes = mudou; mudou = false;
      if (a && !i) {
        p.status = 'alta'; p.altaEm = a.em; p.altaOrigem = 'MV';
        p.historico.unshift({ t: Date.now(), msg: `Alta registrada no MV em ${fmt(a.em)} — portaria avisada` });
        mudou = true; console.log(`[MV] Alta: ${p.nome} (armário ${p.armario})`);
      } else if (i && i.leito && i.leito !== p.leito) {
        p.historico.unshift({ t: Date.now(), msg: `Leito atualizado pelo MV: ${p.leito} → ${i.leito}` });
        p.leito = i.leito; mudou = true;
      }
      if (mudou) p.atualizado = Date.now();
      mudou = mudou || antes;
    }
    if (mudou) gravar();
  } catch (e) {
    estadoMV = { ...estadoMV, erro: mv.explicar(e) };
    console.error('[MV] Falhou:', estadoMV.erro);
  }
}

const valido = p => p && typeof p === 'object' && typeof p.id === 'string' && p.id.length <= 64 &&
  typeof p.nome === 'string' && Array.isArray(p.itens) && Array.isArray(p.acompanhantes) && Array.isArray(p.historico);

function corpo(req) {
  return new Promise((ok, erro) => {
    let tam = 0; const partes = [];
    req.on('data', c => { tam += c.length; if (tam > LIMITE) { erro(new Error('grande demais')); req.destroy(); } else partes.push(c); });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(partes).toString('utf8'))); } catch (e) { erro(e); } });
    req.on('error', erro);
  });
}

function enviar(res, status, dados, tipo = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': tipo, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(typeof dados === 'string' || Buffer.isBuffer(dados) ? dados : JSON.stringify(dados));
}

const servidor = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  try {
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html'))
      return enviar(res, 200, fs.readFileSync(PAGINA), 'text/html; charset=utf-8');

    if (req.method === 'GET' && url.pathname === '/api/pacientes')
      return enviar(res, 200, [...pacientes.values()]);

    if (req.method === 'GET' && url.pathname === '/api/mv')
      return enviar(res, 200, estadoMV);

    if (req.method === 'POST' && url.pathname === '/api/mv/sincronizar') {
      if (usaMV) await sincronizarMV();
      return enviar(res, 200, estadoMV);
    }

    const m = url.pathname.match(/^\/api\/pacientes\/([^/]+)$/);
    if (req.method === 'PUT' && m) {
      const id = decodeURIComponent(m[1]), p = await corpo(req);
      if (!valido(p) || p.id !== id) return enviar(res, 400, { erro: 'registro inválido' });
      const final = mesclar(pacientes.get(id), p);
      pacientes.set(id, final); gravar();
      return enviar(res, 200, { ok: true, paciente: final === p ? undefined : final });
    }

    if (req.method === 'POST' && url.pathname === '/api/restaurar') {
      const lista = await corpo(req);
      if (!Array.isArray(lista) || !lista.every(valido)) return enviar(res, 400, { erro: 'backup inválido' });
      if (fs.existsSync(ARQ)) fs.copyFileSync(ARQ, path.join(BKP, `antes-de-restaurar-${Date.now()}.json`));
      pacientes = new Map(lista.map(p => [p.id, p])); gravar();
      return enviar(res, 200, { ok: true });
    }

    enviar(res, 404, { erro: 'não encontrado' });
  } catch (e) {
    console.error(e.message);
    enviar(res, 400, { erro: 'requisição inválida' });
  }
});

servidor.on('error', e => {
  if (e.code === 'EADDRINUSE') console.error(`A porta ${PORT} já está em uso. Rode com outra porta, ex.: PORT=3002 node server.js`);
  else console.error(e.message);
  process.exit(1);
});

if (process.argv.includes('--testar-mv')) {
  (async () => {
    console.log('Pasta do sistema:', __dirname);
    console.log('Node', process.version);
    if (!cfgMV.simulacao) {
      if (cfgMV.erroConfig) { console.log('\nPROBLEMA: ' + cfgMV.erroConfig); process.exit(1); }
      console.log('Conexão configurada:', cfgMV.conexao || '(vazia)', '| usuário:', cfgMV.usuario || '(vazio)', '| senha:', cfgMV.senha ? 'preenchida' : '(vazia)');
    }
    try {
      const { internados, altas } = await mv.buscar(cfgMV);
      console.log(`\nConexão OK${cfgMV.simulacao ? ' (simulação)' : ''}. Internados: ${internados.length}. Altas recentes: ${altas.length}.`);
      if (!internados.length) console.log('A conexão funcionou, mas a consulta não trouxe internados. Peça ao TI para conferir a consulta em mv.js (tipo de atendimento, tabelas) e ajuste "consultas" no mv.config.json.');
      else console.table(internados.slice(0, 5).map(i => ({ atendimento: i.atendimento, nome: i.nome, leito: i.leito })));
      process.exit(0);
    } catch (e) { console.error('\nPROBLEMA: ' + mv.explicar(e)); process.exit(1); }
    finally { await mv.fechar(); }
  })();
} else servidor.listen(PORT, HOST, () => {
  if (usaMV) {
    console.log(`MV: ${cfgMV.simulacao ? 'SIMULAÇÃO (mv.simulacao.json)' : 'conectando em ' + cfgMV.conexao}, a cada ${cfgMV.intervaloSegundos}s`);
    sincronizarMV(); setInterval(sincronizarMV, cfgMV.intervaloSegundos * 1000);
  } else console.log('MV: desligado — ' + cfgMV.erroConfig);
  console.log(`Guarda-volumes rodando em http://localhost:${PORT}`);
  console.log(`Dados em ${ARQ} (backup diário em ${BKP})`);
});
