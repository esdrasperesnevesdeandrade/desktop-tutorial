// Servidor local do HMP Visitantes e Acompanhantes.
// - Login/cadastro em /api/auth (sessão por cookie)
// - Usuários (admin) em /api/users, incluindo a imagem PNG da assinatura + carimbo
// - API de dados em /api/entities (banco SQLite local) — exige login
// - Funções (Oracle MV) em /api/functions/:nome — exige login
// - Em produção, também serve o site já compilado (pasta dist/)
import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import * as db from './db.js';
import * as auth from './auth.js';
import { FUNCTIONS, syncPatients, companionsFromMv, oracleConfigured, getSetting, setSetting, activeUnits } from './functions.js';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = process.cwd();
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './uploads');
fs.mkdirSync(path.join(UPLOAD_DIR, 'assinaturas'), { recursive: true });

app.use(express.json({ limit: '15mb' })); // assinaturas do acompanhante em base64

// ---------- Autenticação (sem login) ----------
app.post('/api/auth/register', (req, res) => {
  try {
    const u = auth.register(req.body || {});
    res.status(201).json({
      user: auth.publicUser(u),
      message: u.status === 'ativo'
        ? 'Conta de administrador criada. Faça login.'
        : 'Cadastro enviado. Aguarde a aprovação do administrador para entrar.',
    });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const { token, user } = auth.login(req.body?.username, req.body?.password);
    auth.setSessionCookie(res, token);
    res.json({ user: auth.publicUser(user) });
  } catch (e) { res.status(401).json({ error: e.message }); }
});

app.post('/api/auth/logout', (req, res) => {
  auth.logout(auth.readCookie(req));
  auth.clearSessionCookie(res);
  res.json({ success: true });
});

app.get('/api/auth/roles', (_req, res) => res.json(auth.ROLES));
app.get('/api/health', (_req, res) => res.json({ ok: true }));

// ---------- Daqui para baixo, tudo exige login ----------
app.use(['/api', '/uploads'], auth.requireAuth);

app.get('/api/me', (req, res) => res.json(auth.publicUser(req.user)));

