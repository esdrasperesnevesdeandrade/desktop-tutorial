// Testa a conexão com o Oracle do MV e as consultas de pacientes e acompanhantes.
// Uso: npm run testar-oracle   (não grava nada no banco local)
import 'dotenv/config';
import { testOracle } from './functions.js';

const r = await testOracle();
console.log('\n=== Teste de conexão com o Oracle (MV) ===\n');
console.log('Conexão:', r.oracle ? 'OK' : 'FALHOU');
console.log('\nPacientes internados:', r.patients?.ok ? `${r.patients.count} encontrados` : `ERRO — ${r.patients?.error}`);
if (r.patients?.sample) console.table(r.patients.sample.map(p => ({ atendimento: p.code, nome: p.name, leito: p.room, unidade: p.unit })));
console.log('\nAcompanhantes (Portaria):', r.companions?.ok ? `${r.companions.count} encontrados` : `${r.companions ? 'ERRO — ' + r.companions.error : '-'}`);
if (r.companions?.sample) console.table(r.companions.sample.map(([at, c]) => ({ atendimento: at, acompanhante: c.companion_name, documento: c.companion_document })));
process.exit(r.oracle ? 0 : 1);
