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

// Situação atual de uma autorização, olhando só pacientes INTERNADOS (a alta vem do MV)
export function authorizationStatus(auth, activePatients) {
  if (auth.scope === 'unidade') {
    const n = activePatients.filter(p => p.unit === auth.unit).length;
    return { internos: n, text: `${n} paciente(s) internado(s) agora`, empty: n === 0 };
  }
  if (auth.scope === 'leito') {
    const p = activePatients.find(x => x.unit === auth.unit && x.room === auth.room);
    return { internos: p ? 1 : 0, text: p ? `Ocupado: ${p.name}` : 'Leito vazio no momento', empty: !p };
  }
  const p = activePatients.find(x => x.id === auth.patient_id || (auth.patient_code && x.code === auth.patient_code));
  return { internos: p ? 1 : 0, text: p ? 'Paciente internado' : 'Encerrada: paciente teve alta no MV', empty: !p, ended: !p };
}

export function useSwapAuthorizations() {
  const { data = [], isLoading } = useQuery({
    queryKey: ['swap-authorizations'],
    queryFn: () => base44.entities.SwapAuthorization.list('-created_date', 2000),
    refetchInterval: 60000,
  });
  return { auths: data, isLoading };
}
