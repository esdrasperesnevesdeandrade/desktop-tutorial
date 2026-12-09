// Guarda-volumes da portaria — servidor local, sem dependências.
// Uso: node server.js          (abre em http://localhost:3001)
//      PORT=4000 node server.js (outra porta)
//      HOST=0.0.0.0 node server.js (aceita outros computadores da rede)
//      node server.js --testar-mv   (só testa a conexão com o MV e mostra o que encontrou)
'use strict';
const http = require('http');
const https = require('https');
const net = require('net');
const certificado = require('./certificado');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const mv = require('./mv');
const auth = require('./auth');

const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '127.0.0.1';
const HTTPS = /^(1|sim|true)$/i.test(process.env.HTTPS || '');
const DIR = path.join(__dirname, 'dados');
const ARQ = path.join(DIR, 'pacientes.json');
const BKP = path.join(DIR, 'backups');
const FOTOS = path.join(DIR, 'fotos');
const LIMITE_FOTO = 3 * 1024 * 1024;
const PAGINA = path.join(__dirname, 'index.html');
const LIMITE = 5 * 1024 * 1024;

fs.mkdirSync(BKP, { recursive: true });
fs.mkdirSync(FOTOS, { recursive: true });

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
const novoId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12);
// Cada gravação aumenta a versão do paciente. A tela manda a versão que conhecia;
// se outra pessoa (ou o MV) mudou a ficha antes, a gravação é recusada e a tela recarrega.
const tocar = p => { p.versao = (p.versao || 0) + 1; p.atualizado = Date.now(); };

