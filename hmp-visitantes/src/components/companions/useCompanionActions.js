import { useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { toast } from "sonner";

const CLEAR = {
  has_companion: false, companion_name: '', companion_document: '', companion_document_type: '', companion_relationship: '', companion_phone: '',
};

// Ações de acompanhante: entrada, troca, edição e saída (com registro no histórico CompanionLog)
export function useCompanionActions() {
  const queryClient = useQueryClient();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['patients'] });
    queryClient.invalidateQueries({ queryKey: ['companion-logs'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['notifications-badge'] });
  };

  const log = (patient, type, data, previous) => base44.entities.CompanionLog.create({
    patient_id: patient.id,
    patient_name: patient.name,
    type,
    companion_name: data.companion_name,
    companion_document: data.companion_document,
    companion_relationship: data.companion_relationship,
    previous_companion_name: previous || undefined,
    room: patient.room,
    unit: patient.unit,
  });

  const save = useMutation({
    mutationFn: async ({ patient, mode, data }) => {
      const fields = data;
      if (mode === 'editar') {
        // Correção manual (ex.: dados incompletos vindos do MV). Fica guardada e é
        // reaplicada a cada sincronização enquanto o acompanhante for o mesmo.
        await base44.entities.Patient.update(patient.id, {
          ...fields,
          has_companion: true,
          companion_overrides: fields,
          companion_edited_at: new Date().toISOString(),
        });
        return mode;
      }
      const swap = mode === 'troca' ? {
        companion_swapped_at: new Date().toISOString(),
        companion_previous_name: patient.companion_name || '',
        companion_swap_new_name: fields.companion_name || '',
        companion_swap_seen: false,
      } : {};
      await base44.entities.Patient.update(patient.id, { ...fields, ...swap, has_companion: true });
      if (mode === 'entrada') await log(patient, 'entrada', data);
      if (mode === 'troca') {
        await log(patient, 'troca', data, patient.companion_name);
        await base44.entities.Notification.create({
          type: 'troca_acompanhante', priority: 'alta', is_read: false,
          title: `Troca de acompanhante — Leito ${patient.room} (${patient.unit})`,
          message: `Paciente ${patient.name}: saiu ${patient.companion_name || '(sem nome)'} e entrou ${fields.companion_name}. Origem: registro no sistema.`,
          related_entity_type: 'patient', related_entity_id: patient.id,
        });
      }
      return mode;
    },
    onSuccess: (mode) => {
      refresh();
      toast.success(mode === 'troca' ? 'Acompanhante trocado' : mode === 'editar' ? 'Dados atualizados' : 'Entrada registrada');
    },
    onError: (e) => toast.error(`Erro: ${e.message}`),
  });

  const checkout = useMutation({
    mutationFn: async (patient) => {
      await log(patient, 'saida', {
        companion_name: patient.companion_name,
        companion_document: patient.companion_document,
        companion_relationship: patient.companion_relationship,
      });
      await base44.entities.Patient.update(patient.id, CLEAR);
    },
    onSuccess: () => { refresh(); toast.success('Saída do acompanhante registrada'); },
    onError: (e) => toast.error(`Erro: ${e.message}`),
  });

  // Exclui o acompanhante do paciente sem registrar saída (para corrigir cadastro errado)
  const remove = useMutation({
    mutationFn: (patient) => base44.entities.Patient.update(patient.id, CLEAR),
    onSuccess: () => { refresh(); toast.success('Acompanhante excluído'); },
  });

  // Volta a usar exatamente os dados que vieram do MV
  const undoCorrections = useMutation({
    mutationFn: (patient) => {
      const mv = patient.companion_mv_data || {};
      return base44.entities.Patient.update(patient.id, {
        companion_name: mv.companion_name || patient.companion_name,
        companion_document: mv.companion_document || '',
        companion_document_type: mv.companion_document_type || '',
        companion_relationship: mv.companion_relationship || '',
        companion_phone: mv.companion_phone || '',
        companion_overrides: null, companion_edited_by: '', companion_edited_at: '',
      });
    },
    onSuccess: () => { refresh(); toast.success('Correções desfeitas — dados do MV restaurados'); },
  });

  return { save, checkout, remove, undoCorrections };
}
