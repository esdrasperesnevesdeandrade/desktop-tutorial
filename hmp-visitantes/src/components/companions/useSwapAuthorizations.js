import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';

export const SCOPE_LABEL = {
  unidade: 'Enfermaria inteira',
  leito: 'Leito',
  paciente: 'Paciente',
};

// Autorização ativa que vale para o paciente (a mais específica primeiro: paciente > leito > enfermaria)
export function authorizationFor(patient, auths) {
  const active = auths.filter(a => a.active !== false);
  return (
    active.find(a => a.scope === 'paciente' && (a.patient_id === patient.id || (a.patient_code && a.patient_code === patient.code))) ||
    active.find(a => a.scope === 'leito' && a.unit === patient.unit && a.room === patient.room) ||
    active.find(a => a.scope === 'unidade' && a.unit === patient.unit) ||
    null
  );
}

export function useSwapAuthorizations() {
  const { data = [], isLoading } = useQuery({
    queryKey: ['swap-authorizations'],
    queryFn: () => base44.entities.SwapAuthorization.list('-created_date', 2000),
  });
  return { auths: data, isLoading };
}
