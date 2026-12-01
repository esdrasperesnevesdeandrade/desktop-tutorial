// Backup simples: copia a pasta do banco (data) e a pasta de uploads para backups/<data-hora>/.
// Sem dependências externas. Para restaurar: pare o sistema e copie as pastas de volta.
import fs from 'node:fs';
import path from 'node:path';
import { checkpoint, dbFile } from './db.js';

const ROOT = process.cwd();
const BACKUP_DIR = path.resolve(process.env.BACKUP_DIR || './backups');
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './uploads');

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

const folderSize = (dir) => {
  let total = 0;
  if (!fs.existsSync(dir)) return 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    total += e.isDirectory() ? folderSize(p) : fs.statSync(p).size;
  }
  return total;
};

// Cria um backup agora; devolve o nome da pasta criada
export function createBackup() {
  checkpoint();
  const stamp = new Date().toISOString().slice(0, 16).replace('T', '_').replace(/:/g, 'h');
  const dest = path.join(BACKUP_DIR, `backup_${stamp}`);
  fs.mkdirSync(dest, { recursive: true });
  copyDir(path.dirname(dbFile), path.join(dest, 'data'));
  copyDir(UPLOAD_DIR, path.join(dest, 'uploads'));
  fs.writeFileSync(path.join(dest, 'LEIA.txt'),
    'Backup do AcompanhaHMP.\nPara restaurar: feche o sistema e copie as pastas "data" e "uploads" daqui para a pasta do sistema, substituindo as existentes.\n');
  return { folder: path.basename(dest), path: dest, at: new Date().toISOString() };
}

// Lista os backups já feitos
export function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR, { withFileTypes: true })
    .filter(e => e.isDirectory() && e.name.startsWith('backup_'))
    .map(e => {
      const p = path.join(BACKUP_DIR, e.name);
      return { folder: e.name, at: fs.statSync(p).mtime.toISOString(), sizeMB: +(folderSize(p) / 1048576).toFixed(2) };
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}

export { BACKUP_DIR };
