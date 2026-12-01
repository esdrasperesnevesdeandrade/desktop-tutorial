// Ativação vinculada ao computador.
//
// Cada computador tem um "código do computador" calculado a partir do identificador do Windows
// (MachineGuid). A chave de ativação é uma assinatura digital (Ed25519) desse código, feita com a
// chave privada do proprietário, que NÃO fica no sistema. Aqui só existe a chave pública, que
// confere a assinatura. Se a pasta for copiada para outro computador, o código muda e a chave
// deixa de valer.
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

const PREFIXO = 'GuardaVolumesHMP|ativacao|v1|';

let chavePublica = crypto.createPublicKey(`-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAcmjGS0KVui2UveuAJ+PzfO9ZsHWAXNxy0bBJwsR8Szc=
-----END PUBLIC KEY-----`);

function identificadorDaMaquina() {
  if (process.platform === 'win32') {
    try {
      const saida = execFileSync(
        'reg',
        ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid', '/reg:64'],
        { encoding: 'utf8', windowsHide: true, timeout: 10000 }
      );
      const m = saida.match(/MachineGuid\s+REG_SZ\s+([0-9a-f-]+)/i);
      if (m) return 'win:' + m[1].toLowerCase();
    } catch {
      /* cai no próximo método */
    }
  }
  for (const f of ['/etc/machine-id', '/var/lib/dbus/machine-id']) {
    try {
      const v = fs.readFileSync(f, 'utf8').trim();
      if (v) return 'linux:' + v;
    } catch {
      /* próximo */
    }
  }
  if (process.platform === 'darwin') {
    try {
      const saida = execFileSync('ioreg', ['-rd1', '-c', 'IOPlatformExpertDevice'], { encoding: 'utf8' });
      const m = saida.match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/);
      if (m) return 'mac:' + m[1];
    } catch {
      /* próximo */
    }
  }
  return 'host:' + os.hostname();
}

const ALFABETO = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // sem 0/O e 1/I para não confundir

function formatarCodigo(hash) {
  let bits = 0;
  let valor = 0;
  let s = '';
  for (const byte of hash) {
    valor = (valor << 8) | byte;
    bits += 8;
    while (bits >= 5 && s.length < 16) {
      s += ALFABETO[(valor >>> (bits - 5)) & 31];
      bits -= 5;
    }
    if (s.length >= 16) break;
  }
  return s.match(/.{4}/g).join('-');
}

let cache = null;
function codigoDoComputador() {
  if (!cache) {
    const hash = crypto.createHash('sha256').update('GVHMP|' + identificadorDaMaquina()).digest();
    cache = formatarCodigo(hash);
  }
  return cache;
}

function normalizarCodigo(c) {
  return String(c || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/(.{4})(?=.)/g, '$1-');
}

function normalizarChave(k) {
  return String(k || '').replace(/\s+/g, '').trim();
}

function chaveValida(chave, codigo = codigoDoComputador()) {
  const k = normalizarChave(chave);
  if (!k || !/^[A-Za-z0-9_-]+$/.test(k)) return false;
  try {
    return crypto.verify(null, Buffer.from(PREFIXO + normalizarCodigo(codigo)), chavePublica, Buffer.from(k, 'base64url'));
  } catch {
    return false;
  }
}

// Usado pelo Ativador (no computador do proprietário).
function gerarChave(codigo, chavePrivadaPem) {
  const assinatura = crypto.sign(null, Buffer.from(PREFIXO + normalizarCodigo(codigo)), crypto.createPrivateKey(chavePrivadaPem));
  return assinatura.toString('base64url');
}

// Só para os testes automáticos.
function _usarChavePublicaDeTeste(pem) {
  chavePublica = crypto.createPublicKey(pem);
}

module.exports = { codigoDoComputador, chaveValida, gerarChave, normalizarCodigo, normalizarChave, _usarChavePublicaDeTeste };
