// Lista no Oracle do MV os NOMES de tabelas/views e suas colunas que casam com padrões.
// Não lê nenhum dado de paciente e não altera nada. Usado pelo "npm run descobrir-mv"
// e pelo botão da tela Sincronização (administrador).
import { withOracle } from './functions.js';

export const DISCOVER_SETS = {
  portaria: { titulo: 'acompanhantes / visitas / portaria', padroes: ['%ACOMP%', '%VISIT%', '%PORTAR%', '%RECEPC%', '%CRACHA%'] },
  cirurgia: { titulo: 'cirurgias / avisos de cirurgia / médicos', padroes: ['%AVISO%CIR%', '%CIRURGIA%', 'AGE_CIR%', 'PRESTADOR', 'PRESTADOR_AVISO', 'ATI_MED', '%POR%ANE%', '%ANEST%'] },
};

export async function discoverTables(tipo = 'portaria') {
  const set = DISCOVER_SETS[tipo] || DISCOVER_SETS.portaria;
  const linhas = [];
  const out = (s = '') => linhas.push(s);
  await withOracle(async (conn, oracledb) => {
    const opts = { outFormat: oracledb.OUT_FORMAT_OBJECT };
    const filtro = set.padroes.map((_, i) => `t.table_name LIKE :p${i}`).join(' OR ');
    const binds = Object.fromEntries(set.padroes.map((p, i) => [`p${i}`, p]));
    const tabelas = (await conn.execute(
      `SELECT t.owner, t.table_name, t.num_rows FROM all_tables t WHERE (${filtro}) ORDER BY t.owner, t.table_name`, binds, opts)).rows;
    const views = (await conn.execute(
      `SELECT t.owner, t.view_name AS table_name FROM all_views t WHERE (${filtro.replace(/t\.table_name/g, 't.view_name')}) ORDER BY t.owner, t.view_name`, binds, opts)).rows;

    out(`=== Tabelas e views do MV ligadas a ${set.titulo} ===`);
    out(`(visíveis para o usuário ${process.env.ORACLE_USER})`);
    out('');
    const todos = [...tabelas.map(t => ({ ...t, TIPO: 'TABELA' })), ...views.map(v => ({ ...v, TIPO: 'VIEW', NUM_ROWS: null }))];
    if (!todos.length) out('Nenhuma encontrada. O usuário pode não ter permissão de leitura nessas tabelas.');
    for (const t of todos.slice(0, 150)) {
      const cols = (await conn.execute(
        `SELECT column_name, data_type FROM all_tab_columns WHERE owner = :o AND table_name = :t ORDER BY column_id`,
        { o: t.OWNER, t: t.TABLE_NAME }, opts)).rows;
      out(`${t.TIPO} ${t.OWNER}.${t.TABLE_NAME}${t.NUM_ROWS != null ? `  (~${t.NUM_ROWS} linhas)` : ''}`);
      out('   ' + cols.map(c => `${c.COLUMN_NAME} ${c.DATA_TYPE}`).join(', '));
      out('');
    }
  });
  return linhas.join('\r\n');
}
