import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  const startTime = Date.now();

  try {
    const base44 = createClientFromRequest(req);

    // Verificar autenticação
    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: 'Não autorizado' }, { status: 401 });
    }

    // Buscar pacientes do Oracle
    const oracleResponse = await base44.functions.invoke('oraclePatients');

    if (!oracleResponse.data.success) {
      return Response.json({
        error: 'Erro ao buscar dados do Oracle',
        details: oracleResponse.data.error
      }, { status: 500 });
    }

    const oraclePatients = oracleResponse.data.patients;

    // Buscar pacientes locais
    const localPatients = await base44.asServiceRole.entities.Patient.list();

    let created = 0;
    let updated = 0;
    let errors = 0;

    // Sincronizar cada paciente
    for (const oraclePatient of oraclePatients) {
      try {
        // Verificar se paciente já existe (por código)
        const existingPatient = localPatients.find(p => p.code === oraclePatient.code);

        if (existingPatient) {
          // Atualizar apenas se houver mudanças relevantes
          if (
            existingPatient.name !== oraclePatient.name ||
            existingPatient.room !== oraclePatient.room ||
            existingPatient.unit !== oraclePatient.unit ||
            existingPatient.status !== oraclePatient.status
          ) {
            await base44.asServiceRole.entities.Patient.update(existingPatient.id, {
              name: oraclePatient.name,
              room: oraclePatient.room,
              unit: oraclePatient.unit,
              attendance_number: oraclePatient.attendance_number,
              phone: oraclePatient.phone,
              birth_date: oraclePatient.birth_date,
              health_insurance: oraclePatient.health_insurance,
              status: oraclePatient.status
            });
            updated++;
          }
        } else {
          // Criar novo paciente
          await base44.asServiceRole.entities.Patient.create(oraclePatient);
          created++;
        }
      } catch (err) {
        console.error(`Erro ao sincronizar paciente ${oraclePatient.code}:`, err);
        errors++;
      }
    }

    // Marcar como alta pacientes que não estão mais no Oracle
    const oracleCodes = oraclePatients.map(p => p.code);
    const patientsToDischarge = localPatients.filter(p =>
      p.status === 'internado' &&
      p.code &&
      !oracleCodes.includes(p.code)
    );

    let discharged = 0;
    for (const patient of patientsToDischarge) {
      try {
        await base44.asServiceRole.entities.Patient.update(patient.id, {
          status: 'alta'
        });
        discharged++;
      } catch (err) {
        console.error(`Erro ao dar alta no paciente ${patient.code}:`, err);
        errors++;
      }
    }

    const duration = Date.now() - startTime;
    const summary = {
      total_oracle: oraclePatients.length,
      created,
      updated,
      discharged,
      errors
    };

    // Registrar histórico
    await base44.asServiceRole.entities.SyncHistory.create({
      ...summary,
      status: errors > 0 ? 'partial' : 'success',
      duration_ms: duration
    });

    return Response.json({
      success: true,
      summary,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('Erro na sincronização:', error);

    // Registrar erro no histórico
    try {
      const base44ForHistory = createClientFromRequest(req);
      const duration = Date.now() - startTime;
      await base44ForHistory.asServiceRole.entities.SyncHistory.create({
        total_oracle: 0,
        created: 0,
        updated: 0,
        discharged: 0,
        errors: 1,
        status: 'error',
        error_message: error.message,
        duration_ms: duration
      });
    } catch (historyError) {
      console.error('Erro ao salvar histórico:', historyError);
    }

    return Response.json({
      error: error.message
    }, { status: 500 });
  }
});