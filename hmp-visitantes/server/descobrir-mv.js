// Descobre no Oracle do MV as tabelas de acompanhantes/portaria ou de cirurgias.
// Lista SOMENTE nomes de tabelas e colunas (nenhum dado de paciente) e não altera nada.
// Uso: npm run descobrir-mv            -> mv-tabelas.txt (portaria/acompanhantes)
//      npm run descobrir-mv cirurgia   -> mv-tabelas-cirurgia.txt
import 'dotenv/config';
import fs from 'node:fs';
import { discoverTables } from './mvDiscover.js';

const tipo = process.argv[2] === 'cirurgia' ? 'cirurgia' : 'portaria';
const arquivo = tipo === 'cirurgia' ? 'mv-tabelas-cirurgia.txt' : 'mv-tabelas.txt';

try {
  const texto = await discoverTables(tipo);
  console.log(texto);
  fs.writeFileSync(arquivo, texto, 'utf-8');
  console.log(`\nArquivo gerado: ${arquivo}  (pode me enviar — não contém dados de pacientes)`);
} catch (e) {
  console.error('ERRO:', e.message);
  process.exit(1);
}
