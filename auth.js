// Usuários, senhas e sessões do guarda-volumes. Sem dependências.
// Senhas guardadas só como hash (scrypt com sal). Sessões em memória (reiniciar o servidor pede login de novo).
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARQ = path.join(__dirname, 'dados', 'usuarios.json');
const DURACAO = 12 * 60 * 60 * 1000; // sessão de 12 horas (um plantão)
const COOKIE = 'gv_sessao';

let usuarios = [];
try { usuarios = JSON.parse(fs.readFileSync(ARQ, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
const sessoes = new Map(); // token -> { id, expira }
const falhas = new Map();  // ip -> { n, ate }

function gravar() {
  fs.mkdirSync(path.dirname(ARQ), { recursive: true });
  fs.writeFileSync(ARQ + '.tmp', JSON.stringify(usuarios, null, 1));
  fs.renameSync(ARQ + '.tmp', ARQ);
}

const hash = (senha, sal) => crypto.scryptSync(String(senha), sal, 64).toString('hex');
function conferir(u, senha) {
  const a = Buffer.from(hash(senha, u.sal), 'hex'), b = Buffer.from(u.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const publico = u => ({ id: u.id, usuario: u.usuario, nome: u.nome, perfil: u.perfil, status: u.status, criadoEm: u.criadoEm, aprovadoPor: u.aprovadoPor || null, ultimoAcesso: u.ultimoAcesso || null });
const normal = s => String(s || '').trim().toLowerCase();

function validar({ usuario, nome, senha }, exigeSenha = true) {
  if (!/^[a-z0-9._-]{3,30}$/.test(normal(usuario))) return 'Usuário deve ter de 3 a 30 letras, números, ponto, hífen ou sublinhado (sem espaço).';
  if (!String(nome || '').trim()) return 'Informe o nome.';
  if (exigeSenha && String(senha || '').length < 6) return 'A senha precisa ter pelo menos 6 caracteres.';
  return null;
}

function criar({ usuario, nome, senha, perfil = 'porteiro', status = 'pendente', aprovadoPor = null }) {
  const erro = validar({ usuario, nome, senha });
  if (erro) return { erro };
  if (usuarios.some(u => u.usuario === normal(usuario))) return { erro: 'Esse usuário já existe.' };
  const sal = crypto.randomBytes(16).toString('hex');
  const u = { id: crypto.randomUUID(), usuario: normal(usuario), nome: String(nome).trim().slice(0, 80), perfil: perfil === 'admin' ? 'admin' : 'porteiro', status, sal, hash: hash(senha, sal), criadoEm: Date.now(), aprovadoPor };
  usuarios.push(u); gravar();
  return { usuario: publico(u) };
}

const nenhumUsuario = () => usuarios.length === 0;
const admins = () => usuarios.filter(u => u.perfil === 'admin' && u.status === 'ativo');

function bloqueadoPorTentativas(ip) {
  const f = falhas.get(ip);
  return f && f.ate > Date.now() ? Math.ceil((f.ate - Date.now()) / 1000) : 0;
}

function entrar(usuario, senha, ip) {
  const espera = bloqueadoPorTentativas(ip);
  if (espera) return { erro: `Muitas tentativas erradas. Aguarde ${espera} segundos.` };
  const u = usuarios.find(x => x.usuario === normal(usuario));
  if (!u || !conferir(u, senha)) {
    const f = falhas.get(ip) || { n: 0, ate: 0 }; f.n++;
    if (f.n >= 5) { f.ate = Date.now() + 60000; f.n = 0; }
    falhas.set(ip, f);
    return { erro: 'Usuário ou senha incorretos.' };
  }
  falhas.delete(ip);
  if (u.status === 'pendente') return { erro: 'Seu acesso ainda não foi autorizado pelo administrador.' };
  if (u.status === 'bloqueado') return { erro: 'Seu acesso está bloqueado. Fale com o administrador.' };
  const token = crypto.randomBytes(32).toString('hex');
  sessoes.set(token, { id: u.id, expira: Date.now() + DURACAO });
  u.ultimoAcesso = Date.now(); gravar();
  return { token, usuario: publico(u) };
}

function lerCookie(req) {
  const m = (req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([a-f0-9]{64})'));
  return m ? m[1] : null;
}

// Usuário logado da requisição, ou null. Só vale se ainda estiver ativo.
function sessao(req) {
  const token = lerCookie(req), s = token && sessoes.get(token);
  if (!s) return null;
  if (s.expira < Date.now()) { sessoes.delete(token); return null; }
  const u = usuarios.find(x => x.id === s.id);
  if (!u || u.status !== 'ativo') { sessoes.delete(token); return null; }
  return publico(u);
}

function sair(req) { const t = lerCookie(req); if (t) sessoes.delete(t); }
const cookie = token => `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${DURACAO / 1000}`;
const cookieSair = () => `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`;

function encerrarSessoesDe(id) { for (const [t, s] of sessoes) if (s.id === id) sessoes.delete(t); }

// Ações do administrador. Retorna { erro } ou { usuario }.
function alterar(id, mudancas, admin) {
  const u = usuarios.find(x => x.id === id);
  if (!u) return { erro: 'Usuário não encontrado.' };
  const eraAdminAtivo = u.perfil === 'admin' && u.status === 'ativo';
  const novoPerfil = mudancas.perfil ? (mudancas.perfil === 'admin' ? 'admin' : 'porteiro') : u.perfil;
  const novoStatus = mudancas.status && ['ativo', 'bloqueado', 'pendente'].includes(mudancas.status) ? mudancas.status : u.status;
  if (eraAdminAtivo && (novoPerfil !== 'admin' || novoStatus !== 'ativo') && admins().length === 1)
    return { erro: 'Precisa existir pelo menos um administrador ativo.' };
  if (mudancas.senha !== undefined) {
    if (String(mudancas.senha).length < 6) return { erro: 'A senha precisa ter pelo menos 6 caracteres.' };
    u.sal = crypto.randomBytes(16).toString('hex'); u.hash = hash(mudancas.senha, u.sal);
    encerrarSessoesDe(u.id);
  }
  if (u.status === 'pendente' && novoStatus === 'ativo') u.aprovadoPor = admin.nome;
  u.perfil = novoPerfil; u.status = novoStatus;
  if (u.status !== 'ativo') encerrarSessoesDe(u.id);
  gravar();
  return { usuario: publico(u) };
}

function remover(id) {
  const u = usuarios.find(x => x.id === id);
  if (!u) return { erro: 'Usuário não encontrado.' };
  if (u.perfil === 'admin' && u.status === 'ativo' && admins().length === 1) return { erro: 'Não dá para remover o único administrador.' };
  usuarios = usuarios.filter(x => x.id !== id); encerrarSessoesDe(id); gravar();
  return { ok: true };
}

function trocarPropriaSenha(id, atual, nova) {
  const u = usuarios.find(x => x.id === id);
  if (!u || !conferir(u, atual)) return { erro: 'Senha atual incorreta.' };
  return alterar(id, { senha: nova }, null);
}

const lista = () => usuarios.map(publico).sort((a, b) => (a.status === 'pendente' ? -1 : 0) - (b.status === 'pendente' ? -1 : 0) || a.nome.localeCompare(b.nome, 'pt'));

module.exports = { criar, entrar, sessao, sair, cookie, cookieSair, nenhumUsuario, alterar, remover, lista, trocarPropriaSenha };
