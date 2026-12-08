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
import { FUNCTIONS, syncPatients, companionsFromMv, oracleConfigured, getSetting, setSetting, activeUnits, oracleSurgeries } from './functions.js';
import { discoverTables } from './mvDiscover.js';
import { licenseStatus, installLicense, machineId } from './license.js';
import { createBackup, listBackups } from './backup.js';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = process.cwd();
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './uploads');
fs.mkdirSync(path.join(UPLOAD_DIR, 'assinaturas'), { recursive: true });
const WHATSAPP = process.env.LICENSE_WHATSAPP || '(preencha LICENSE_WHATSAPP no arquivo .env)';

app.use(express.json({ limit: '15mb' })); // assinaturas do acompanhante em base64

// ---------- Licenciamento (antes de tudo) ----------
// Estado da licença e ativação são públicos; o resto é bloqueado sem licença válida.
app.get('/api/license/status', (_req, res) => {
  const s = licenseStatus();
  res.json({ valid: s.valid, reason: s.reason || null, machineId: s.machineId, licensedTo: s.data?.licensedTo || null, whatsapp: WHATSAPP });
});
app.post('/api/license/activate', (req, res) => {
  const r = installLicense(req.body?.license);
  if (!r.valid) return res.status(400).json({ error: r.reason });
  res.json({ valid: true, licensedTo: r.data?.licensedTo || null });
});

