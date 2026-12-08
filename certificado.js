// Certificados HTTPS do guarda-volumes, gerados aqui mesmo (sem openssl, sem dependências).
//
// - Um certificado RAIZ (autoridade "Guarda-volumes — certificado local"), válido por 10 anos.
//   Cada computador da rede o instala UMA vez como "Autoridade de Certificação Raiz Confiável".
// - Um certificado do SERVIDOR, assinado pela raiz, com o nome e os IPs deste computador.
//   Se o IP mudar, só ele é refeito; os outros computadores não precisam reinstalar nada.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

// ---------- DER (ASN.1) mínimo ----------
function len(n) {
  if (n < 0x80) return Buffer.from([n]);
  const b = []; while (n > 0) { b.unshift(n & 0xff); n >>= 8; }
  return Buffer.from([0x80 | b.length, ...b]);
}
const tlv = (tag, conteudo) => Buffer.concat([Buffer.from([tag]), len(conteudo.length), conteudo]);
const seq = (...x) => tlv(0x30, Buffer.concat(x));
const set = (...x) => tlv(0x31, Buffer.concat(x));
const ctx = (n, conteudo) => tlv(0xa0 + n, conteudo); // [n] EXPLICIT
function inteiro(buf) {
  if (typeof buf === 'number') { const b = []; do { b.unshift(buf & 0xff); buf = Math.floor(buf / 256); } while (buf > 0); buf = Buffer.from(b); }
  let i = 0; while (i < buf.length - 1 && buf[i] === 0 && !(buf[i + 1] & 0x80)) i++;
  buf = buf.subarray(i);
  return tlv(0x02, buf[0] & 0x80 ? Buffer.concat([Buffer.from([0]), buf]) : buf);
}
function oid(s) {
  const p = s.split('.').map(Number), b = [40 * p[0] + p[1]];
  for (const v of p.slice(2)) { const t = [v & 0x7f]; let x = v >> 7; while (x > 0) { t.unshift(0x80 | (x & 0x7f)); x >>= 7; } b.push(...t); }
  return tlv(0x06, Buffer.from(b));
}
const utf8 = s => tlv(0x0c, Buffer.from(s, 'utf8'));
const octetos = b => tlv(0x04, b);
const bits = (b, sobra = 0) => tlv(0x03, Buffer.concat([Buffer.from([sobra]), b]));
const booleano = v => tlv(0x01, Buffer.from([v ? 0xff : 0]));
function tempo(d) {
  const z = n => String(n).padStart(2, '0');
  const s = `${z(d.getUTCMonth() + 1)}${z(d.getUTCDate())}${z(d.getUTCHours())}${z(d.getUTCMinutes())}${z(d.getUTCSeconds())}Z`;
  return d.getUTCFullYear() < 2050 ? tlv(0x17, Buffer.from(String(d.getUTCFullYear()).slice(2) + s)) : tlv(0x18, Buffer.from(d.getUTCFullYear() + s));
}

const SHA256_RSA = seq(oid('1.2.840.113549.1.1.11'), tlv(0x05, Buffer.alloc(0)));
const nome = cn => seq(set(seq(oid('2.5.4.3'), utf8(cn))), set(seq(oid('2.5.4.10'), utf8('Guarda-volumes'))));
const ext = (id, critica, valor) => critica ? seq(oid(id), booleano(true), octetos(valor)) : seq(oid(id), octetos(valor));
const idChave = spki => crypto.createHash('sha1').update(crypto.createPublicKey({ key: spki, format: 'der', type: 'spki' }).export({ type: 'pkcs1', format: 'der' })).digest();

