import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { ShieldCheck, Plus, Loader2, Ban, RotateCcw, Pencil, ShieldAlert, Building2, BedDouble, User } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import UnitBadge from "@/components/UnitBadge";
import { unitColor, isActivePatient } from "@/components/unitColors";
import { useSwapAuthorizations, authorizationFor, authorizationStatus, SCOPE_LABEL } from "@/components/companions/useSwapAuthorizations";
import { formatDateTime } from "@/components/companions/companionPrint";

const SCOPE_ICON = { unidade: Building2, leito: BedDouble, paciente: User };

export default function AutorizacoesTroca() {
  const queryClient = useQueryClient();
  const { isAdmin, user } = useAuth();
  const isSocial = isAdmin || user?.role === 'assistente_social';
  const { auths, isLoading } = useSwapAuthorizations();

  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState('unidade');
  const [units, setUnits] = useState([]);          // várias enfermarias de uma vez
  const [leitoUnit, setLeitoUnit] = useState('');
  const [leitos, setLeitos] = useState([]);        // vários leitos da enfermaria
  const [patientId, setPatientId] = useState('');
  const [patientSearch, setPatientSearch] = useState('');
  const [reason, setReason] = useState('');
  const [showRevoked, setShowRevoked] = useState(false);
  const [editing, setEditing] = useState(null);     // { auth, reason }
  const [revoking, setRevoking] = useState(null);   // { auth, note }

  const { data: patients = [] } = useQuery({
    queryKey: ['patients'],
    queryFn: () => base44.entities.Patient.list('-created_date', 1000),
    refetchInterval: 60000,
  });
  const active = patients.filter(isActivePatient);
  const allUnits = [...new Set(active.map(p => p.unit).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const bedsOf = (u) => active.filter(p => p.unit === u).sort((a, b) => String(a.room).localeCompare(String(b.room), 'pt-BR', { numeric: true }));

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['swap-authorizations'] });

  const create = useMutation({
    mutationFn: async () => {
      const items = scope === 'unidade'
        ? units.map(u => ({ scope, unit: u }))
        : scope === 'leito'
          ? leitos.map(r => ({ scope, unit: leitoUnit, room: r }))
          : (() => { const p = active.find(x => x.id === patientId); return [{ scope, unit: p.unit, room: p.room, patient_id: p.id, patient_code: p.code, patient_name: p.name }]; })();
      for (const it of items) await base44.entities.SwapAuthorization.create({ ...it, reason });
      return items.length;
    },
    onSuccess: (n) => {
      refresh();
      toast.success(`${n} autorização(ões) registrada(s)`);
      setOpen(false);
    },
    onError: (e) => toast.error(e.message),
  });

  const update = useMutation({
    mutationFn: ({ id, data }) => base44.entities.SwapAuthorization.update(id, data),
    onSuccess: () => { refresh(); setEditing(null); setRevoking(null); toast.success('Autorização atualizada'); },
    onError: (e) => toast.error(e.message),
  });

  const openNew = () => {
    setScope('unidade'); setUnits([]); setLeitoUnit(''); setLeitos([]); setPatientId(''); setPatientSearch(''); setReason('');
    setOpen(true);
  };

  const patientMatches = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    if (!q) return [];
    return active.filter(p => p.name?.toLowerCase().includes(q) || String(p.room || '').toLowerCase().includes(q)).slice(0, 8);
  }, [active, patientSearch]);
  const chosenPatient = active.find(p => p.id === patientId);

  const ready = reason.trim() && (
    (scope === 'unidade' && units.length) ||
    (scope === 'leito' && leitoUnit && leitos.length) ||
    (scope === 'paciente' && patientId)
  );

  const visible = auths.filter(a => showRevoked || a.active !== false);
  const coveredCount = active.filter(p => authorizationFor(p, auths)).length;

  if (!isSocial) {
    return (
      <div className="min-h-screen bg-slate-50">
        <PageHeader icon={ShieldCheck} title="Autorizações de Troca" backTo="Acompanhamento" />
        <div className="max-w-md mx-auto mt-16 text-center text-slate-500">
          <ShieldAlert className="h-10 w-10 mx-auto mb-2 text-slate-300" />
          Apenas o Serviço Social acessa esta tela.
        </div>
      </div>
    );
  }

  const describe = (a) => a.scope === 'unidade' ? 'Todos os leitos'
    : a.scope === 'leito' ? `Leito ${a.room}`
    : `${a.patient_name} (leito ${a.room}, atend. ${a.patient_code || '-'})`;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/30">
      <PageHeader icon={ShieldCheck} title="Autorizações de Troca" subtitle={`${coveredCount} paciente(s) internado(s) com troca autorizada`} backTo="Acompanhamento">
        <Button className="bg-teal-600 hover:bg-teal-700 gap-1.5" onClick={openNew}><Plus className="h-4 w-4" /> Nova autorização</Button>
      </PageHeader>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-4">
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          O <b>motivo</b> fica registrado aqui, com quem autorizou e quando, e só é visível para o Serviço Social.
          Na tela <b>Acompanhamento</b> aparecem apenas os pacientes autorizados, sem o motivo.
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-600">
          <Checkbox checked={showRevoked} onCheckedChange={(v) => setShowRevoked(!!v)} /> Mostrar autorizações revogadas
        </label>

        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-teal-600" /></div>
        ) : visible.length === 0 ? (
          <Card className="p-12 text-center border-0 shadow-md text-slate-500">Nenhuma autorização registrada.</Card>
        ) : (
          <div className="space-y-3">
            {visible.map(a => {
              const Icon = SCOPE_ICON[a.scope] || ShieldCheck;
              const revoked = a.active === false;
              return (
                <Card key={a.id} className={`p-4 border-0 border-l-[6px] ${unitColor(a.unit).borderL} shadow-md ${revoked ? 'opacity-60' : ''}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge className={`${revoked ? 'bg-slate-200 text-slate-600' : 'bg-emerald-100 text-emerald-800'} border-0 gap-1`}>
                          <Icon className="h-3 w-3" /> {SCOPE_LABEL[a.scope]}
                        </Badge>
                        <UnitBadge unit={a.unit} />
                        <span className="font-semibold text-slate-900">{describe(a)}</span>
                        {revoked && <Badge className="bg-red-100 text-red-700 border-0">Revogada</Badge>}
                      </div>
                      {!revoked && (() => {
                        const st = authorizationStatus(a, active);
                        return (
                          <p className={`text-xs font-medium ${st.ended ? 'text-slate-500' : st.empty ? 'text-amber-700' : 'text-emerald-700'}`}>
                            Agora: {st.text}
                          </p>
                        );
                      })()}
                      <p className="text-sm text-slate-700"><span className="text-slate-500">Motivo:</span> {a.reason}</p>
                      <p className="text-xs text-slate-400">
                        Autorizado por {a.authorized_by}{a.authorized_by_cress ? ` (CRESS ${a.authorized_by_cress})` : ''} em {formatDateTime(a.authorized_at || a.created_date)}
                        {a.edited_by && ` • motivo editado por ${a.edited_by} em ${formatDateTime(a.edited_at)}`}
                        {revoked && ` • revogada por ${a.revoked_by} em ${formatDateTime(a.revoked_at)}${a.revoke_note ? ` (${a.revoke_note})` : ''}`}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setEditing({ auth: a, reason: a.reason })}>
                        <Pencil className="h-4 w-4" /> Motivo
                      </Button>
                      {revoked ? (
                        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => update.mutate({ id: a.id, data: { active: true } })}>
                          <RotateCcw className="h-4 w-4" /> Reativar
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" className="gap-1.5 text-red-600 hover:bg-red-50" onClick={() => setRevoking({ auth: a, note: '' })}>
                          <Ban className="h-4 w-4" /> Revogar
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </main>

      {/* Nova autorização */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Nova autorização de troca de acompanhante</DialogTitle>
            <DialogDescription>Registrada em nome de {user?.name}.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {[['unidade', 'Enfermaria inteira', Building2], ['leito', 'Leitos', BedDouble], ['paciente', 'Paciente', User]].map(([v, l, Icon]) => (
                <button key={v} type="button" onClick={() => setScope(v)}
                  className={`rounded-lg border px-3 py-2 text-sm flex items-center justify-center gap-2 ${scope === v ? 'border-teal-500 bg-teal-50 text-teal-800 font-semibold' : 'border-slate-200 text-slate-600'}`}>
                  <Icon className="h-4 w-4" /> {l}
                </button>
              ))}
            </div>

            {scope === 'unidade' && (
              <div>
                <Label>Enfermarias (todos os leitos ficam autorizados)</Label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                  {allUnits.map(u => {
                    const on = units.includes(u); const c = unitColor(u);
                    return (
                      <label key={u} className={`flex items-center gap-2 rounded-lg border px-3 py-2 cursor-pointer ${on ? `${c.soft} border-transparent` : 'border-slate-200'}`}>
                        <Checkbox checked={on} onCheckedChange={() => setUnits(s => on ? s.filter(x => x !== u) : [...s, u])} />
                        <span className={`h-2.5 w-2.5 rounded-full ${c.bar}`} />
                        <span className={`text-sm ${on ? c.text : 'text-slate-700'}`}>{u}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {scope === 'leito' && (
              <div className="space-y-3">
                <div>
                  <Label>Enfermaria</Label>
                  <Select value={leitoUnit} onValueChange={(v) => { setLeitoUnit(v); setLeitos([]); }}>
                    <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione" /></SelectTrigger>
                    <SelectContent>{allUnits.map(u => <SelectItem key={u} value={u}>{u}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                {leitoUnit && (
                  <div>
                    <div className="flex items-center justify-between">
                      <Label>Leitos</Label>
                      <button type="button" className="text-xs text-teal-700 hover:underline" onClick={() => setLeitos(bedsOf(leitoUnit).map(p => p.room))}>marcar todos</button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2 max-h-56 overflow-y-auto">
                      {bedsOf(leitoUnit).map(p => {
                        const on = leitos.includes(p.room);
                        return (
                          <label key={p.id} className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 cursor-pointer text-sm ${on ? 'border-teal-400 bg-teal-50' : 'border-slate-200'}`}>
                            <Checkbox checked={on} onCheckedChange={() => setLeitos(s => on ? s.filter(x => x !== p.room) : [...s, p.room])} />
                            <span className="font-medium">{p.room}</span>
                          </label>
                        );
                      })}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">A autorização fica no leito: vale para quem estiver internado nele.</p>
                  </div>
                )}
              </div>
            )}

            {scope === 'paciente' && (
              <div className="relative">
                <Label>Paciente</Label>
                <Input className="mt-1.5" value={patientSearch} onChange={(e) => setPatientSearch(e.target.value)} placeholder="Buscar por nome ou leito..." />
                {patientMatches.length > 0 && (
                  <div className="absolute z-20 mt-1 w-full rounded-lg border bg-white shadow-lg overflow-hidden">
                    {patientMatches.map(p => (
                      <button type="button" key={p.id} onClick={() => { setPatientId(p.id); setPatientSearch(''); }} className="w-full text-left px-3 py-2 hover:bg-teal-50 text-sm border-b last:border-0">
                        <b>{p.name}</b> <span className="text-slate-500">— Leito {p.room} • {p.unit}</span>
                      </button>
                    ))}
                  </div>
                )}
                {chosenPatient && (
                  <p className="mt-2 text-sm rounded-lg bg-teal-50 border border-teal-100 px-3 py-2">
                    <b>{chosenPatient.name}</b> — Leito {chosenPatient.room} • {chosenPatient.unit}
                    <span className="block text-xs text-slate-500">Vale enquanto durar esta internação (atendimento {chosenPatient.code}).</span>
                  </p>
                )}
              </div>
            )}

            <div>
              <Label>Motivo da autorização *</Label>
              <Textarea className="mt-1.5" rows={3} value={reason} onChange={(e) => setReason(e.target.value)}
                placeholder="Ex.: pacientes cirúrgicos com acompanhantes que trabalham em turnos; troca necessária para garantir a presença contínua." />
              <p className="text-xs text-slate-500 mt-1">Fica registrado como comprovação. Não aparece na tela Acompanhamento.</p>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button className="bg-teal-600 hover:bg-teal-700 gap-1.5" disabled={!ready || create.isPending} onClick={() => create.mutate()}>
              {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} Autorizar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Editar motivo */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar motivo</DialogTitle></DialogHeader>
          <Textarea rows={4} value={editing?.reason || ''} onChange={(e) => setEditing(s => ({ ...s, reason: e.target.value }))} />
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
            <Button className="bg-teal-600 hover:bg-teal-700" disabled={!editing?.reason?.trim()} onClick={() => update.mutate({ id: editing.auth.id, data: { reason: editing.reason } })}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revogar */}
      <Dialog open={!!revoking} onOpenChange={(o) => !o && setRevoking(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revogar autorização</DialogTitle>
            <DialogDescription>O registro continua guardado, marcado como revogado.</DialogDescription>
          </DialogHeader>
          <div>
            <Label>Observação (opcional)</Label>
            <Input className="mt-1.5" value={revoking?.note || ''} onChange={(e) => setRevoking(s => ({ ...s, note: e.target.value }))} />
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setRevoking(null)}>Cancelar</Button>
            <Button className="bg-red-600 hover:bg-red-700" onClick={() => update.mutate({ id: revoking.auth.id, data: { active: false, revoke_note: revoking.note } })}>Revogar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
