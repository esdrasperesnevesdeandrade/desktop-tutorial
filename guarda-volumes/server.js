// GuardaFácil - servidor local
// Requer apenas Node.js 22.13 ou superior (usa o SQLite embutido no Node).
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const db = require('./db');
const licenca = require('./licenca');
const { lerPublico } = require('./caminhos');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const SESSION_DAYS = 30;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
};

// ---------- utilidades ----------

function send(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(body);
}

function erro(res, status, mensagem) {
  send(res, status, { erro: mensagem });
}

function lerCorpo(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => {
      raw += c;
      if (raw.length > 1e6) {
        reject(new Error('Corpo muito grande'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('JSON inválido'));
      }
    });
    req.on('error', reject);
  });
}

function cookies(req) {
  const out = {};
  for (const parte of (req.headers.cookie || '').split(';')) {
    const i = parte.indexOf('=');
    if (i > 0) out[parte.slice(0, i).trim()] = decodeURIComponent(parte.slice(i + 1).trim());
  }
  return out;
}

function hashSenha(senha) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(senha, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function conferirSenha(senha, guardado) {
  const [salt, hash] = String(guardado).split(':');
  if (!salt || !hash) return false;
  const calc = crypto.scryptSync(senha, salt, 64);
  const ref = Buffer.from(hash, 'hex');
  return ref.length === calc.length && crypto.timingSafeEqual(ref, calc);
}

function texto(v, max = 200) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function publicUser(u) {
  return u && { id: u.id, full_name: u.full_name, email: u.email, role: u.role };
}

// "3h 25min", igual ao sistema original
function tempoDeUso(inicioIso, fim = new Date()) {
  const ms = Math.max(0, fim - new Date(inicioIso));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return `${h}h ${m}min`;
}

// ---------- sessão ----------

function usuarioDaSessao(req) {
  const token = cookies(req).gv_sessao;
  if (!token) return null;
  const s = db.prepare('SELECT * FROM sessoes WHERE token = ?').get(token);
  if (!s) return null;
  if (new Date(s.expira_em) < new Date()) {
    db.prepare('DELETE FROM sessoes WHERE token = ?').run(token);
    return null;
  }
  const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(s.usuario_id);
  return u && u.status === 'aprovado' ? u : null;
}

function criarSessao(res, usuarioId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expira = new Date(Date.now() + SESSION_DAYS * 86400000);
  db.prepare('INSERT INTO sessoes (token, usuario_id, expira_em) VALUES (?, ?, ?)').run(
    token,
    usuarioId,
    expira.toISOString()
  );
  res.setHeader(
    'Set-Cookie',
    `gv_sessao=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`
  );
}

// ---------- rotas da API ----------

const rotas = [];
function rota(metodo, padrao, opcoes, fn) {
  if (typeof opcoes === 'function') {
    fn = opcoes;
    opcoes = {};
  }
  const nomes = [];
  const re = new RegExp(
    '^' + padrao.replace(/:(\w+)/g, (_, n) => (nomes.push(n), '([^/]+)')) + '$'
  );
  rotas.push({ metodo, re, nomes, fn, ...opcoes });
}

// Autenticação
rota('GET', '/api/auth/me', { publica: true, livre: true }, (req, res, { usuario }) => {
  if (!usuario) return erro(res, 401, 'Não autenticado');
  send(res, 200, publicUser(usuario));
});

rota('POST', '/api/auth/register', { publica: true, livre: true }, async (req, res) => {
  const b = await lerCorpo(req);
  const full_name = texto(b.full_name, 120);
  const email = texto(b.email, 200).toLowerCase();
  const senha = typeof b.password === 'string' ? b.password : '';
  if (!full_name || !email || !senha) return erro(res, 400, 'Preencha nome, e-mail e senha.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return erro(res, 400, 'E-mail inválido.');
  if (senha.length < 6) return erro(res, 400, 'A senha precisa ter pelo menos 6 caracteres.');
  if (db.prepare('SELECT 1 FROM usuarios WHERE email = ?').get(email))
    return erro(res, 409, 'Já existe uma conta com este e-mail.');

  const total = db.prepare('SELECT COUNT(*) AS n FROM usuarios').get().n;
  const permitir = process.env.ALLOW_SIGNUP !== 'false';
  if (total > 0 && !permitir) return erro(res, 403, 'Cadastro desativado. Peça a um administrador.');

  // A primeira conta criada vira administradora e já entra aprovada.
  // As demais ficam pendentes até o proprietário aprovar no Painel do Proprietário.
  const primeira = total === 0;
  const r = db
    .prepare('INSERT INTO usuarios (full_name, email, senha_hash, role, status) VALUES (?, ?, ?, ?, ?)')
    .run(full_name, email, hashSenha(senha), primeira ? 'admin' : 'user', primeira ? 'aprovado' : 'pendente');
  if (!primeira) {
    return send(res, 202, {
      pendente: true,
      mensagem: 'Cadastro enviado! Você poderá entrar assim que ele for aprovado.',
    });
  }
  criarSessao(res, Number(r.lastInsertRowid));
  send(res, 201, publicUser(db.prepare('SELECT * FROM usuarios WHERE id = ?').get(r.lastInsertRowid)));
});

rota('POST', '/api/auth/login', { publica: true, livre: true }, async (req, res) => {
  const b = await lerCorpo(req);
  const email = texto(b.email, 200).toLowerCase();
  const u = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
  if (!u || !conferirSenha(String(b.password || ''), u.senha_hash))
    return erro(res, 401, 'E-mail ou senha incorretos.');
  if (u.status === 'pendente')
    return erro(res, 403, 'Seu cadastro está aguardando aprovação. Tente novamente mais tarde.');
  if (u.status !== 'aprovado') return erro(res, 403, 'Seu cadastro não foi aprovado.');
  criarSessao(res, u.id);
  send(res, 200, publicUser(u));
});

rota('POST', '/api/auth/logout', { publica: true, livre: true }, (req, res) => {
  const token = cookies(req).gv_sessao;
  if (token) db.prepare('DELETE FROM sessoes WHERE token = ?').run(token);
  res.setHeader('Set-Cookie', 'gv_sessao=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
  send(res, 200, { ok: true });
});

// ---------- ativação vinculada ao computador ----------
let ativadoCache = null;
function estaAtivado() {
  if (ativadoCache === null) ativadoCache = licenca.chaveValida(db.getConfig('ativacao_chave'));
  return ativadoCache;
}

// Situação do sistema (ativação / bloqueio / licença) — pública para as telas de bloqueio e ativação
rota('GET', '/api/status', { publica: true, livre: true, ativacao: true }, (req, res) => {
  const ativado = estaAtivado();
  send(res, 200, {
    ...db.situacao(),
    ativado,
    codigo_computador: ativado ? undefined : licenca.codigoDoComputador(),
    precisa_senha_dono: ativado ? undefined : !db.getConfig('dono_senha_hash'),
  });
});

rota('POST', '/api/ativacao', { publica: true, livre: true, ativacao: true }, async (req, res) => {
  if (estaAtivado()) return erro(res, 409, 'O sistema já está ativado neste computador.');
  const b = await lerCorpo(req);
  const chave = licenca.normalizarChave(b.chave);
  if (!licenca.chaveValida(chave)) {
    console.warn('[ativação] chave inválida para este computador');
    return erro(res, 400, 'Chave de ativação inválida para este computador. Confira se ela foi gerada para o código mostrado na tela.');
  }
  // Na primeira ativação, quem ativa (o proprietário) também define a senha do Painel do Proprietário.
  if (!db.getConfig('dono_senha_hash')) {
    const senha = typeof b.senha_dono === 'string' ? b.senha_dono : '';
    if (senha.length < 8) return erro(res, 400, 'Defina a senha do Painel do Proprietário (mínimo de 8 caracteres).');
    db.setConfig('dono_senha_hash', hashSenha(senha));
  }
  db.setConfig('ativacao_chave', chave);
  db.setConfig('ativado_em', new Date().toISOString());
  ativadoCache = true;
  console.log(`[ativação] sistema ativado no computador ${licenca.codigoDoComputador()}`);
  send(res, 200, { ok: true });
});

// Armários
rota('GET', '/api/lockers', (req, res) => {
  send(res, 200, db.prepare('SELECT * FROM lockers ORDER BY numero').all());
});

rota('POST', '/api/lockers/:numero/ocupar', async (req, res, { params }) => {
  const b = await lerCorpo(req);
  const colaborador = texto(b.colaborador, 120);
  const setor = texto(b.setor, 120);
  const telefone = texto(b.telefone, 40);
  if (!colaborador || !setor || !telefone) return erro(res, 400, 'Por favor, preencha nome, setor e telefone');
  const digitos = telefone.replace(/\D/g, '');
  if (digitos.length < 10 || digitos.length > 11)
    return erro(res, 400, 'Telefone inválido. Informe DDD + número, por exemplo (81) 99999-9999.');
  const numero = Number(params.numero);
  const l = db.prepare('SELECT * FROM lockers WHERE numero = ?').get(numero);
  if (!l) return erro(res, 404, 'Armário não encontrado.');
  if (l.status === 'ocupado') return erro(res, 409, `O armário ${numero} já está ocupado.`);
  db.prepare(
    `UPDATE lockers SET status = 'ocupado', colaborador_atual = ?, setor_atual = ?,
     telefone_atual = ?, hora_inicio = ? WHERE numero = ?`
  ).run(colaborador, setor, telefone || null, new Date().toISOString(), numero);
  send(res, 200, db.prepare('SELECT * FROM lockers WHERE numero = ?').get(numero));
});

rota('POST', '/api/lockers/:numero/liberar', (req, res, { params, usuario }) => {
  const numero = Number(params.numero);
  const l = db.prepare('SELECT * FROM lockers WHERE numero = ?').get(numero);
  if (!l) return erro(res, 404, 'Armário não encontrado.');
  if (l.status !== 'ocupado') return erro(res, 409, `O armário ${numero} já está livre.`);
  const saida = new Date();
  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO usos (numero_armario, colaborador, setor, telefone, hora_entrada, hora_saida, tempo_uso, registrado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      numero,
      l.colaborador_atual,
      l.setor_atual,
      l.telefone_atual,
      l.hora_inicio,
      saida.toISOString(),
      tempoDeUso(l.hora_inicio, saida),
      usuario.email
    );
    db.prepare(
      `UPDATE lockers SET status = 'livre', colaborador_atual = NULL, setor_atual = NULL,
       telefone_atual = NULL, hora_inicio = NULL WHERE numero = ?`
    ).run(numero);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  send(res, 200, db.prepare('SELECT * FROM lockers WHERE numero = ?').get(numero));
});

// Histórico de uso
rota('GET', '/api/usages', (req, res, { url }) => {
  const limite = Math.min(Number(url.searchParams.get('limit')) || 100000, 100000);
  send(res, 200, db.prepare('SELECT * FROM usos ORDER BY hora_entrada DESC LIMIT ?').all(limite));
});

// Nomes e setores já usados (para o campo "Selecione ou digite")
rota('GET', '/api/sugestoes', (req, res) => {
  const col = db
    .prepare(
      `SELECT colaborador AS v FROM usos UNION SELECT colaborador_atual FROM lockers WHERE colaborador_atual IS NOT NULL ORDER BY v`
    )
    .all()
    .map((r) => r.v)
    .filter(Boolean);
  const set = db
    .prepare(
      `SELECT setor AS v FROM usos UNION SELECT setor_atual FROM lockers WHERE setor_atual IS NOT NULL ORDER BY v`
    )
    .all()
    .map((r) => r.v)
    .filter(Boolean);
  send(res, 200, { colaboradores: col, setores: set });
});

// Usuários (somente administradores)
rota('GET', '/api/users', { admin: true }, (req, res) => {
  send(
    res,
    200,
    db.prepare('SELECT id, full_name, email, role, criado_em FROM usuarios ORDER BY full_name').all()
  );
});

rota('POST', '/api/users/:id/role', { admin: true }, async (req, res, { params, usuario }) => {
  const b = await lerCorpo(req);
  const role = b.role === 'admin' ? 'admin' : 'user';
  const id = Number(params.id);
  if (id === usuario.id && role !== 'admin')
    return erro(res, 400, 'Você não pode remover o seu próprio acesso de administrador.');
  const r = db.prepare('UPDATE usuarios SET role = ? WHERE id = ?').run(role, id);
  if (!r.changes) return erro(res, 404, 'Usuário não encontrado.');
  send(res, 200, { ok: true });
});

// ---------- Painel do Proprietário ----------
const dono = require('./dono')({ rota, send, erro, lerCorpo, cookies, texto, conferirSenha, hashSenha, db,
  ativacao: () => ({ ativado: estaAtivado(), codigo: licenca.codigoDoComputador(), ativado_em: db.getConfig('ativado_em') }) });

// ---------- servidor ----------

function servirArquivo(req, res, pathname) {
  if (pathname === '/proprietario' || pathname === '/proprietario/') pathname = '/proprietario.html';
  let nome = pathname.replace(/^\/+/, '');
  if (nome.includes('..') || nome.includes('\\')) {
    res.writeHead(403);
    return res.end();
  }
  let conteudo = nome ? lerPublico(nome) : null;
  if (!conteudo) {
    // SPA: qualquer rota sem extensão devolve o index.html
    if (path.extname(nome)) {
      res.writeHead(404);
      return res.end('Não encontrado');
    }
    nome = 'index.html';
    conteudo = lerPublico(nome);
  }
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(nome)] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  res.end(req.method === 'HEAD' ? undefined : conteudo);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) {
      for (const r of rotas) {
        if (r.metodo !== req.method) continue;
        const m = url.pathname.match(r.re);
        if (!m) continue;
        const params = Object.fromEntries(r.nomes.map((n, i) => [n, decodeURIComponent(m[i + 1])]));
        if (r.dono) {
          if (!dono.ipPermitido(req)) return erro(res, 403, 'Acesso ao painel não permitido a partir deste endereço.');
          if (!r.publica && !dono.sessaoValida(req)) return erro(res, 401, 'Entre com a senha do proprietário.');
          return await r.fn(req, res, { params, url });
        }
        if (!r.ativacao && !estaAtivado())
          return send(res, 423, { erro: 'Sistema não ativado neste computador.', nao_ativado: true });
        if (!r.livre) {
          const sit = db.situacao();
          if (sit.bloqueado) return send(res, 423, { erro: sit.mensagem, bloqueado: true, ...sit });
        }
        const usuario = usuarioDaSessao(req);
        if (!r.publica && !usuario) return erro(res, 401, 'Não autenticado');
        if (r.admin && usuario.role !== 'admin')
          return erro(res, 403, 'Esta função é exclusiva para administradores.');
        return await r.fn(req, res, { params, usuario, url });
      }
      return erro(res, 404, 'Rota não encontrada');
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      return res.end();
    }
    servirArquivo(req, res, url.pathname);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) erro(res, 500, e.message || 'Erro interno');
  }
});

