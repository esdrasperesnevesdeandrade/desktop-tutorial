// Licenciamento offline do AcompanhaHMP.
// - Identifica o computador (fingerprint estável) e mostra um "ID do computador".
// - A licença é um arquivo assinado digitalmente (Ed25519) só pelo desenvolvedor.
// - A validação é 100% offline: o servidor confere a assinatura com a chave pública
//   embutida abaixo e verifica se a licença é para ESTE computador.
import { createHash, createPublicKey, verify as edVerify } from 'node:crypto';
import { execSync } from 'node:child_process';
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

// Chaves PÚBLICAS do desenvolvedor aceitas (a privada NUNCA é distribuída).
// A 1ª é a original; a 2ª foi criada em 10/12/2026. Licenças de qualquer uma valem.
const PUBLIC_KEYS_PEM = [`-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAqId+3sqhBxuJvAfQKvGiYsMCjItsaapTq6HgJSekLd0=
-----END PUBLIC KEY-----`,
`-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAeiGLTUGofKnzsX+lSEZqz7z2OYqILcJnRVqr7iaswQQ=
-----END PUBLIC KEY-----`];

const LICENSE_FILE = path.resolve(process.env.LICENSE_FILE || './data/licenca.lic');

// Identificador estável do computador (Windows: MachineGuid; senão, hostname+rede+CPU)
function rawMachineId() {
  const parts = [];
  if (process.platform === 'win32') {
    try {
      const out = execSync('reg query "HKLM\\SOFTWARE\\Microsoft\\Cryptography" /v MachineGuid', { stdio: ['ignore', 'pipe', 'ignore'] }).toString();
      const m = out.match(/MachineGuid\s+REG_SZ\s+([0-9a-fA-F-]+)/);
      if (m) parts.push('winguid:' + m[1].trim());
    } catch { /* ignora */ }
  }
  parts.push('host:' + os.hostname());
  // MAC do primeiro adaptador físico com endereço válido
  const nets = os.networkInterfaces();
  const macs = [];
  for (const name of Object.keys(nets)) {
    for (const ni of nets[name] || []) {
      if (ni.mac && ni.mac !== '00:00:00:00:00:00' && !ni.internal) macs.push(ni.mac);
    }
  }
  macs.sort();
  if (macs.length) parts.push('mac:' + macs[0]);
  const cpu = os.cpus()?.[0]?.model;
  if (cpu) parts.push('cpu:' + cpu);
  return parts.join('|');
}

// "ID do computador" exibido ao cliente/desenvolvedor (curto e legível)
export function machineId() {
  const hex = createHash('sha256').update(rawMachineId()).digest('hex').toUpperCase();
  return hex.slice(0, 24).match(/.{1,4}/g).join('-'); // ex.: 1A2B-3C4D-5E6F-7A8B-9C0D-1E2F
}

// Confere se um arquivo/texto de licença é válido para este computador
export function verifyLicense(licenseText) {
  try {
    const text = String(licenseText || '').trim();
    const [payloadB64, sigB64] = text.split('.');
    if (!payloadB64 || !sigB64) return { valid: false, reason: 'Formato de licença inválido' };
    const payloadBuf = Buffer.from(payloadB64, 'base64');
    const sig = Buffer.from(sigB64, 'base64');
    const ok = PUBLIC_KEYS_PEM.some(pem => { try { return edVerify(null, payloadBuf, createPublicKey(pem), sig); } catch { return false; } });
    if (!ok) return { valid: false, reason: 'Assinatura inválida (licença não é autêntica)' };
    const data = JSON.parse(payloadBuf.toString('utf-8'));
    if (data.machineId !== machineId()) {
      return { valid: false, reason: 'Esta licença é de outro computador', data };
    }
    if (data.expiresAt && new Date(data.expiresAt) < new Date()) {
      return { valid: false, reason: 'Licença expirada', data };
    }
    return { valid: true, data };
  } catch (e) {
    return { valid: false, reason: 'Não foi possível ler a licença: ' + e.message };
  }
}

// Estado atual da licença instalada neste computador
export function licenseStatus() {
  if (!fs.existsSync(LICENSE_FILE)) {
    return { valid: false, reason: 'Nenhuma licença instalada', machineId: machineId() };
  }
  const r = verifyLicense(fs.readFileSync(LICENSE_FILE, 'utf-8'));
  return { ...r, machineId: machineId() };
}

// Instala (grava) um texto de licença, se for válido para este computador
export function installLicense(licenseText) {
  const r = verifyLicense(licenseText);
  if (!r.valid) return r;
  fs.mkdirSync(path.dirname(LICENSE_FILE), { recursive: true });
  fs.writeFileSync(LICENSE_FILE, String(licenseText).trim(), 'utf-8');
  return { ...r, machineId: machineId() };
}

export { LICENSE_FILE };
