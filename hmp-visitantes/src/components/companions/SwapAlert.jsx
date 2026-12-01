import { useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { ArrowLeftRight, Check } from "lucide-react";
import { formatDateTime } from "./companionPrint";

// Pisca até alguém dar ciência; depois de 6h sem ciência para de piscar (mas continua pendente)
const HOURS_BLINKING = 6;
// Depois da ciência, fica uma linha discreta por 24h
const HOURS_VISIBLE_AFTER_SEEN = 24;

const hoursSince = (iso) => (Date.now() - new Date(iso)) / 36e5;

const ago = (iso) => {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `há ${h}h${min % 60 ? ` ${min % 60}min` : ''}` : `em ${formatDateTime(iso)}`;
};

// Troca ainda sem ciência
export const hasPendingSwap = (p) => !!(p?.has_companion && p.companion_swapped_at && !p.companion_swap_seen);
// Troca sem ciência e com menos de 6h (está piscando)
export const isSwapBlinking = (p) => hasPendingSwap(p) && hoursSince(p.companion_swapped_at) < HOURS_BLINKING;

export default function SwapAlert({ patient, compact = false }) {
  const queryClient = useQueryClient();
  const seen = useMutation({
    mutationFn: () => base44.patients.swapSeen(patient.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['patients'] }),
  });

  if (!patient?.has_companion || !patient.companion_swapped_at) return null;

  // Já deram ciência: linha discreta por 24h
  if (patient.companion_swap_seen) {
    if (hoursSince(patient.companion_swapped_at) > HOURS_VISIBLE_AFTER_SEEN) return null;
    return (
      <div className="text-[11px] text-slate-500 flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
        <ArrowLeftRight className="h-3 w-3" />
        Trocado {ago(patient.companion_swapped_at)} (antes: {patient.companion_previous_name || '-'})
        {patient.companion_swap_seen_by && ` • ciente: ${patient.companion_swap_seen_by}`}
      </div>
    );
  }

  const blinking = isSwapBlinking(patient);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`rounded-lg border-2 border-amber-400 bg-amber-50 px-3 py-2 text-amber-900 ${blinking ? 'animate-[pulse_2s_ease-in-out_infinite]' : ''}`}
    >
      <div className="flex items-start gap-2">
        <ArrowLeftRight className="h-4 w-4 shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0 text-sm">
          <div className="font-bold uppercase tracking-wide text-xs">Troca de acompanhante {ago(patient.companion_swapped_at)}</div>
          {!compact && (
            <div className="mt-0.5">
              Saiu <b className="line-through decoration-amber-600/60">{patient.companion_previous_name || '-'}</b>
              {' '}→ entrou <b>{patient.companion_swap_new_name || patient.companion_name}</b>
            </div>
          )}
          {!blinking && <div className="text-[11px] text-amber-700 mt-0.5">Sem ciência há mais de {HOURS_BLINKING}h</div>}
        </div>
        <button
          type="button"
          onClick={() => seen.mutate()}
          disabled={seen.isPending}
          className="shrink-0 inline-flex items-center gap-1 rounded-md bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold px-2 py-1"
        >
          <Check className="h-3 w-3" /> Ciente
        </button>
      </div>
    </div>
  );
}
