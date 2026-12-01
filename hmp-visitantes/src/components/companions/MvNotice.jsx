import { useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Info, RefreshCw } from "lucide-react";
import { toast } from "sonner";

// Aviso mostrado quando os acompanhantes são sincronizados da Portaria do MV
export default function MvNotice() {
  const queryClient = useQueryClient();
  const sync = useMutation({
    mutationFn: () => base44.functions.invoke('syncPatients'),
    onSuccess: (res) => {
      queryClient.invalidateQueries();
      if (res.data?.success) toast.success('Sincronizado com o MV');
      else toast.error(res.data?.error || 'Falha ao sincronizar');
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
      <Info className="h-4 w-4 shrink-0" />
      <span className="flex-1">
        O cadastro, a troca e a saída de acompanhantes são feitos na <b>Portaria do MV</b>. Esta tela mostra os dados sincronizados de lá.
      </span>
      <Button size="sm" variant="outline" className="gap-1.5 bg-white" onClick={() => sync.mutate()} disabled={sync.isPending}>
        <RefreshCw className={`h-4 w-4 ${sync.isPending ? 'animate-spin' : ''}`} /> Sincronizar agora
      </Button>
    </div>
  );
}
