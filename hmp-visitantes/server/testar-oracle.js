// Testa a conexão com o Oracle do MV e as consultas de pacientes e acompanhantes.
// Uso: npm run testar-oracle   (não grava nada no banco local)
import 'dotenv/config';
import net from 'node:net';
import { testOracle } from './functions.js';

const { ORACLE_HOST, ORACLE_PORT = '1521', ORACLE_SERVICE_NAME, ORACLE_USER, ORACLE_CLIENT_LIB_DIR } = process.env;

console.log('\n=== Teste de conexão com o Oracle (MV) ===\n');
console.log('Configuração lida do .env:');
console.log(`  ORACLE_HOST         = ${ORACLE_HOST || '(vazio)'}`);
console.log(`  ORACLE_PORT         = ${ORACLE_PORT}`);
console.log(`  ORACLE_SERVICE_NAME = ${ORACLE_SERVICE_NAME || '(vazio)'}`);
console.log(`  ORACLE_USER         = ${ORACLE_USER || '(vazio)'}`);
console.log(`  modo                = ${ORACLE_CLIENT_LIB_DIR ? 'thick (Instant Client em ' + ORACLE_CLIENT_LIB_DIR + ')' : 'thin (Oracle 12c ou mais novo)'}`);

if (!ORACLE_HOST || !ORACLE_SERVICE_NAME || !ORACLE_USER) {
  console.log('\n[ERRO] Preencha ORACLE_HOST, ORACLE_SERVICE_NAME, ORACLE_USER e ORACLE_PASSWORD no arquivo .env');
  console.log('       (o arquivo precisa se chamar exatamente ".env" e estar nesta pasta)');
  process.exit(1);
}

// 1) A rede alcança o servidor na porta?
process.stdout.write(`\n1) Testando a rede até ${ORACLE_HOST}:${ORACLE_PORT} ... `);
const reach = await new Promise((resolve) => {
  const sock = net.connect({ host: ORACLE_HOST, port: Number(ORACLE_PORT) });
  const done = (ok, msg) => { sock.destroy(); resolve({ ok, msg }); };
  sock.setTimeout(8000, () => done(false, 'sem resposta em 8s (firewall, VPN ou IP/porta errados)'));
  sock.once('connect', () => done(true));
  sock.once('error', (e) => done(false, e.code === 'ENOTFOUND' ? 'nome do servidor não encontrado (confira ORACLE_HOST)' : e.code === 'ECONNREFUSED' ? 'porta fechada (confira ORACLE_PORT)' : e.message));
});
if (!reach.ok) {
  console.log(`FALHOU — ${reach.msg}`);
  console.log('\nEste computador não consegue chegar no servidor Oracle. Verifique com a TI:');
  console.log('  - se o IP/nome e a porta estão corretos');
  console.log('  - se este computador está na rede do hospital (ou na VPN)');
  console.log('  - se o firewall libera a porta do Oracle para este computador');
  process.exit(1);
}
console.log('OK');

// 2) Login no banco e consultas
console.log('2) Entrando no Oracle e rodando as consultas (até 15s) ...');
const r = await testOracle();
console.log('\nConexão com o banco:', r.oracle ? 'OK' : 'FALHOU');
console.log('Pacientes internados:', r.patients?.ok ? `${r.patients.count} encontrados` : `ERRO — ${r.patients?.error}`);
if (r.patients?.sample) console.table(r.patients.sample.map(p => ({ atendimento: p.code, nome: p.name, leito: p.room, unidade: p.unit })));
if (r.oracle) {
  console.log('Acompanhantes (Portaria):', r.companions?.ok ? `${r.companions.count} encontrados` : `${r.companions ? 'não ativo — ' + r.companions.error : '-'}`);
  if (r.companions?.sample) console.table(r.companions.sample.map(([at, c]) => ({ atendimento: at, acompanhante: c.companion_name, documento: c.companion_document })));
}

const err = r.patients?.error || '';
if (/NJS-138|NJS-116|thin mode/i.test(err)) {
  console.log('\nDica: seu Oracle é antigo (11g ou anterior). Instale o Oracle Instant Client e preencha ORACLE_CLIENT_LIB_DIR no .env.');
} else if (/ORA-12514|ORA-12505/.test(err)) {
  console.log('\nDica: o servidor respondeu, mas o ORACLE_SERVICE_NAME está errado. Peça o nome do serviço à TI.');
} else if (/ORA-01017/.test(err)) {
  console.log('\nDica: usuário ou senha do Oracle incorretos.');
} else if (/ORA-00942/.test(err)) {
  console.log('\nDica: o usuário não tem permissão de leitura nas tabelas do MV (ou o nome da tabela está diferente). Veja server/sql/pacientes.sql com a TI.');
}
process.exit(r.oracle ? 0 : 1);
