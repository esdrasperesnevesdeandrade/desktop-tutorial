// Login, cadastro e sessões. Usuários ficam numa tabela própria (com senha criptografada),
// fora da API genérica de entidades.
import { randomBytes, scryptSync, timingSafeEqual, randomUUID } from 'node:crypto';
import { rawDb } from './db.js';

const SESSION_DAYS = Number(process.env.SESSION_DAYS || 7);
const COOKIE = 'hmp_session';

export const ROLES = {
  admin: 'Administrador',
  assistente_social: 'Assistente Social',
  portaria: 'Portaria',
  enfermagem: 'Enfermagem',
};

rawDb.exec(`CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  cress TEXT,
  signature_url TEXT,
  status TEXT NOT NULL,           -- pendente | ativo | inativo
  created_date TEXT NOT NULL,
  updated_date TEXT NOT NULL
)`);
rawDb.exec(`CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL
)`);
// Telas que o usuário pode acessar (JSON). Vazio/nulo = padrão do perfil (todas as permitidas).
try { rawDb.exec('ALTER TABLE users ADD COLUMN allowed_pages TEXT'); } catch { /* já existe */ }

const hash = (password) => {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
};
const verify = (password, stored) => {
  const [salt, key] = String(stored).split(':');
  if (!salt || !key) return false;
  const a = Buffer.from(key, 'hex');
  const b = scryptSync(password, salt, 64);
  return a.length === b.length && timingSafeEqual(a, b);
};

// Dados do usuário que podem ir para o navegador (nunca a senha)
export const publicUser = (u) => u && ({
  id: u.id, username: u.username, name: u.name, full_name: u.name, email: u.username,
  role: u.role, role_label: ROLES[u.role] || u.role, cress: u.cress || '',
  signature_url: u.signature_url || '', status: u.status,
  can_sign: ['assistente_social', 'admin'].includes(u.role) && !!u.signature_url,
  // null = todas as telas permitidas (admin sempre vê tudo); senão, a lista escolhida pelo admin
  allowed_pages: u.role === 'admin' ? null : parsePages(u.allowed_pages),
  created_date: u.created_date,
});

const parsePages = (v) => {
  if (v === null || v === undefined || v === '') return null;
  try { const a = JSON.parse(v); return Array.isArray(a) ? a.map(String) : null; } catch { return null; }
};

export const getUser = (id) => rawDb.prepare('SELECT * FROM users WHERE id = ?').get(id);
export const listUsers = () => rawDb.prepare('SELECT * FROM users ORDER BY name').all();
const countUsers = () => rawDb.prepare('SELECT COUNT(*) AS n FROM users').get().n;

export function register({ username, name, password, role, cress }) {
  username = String(username || '').trim().toLowerCase();
  name = String(name || '').trim();
  if (!username || !name) throw new Error('Informe nome e usuário');
  if (!password || String(password).length < 6) throw new Error('A senha precisa ter ao menos 6 caracteres');
  if (rawDb.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) throw new Error('Este usuário já existe');
  const first = countUsers() === 0;
  // A primeira conta criada vira administradora e já fica ativa. As demais aguardam aprovação.
  const finalRole = first ? 'admin' : (ROLES[role] && role !== 'admin' ? role : 'portaria');
  const now = new Date().toISOString();
  const id = randomUUID();
  rawDb.prepare(`INSERT INTO users (id, username, name, password_hash, role, cress, signature_url, status, created_date, updated_date)
    VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, ?)`)
    .run(id, username, name, hash(password), finalRole, String(cress || '').trim(), first ? 'ativo' : 'pendente', now, now);
  return getUser(id);
}

export function login(username, password) {
  const u = rawDb.prepare('SELECT * FROM users WHERE username = ?').get(String(username || '').trim().toLowerCase());
  if (!u || !verify(password, u.password_hash)) throw new Error('Usuário ou senha incorretos');
  if (u.status === 'pendente') throw new Error('Cadastro aguardando aprovação do administrador');
  if (u.status !== 'ativo') throw new Error('Usuário desativado. Procure o administrador');
  const token = randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  rawDb.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, u.id, expires);
  return { token, user: u };
}

export function logout(token) {
  if (token) rawDb.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function updateUser(id, fields) {
  const allowed = ['name', 'role', 'cress', 'signature_url', 'status'];
  const sets = [], vals = [];
  for (const k of allowed) if (fields[k] !== undefined) { sets.push(`${k} = ?`); vals.push(fields[k]); }
  if (fields.allowed_pages !== undefined) {
    const v = Array.isArray(fields.allowed_pages) ? JSON.stringify(fields.allowed_pages.map(String)) : null;
    sets.push('allowed_pages = ?'); vals.push(v);
  }
  if (fields.password) {
    if (String(fields.password).length < 6) throw new Error('A senha precisa ter ao menos 6 caracteres');
    sets.push('password_hash = ?'); vals.push(hash(fields.password));
  }
  if (!sets.length) return getUser(id);
  sets.push('updated_date = ?'); vals.push(new Date().toISOString());
  rawDb.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`).run(...vals, id);
  if (fields.status && fields.status !== 'ativo') rawDb.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  return getUser(id);
}

export function deleteUser(id) {
  rawDb.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  return rawDb.prepare('DELETE FROM users WHERE id = ?').run(id).changes > 0;
}

const readCookie = (req) => {
  const raw = req.headers.cookie || '';
  const m = raw.split(';').map(s => s.trim()).find(s => s.startsWith(`${COOKIE}=`));
  return m ? decodeURIComponent(m.slice(COOKIE.length + 1)) : null;
};

export function setSessionCookie(res, token) {
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}`);
}
export function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

// Middleware: identifica o usuário pela sessão (req.user) ou responde 401
export function requireAuth(req, res, next) {
  const token = readCookie(req);
  if (token) {
    const s = rawDb.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
    if (s && s.expires_at > new Date().toISOString()) {
      const u = getUser(s.user_id);
      if (u && u.status === 'ativo') { req.user = u; req.sessionToken = token; return next(); }
    }
  }
  res.status(401).json({ error: 'Faça login para continuar' });
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Apenas o administrador pode fazer isso' });
  next();
}

export { readCookie };
