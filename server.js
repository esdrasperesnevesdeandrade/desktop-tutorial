// Guarda-volumes da portaria — servidor local, sem dependências.
// Uso: node server.js          (abre em http://localhost:3001)
//      PORT=4000 node server.js (outra porta)
//      HOST=0.0.0.0 node server.js (aceita outros computadores da rede)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');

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

    const m = url.pathname.match(/^\/api\/pacientes\/([^/]+)$/);
    if (req.method === 'PUT' && m) {
      const id = decodeURIComponent(m[1]), p = await corpo(req);
      if (!valido(p) || p.id !== id) return enviar(res, 400, { erro: 'registro inválido' });
      pacientes.set(id, p); gravar();
      return enviar(res, 200, { ok: true });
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

servidor.listen(PORT, HOST, () => {
  console.log(`Guarda-volumes rodando em http://localhost:${PORT}`);
  console.log(`Dados em ${ARQ} (backup diário em ${BKP})`);
});
