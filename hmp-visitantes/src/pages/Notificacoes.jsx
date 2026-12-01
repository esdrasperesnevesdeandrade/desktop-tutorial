import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeftRight, Bell, CheckCheck, Trash2, Loader2, ScanSearch, Check, LogOut, UserX, Clock, FileWarning } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import { useAuth } from "@/lib/AuthContext";
import { formatDateTime } from "@/components/companions/companionPrint";

const TYPE = {
  troca_acompanhante: { label: 'Troca de acompanhante', icon: ArrowLeftRight, cls: 'bg-amber-100 text-amber-800' },
  alta_transferencia: { label: 'Alta / transferência', icon: LogOut, cls: 'bg-blue-100 text-blue-700' },
  acompanhante_ausente: { label: 'Acompanhante ausente', icon: UserX, cls: 'bg-amber-100 text-amber-700' },
  visitante_prolongado: { label: 'Visita prolongada', icon: Clock, cls: 'bg-orange-100 text-orange-700' },
  documento_expirando: { label: 'Documento', icon: FileWarning, cls: 'bg-purple-100 text-purple-700' },
};
const PRIORITY = {
  baixa: 'bg-slate-100 text-slate-600', media: 'bg-sky-100 text-sky-700',
  alta: 'bg-orange-100 text-orange-700', urgente: 'bg-red-100 text-red-700',
};
const VISIT_LIMIT_HOURS = 4;

export default function Notificacoes() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [tab, setTab] = useState('nao_lidas');

  const { data: notifications = [], isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => base44.entities.Notification.list('-created_date', 500),
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['notifications-badge'] });
  };

  const markRead = useMutation({
    mutationFn: (ids) => Promise.all(ids.map(id => base44.entities.Notification.update(id, {
      is_read: true, read_by: user?.email, read_at: new Date().toISOString(),
    }))),
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: (ids) => Promise.all(ids.map(id => base44.entities.Notification.delete(id))),
    onSuccess: () => { refresh(); toast.success('Notificação excluída'); },
  });

  // Verifica a situação atual e cria alertas que ainda não existem
  const scan = useMutation({
    mutationFn: async () => {
      const [patients, visitors] = await Promise.all([
        base44.entities.Patient.list('-created_date', 1000),
        base44.entities.Visitor.filter({ is_checked_in: true }),
      ]);
      const existing = new Set(notifications.filter(n => !n.is_read).map(n => `${n.type}:${n.related_entity_id}`));
      const toCreate = [];

      visitors.forEach(v => {
        const hours = v.last_check_in ? (Date.now() - new Date(v.last_check_in)) / 36e5 : 0;
        if (hours >= VISIT_LIMIT_HOURS && !existing.has(`visitante_prolongado:${v.id}`)) {
          toCreate.push({
            type: 'visitante_prolongado', priority: hours >= VISIT_LIMIT_HOURS * 2 ? 'alta' : 'media',
            title: `Visita prolongada: ${v.name}`,
            message: `${v.name} está visitando ${v.patient_name} há ${Math.floor(hours)}h (entrada ${formatDateTime(v.last_check_in)}).`,
            related_entity_type: 'visitor', related_entity_id: v.id,
          });
        }
      });

      patients.filter(p => p.status === 'alta' && p.has_companion).forEach(p => {
        if (!existing.has(`alta_transferencia:${p.id}`)) {
          toCreate.push({
            type: 'alta_transferencia', priority: 'alta',
            title: `Paciente com alta ainda com acompanhante: ${p.name}`,
            message: `${p.name} (leito ${p.room}) recebeu alta, mas o acompanhante ${p.companion_name} ainda está registrado. Registre a saída.`,
            related_entity_type: 'patient', related_entity_id: p.id,
          });
        }
      });

      const leftVisitors = visitors.filter(v => {
        const p = patients.find(pp => String(pp.id) === String(v.patient_id));
        return p && p.status === 'alta';
      });
      leftVisitors.forEach(v => {
        if (!existing.has(`alta_transferencia:${v.id}`)) {
          toCreate.push({
            type: 'alta_transferencia', priority: 'media',
            title: `Visitante de paciente com alta: ${v.name}`,
            message: `${v.name} ainda consta como presente, mas ${v.patient_name} já teve alta.`,
            related_entity_type: 'visitor', related_entity_id: v.id,
          });
        }
      });

      for (const n of toCreate) await base44.entities.Notification.create(n);
      return toCreate.length;
    },
    onSuccess: (n) => { refresh(); toast.success(n ? `${n} novo(s) alerta(s)` : 'Nenhum alerta novo'); },
    onError: (e) => toast.error(`Erro: ${e.message}`),
  });

  const unread = notifications.filter(n => !n.is_read);
  const lists = { nao_lidas: unread, todas: notifications, lidas: notifications.filter(n => n.is_read) };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/30">
      <PageHeader icon={Bell} title="Notificações e Alertas" subtitle={`${unread.length} não lidas`}>
        <Button variant="outline" className="gap-1.5" onClick={() => scan.mutate()} disabled={scan.isPending}>
          {scan.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanSearch className="h-4 w-4" />}
          Verificar alertas
        </Button>
        <Button className="bg-teal-600 hover:bg-teal-700 gap-1.5" disabled={!unread.length}
          onClick={() => markRead.mutate(unread.map(n => n.id))}>
          <CheckCheck className="h-4 w-4" /> Marcar todas como lidas
        </Button>
      </PageHeader>

      <main className="max-w-4xl mx-auto px-4 py-6">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="nao_lidas">Não lidas ({unread.length})</TabsTrigger>
            <TabsTrigger value="todas">Todas</TabsTrigger>
            <TabsTrigger value="lidas">Lidas</TabsTrigger>
          </TabsList>
          <TabsContent value={tab} className="mt-4 space-y-3">
            {isLoading && <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-teal-600" /></div>}
            {!isLoading && lists[tab].length === 0 && (
              <Card className="p-12 text-center border-0 shadow-md">
                <Bell className="h-10 w-10 mx-auto text-slate-300 mb-2" />
                <p className="text-slate-500">Nenhuma notificação aqui.</p>
              </Card>
            )}
            {lists[tab].map(n => {
              const t = TYPE[n.type] || { label: n.type, icon: Bell, cls: 'bg-slate-100 text-slate-600' };
              const Icon = t.icon;
              return (
                <Card key={n.id} className={`p-4 border-0 shadow-md flex gap-4 ${n.is_read ? 'opacity-70' : ''}`}>
                  <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${t.cls}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-slate-900">{n.title}</h3>
                      <Badge className={`${PRIORITY[n.priority || 'media']} border-0`}>{n.priority || 'media'}</Badge>
                      {!n.is_read && <span className="h-2 w-2 rounded-full bg-red-500" />}
                    </div>
                    <p className="text-sm text-slate-600 mt-1">{n.message}</p>
                    <p className="text-xs text-slate-400 mt-1">
                      {t.label} • {formatDateTime(n.created_date)}
                      {n.is_read && n.read_by && ` • lida por ${n.read_by}`}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1">
                    {!n.is_read && (
                      <Button variant="ghost" size="icon" title="Marcar como lida" onClick={() => markRead.mutate([n.id])}>
                        <Check className="h-4 w-4 text-teal-600" />
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" title="Excluir" onClick={() => remove.mutate([n.id])}>
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
