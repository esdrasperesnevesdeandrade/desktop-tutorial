// Painel do Proprietário: aprovar cadastros, bloquear/desbloquear o sistema e controlar a licença.
// O acesso é protegido por uma senha própria (definida com `npm run dono -- senha ...`),
// separada das contas do hospital. Opcionalmente, DONO_IPS limita de quais IPs o painel abre
// (por exemplo, só pela VPN: DONO_IPS=100.64.0.0/10 para Tailscale).
'use strict';

const crypto = require('node:crypto');
const net = require('node:net');

const SESSAO_HORAS = 12;
const MAX_TENTATIVAS = 8;
const JANELA_MS = 15 * 60 * 1000;

function ipDoCliente(req) {
  return String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
}

// Aceita IPs exatos e faixas CIDR IPv4/IPv6, separados por vírgula.
function montarFiltro(lista) {
  const regras = String(lista || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (!regras.length) return null;
  const bl = new net.BlockList();
  for (const r of regras) {
    const [ip, bits] = r.split('/');
    const tipo = net.isIPv6(ip) ? 'ipv6' : 'ipv4';
    if (!net.isIP(ip)) throw new Error(`DONO_IPS inválido: ${r}`);
    if (bits !== undefined) bl.addSubnet(ip, Number(bits), tipo);
    else bl.addAddress(ip, tipo);
  }
  return bl;
}

module.exports = function ({ rota, send, erro, lerCorpo, cookies, texto, conferirSenha, hashSenha, db, ativacao }) {
  const filtro = montarFiltro(process.env.DONO_IPS);
  const tentativas = new Map(); // ip -> { n, desde }

  function ipPermitido(req) {
    if (!filtro) return true;
    const ip = ipDoCliente(req);
    if (ip === '127.0.0.1' || ip === '::1') return true; // o próprio computador sempre pode
    return filtro.check(ip, net.isIPv6(ip) ? 'ipv6' : 'ipv4');
  }

  function sessaoValida(req) {
    const token = cookies(req).gv_dono;
    if (!token) return false;
    const s = db.prepare('SELECT * FROM sessoes_dono WHERE token = ?').get(token);
    if (!s) return false;
    if (new Date(s.expira_em) < new Date()) {
      db.prepare('DELETE FROM sessoes_dono WHERE token = ?').run(token);
      return false;
    }
    return true;
  }

  function usuariosResumo() {
    return db
      .prepare(
        `SELECT id, full_name, email, role, status, criado_em, revisado_em FROM usuarios
         ORDER BY CASE status WHEN 'pendente' THEN 0 WHEN 'aprovado' THEN 1 ELSE 2 END, criado_em DESC`
      )
      .all();
  }

  // --- login ---
  rota('GET', '/api/dono/sessao', { dono: true, publica: true }, (req, res) => {
    send(res, 200, { configurado: Boolean(db.getConfig('dono_senha_hash')), logado: sessaoValida(req) });
  });

  rota('POST', '/api/dono/login', { dono: true, publica: true }, async (req, res) => {
    const ip = ipDoCliente(req);
    const t = tentativas.get(ip);
    if (t && Date.now() - t.desde < JANELA_MS && t.n >= MAX_TENTATIVAS)
      return erro(res, 429, 'Muitas tentativas. Aguarde 15 minutos e tente de novo.');

    const hash = db.getConfig('dono_senha_hash');
    if (!hash)
      return erro(res, 409, 'A senha do proprietário é definida na ativação do sistema. Ative o sistema primeiro.');

    const b = await lerCorpo(req);
    if (!conferirSenha(String(b.senha || ''), hash)) {
      const atual = t && Date.now() - t.desde < JANELA_MS ? t : { n: 0, desde: Date.now() };
      atual.n++;
      tentativas.set(ip, atual);
      console.warn(`[proprietário] senha incorreta a partir de ${ip}`);
      return erro(res, 401, 'Senha incorreta.');
    }
    tentativas.delete(ip);
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessoes_dono (token, expira_em) VALUES (?, ?)').run(
      token,
      new Date(Date.now() + SESSAO_HORAS * 3600000).toISOString()
    );
    res.setHeader('Set-Cookie', `gv_dono=${token}; HttpOnly; Path=/; SameSite=Strict; Max-Age=${SESSAO_HORAS * 3600}`);
    console.log(`[proprietário] login a partir de ${ip}`);
    send(res, 200, { ok: true });
  });

  rota('POST', '/api/dono/logout', { dono: true, publica: true }, (req, res) => {
    const token = cookies(req).gv_dono;
    if (token) db.prepare('DELETE FROM sessoes_dono WHERE token = ?').run(token);
    res.setHeader('Set-Cookie', 'gv_dono=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0');
    send(res, 200, { ok: true });
  });

  // --- visão geral ---
  rota('GET', '/api/dono/resumo', { dono: true }, (req, res) => {
    const usuarios = usuariosResumo();
    const ocupados = db.prepare("SELECT COUNT(*) AS n FROM lockers WHERE status = 'ocupado'").get().n;
    const usos = db.prepare('SELECT COUNT(*) AS n FROM usos').get().n;
    send(res, 200, {
      situacao: db.situacao(),
      ativacao: ativacao ? ativacao() : null,
      mensagem_personalizada: db.getConfig('mensagem_bloqueio') || '',
      usuarios,
      pendentes: usuarios.filter((u) => u.status === 'pendente').length,
      armarios_ocupados: ocupados,
      total_usos: usos,
      horario_servidor: new Date().toISOString(),
    });
  });

  // --- cadastros ---
  function mudarStatus(status) {
    return (req, res, { params }) => {
      const id = Number(params.id);
      const r = db
        .prepare('UPDATE usuarios SET status = ?, revisado_em = ? WHERE id = ?')
        .run(status, new Date().toISOString(), id);
      if (!r.changes) return erro(res, 404, 'Usuário não encontrado.');
      if (status !== 'aprovado') db.prepare('DELETE FROM sessoes WHERE usuario_id = ?').run(id);
      send(res, 200, { ok: true });
    };
  }
  rota('POST', '/api/dono/usuarios/:id/aprovar', { dono: true }, mudarStatus('aprovado'));
  rota('POST', '/api/dono/usuarios/:id/recusar', { dono: true }, mudarStatus('recusado'));

  rota('POST', '/api/dono/usuarios/:id/funcao', { dono: true }, async (req, res, { params }) => {
    const b = await lerCorpo(req);
    const role = b.role === 'admin' ? 'admin' : 'user';
    const r = db.prepare('UPDATE usuarios SET role = ? WHERE id = ?').run(role, Number(params.id));
    if (!r.changes) return erro(res, 404, 'Usuário não encontrado.');
    send(res, 200, { ok: true });
  });

  rota('DELETE', '/api/dono/usuarios/:id', { dono: true }, (req, res, { params }) => {
    const r = db.prepare('DELETE FROM usuarios WHERE id = ?').run(Number(params.id));
    if (!r.changes) return erro(res, 404, 'Usuário não encontrado.');
    send(res, 200, { ok: true });
  });

  rota('POST', '/api/dono/usuarios/:id/senha', { dono: true }, async (req, res, { params }) => {
    const b = await lerCorpo(req);
    const senha = typeof b.senha === 'string' ? b.senha : '';
    if (senha.length < 6) return erro(res, 400, 'A nova senha precisa ter pelo menos 6 caracteres.');
    const id = Number(params.id);
    const r = db.prepare('UPDATE usuarios SET senha_hash = ? WHERE id = ?').run(hashSenha(senha), id);
    if (!r.changes) return erro(res, 404, 'Usuário não encontrado.');
    db.prepare('DELETE FROM sessoes WHERE usuario_id = ?').run(id);
    send(res, 200, { ok: true });
  });

  rota('POST', '/api/dono/senha', { dono: true }, async (req, res) => {
    const b = await lerCorpo(req);
    if (!conferirSenha(String(b.atual || ''), db.getConfig('dono_senha_hash')))
      return erro(res, 400, 'A senha atual está incorreta.');
    const nova = typeof b.nova === 'string' ? b.nova : '';
    if (nova.length < 8) return erro(res, 400, 'A nova senha precisa ter pelo menos 8 caracteres.');
    db.setConfig('dono_senha_hash', hashSenha(nova));
    db.prepare('DELETE FROM sessoes_dono WHERE token <> ?').run(cookies(req).gv_dono || '');
    send(res, 200, { ok: true });
  });

  // --- bloqueio e licença ---
  rota('POST', '/api/dono/bloquear', { dono: true }, async (req, res) => {
    const b = await lerCorpo(req);
    const msg = texto(b.mensagem, 500);
    db.setConfig('bloqueado', '1');
    db.setConfig('mensagem_bloqueio', msg || null);
    console.log('[proprietário] sistema BLOQUEADO');
    send(res, 200, db.situacao());
  });

  rota('POST', '/api/dono/desbloquear', { dono: true }, (req, res) => {
    db.setConfig('bloqueado', null);
    console.log('[proprietário] sistema desbloqueado');
    send(res, 200, db.situacao());
  });

  rota('POST', '/api/dono/configuracoes', { dono: true }, async (req, res) => {
    const b = await lerCorpo(req);
    if ('licenca_ate' in b) {
      const v = texto(b.licenca_ate, 10);
      if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return erro(res, 400, 'Data inválida.');
      db.setConfig('licenca_ate', v || null);
    }
    if ('mensagem' in b) db.setConfig('mensagem_bloqueio', texto(b.mensagem, 500) || null);
    if ('contato' in b) db.setConfig('contato', texto(b.contato, 200) || null);
    send(res, 200, db.situacao());
  });

  return { ipPermitido, sessaoValida };
};
