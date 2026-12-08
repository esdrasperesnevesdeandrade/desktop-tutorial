import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RefreshCw, Loader2, CopyMinus, CheckCircle2, AlertTriangle, XCircle, FileSearch } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import SyncUnitsCard from "@/components/SyncUnitsCard";
import { formatDateTime } from "@/components/companions/companionPrint";

const STATUS = {
  success: { label: 'Sucesso', icon: CheckCircle2, cls: 'bg-teal-100 text-teal-700' },
  partial: { label: 'Parcial', icon: AlertTriangle, cls: 'bg-amber-100 text-amber-700' },
  error: { label: 'Erro', icon: XCircle, cls: 'bg-red-100 text-red-700' },
};

export default function SyncHistory() {
  const queryClient = useQueryClient();
  const { isAdmin } = useAuth();

  const { data: history = [], isLoading } = useQuery({
    queryKey: ['sync-history'],
    queryFn: () => base44.entities.SyncHistory.list('-created_date', 200),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['sync-history'] });
    queryClient.invalidateQueries({ queryKey: ['patients'] });
  };

  const sync = useMutation({
    mutationFn: () => base44.functions.invoke('syncPatients'),
    onSuccess: (res) => {
      refresh();
      if (res.data?.success) {
        const s = res.data.summary;
        toast.success(`Sincronizado: ${s.created} novos, ${s.updated} atualizados, ${s.discharged} altas`);
      } else {
        toast.error(res.data?.error || 'Falha na sincronização');
      }
    },
    onError: (e) => { refresh(); toast.error(`Erro na sincronização: ${e.message}`); },
  });

  const dedupe = useMutation({
    mutationFn: () => base44.functions.invoke('removeDuplicates'),
    onSuccess: (res) => { refresh(); toast.success(`${res.data?.removed ?? 0} paciente(s) duplicado(s) removido(s)`); },
    onError: (e) => toast.error(`Erro: ${e.message}`),
  });

  const last = history[0];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/30">
      <PageHeader icon={RefreshCw} title="Histórico de Sincronização" subtitle="Pacientes do sistema Oracle (sincroniza a cada 30 min)">
        <Button variant="outline" className="gap-1.5" disabled={dedupe.isPending}
          onClick={() => { if (confirm('Remover pacientes duplicados (mesmo código)? Fica o registro mais recente.')) dedupe.mutate(); }}>
          {dedupe.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CopyMinus className="h-4 w-4" />}
          Remover duplicados
        </Button>
        <Button className="bg-teal-600 hover:bg-teal-700 gap-1.5" onClick={() => sync.mutate()} disabled={sync.isPending}>
          <RefreshCw className={`h-4 w-4 ${sync.isPending ? 'animate-spin' : ''}`} />
          Sincronizar agora
        </Button>
      </PageHeader>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-4">
        <SyncUnitsCard />
        {isAdmin && (
          <Card className="p-4 border-0 shadow-md flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm">
              <div className="font-semibold text-slate-900 flex items-center gap-2"><FileSearch className="h-4 w-4" /> Tabelas de cirurgia do MV</div>
              <div className="text-slate-500">Se o termo anestésico não trouxer a cirurgia, baixe esta lista (só nomes de tabelas e colunas, sem dados de pacientes) e envie ao desenvolvedor.</div>
            </div>
            <Button variant="outline" size="sm" onClick={() => window.open('/api/mv/descobrir/cirurgia', '_blank')}>Descobrir tabelas de cirurgia</Button>
          </Card>
        )}
        {last && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              ['Nas unidades ativas', last.total_oracle], ['Criados', last.created], ['Atualizados', last.updated],
              ['Altas', last.discharged], ['Erros', last.errors],
            ].map(([l, v]) => (
              <Card key={l} className="p-4 border-0 shadow-md">
                <p className="text-2xl font-bold text-slate-900">{v ?? 0}</p>
                <p className="text-xs text-slate-500">{l} (última)</p>
              </Card>
            ))}
          </div>
        )}

        <Card className="border-0 shadow-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  {['Data/Hora', 'Status', 'Oracle', 'Criados', 'Atualizados', 'Altas', 'Erros', 'Duração', 'Mensagem'].map(h => (
                    <th key={h} className="text-left font-medium px-4 py-3 whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {isLoading && <tr><td colSpan={9} className="py-12 text-center"><Loader2 className="h-6 w-6 animate-spin text-teal-600 inline" /></td></tr>}
                {!isLoading && history.length === 0 && <tr><td colSpan={9} className="text-center text-slate-500 py-12">Nenhuma sincronização registrada</td></tr>}
                {history.map(h => {
                  const st = STATUS[h.status] || STATUS.error;
                  const Icon = st.icon;
                  return (
                    <tr key={h.id} className="border-t border-slate-100">
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{formatDateTime(h.created_date)}</td>
                      <td className="px-4 py-3"><Badge className={`${st.cls} border-0 gap-1`}><Icon className="h-3 w-3" />{st.label}</Badge></td>
                      <td className="px-4 py-3">{h.total_oracle}</td>
                      <td className="px-4 py-3">{h.created}</td>
                      <td className="px-4 py-3">{h.updated}</td>
                      <td className="px-4 py-3">{h.discharged}</td>
                      <td className="px-4 py-3">{h.errors}</td>
                      <td className="px-4 py-3 whitespace-nowrap">{h.duration_ms ? `${(h.duration_ms / 1000).toFixed(1)}s` : '-'}</td>
                      <td className="px-4 py-3 text-slate-500 max-w-xs truncate" title={h.error_message}>{h.error_message || '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </main>
    </div>
  );
}