function emitir({ cn, chavePublica, chaveAssinatura, emissorCn, emissorSpki, ehRaiz, nomes = [], ips = [], anos }) {
  const spki = chavePublica.export({ type: 'spki', format: 'der' });
  const serial = crypto.randomBytes(16); serial[0] &= 0x7f;
  const inicio = new Date(Date.now() - 24 * 3600e3), fim = new Date(Date.now() + anos * 365 * 24 * 3600e3);
  const exts = [
    ext('2.5.29.19', true, ehRaiz ? seq(booleano(true), inteiro(0)) : seq()),                         // basicConstraints
    ext('2.5.29.15', true, ehRaiz ? bits(Buffer.from([0x06]), 1) : bits(Buffer.from([0xa0]), 5)),    // keyUsage
    ext('2.5.29.14', false, octetos(idChave(spki))),                                                   // subjectKeyIdentifier
    ext('2.5.29.35', false, seq(tlv(0x80, idChave(emissorSpki)))),                                     // authorityKeyIdentifier
  ];
  if (!ehRaiz) {
    exts.push(ext('2.5.29.37', false, seq(oid('1.3.6.1.5.5.7.3.1'))));                                // extKeyUsage: serverAuth
    const alt = [...nomes.map(n => tlv(0x82, Buffer.from(n))), ...ips.map(ip => tlv(0x87, Buffer.from(ip.split('.').map(Number))))];
    exts.push(ext('2.5.29.17', false, seq(...alt)));                                                   // subjectAltName
  }
  const tbs = seq(ctx(0, inteiro(2)), inteiro(serial), SHA256_RSA, nome(emissorCn), seq(tempo(inicio), tempo(fim)), nome(cn), spki, ctx(3, seq(...exts)));
  const assinatura = crypto.sign('sha256', tbs, chaveAssinatura);
  const der = seq(tbs, SHA256_RSA, bits(assinatura));
  return `-----BEGIN CERTIFICATE-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`;
}

// ---------- uso pelo servidor ----------
const RAIZ_CN = 'Guarda-volumes - certificado local';

function enderecos() {
  const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4').map(i => i.address);
  const host = os.hostname().toLowerCase();
  return { nomes: [...new Set(['localhost', host])], ips: [...new Set(['127.0.0.1', ...ips])] };
}

// Garante raiz + certificado do servidor em `dir`. Devolve { key, cert, ca, caminhoRaiz, novaRaiz, refeito }.
function garantir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const arq = n => path.join(dir, n);
  let novaRaiz = false, refeito = false;
  if (!fs.existsSync(arq('raiz.key')) || !fs.existsSync(arq('raiz.crt'))) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const spki = publicKey.export({ type: 'spki', format: 'der' });
    fs.writeFileSync(arq('raiz.key'), privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    fs.writeFileSync(arq('raiz.crt'), emitir({ cn: RAIZ_CN, chavePublica: publicKey, chaveAssinatura: privateKey, emissorCn: RAIZ_CN, emissorSpki: spki, ehRaiz: true, anos: 10 }));
    for (const n of ['servidor.key', 'servidor.crt', 'servidor.json']) if (fs.existsSync(arq(n))) fs.unlinkSync(arq(n));
    novaRaiz = true;
  }
  const raizKey = crypto.createPrivateKey(fs.readFileSync(arq('raiz.key')));
  const raizCrt = fs.readFileSync(arq('raiz.crt'), 'utf8');
  const raizSpki = crypto.createPublicKey(raizKey).export({ type: 'spki', format: 'der' });

  const atual = enderecos();
  let feito = null; try { feito = JSON.parse(fs.readFileSync(arq('servidor.json'), 'utf8')); } catch (e) {}
  const cobre = feito && atual.ips.every(i => feito.ips.includes(i)) && atual.nomes.every(n => feito.nomes.includes(n)) && feito.vence > Date.now() + 30 * 864e5;
  if (!cobre || !fs.existsSync(arq('servidor.key')) || !fs.existsSync(arq('servidor.crt'))) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const ips = [...new Set([...(feito ? feito.ips : []), ...atual.ips])], nomes = [...new Set([...(feito ? feito.nomes : []), ...atual.nomes])];
    fs.writeFileSync(arq('servidor.key'), privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
    fs.writeFileSync(arq('servidor.crt'), emitir({ cn: os.hostname(), chavePublica: publicKey, chaveAssinatura: raizKey, emissorCn: RAIZ_CN, emissorSpki: raizSpki, ehRaiz: false, nomes, ips, anos: 5 }));
    fs.writeFileSync(arq('servidor.json'), JSON.stringify({ ips, nomes, vence: Date.now() + 5 * 365 * 864e5 }));
    refeito = true;
  }
  return { key: fs.readFileSync(arq('servidor.key')), cert: fs.readFileSync(arq('servidor.crt')), ca: raizCrt, caminhoRaiz: arq('raiz.crt'), novaRaiz, refeito };
}

module.exports = { garantir, enderecos, RAIZ_CN };