function blockPage() {
  const id = machineId();
  const zap = String(WHATSAPP).replace(/[^0-9]/g, '');
  const link = zap ? `https://wa.me/${zap}` : '#';
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AcompanhaHMP — Ativação necessária</title>
<style>
  body{font-family:Arial,Helvetica,sans-serif;margin:0;background:#0f172a;color:#e2e8f0;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px}
  .box{background:#1e293b;border:1px solid #334155;border-radius:16px;max-width:520px;width:100%;padding:28px;box-shadow:0 20px 50px rgba(0,0,0,.4)}
  h1{margin:0 0 4px;font-size:20px}.sub{color:#94a3b8;font-size:13px;margin-bottom:20px}
  .id{background:#0f172a;border:1px dashed #475569;border-radius:10px;padding:12px;font-size:20px;letter-spacing:1px;text-align:center;font-weight:bold;color:#fff;user-select:all}
  label{display:block;font-size:12px;color:#94a3b8;margin:16px 0 6px}
  textarea{width:100%;box-sizing:border-box;min-height:90px;border-radius:10px;border:1px solid #475569;background:#0f172a;color:#e2e8f0;padding:10px;font-family:monospace;font-size:12px}
  button{margin-top:12px;width:100%;background:#0d9488;color:#fff;border:0;border-radius:10px;padding:12px;font-size:15px;font-weight:bold;cursor:pointer}
  .wa{display:block;text-align:center;margin-top:16px;color:#34d399;text-decoration:none;font-weight:bold}
  .msg{margin-top:12px;font-size:13px;text-align:center;min-height:18px}
  .err{color:#f87171}.ok{color:#34d399}
</style></head><body>
<div class="box">
  <h1>AcompanhaHMP</h1>
  <div class="sub">Sistema desenvolvido por Esdras Peres Neves de Andrade</div>
  <p>Este computador ainda não está ativado. Envie o <b>ID do computador</b> abaixo para o desenvolvedor e cole a <b>chave de ativação</b> recebida.</p>
  <label>ID deste computador</label>
  <div class="id" id="mid">${id}</div>
  <label>Chave de ativação</label>
  <textarea id="lic" placeholder="Cole aqui a chave recebida"></textarea>
  <button onclick="ativar()">Ativar sistema</button>
  <div class="msg" id="msg"></div>
  <a class="wa" href="${link}" target="_blank">📲 Solicitar chave pelo WhatsApp: ${WHATSAPP}</a>
</div>
<script>
async function ativar(){
  var m=document.getElementById('msg'); m.className='msg'; m.textContent='Validando...';
  try{
    var r=await fetch('/api/license/activate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({license:document.getElementById('lic').value})});
    var d=await r.json();
    if(r.ok){ m.className='msg ok'; m.textContent='Ativado! Reiniciando...'; setTimeout(function(){location.href='/'},1200); }
    else { m.className='msg err'; m.textContent=d.error||'Chave inválida'; }
  }catch(e){ m.className='msg err'; m.textContent='Erro ao validar'; }
}
</script></body></html>`;
}

// Bloqueia tudo (menos as rotas de licença) enquanto não houver licença válida
app.use((req, res, next) => {
  if (req.path.startsWith('/api/license')) return next();
  if (licenseStatus().valid) return next();
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
    return res.status(423).json({ error: 'Sistema não ativado neste computador', locked: true });
  }
  res.status(200).type('html').send(blockPage());
});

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
    hospitalLogo: getSetting('hospital_logo', ''),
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

// ---------- Backup (administrador) ----------
app.get('/api/backup', auth.requireAdmin, (_req, res) => res.json(listBackups()));
app.post('/api/backup', auth.requireAdmin, (_req, res) => {
  try { res.json(createBackup()); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

// ---------- Cirurgias do MV (Termo de Consentimento Anestésico) ----------
app.get('/api/mv/cirurgias/:atendimento', async (req, res) => {
  try { res.json(await oracleSurgeries(req.params.atendimento)); }
  catch (e) { res.json({ available: false, reason: `Erro ao buscar no MV: ${e.message}`, surgeries: [] }); }
});

// Lista nomes de tabelas/colunas do MV (sem dados de pacientes) para ajustar as consultas
app.get('/api/mv/descobrir/:tipo', auth.requireAdmin, async (req, res) => {
  try {
    const texto = await discoverTables(req.params.tipo);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="mv-tabelas-${req.params.tipo === 'cirurgia' ? 'cirurgia' : 'portaria'}.txt"`);
    res.send(texto);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ---------- Logo do hospital (administrador) ----------
const logoUpload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => cb(null, `logo${path.extname(file.originalname || '.png').toLowerCase()}`),
  }),
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, ['image/png', 'image/jpeg', 'image/svg+xml'].includes(file.mimetype)),
});
app.post('/api/logo', auth.requireAdmin, logoUpload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Envie uma imagem PNG, JPG ou SVG' });
  const url = `/uploads/${req.file.filename}?v=${Date.now()}`;
  setSetting('hospital_logo', url, 'Logo do hospital nos documentos');
  res.json({ hospitalLogo: url });
});
app.delete('/api/logo', auth.requireAdmin, (_req, res) => { setSetting('hospital_logo', '', 'Logo do hospital nos documentos'); res.json({ hospitalLogo: '' }); });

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

// Termo de consentimento anestésico: assinado pelo paciente/responsável na tela.
// Fica finalizado (não se edita); o servidor grava quem registrou. Só o admin exclui.
const ANESTHESIA = 'AnesthesiaTerm';
const REGISTRAR_FIELDS = ['registered_by', 'registered_by_name', 'registered_by_username', 'signed_at'];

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
  if (req.params.name === ANESTHESIA) {
    if (!body.patient_name || !body.signature_data) return res.status(400).json({ error: 'Informe o paciente e a assinatura' });
    body = Object.fromEntries(Object.entries(body).filter(([k]) => !REGISTRAR_FIELDS.includes(k)));
    body = { ...body, registered_by: req.user.id, registered_by_name: req.user.name, registered_by_username: req.user.username, signed_at: new Date().toISOString() };
  }
  res.status(201).json(db.create(req.params.name, body));
});

app.put('/api/entities/:name/:id', entity, (req, res) => {
  let body = req.body || {};
  if (SIGNED.has(req.params.name) || req.params.name === ANESTHESIA) {
    // Documentos assinados são finais: não podem ser alterados
    return res.status(403).json({ error: 'Documento finalizado não pode ser alterado' });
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
  if (req.params.name === ANESTHESIA && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Só o administrador pode excluir o termo de consentimento' });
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

const server = app.listen(PORT, () => {
  console.log(`AcompanhaHMP rodando em http://localhost:${PORT}`);
  console.log(`Banco de dados: ${db.dbFile}`);
  // Guarda o número do processo para o atalho "Parar" conseguir fechar sem CMD
  try {
    const pidFile = path.join(ROOT, 'servidor.pid');
    fs.writeFileSync(pidFile, String(process.pid));
    const limpar = () => { try { if (fs.readFileSync(pidFile, 'utf8') === String(process.pid)) fs.unlinkSync(pidFile); } catch { /* */ } };
    process.on('exit', limpar);
    for (const s of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(s, () => process.exit(0));
  } catch { /* */ }
});
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`\n  A porta ${PORT} já está em uso: o sistema provavelmente já está rodando.`);
    console.error(`  Abra http://localhost:${PORT} no navegador.\n`);
    process.exit(1);
  }
  throw e;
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
