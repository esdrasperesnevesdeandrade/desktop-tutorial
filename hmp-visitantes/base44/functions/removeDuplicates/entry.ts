import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const user = await base44.auth.me();
    if (!user) {
      return Response.json({ error: 'Não autorizado' }, { status: 401 });
    }

    const patients = await base44.asServiceRole.entities.Patient.list();

    // Agrupar por código de atendimento
    const grouped = {};
    const duplicates = [];
    const toDelete = [];

    for (const patient of patients) {
      if (patient.code) {
        const key = patient.code;

        if (!grouped[key]) {
          grouped[key] = [];
        }
        grouped[key].push(patient);
      }
    }

    // Identificar duplicados
    for (const [key, patientList] of Object.entries(grouped)) {
      if (patientList.length > 1) {
        // Manter o mais recente
        const sorted = patientList.sort((a, b) =>
          new Date(b.updated_date) - new Date(a.updated_date)
        );

        const keep = sorted[0];
        const remove = sorted.slice(1);

        duplicates.push({ key, count: patientList.length, keep: keep.id });
        toDelete.push(...remove.map(p => p.id));
      }
    }

    // Remover duplicados
    for (const id of toDelete) {
      await base44.asServiceRole.entities.Patient.delete(id);
    }

    return Response.json({
      success: true,
      removed: toDelete.length,
      duplicates: duplicates.length
    });

  } catch (error) {
    console.error('Erro ao remover duplicados:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});