// Arquivo com o número do processo (usado para saber se já está rodando e para parar)
const PID_FILE = db.arquivo === ':memory:' ? null : path.join(path.dirname(db.arquivo), 'servidor.pid');

function iniciar({ aoIniciar, portaOcupada } = {}) {
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') {
      console.error(`\n  A porta ${PORT} já está em uso: o sistema provavelmente já está rodando.`);
      console.error(`  Abra http://localhost:${PORT} no navegador.\n`);
      if (portaOcupada) return portaOcupada();
      process.exit(1);
    }
    throw e;
  });
  server.listen(PORT, HOST, () => {
    console.log('');
    console.log('  GuardaFácil rodando!  (Desenvolvido por Esdras Peres Neves de Andrade)');
    console.log(`  Abra no navegador: http://localhost:${PORT}`);
    console.log(`  Banco de dados:    ${db.arquivo}`);
    console.log(`  Painel do dono:    http://localhost:${PORT}/proprietario`);
    console.log(`  Ativado:           ${estaAtivado() ? 'sim' : 'NÃO — código do computador ' + licenca.codigoDoComputador()}`);
    console.log('  Para parar: Ctrl + C');
    console.log(`  Iniciado em ${new Date().toLocaleString('pt-BR')}`);
    console.log('');
    if (PID_FILE) {
      fs.writeFileSync(PID_FILE, String(process.pid));
      const limpar = () => {
        try { if (fs.readFileSync(PID_FILE, 'utf8') === String(process.pid)) fs.unlinkSync(PID_FILE); } catch {}
      };
      process.on('exit', limpar);
      for (const sinal of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(sinal, () => process.exit(0));
    }
    if (aoIniciar) aoIniciar(`http://localhost:${PORT}`);
  });
}

if (require.main === module) iniciar();

module.exports = { server, iniciar, tempoDeUso, hashSenha, PORT, PID_FILE };