app.post('/api/me/password', (req, res) => {
  try {
    auth.updateUser(req.user.id, { password: req.body?.password });
    res.json({ success: true });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.get('/api/config', (_req, res) => {
  res.json({
    oracleConfigured: oracleConfigured(),
    companionsSource: companionsFromMv() ? 'mv' : 'local',
    syncIntervalMinutes: Number(process.env.SYNC_INTERVAL_MINUTES ?? 30),
  });
});

// ---------- Enfermarias ativas na sincronização ----------
app.get('/api/sync/units', (_req, res) => {
  const seen = getSetting('mv_units_seen', []);
  const local = [...new Set(db.list('Patient').map(p => p.unit).filter(Boolean))];
  const all = [...new Set([...seen, ...local])].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  res.json({ all, active: activeUnits() });
});

app.put('/api/sync/units', auth.requireAdmin, async (req, res) => {
  const active = Array.isArray(req.body?.active) ? req.body.active.map(String) : [];
  setSetting('sync_active_units', active, 'Enfermarias ativas na sincronização');
  // Aplica na hora: oculta/mostra pacientes das unidades já no banco local
  const isActive = (u) => !active.length || active.includes(u);
  for (const p of db.list('Patient')) {
    if (p.status === 'internado' && !isActive(p.unit)) db.update('Patient', p.id, { status: 'unidade_inativa' });
    else if (p.status === 'unidade_inativa' && isActive(p.unit)) db.update('Patient', p.id, { status: 'internado' });
  }
  res.json({ active });
});

// Ciente da troca de acompanhante
app.post('/api/patients/:id/swap-seen', (req, res) => {
  const p = db.get('Patient', req.params.id);
  if (!p) return res.status(404).json({ error: 'Paciente não encontrado' });
  res.json(db.update('Patient', p.id, {
    companion_swap_seen: true,
    companion_swap_seen_by: req.user.name,
    companion_swap_seen_at: new Date().toISOString(),
  }));
});

// ---------- Usuários (administrador) ----------
app.get('/api/users', auth.requireAdmin, (_req, res) => res.json(auth.listUsers().map(auth.publicUser)));

app.put('/api/users/:id', auth.requireAdmin, (req, res) => {
  const target = auth.getUser(req.params.id);
  if (!target) return res.status(404).json({ error: 'Usuário não encontrado' });
  if (target.id === req.user.id && (req.body.role && req.body.role !== 'admin' || req.body.status && req.body.status !== 'ativo')) {
    return res.status(400).json({ error: 'Você não pode tirar seu próprio acesso de administrador' });
  }
  try {
    res.json(auth.publicUser(auth.updateUser(target.id, req.body || {})));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.delete('/api/users/:id', auth.requireAdmin, (req, res) => {
  if (req.params.id === req.user.id) return res.status(400).json({ error: 'Você não pode excluir a própria conta' });
  auth.deleteUser(req.params.id) ? res.json({ success: true }) : res.status(404).json({ error: 'Usuário não encontrado' });
});

// Imagem da assinatura + carimbo (PNG ou JPG)
const signatureUpload = multer({
  storage: multer.diskStorage({
    destination: path.join(UPLOAD_DIR, 'assinaturas'),
    filename: (req, file, cb) => cb(null, `${req.params.id}-${Date.now()}${path.extname(file.originalname || '.png').toLowerCase()}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, ['image/png', 'image/jpeg'].includes(file.mimetype)),
});
app.post('/api/users/:id/signature', auth.requireAdmin, signatureUpload.single('file'), (req, res) => {
  if (!auth.getUser(req.params.id)) return res.status(404).json({ error: 'Usuário não encontrado' });
  if (!req.file) return res.status(400).json({ error: 'Envie uma imagem PNG ou JPG' });
  // A imagem antiga é mantida no disco: termos já assinados continuam apontando para ela.
  const u = auth.updateUser(req.params.id, { signature_url: `/uploads/assinaturas/${req.file.filename}` });
  res.json(auth.publicUser(u));
});
app.delete('/api/users/:id/signature', auth.requireAdmin, (req, res) => {
  res.json(auth.publicUser(auth.updateUser(req.params.id, { signature_url: '' })));
});

// ---------- Entidades ----------
const entity = (req, res, next) => {
  if (!db.isEntity(req.params.name)) return res.status(404).json({ error: `Entidade desconhecida: ${req.params.name}` });
  next();
};

// Documentos assinados pelo Serviço Social: quem assina é sempre o usuário logado
const SIGNED = new Set(['CompanionTerm', 'CompanionDeclaration']);
const SIGNER_FIELDS = ['social_worker', 'social_worker_name', 'social_worker_cress', 'social_worker_signature_url', 'signed_by_username'];
const stripSigner = (body) => Object.fromEntries(Object.entries(body || {}).filter(([k]) => !SIGNER_FIELDS.includes(k)));
const signer = (u) => ({
  social_worker: u.id,
  social_worker_name: u.name,
  social_worker_cress: u.cress || '',
  social_worker_signature_url: u.signature_url,
  signed_by_username: u.username,
});
const canSign = (u) => auth.publicUser(u).can_sign;

// Autorizações de troca de acompanhante: só Serviço Social/admin criam e veem o motivo
const SOCIAL = (u) => ['assistente_social', 'admin'].includes(u?.role);
const AUTH_ENTITY = 'SwapAuthorization';
const hideReason = (rec, u) => (SOCIAL(u) ? rec : (({ reason, ...rest }) => rest)(rec));

app.get('/api/entities/:name', entity, (req, res) => {
  const { sort, limit, skip, q } = req.query;
  let list = db.list(req.params.name, { sort, limit, skip, query: q ? JSON.parse(q) : undefined });
  if (req.params.name === AUTH_ENTITY) list = list.map(r => hideReason(r, req.user));
  res.json(list);
});

app.get('/api/entities/:name/:id', entity, (req, res) => {
  const rec = db.get(req.params.name, req.params.id);
  if (!rec) return res.status(404).json({ error: 'Não encontrado' });
  res.json(req.params.name === AUTH_ENTITY ? hideReason(rec, req.user) : rec);
});

// Autorizações de troca: regras próprias (motivo obrigatório, autor gravado pelo servidor)
app.post(`/api/entities/${AUTH_ENTITY}`, (req, res) => {
  if (!SOCIAL(req.user)) return res.status(403).json({ error: 'Só o Serviço Social pode autorizar troca de acompanhante' });
  const b = req.body || {};
  if (!String(b.reason || '').trim()) return res.status(400).json({ error: 'Informe o motivo da autorização' });
  if (!['unidade', 'leito', 'paciente'].includes(b.scope)) return res.status(400).json({ error: 'Tipo de autorização inválido' });
  res.status(201).json(db.create(AUTH_ENTITY, {
    scope: b.scope, unit: b.unit || '', room: b.room || '',
    patient_id: b.patient_id || '', patient_code: b.patient_code || '', patient_name: b.patient_name || '',
    reason: String(b.reason).trim(), active: true,
    authorized_by: req.user.name, authorized_by_cress: req.user.cress || '', authorized_by_username: req.user.username,
    authorized_at: new Date().toISOString(),
  }));
});
app.put(`/api/entities/${AUTH_ENTITY}/:id`, (req, res) => {
  if (!SOCIAL(req.user)) return res.status(403).json({ error: 'Só o Serviço Social pode alterar autorizações' });
  const cur = db.get(AUTH_ENTITY, req.params.id);
  if (!cur) return res.status(404).json({ error: 'Não encontrado' });
  const b = req.body || {};
  const data = {};
  if (b.reason !== undefined) {
    if (!String(b.reason).trim()) return res.status(400).json({ error: 'O motivo não pode ficar vazio' });
    data.reason = String(b.reason).trim();
    data.edited_by = req.user.name; data.edited_at = new Date().toISOString();
  }
  if (b.active === false && cur.active !== false) {
    data.active = false; data.revoked_by = req.user.name; data.revoked_at = new Date().toISOString();
    data.revoke_note = String(b.revoke_note || '').trim();
  }
  if (b.active === true && cur.active === false) {
    data.active = true; data.revoked_by = ''; data.revoked_at = ''; data.revoke_note = '';
  }
  res.json(db.update(AUTH_ENTITY, cur.id, data));
});
app.delete(`/api/entities/${AUTH_ENTITY}/:id`, (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Para manter o registro, autorizações não são apagadas; use Revogar' });
  db.remove(AUTH_ENTITY, req.params.id) ? res.json({ success: true }) : res.status(404).json({ error: 'Não encontrado' });
});

app.post('/api/entities/:name', entity, (req, res) => {
  let body = req.body || {};
  if (req.params.name === 'Patient') {
    // Com o MV ligado, pacientes vêm só da sincronização
    if (oracleConfigured()) return res.status(403).json({ error: 'Os pacientes vêm do MV. Use Sincronizar agora.' });
    body = { ...body, status: 'internado' };
  }
  if (SIGNED.has(req.params.name)) {
    if (!canSign(req.user)) {
      return res.status(403).json({ error: 'Só assistentes sociais com assinatura cadastrada podem emitir este documento' });
    }
    body = { ...stripSigner(body), ...signer(req.user) };
  }
  res.status(201).json(db.create(req.params.name, body));
});

app.put('/api/entities/:name/:id', entity, (req, res) => {
  let body = req.body || {};
  if (SIGNED.has(req.params.name)) {
    if (!canSign(req.user) && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Só o Serviço Social pode alterar este documento' });
    }
    body = stripSigner(body); // a assinatura original não muda ao editar
  }
  // Alta/internação: só o MV decide (a sincronização muda o status, nunca o usuário)
  if (req.params.name === 'Patient' && 'status' in body) {
    const { status, ...rest } = body;
    body = rest;
  }
  // Correção de dados do acompanhante: registra quem corrigiu
  if (req.params.name === 'Patient' && body.companion_overrides) {
    body = { ...body, companion_edited_by: req.user.name, companion_edited_by_username: req.user.username };
  }
  const rec = db.update(req.params.name, req.params.id, body);
  rec ? res.json(rec) : res.status(404).json({ error: 'Não encontrado' });
});

app.delete('/api/entities/:name/:id', entity, (req, res) => {
  if (req.params.name === 'Patient' && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Só o administrador pode excluir paciente. A alta vem do MV.' });
  }
  if (SIGNED.has(req.params.name) && !canSign(req.user) && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Só o Serviço Social pode excluir este documento' });
  }
  db.remove(req.params.name, req.params.id) ? res.json({ success: true }) : res.status(404).json({ error: 'Não encontrado' });
});

// ---------- Funções (Oracle MV) ----------
app.post('/api/functions/:fn', async (req, res) => {
  const fn = FUNCTIONS[req.params.fn];
  if (!fn) return res.status(404).json({ error: `Função desconhecida: ${req.params.fn}` });
  try {
    res.json(await fn(req.body || {}));
  } catch (e) {
    console.error(`Erro na função ${req.params.fn}:`, e);
    res.status(500).json({ success: false, error: e.message });
  }
});

// ---------- Uploads (protegidos por login) ----------
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => cb(null, `${randomUUID()}${path.extname(file.originalname || '').toLowerCase()}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
});
app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Nenhum arquivo enviado' });
  res.json({ file_url: `/uploads/${req.file.filename}` });
});
app.use('/uploads', express.static(UPLOAD_DIR));

// ---------- Site compilado ----------
const dist = path.join(ROOT, 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api|\/uploads).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`AcompanhaHMP rodando em http://localhost:${PORT}`);
  console.log(`Banco de dados: ${db.dbFile}`);
});

// Sincronização automática com o Oracle (padrão: a cada 30 minutos; 0 desliga)
const syncMinutes = Number(process.env.SYNC_INTERVAL_MINUTES ?? 30);
if (syncMinutes > 0 && process.env.ORACLE_HOST) {
  const run = () => syncPatients().then(r => r.success
    ? console.log('Sincronização Oracle:', r.summary)
    : console.warn('Sincronização Oracle falhou:', r.error));
  setTimeout(run, 5000);
  setInterval(run, syncMinutes * 60 * 1000);
}
