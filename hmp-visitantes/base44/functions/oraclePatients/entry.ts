import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';
import oracledb from 'npm:oracledb@6.3.0';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Verificar autenticação
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: 'Não autorizado' }, { status: 401 });
    }

    // Configuração da conexão Oracle (Easy Connect Plus)
    const host = Deno.env.get('ORACLE_HOST');
    const port = Deno.env.get('ORACLE_PORT');
    const serviceName = Deno.env.get('ORACLE_SERVICE_NAME');

    console.log('Conectando ao Oracle:', { host, port, serviceName });

    const connection = await oracledb.getConnection({
      user: Deno.env.get('ORACLE_USER'),
      password: Deno.env.get('ORACLE_PASSWORD'),
      connectString: `(DESCRIPTION=(ADDRESS=(PROTOCOL=TCP)(HOST=${host})(PORT=${port}))(CONNECT_DATA=(SERVICE_NAME=${serviceName})))`
    });

    // Query para buscar pacientes internados
    const result = await connection.execute(
      `SELECT
        a.cd_atendimento,
        p.nm_paciente,
        l.cd_leito,
        l.ds_leito,
        u.ds_unid_int
      FROM atendime a
      JOIN paciente p
        ON p.cd_paciente = a.cd_paciente
      JOIN leito l
        ON l.cd_leito = a.cd_leito
      LEFT JOIN unid_int u
        ON u.cd_unid_int = l.cd_unid_int
      WHERE a.tp_atendimento = 'I'
        AND a.dt_alta IS NULL
      ORDER BY l.ds_leito`,
      [],
      { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    await connection.close();

    // Transformar dados para o formato do sistema
    const patients = result.rows.map(row => ({
      code: String(row.CD_ATENDIMENTO),
      name: row.NM_PACIENTE,
      attendance_number: String(row.CD_ATENDIMENTO),
      room: row.DS_LEITO || String(row.CD_LEITO),
      unit: row.DS_UNID_INT || 'SEM_UNIDADE',
      status: 'internado'
    }));

    return Response.json({
      success: true,
      count: patients.length,
      patients
    });

  } catch (error) {
    console.error('Erro ao conectar Oracle:', error);
    return Response.json({
      error: error.message,
      details: 'Verifique as credenciais e a conexão com o banco Oracle'
    }, { status: 500 });
  }
});