// Servidor local do HMP Visitantes e Acompanhantes.
// - API de dados em /api (banco SQLite local)
// - Funções (Oracle) em /api/functions/:nome
// - Upload de arquivos em /api/upload (salvos na pasta uploads/)
// - Em produção, também serve o site já compilado (pasta dist/)
import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import * as db from './db.js';
import { FUNCTIONS, syncPatients, companionsFromMv, oracleConfigured } from './functions.js';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = process.cwd();
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

app.use(express.json({ limit: '15mb' })); // assinaturas em base64 podem ser grandes

const entity = (req, res, next) => {
  if (!db.isEntity(req.params.name)) return res.status(404).json({ error: `Entidade desconhecida: ${req.params.name}` });
  next();
};

// Listar: GET /api/entities/Patient?sort=-created_date&limit=100&q={"status":"internado"}
app.get('/api/entities/:name', entity, (req, res) => {
  const { sort, limit, skip, q } = req.query;
  res.json(db.list(req.params.name, { sort, limit, skip, query: q ? JSON.parse(q) : undefined }));
});

app.get('/api/entities/:name/:id', entity, (req, res) => {
  const rec = db.get(req.params.name, req.params.id);
  rec ? res.json(rec) : res.status(404).json({ error: 'Não encontrado' });
});

app.post('/api/entities/:name', entity, (req, res) => {
  res.status(201).json(db.create(req.params.name, req.body));
});

app.put('/api/entities/:name/:id', entity, (req, res) => {
  const rec = db.update(req.params.name, req.params.id, req.body);
  rec ? res.json(rec) : res.status(404).json({ error: 'Não encontrado' });
});

app.delete('/api/entities/:name/:id', entity, (req, res) => {
  db.remove(req.params.name, req.params.id) ? res.json({ success: true }) : res.status(404).json({ error: 'Não encontrado' });
});

// Funções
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

// Upload (imagens de assinatura etc.)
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

// Usuário local (sem login por enquanto)
app.get('/api/me', (_req, res) => {
  res.json({ id: 'local', email: process.env.LOCAL_USER_EMAIL || 'local@hmp', full_name: process.env.LOCAL_USER_NAME || 'Usuário local', role: 'admin' });
});

// Configuração lida pelo site: de onde vêm os acompanhantes
app.get('/api/config', (_req, res) => {
  res.json({
    oracleConfigured: oracleConfigured(),
    companionsSource: companionsFromMv() ? 'mv' : 'local',
    syncIntervalMinutes: Number(process.env.SYNC_INTERVAL_MINUTES ?? 30),
  });
});

app.get('/api/health',(_req, res) => res.json({ ok: true, db: db.dbFile }));

// Site compilado (npm run build)
const dist = path.join(ROOT, 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api|\/uploads).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`HMP Visitantes rodando em http://localhost:${PORT}`);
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
