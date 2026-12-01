import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Building2, Save, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { unitColor } from "./unitColors";

// Escolha de quais enfermarias do MV o sistema usa. Nenhuma marcada = todas.
export default function SyncUnitsCard() {
  const queryClient = useQueryClient();
  const { isAdmin } = useAuth();
  const { data, isLoading } = useQuery({ queryKey: ['sync-units'], queryFn: () => base44.sync.getUnits() });
  const [selected, setSelected] = useState([]);

  useEffect(() => {
    if (data) setSelected(data.active.length ? data.active : data.all);
  }, [data]);

  const save = useMutation({
    mutationFn: () => base44.sync.setUnits(selected.length === data.all.length ? [] : selected),
    onSuccess: () => {
      queryClient.invalidateQueries();
      toast.success('Enfermarias atualizadas');
    },
    onError: (e) => toast.error(e.message),
  });

  const all = data?.all || [];
  const toggle = (u) => setSelected(s => s.includes(u) ? s.filter(x => x !== u) : [...s, u]);
  const changed = data && JSON.stringify([...selected].sort()) !== JSON.stringify([...(data.active.length ? data.active : data.all)].sort());

  return (
    <Card className="p-5 border-0 shadow-md space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-900 flex items-center gap-2"><Building2 className="h-4 w-4" /> Enfermarias ativas</h3>
          <p className="text-sm text-slate-500">
            Só os pacientes das enfermarias marcadas aparecem no sistema. As desmarcadas ficam ocultas (não é alta).
          </p>
        </div>
        {isAdmin && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setSelected(all)}>Marcar todas</Button>
            <Button size="sm" className="bg-teal-600 hover:bg-teal-700 gap-1.5" disabled={!changed || !selected.length || save.isPending} onClick={() => save.mutate()}>
              {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar
            </Button>
          </div>
        )}
      </div>

      {isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
      ) : all.length === 0 ? (
        <p className="text-sm text-slate-500">Nenhuma enfermaria ainda. Clique em <b>Sincronizar agora</b> para buscar as unidades do MV.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {all.map(u => {
            const c = unitColor(u);
            const on = selected.includes(u);
            return (
              <label key={u} className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 ${isAdmin ? 'cursor-pointer' : 'cursor-default'} ${on ? `${c.soft} border-transparent ring-1 ${c.chip.split(' ').find(x => x.startsWith('ring-') && x !== 'ring-1')}` : 'bg-white border-slate-200 opacity-60'}`}>
                <Checkbox checked={on} disabled={!isAdmin} onCheckedChange={() => toggle(u)} />
                <span className={`h-3 w-3 rounded-full ${c.bar}`} />
                <span className={`text-sm font-medium ${on ? c.text : 'text-slate-500'}`}>{u}</span>
              </label>
            );
          })}
        </div>
      )}
      {!isAdmin && <p className="text-xs text-slate-400">Apenas o administrador altera esta lista.</p>}
    </Card>
  );
}