// ---- armários (número e local), cadastrados pelo administrador ----
const ARQ_ARM = path.join(DIR, 'armarios.json');
let armarios = [];
try { armarios = JSON.parse(fs.readFileSync(ARQ_ARM, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
function gravarArmarios() { fs.writeFileSync(ARQ_ARM + '.tmp', JSON.stringify(armarios, null, 1)); fs.renameSync(ARQ_ARM + '.tmp', ARQ_ARM); }

// ---- MV ----
let cfgMV = mv.lerConfig();
let usaMV = cfgMV.ativo || cfgMV.simulacao;
let timerMV = null;
let estadoMV = { ativo: usaMV, simulacao: cfgMV.simulacao, ultimaSync: null, erro: usaMV ? null : cfgMV.erroConfig, internados: [], temAcompanhantes: false };

// Compara os acompanhantes do MV com os da ficha. A troca é feita na recepção (no MV);
// aqui só sinalizamos para a portaria. Acompanhantes cadastrados à mão (exceção) não são tocados.
function aplicarAcompanhantes(p, lista) {
  const ativosMV = p.acompanhantes.filter(a => a.ativo && a.origem === 'MV');
  const noMV = new Set(lista.map(mv.chaveAcomp)), naFicha = new Set(ativosMV.map(mv.chaveAcomp));
  const saiu = ativosMV.filter(a => !noMV.has(mv.chaveAcomp(a)));
  const entrou = lista.filter(a => !naFicha.has(mv.chaveAcomp(a)));
  if (!saiu.length && !entrou.length) return false;
  const t = Date.now();
  for (const a of saiu) { a.ativo = false; a.saida = t; }
  for (const a of entrou) p.acompanhantes.push({ id: novoId(), nome: a.nome, documento: a.documento, parentesco: a.parentesco, entrada: a.entrada || t, ativo: true, origem: 'MV' });
  const comPertences = saiu.filter(a => p.itens.some(i => i.dono === a.id && i.status === 'guardado')).map(a => a.nome);
  const tipo = saiu.length && entrou.length ? 'troca' : saiu.length ? 'saida' : 'entrada';
  (p.sinais = p.sinais || []).unshift({ id: novoId(), t, tipo, saiu: saiu.map(a => a.nome), entrou: entrou.map(a => a.nome), comPertences, ciente: null });
  const txt = tipo === 'troca' ? `Troca de acompanhante na recepção (MV): ${saiu.map(a => a.nome).join(', ')} → ${entrou.map(a => a.nome).join(', ')}`
    : tipo === 'saida' ? `Acompanhante saiu (MV): ${saiu.map(a => a.nome).join(', ')}` : `Novo acompanhante (MV): ${entrou.map(a => a.nome).join(', ')}`;
  p.historico.unshift({ t, msg: txt + (comPertences.length ? ` — SINALIZADO: pertences de ${comPertences.join(', ')} no armário` : ''), por: 'MV' });
  console.log(`[MV] ${txt} (armário ${p.armario})`);
  return true;
}

async function sincronizarMV() {
  try {
    if (cfgMV.erroConfig && !cfgMV.simulacao) throw new Error(cfgMV.erroConfig);
    const { internados, altas, temAcompanhantes, erroAcompanhantes } = await mv.buscar(cfgMV);
    estadoMV = { ...estadoMV, ultimaSync: Date.now(), erro: null, internados, temAcompanhantes, erroAcompanhantes };
    if (erroAcompanhantes) console.error('[MV] Acompanhantes:', erroAcompanhantes);
    const porAt = new Map(internados.map(i => [i.atendimento, i]));
    const altaAt = new Map(altas.map(a => [a.atendimento, a]));
    let algum = false;
    for (const p of pacientes.values()) {
      if (!p.mv || p.status !== 'internado') continue;
      const i = porAt.get(p.mv.atendimento), a = altaAt.get(p.mv.atendimento);
      let mudou = false;
      if (a && !i) {
        p.status = 'alta'; p.altaEm = a.em; p.altaOrigem = 'MV';
        p.historico.unshift({ t: Date.now(), msg: `Alta registrada no MV em ${fmt(a.em)} — portaria avisada`, por: 'MV' });
        mudou = true; console.log(`[MV] Alta: ${p.nome} (armário ${p.armario})`);
      } else if (i) {
        if (i.leito && i.leito !== p.leito) {
          p.historico.unshift({ t: Date.now(), msg: `Leito atualizado pelo MV: ${p.leito} → ${i.leito}`, por: 'MV' });
          p.leito = i.leito; mudou = true;
        }
        if (temAcompanhantes && aplicarAcompanhantes(p, i.acompanhantes)) mudou = true;
      }
      if (mudou) { tocar(p); algum = true; }
    }
    if (algum) gravar();
  } catch (e) {
    estadoMV = { ...estadoMV, erro: mv.explicar(e) };
    console.error('[MV] Falhou:', estadoMV.erro);
  }
}

function agendarMV() {
  clearInterval(timerMV);
  estadoMV = { ...estadoMV, ativo: usaMV, simulacao: cfgMV.simulacao, erro: usaMV ? null : cfgMV.erroConfig };
  if (!usaMV) return;
  sincronizarMV(); timerMV = setInterval(sincronizarMV, cfgMV.intervaloSegundos * 1000);
}

const txt = v => (typeof v === 'string' ? v.trim() : '');

const valido = p => p && typeof p === 'object' && typeof p.id === 'string' && p.id.length <= 64 &&
  typeof p.nome === 'string' && Array.isArray(p.itens) && Array.isArray(p.acompanhantes) && Array.isArray(p.historico);

function corpoBruto(req, limite) {
  return new Promise((ok, erro) => {
    let tam = 0; const partes = [];
    req.on('data', c => { tam += c.length; if (tam > limite) { erro(new Error('grande demais')); req.destroy(); } else partes.push(c); });
    req.on('end', () => ok(Buffer.concat(partes)));
    req.on('error', erro);
  });
}

function corpo(req) {
  return new Promise((ok, erro) => {
    let tam = 0; const partes = [];
    req.on('data', c => { tam += c.length; if (tam > LIMITE) { erro(new Error('grande demais')); req.destroy(); } else partes.push(c); });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(partes).toString('utf8'))); } catch (e) { erro(e); } });
    req.on('error', erro);
  });
}

