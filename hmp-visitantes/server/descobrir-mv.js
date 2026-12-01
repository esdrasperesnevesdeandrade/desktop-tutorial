// Descobre no Oracle do MV as tabelas de acompanhantes / visitantes / portaria.
// Lista SOMENTE nomes de tabelas e colunas (nenhum dado de paciente) e não altera nada.
// Uso: npm run descobrir-mv   -> gera o arquivo mv-tabelas.txt nesta pasta
import 'dotenv/config';
import fs from 'node:fs';
import { withOracle } from './functions.js';

const PADROES = ['%ACOMP%', '%VISIT%', '%PORTAR%', '%RECEPC%', '%CRACHA%'];

const linhas = [];
const out = (s = '') => { console.log(s); linhas.push(s); };

try {
  await withOracle(async (conn, oracledb) => {
    const opts = { outFormat: oracledb.OUT_FORMAT_OBJECT };
    const filtro = PADROES.map((_, i) => `t.table_name LIKE :p${i}`).join(' OR ');
    const binds = Object.fromEntries(PADROES.map((p, i) => [`p${i}`, p]));

    const tabelas = (await conn.execute(
      `SELECT t.owner, t.table_name, t.num_rows
         FROM all_tables t
        WHERE (${filtro})
        ORDER BY t.owner, t.table_name`, binds, opts)).rows;

    const views = (await conn.execute(
      `SELECT t.owner, t.view_name AS table_name
         FROM all_views t
        WHERE (${filtro.replace(/t\.table_name/g, 't.view_name')})
        ORDER BY t.owner, t.view_name`, binds, opts)).rows;

    out('=== Tabelas e views do MV ligadas a acompanhantes / visitas / portaria ===');
    out(`(visíveis para o usuário ${process.env.ORACLE_USER})`);
    out('');
    const todos = [
      ...tabelas.map(t => ({ ...t, TIPO: 'TABELA' })),
      ...views.map(v => ({ ...v, TIPO: 'VIEW', NUM_ROWS: null })),
    ];
    if (!todos.length) out('Nenhuma encontrada. O usuário pode não ter permissão de leitura nessas tabelas.');

    for (const t of todos) {
      const cols = (await conn.execute(
        `SELECT column_name, data_type, data_length
           FROM all_tab_columns
          WHERE owner = :o AND table_name = :t
          ORDER BY column_id`, { o: t.OWNER, t: t.TABLE_NAME }, opts)).rows;
      out(`${t.TIPO} ${t.OWNER}.${t.TABLE_NAME}${t.NUM_ROWS != null ? `  (~${t.NUM_ROWS} linhas)` : ''}`);
      out('   ' + cols.map(c => `${c.COLUMN_NAME} ${c.DATA_TYPE}`).join(', '));
      out('');
    }
  });
  fs.writeFileSync('mv-tabelas.txt', linhas.join('\r\n'), 'utf-8');
  console.log('\nArquivo gerado: mv-tabelas.txt  (pode me enviar — não contém dados de pacientes)');
} catch (e) {
  console.error('ERRO:', e.message);
  process.exit(1);
}
