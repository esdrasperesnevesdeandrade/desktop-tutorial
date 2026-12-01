import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DatabaseBackup, Loader2, FolderDown } from "lucide-react";
import { toast } from "sonner";
import { formatDateTime } from "@/components/companions/companionPrint";

// Backup dos dados (banco + assinaturas). Só administrador.
export default function BackupCard() {
  const queryClient = useQueryClient();
  const { data: backups = [] } = useQuery({ queryKey: ['backups'], queryFn: () => base44.backup.list() });
  const create = useMutation({
    mutationFn: () => base44.backup.create(),
    onSuccess: (r) => { queryClient.invalidateQueries({ queryKey: ['backups'] }); toast.success(`Backup criado: ${r.folder}`); },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Card className="p-5 border-0 shadow-md">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-900 flex items-center gap-2"><DatabaseBackup className="h-4 w-4" /> Backup dos dados</h3>
          <p className="text-sm text-slate-500">Guarda uma cópia do banco e das assinaturas na pasta <code>backups</code> do sistema.</p>
        </div>
        <Button className="bg-teal-600 hover:bg-teal-700 gap-1.5" disabled={create.isPending} onClick={() => create.mutate()}>
          {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <FolderDown className="h-4 w-4" />} Fazer backup agora
        </Button>
      </div>
      {backups.length > 0 && (
        <div className="mt-3 text-sm text-slate-600 space-y-1 max-h-32 overflow-y-auto">
          {backups.slice(0, 6).map(b => (
            <div key={b.folder} className="flex justify-between border-b border-slate-100 py-1">
              <span>{b.folder}</span>
              <span className="text-slate-400">{formatDateTime(b.at)} • {b.sizeMB} MB</span>
            </div>
          ))}
        </div>
      )}
      <p className="text-[11px] text-slate-400 mt-2">Para restaurar: feche o sistema e copie as pastas <b>data</b> e <b>uploads</b> de dentro do backup para a pasta do sistema.</p>
    </Card>
  );
}