function enviar(res, status, dados, tipo = 'application/json; charset=utf-8', extra = {}) {
  res.writeHead(status, { 'Content-Type': tipo, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', ...extra });
  res.end(typeof dados === 'string' || Buffer.isBuffer(dados) ? dados : JSON.stringify(dados));
}

async function atender(req, res) {
  const url = new URL(req.url, 'http://local');
  try {
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html'))
      return enviar(res, 200, fs.readFileSync(PAGINA), 'text/html; charset=utf-8');

    // ---- login ----
    const ip = req.socket.remoteAddress;
    if (req.method === 'GET' && url.pathname === '/api/sessao')
      return enviar(res, 200, { usuario: auth.sessao(req), primeiroAcesso: auth.nenhumUsuario() });

    if (req.method === 'POST' && url.pathname === '/api/entrar') {
      const d = await corpo(req), r = auth.entrar(d.usuario, d.senha, ip);
      if (r.erro) return enviar(res, 401, { erro: r.erro });
      console.log(`[login] ${r.usuario.usuario} entrou`);
      return enviar(res, 200, { usuario: r.usuario }, undefined, { 'Set-Cookie': auth.cookie(r.token) + (HTTPS ? '; Secure' : '') });
    }

    if (req.method === 'POST' && url.pathname === '/api/sair') {
      auth.sair(req);
      return enviar(res, 200, { ok: true }, undefined, { 'Set-Cookie': auth.cookieSair() + (HTTPS ? '; Secure' : '') });
    }

    // Primeiro uso: o primeiro cadastro vira o administrador. Depois, o cadastro fica pendente até o admin autorizar.
    if (req.method === 'POST' && url.pathname === '/api/cadastro') {
      const d = await corpo(req), primeiro = auth.nenhumUsuario();
      const r = auth.criar({ usuario: d.usuario, nome: d.nome, senha: d.senha, perfil: primeiro ? 'admin' : 'porteiro', status: primeiro ? 'ativo' : 'pendente' });
      if (r.erro) return enviar(res, 400, { erro: r.erro });
      console.log(`[usuários] ${primeiro ? 'Administrador criado' : 'Pedido de acesso'}: ${r.usuario.usuario}`);
      return enviar(res, 200, { ok: true, primeiro });
    }

    // Daqui para baixo, só com login.
    const eu = auth.sessao(req);
    if (url.pathname.startsWith('/api/') && !eu) return enviar(res, 401, { erro: 'Faça login.' });
    const soAdmin = () => eu.perfil !== 'admin' && (enviar(res, 403, { erro: 'Somente o administrador.' }), true);

    if (req.method === 'POST' && url.pathname === '/api/minha-senha') {
      const d = await corpo(req), r = auth.trocarPropriaSenha(eu.id, d.atual, d.nova);
      return r.erro ? enviar(res, 400, { erro: r.erro }) : enviar(res, 200, { ok: true });
    }

    // ---- administração de usuários ----
    if (url.pathname === '/api/usuarios') {
      if (soAdmin()) return;
      if (req.method === 'GET') return enviar(res, 200, auth.lista());
      if (req.method === 'POST') {
        const d = await corpo(req);
        const r = auth.criar({ usuario: d.usuario, nome: d.nome, senha: d.senha, perfil: d.perfil, status: 'ativo', aprovadoPor: eu.nome });
        if (r.erro) return enviar(res, 400, { erro: r.erro });
        console.log(`[usuários] ${eu.usuario} criou ${r.usuario.usuario}`);
        return enviar(res, 200, r);
      }
    }
    const mu = url.pathname.match(/^\/api\/usuarios\/([^/]+)$/);
    if (mu) {
      if (soAdmin()) return;
      const id = decodeURIComponent(mu[1]);
      if (req.method === 'PATCH') {
        const d = await corpo(req);
        const r = auth.alterar(id, { perfil: d.perfil, status: d.status, senha: d.senha }, eu);
        if (r.erro) return enviar(res, 400, { erro: r.erro });
        console.log(`[usuários] ${eu.usuario} alterou ${r.usuario.usuario}`);
        return enviar(res, 200, r);
      }
      if (req.method === 'DELETE') {
        const r = auth.remover(id);
        return r.erro ? enviar(res, 400, { erro: r.erro }) : enviar(res, 200, r);
      }
    }

    if (url.pathname === '/api/armarios') {
      if (req.method === 'GET') return enviar(res, 200, armarios);
      if (req.method === 'PUT') {
        if (soAdmin()) return;
        const l = await corpo(req), vistos = new Set();
        if (!Array.isArray(l) || l.length > 5000) return enviar(res, 400, { erro: 'Lista inválida.' });
        const nova = [];
        for (const a of l) {
          const numero = txt(a && a.numero).slice(0, 20), local = txt(a && a.local).slice(0, 120);
          if (!numero) return enviar(res, 400, { erro: 'Todo armário precisa de número.' });
          if (vistos.has(numero.toLowerCase())) return enviar(res, 400, { erro: `Armário ${numero} repetido.` });
          vistos.add(numero.toLowerCase()); nova.push({ numero, local });
        }
        armarios = nova; gravarArmarios();
        console.log(`[armários] ${eu.usuario} salvou ${armarios.length} armários`);
        return enviar(res, 200, armarios);
      }
    }

    // Administrador esvazia armários: tudo que estava guardado sai e o armário fica livre.
    if (req.method === 'POST' && url.pathname === '/api/armarios/esvaziar') {
      if (soAdmin()) return;
      const d = await corpo(req), motivo = txt(d && d.motivo).slice(0, 300);
      const ids = Array.isArray(d && d.ids) ? d.ids.filter(x => typeof x === 'string') : [];
      if (!ids.length) return enviar(res, 400, { erro: 'Escolha pelo menos um armário.' });
      if (motivo.length < 3) return enviar(res, 400, { erro: 'Informe o motivo.' });
      const t = Date.now(), feitos = [];
      for (const id of ids) {
        const p = pacientes.get(id);
        if (!p || p.status === 'finalizado') continue;
        const its = p.itens.filter(i => i.status === 'guardado');
        for (const i of its) { i.status = 'entregue'; i.entregueA = 'Esvaziado pela administração'; i.entregueEm = t; i.esvaziado = true; }
        p.status = 'finalizado'; p.finalizadoEm = t; p.esvaziadoPor = eu.nome;
        p.historico.unshift({ t, msg: `Armário ${p.armario} esvaziado pela administração (${its.length} ${its.length === 1 ? 'item retirado' : 'itens retirados'}). Motivo: ${motivo}`, por: eu.nome });
        tocar(p); feitos.push(p.armario);
      }
      if (feitos.length) gravar();
      console.log(`[armários] ${eu.usuario} esvaziou: ${feitos.join(', ') || 'nenhum'} — ${motivo}`);
      return enviar(res, 200, { ok: true, armarios: feitos });
    }

    if (req.method === 'POST' && url.pathname === '/api/mv/procurar') {
      if (soAdmin()) return;
      try { return enviar(res, 200, { ok: true, tabelas: await mv.procurarAcompanhantes(cfgMV) }); }
      catch (e) { return enviar(res, 200, { ok: false, erro: mv.explicar(e) }); }
    }

    if (req.method === 'GET' && url.pathname === '/api/pacientes')
      return enviar(res, 200, [...pacientes.values()]);

    if (req.method === 'GET' && url.pathname === '/api/mv')
      return enviar(res, 200, estadoMV);

    if (req.method === 'POST' && url.pathname === '/api/mv/sincronizar') {
      if (usaMV) await sincronizarMV();
      return enviar(res, 200, estadoMV);
    }

    // Configuração do MV: só administrador. A senha nunca volta para a tela.
    if (url.pathname === '/api/mv/config') {
      if (soAdmin()) return;
      if (req.method === 'GET')
        return enviar(res, 200, { usuario: cfgMV.usuario || '', conexao: cfgMV.conexao || '', clienteOracle: cfgMV.clienteOracle || '', senhaPreenchida: !!cfgMV.senha, simulacao: cfgMV.simulacao, consultas: cfgMV.consultas });
      if (req.method === 'POST') {
        const d = await corpo(req);
        const q = d.consultas && typeof d.consultas === 'object' ? d.consultas : {};
        const consultas = {};
        for (const k of ['internados', 'altas', 'acompanhantes']) if (typeof q[k] === 'string') consultas[k] = q[k].slice(0, 20000);
        const dados = { usuario: txt(d.usuario), senha: typeof d.senha === 'string' ? d.senha : '', conexao: txt(d.conexao), clienteOracle: txt(d.clienteOracle), consultas };
        if (!dados.usuario || !dados.conexao || (!dados.senha && !cfgMV.senha)) return enviar(res, 400, { erro: 'Preencha usuário, senha e conexão.' });
        let resultado = { ok: true, testado: false };
        if (!d.semTestar) {
          const qt = { ...cfgMV.consultas };
          for (const k of Object.keys(consultas)) qt[k] = consultas[k].trim().replace(/;\s*$/, '') || mv.PADRAO[k];
          const teste = { ...cfgMV, ativo: true, simulacao: false, erroConfig: null, ...dados, consultas: qt, senha: dados.senha || cfgMV.senha, clienteOracle: dados.clienteOracle || undefined };
          await mv.fechar();
          try {
            const r = await mv.buscar(teste);
            resultado = { ok: true, testado: true, internados: r.internados.length, altas: r.altas.length, temAcompanhantes: r.temAcompanhantes, erroAcompanhantes: r.erroAcompanhantes, acompanhantes: r.internados.reduce((n, i) => n + i.acompanhantes.length, 0) };
          } catch (e) {
            await mv.fechar();
            return enviar(res, 200, { ok: false, erro: mv.explicar(e) });
          }
        }
        mv.salvarConfig(dados); await mv.fechar();
        cfgMV = mv.lerConfig(); usaMV = cfgMV.ativo || cfgMV.simulacao; agendarMV();
        console.log(`[MV] Configuração salva por ${eu.usuario}.`);
        return enviar(res, 200, resultado);
      }
    }

    const m = url.pathname.match(/^\/api\/pacientes\/([^/]+)$/);
    if (req.method === 'PUT' && m) {
      const id = decodeURIComponent(m[1]), p = await corpo(req);
      if (!valido(p) || p.id !== id) return enviar(res, 400, { erro: 'registro inválido' });
      const antigo = pacientes.get(id);
      if (antigo && (p.versao || 0) !== (antigo.versao || 0))
        return enviar(res, 409, { erro: 'A ficha foi atualizada (pelo MV ou por outra pessoa) enquanto você mexia. Confira e faça de novo.', paciente: antigo });
      // Registra no histórico quem fez cada ação nova (pelo login, não pelo que a tela diz).
      const ja = new Map((antigo ? antigo.historico : []).map(h => [h.t + '|' + h.msg, h]));
      p.historico = p.historico.map(h => ja.get(h.t + '|' + h.msg) || { ...h, por: eu.nome });
      p.versao = antigo ? antigo.versao || 0 : 0; tocar(p);
      pacientes.set(id, p); gravar();
      return enviar(res, 200, { ok: true, paciente: p });
    }

    // ---- fotos dos pertences (arquivos JPEG em dados/fotos, nome aleatório) ----
    if (req.method === 'POST' && url.pathname === '/api/fotos') {
      const b = await corpoBruto(req, LIMITE_FOTO);
      if (b.length < 100 || b[0] !== 0xFF || b[1] !== 0xD8 || b[2] !== 0xFF) return enviar(res, 400, { erro: 'A foto precisa ser JPEG.' });
      const id = crypto.randomBytes(16).toString('hex');
      fs.writeFileSync(path.join(FOTOS, id + '.jpg'), b);
      return enviar(res, 200, { id });
    }
    const mf = url.pathname.match(/^\/api\/fotos\/([a-f0-9]{32})$/);
    if (req.method === 'GET' && mf) {
      const arq = path.join(FOTOS, mf[1] + '.jpg');
      if (!fs.existsSync(arq)) return enviar(res, 404, { erro: 'Foto não encontrada.' });
      return enviar(res, 200, fs.readFileSync(arq), 'image/jpeg', { 'Cache-Control': 'private, max-age=31536000, immutable' });
    }

    if (req.method === 'POST' && url.pathname === '/api/restaurar') {
      if (soAdmin()) return;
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
}


// ---- HTTPS (cadeado) ----
// Com HTTPS=1, a mesma porta atende os dois: quem chega com TLS recebe o sistema;
// quem digita http:// recebe a página para instalar o certificado (ou vai direto, se for este PC).
let tls = null, servidor;
if (HTTPS && !process.argv.includes('--testar-mv')) {
  tls = certificado.garantir(path.join(DIR, 'https'));
  const seguro = https.createServer({ key: tls.key, cert: tls.cert }, (req, res) => {
    res.setHeader('Strict-Transport-Security', 'max-age=0');
    atender(req, res);
  });
  const aberto = http.createServer(paginaCertificado);
  servidor = net.createServer(sock => {
    sock.once('data', buf => {
      sock.pause(); sock.unshift(buf);
      (buf[0] === 0x16 ? seguro : aberto).emit('connection', sock);
      process.nextTick(() => sock.resume());
    });
    sock.on('error', () => {});
  });
} else servidor = http.createServer(atender);

// No Windows, coloca a raiz na lista de confiança deste PC (o Windows pede um "Sim" uma vez).
function instalarRaizAqui() {
  const marca = path.join(DIR, 'https', 'raiz-instalada-neste-pc');
  if (process.platform !== 'win32' || fs.existsSync(marca)) return;
  console.log('Instalando o cadeado neste computador: se o Windows perguntar, clique em SIM.');
  require('child_process').execFile('certutil', ['-user', '-addstore', 'Root', tls.caminhoRaiz], (e) => {
    if (e) console.log('Não consegui instalar o cadeado automaticamente. Abra http://localhost:' + PORT + ' e siga as instruções.');
    else { fs.writeFileSync(marca, new Date().toISOString()); console.log('Cadeado instalado neste computador.'); }
  });
}

function paginaCertificado(req, res) {
  const url = new URL(req.url, 'http://local');
  const host = (req.headers.host || '').replace(/:\d+$/, '').replace(/[^\w.\-\[\]:]/g, '');
  if (url.pathname === '/certificado.crt')
    return enviar(res, 200, fs.readFileSync(tls.caminhoRaiz), 'application/x-x509-ca-cert', { 'Content-Disposition': 'attachment; filename="guarda-volumes-certificado.crt"', 'Cache-Control': 'no-cache' });
  if (url.pathname === '/instalar-certificado.bat')
    return enviar(res, 200, fs.readFileSync(path.join(__dirname, 'instalar-certificado.bat')), 'application/octet-stream', { 'Content-Disposition': 'attachment; filename="instalar-certificado.bat"' });
  const destino = `https://${host || 'localhost'}:${PORT}/`;
  if (host === 'localhost' || host === '127.0.0.1') { res.writeHead(302, { Location: destino }); return res.end(); }
  const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Guarda-volumes — instalar o cadeado</title>
<style>body{font:16px/1.5 system-ui,Segoe UI,sans-serif;background:#0f172a;color:#e2e8f0;margin:0;display:grid;place-items:center;min-height:100vh}
main{max-width:640px;background:#1e293b;border-radius:16px;padding:32px;margin:16px;box-shadow:0 10px 40px #0008}
h1{margin:0 0 8px;font-size:24px}ol{padding-left:20px}li{margin:10px 0}a.b{display:inline-block;background:#22c55e;color:#052e16;font-weight:700;padding:10px 16px;border-radius:10px;text-decoration:none;margin:4px 0}
a.s{background:#334155;color:#e2e8f0}code{background:#0f172a;padding:2px 6px;border-radius:6px}small{color:#94a3b8}</style>
<main><h1>🔒 Falta instalar o cadeado neste computador</h1>
<p>O guarda-volumes usa conexão segura (HTTPS) para a webcam funcionar. Cada computador precisa instalar o certificado do sistema <b>uma única vez</b>.</p>
<ol>
<li><b>Jeito fácil (Windows):</b> baixe e dê dois cliques no instalador. Quando o Windows perguntar se confia no certificado <i>${certificado.RAIZ_CN}</i>, clique em <b>Sim</b>.<br>
<a class="b" href="/instalar-certificado.bat">Baixar instalador do cadeado</a></li>
<li><b>Ou manualmente:</b> <a href="/certificado.crt">baixe o certificado</a>, abra o arquivo → <i>Instalar Certificado</i> → <i>Usuário Atual</i> → <i>Colocar todos os certificados no repositório a seguir</i> → <b>Autoridades de Certificação Raiz Confiáveis</b> → Concluir.</li>
<li>Feche <b>todas</b> as janelas do navegador e abra de novo. Depois clique abaixo:<br>
<a class="b s" href="${destino}">Já instalei — abrir ${destino}</a></li>
</ol>
<p><small>Use Google Chrome ou Microsoft Edge. (O Firefox tem lista própria de certificados.)</small></p></main></html>`;
  enviar(res, 200, html, 'text/html; charset=utf-8');
}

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
      const { internados, altas, erroAcompanhantes } = await mv.buscar(cfgMV);
      const nAc = internados.reduce((n, i) => n + i.acompanhantes.length, 0);
      if (erroAcompanhantes) console.log('ATENÇÃO — acompanhantes: ' + erroAcompanhantes);
      console.log(`\nConexão OK${cfgMV.simulacao ? ' (simulação)' : ''}. Internados: ${internados.length}. Altas recentes: ${altas.length}. Acompanhantes: ${String(cfgMV.consultas.acompanhantes || '').trim() || cfgMV.simulacao ? nAc : 'consulta não configurada'}.`);
      if (!internados.length) console.log('A conexão funcionou, mas a consulta não trouxe internados. Peça ao TI para conferir a consulta em mv.js (tipo de atendimento, tabelas) e ajuste "consultas" no mv.config.json.');
      else console.table(internados.slice(0, 5).map(i => ({ atendimento: i.atendimento, nome: i.nome, leito: i.leito })));
      process.exit(0);
    } catch (e) { console.error('\nPROBLEMA: ' + mv.explicar(e)); process.exit(1); }
    finally { await mv.fechar(); }
  })();
} else servidor.listen(PORT, HOST, () => {
  if (usaMV) console.log(`MV: ${cfgMV.simulacao ? 'SIMULAÇÃO (mv.simulacao.json)' : 'conectando em ' + cfgMV.conexao}, a cada ${cfgMV.intervaloSegundos}s`);
  else console.log('MV: desligado — ' + cfgMV.erroConfig + ' (configure em Administração > Conexão com o MV)');
  agendarMV();
  const prot = HTTPS ? 'https' : 'http';
  console.log(`Guarda-volumes rodando em ${prot}://localhost:${PORT}`);
  if (HOST === '0.0.0.0' || HOST === '::') {
    const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
    console.log('ACESSO PELA REDE LIBERADO. Nos outros computadores, abra:');
    for (const ip of ips) console.log(`   ${prot}://${ip}:${PORT}`);
    if (HTTPS) console.log('   Na primeira vez em cada PC, abra http://IP:' + PORT + ' (sem o s) para instalar o cadeado.');
    else console.log('   Sem cadeado: a webcam só funciona neste computador. Use HTTPS=1 (o iniciar-rede.bat já liga).');
    if (!ips.length) console.log('   (não encontrei o IP deste computador; veja com o comando ipconfig)');
  } else console.log('Só este computador acessa. Para outros PCs da rede, use o iniciar-rede.bat.');
  console.log(`Dados em ${ARQ} (backup diário em ${BKP})`);
  if (tls) instalarRaizAqui();

});
