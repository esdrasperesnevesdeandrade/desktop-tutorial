// GERADOR DE LICENÇAS — USO EXCLUSIVO DO DESENVOLVEDOR (Esdras).
// NÃO distribua esta pasta nem a chave-privada.pem ao cliente.
//
// Uso:
//   node gerar-licenca.mjs <ID-DO-COMPUTADOR> ["Nome do hospital"] [dias_validade]
//
// Exemplos:
//   node gerar-licenca.mjs 1A2B-3C4D-5E6F-7A8B-9C0D-1E2F "HMP"
//   node gerar-licenca.mjs 1A2B-3C4D-5E6F-7A8B-9C0D-1E2F "HMP" 365
//
// O ID do computador é mostrado na tela de bloqueio do sistema do cliente.
// O resultado (uma linha) é a CHAVE que o cliente cola na tela de ativação.
import { createPrivateKey, sign as edSign } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const privPem = fs.readFileSync(path.join(dir, 'chave-privada.pem'), 'utf-8');

const [, , machineId, licensedTo = '', diasArg] = process.argv;
if (!machineId) {
  console.error('\nInforme o ID do computador. Exemplo:\n  node gerar-licenca.mjs 1A2B-3C4D-5E6F-7A8B-9C0D-1E2F "HMP"\n');
  process.exit(1);
}

const payload = {
  machineId: machineId.trim().toUpperCase(),
  licensedTo: licensedTo || 'Hospital Memorial de Pernambuco',
  issuedAt: new Date().toISOString(),
};
const dias = Number(diasArg);
if (dias > 0) payload.expiresAt = new Date(Date.now() + dias * 86400000).toISOString();

const payloadBuf = Buffer.from(JSON.stringify(payload), 'utf-8');
const sig = edSign(null, payloadBuf, createPrivateKey(privPem));
const license = payloadBuf.toString('base64') + '.' + sig.toString('base64');

console.log('\n=== Licença gerada ===');
console.log('Computador:', payload.machineId);
console.log('Licenciado para:', payload.licensedTo);
console.log('Validade:', payload.expiresAt ? payload.expiresAt.slice(0, 10) : 'sem prazo');
console.log('\n--- CHAVE (envie esta linha ao cliente) ---\n');
console.log(license);
console.log('');
