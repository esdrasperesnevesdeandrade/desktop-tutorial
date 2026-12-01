import { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Settings2, Search, Pencil, Trash2, Printer, Loader2, LogOut, History, Users, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { unitColor, isActivePatient } from "@/components/unitColors";
import UnitBadge from "@/components/UnitBadge";
import SwapAlert from "@/components/companions/SwapAlert";
import PageHeader from "@/components/PageHeader";
import { formatDoc } from "@/components/companions/docType";
import MvNotice from "@/components/companions/MvNotice";
import { useAppConfig } from "@/components/useAppConfig";
import CompanionDialog from "@/components/companions/CompanionDialog";
import { useCompanionActions } from "@/components/companions/useCompanionActions";
import { printCompanionLabel, printCompanionList, formatDateTime } from "@/components/companions/companionPrint";
import { loadLabelConfig, LABEL_DEFAULTS } from '@/components/utils/labelConfig';

const LOG_STYLE = {
  entrada: { label: 'Entrada', cls: 'bg-teal-100 text-teal-700' },
  saida: { label: 'Saída', cls: 'bg-amber-100 text-amber-700' },
  troca: { label: 'Troca', cls: 'bg-blue-100 text-blue-700' },
};

export default function GerenciarAcompanhantes() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [editing, setEditing] = useState(null);
  const [cfg, setCfg] = useState(LABEL_DEFAULTS);
  const { save, checkout, remove, undoCorrections } = useCompanionActions();
  const fromMv = useAppConfig().companionsSource === 'mv';

  useEffect(() => { loadLabelConfig().then(setCfg).catch(() => {}); }, []);

  const { data: patients = [], isLoading } = useQuery({
    queryKey: ['patients'],
    queryFn: () => base44.entities.Patient.list('-created_date', 1000),
  });

  const { data: logs = [], isLoading: loadingLogs } = useQuery({
    queryKey: ['companion-logs'],
    queryFn: () => base44.entities.CompanionLog.list('-created_date', 2000),
  });

  const deleteLog = useMutation({
    mutationFn: (id) => base44.entities.CompanionLog.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['companion-logs'] }); toast.success('Registro excluído'); },
  });

  const companions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patients
      .filter(p => p.has_companion && isActivePatient(p))
      .filter(p => !q ||
        p.name?.toLowerCase().includes(q) ||
        p.companion_name?.toLowerCase().includes(q) ||
        p.companion_document?.toLowerCase().includes(q) ||
        String(p.room || '').toLowerCase().includes(q))
      .sort((a, b) => String(a.room).localeCompare(String(b.room), 'pt-BR', { numeric: true }));
  }, [patients, search]);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    const from = dateFrom ? new Date(`${dateFrom}T00:00:00`) : null;
    const to = dateTo ? new Date(`${dateTo}T23:59:59`) : null;
    return logs.filter(l => {
      const d = new Date(l.created_date);
      if (from && d < from) return false;
      if (to && d > to) return false;
      return !q ||
        l.patient_name?.toLowerCase().includes(q) ||
        l.companion_name?.toLowerCase().includes(q) ||
        l.companion_document?.toLowerCase().includes(q) ||
        l.previous_companion_name?.toLowerCase().includes(q);
    });
  }, [logs, logSearch, dateFrom, dateTo]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/30">
      <PageHeader icon={Settings2} title="Gerenciar Acompanhantes" subtitle={`${companions.length} acompanhantes ativos`}>
        <Button variant="outline" className="gap-1.5" onClick={() => printCompanionList(companions)}>
          <Printer className="h-4 w-4" /> Imprimir lista
        </Button>
      </PageHeader>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-4">
        {fromMv && <MvNotice />}
        <Tabs defaultValue="atuais">
          <TabsList>
            <TabsTrigger value="atuais" className="gap-1.5"><Users className="h-4 w-4" /> Acompanhantes atuais</TabsTrigger>
            <TabsTrigger value="historico" className="gap-1.5"><History className="h-4 w-4" /> Histórico</TabsTrigger>
          </TabsList>

          <TabsContent value="atuais" className="space-y-4 mt-4">
            <Card className="p-4 border-0 shadow-md">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar paciente, acompanhante, documento ou leito..." className="pl-9" />
              </div>
            </Card>

            <Card className="border-0 shadow-md overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="text-left font-medium px-4 py-3">Leito</th>
                      <th className="text-left font-medium px-4 py-3">Paciente</th>
                      <th className="text-left font-medium px-4 py-3">Acompanhante</th>
                      <th className="text-left font-medium px-4 py-3">Documento</th>
                      <th className="text-left font-medium px-4 py-3">Parentesco</th>
                      <th className="text-left font-medium px-4 py-3">Telefone</th>
                      <th className="px-4 py-3"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {isLoading && <tr><td colSpan={7} className="py-12 text-center"><Loader2 className="h-6 w-6 animate-spin text-teal-600 inline" /></td></tr>}
                    {!isLoading && companions.length === 0 && (
                      <tr><td colSpan={7} className="text-center text-slate-500 py-12">Nenhum acompanhante ativo</td></tr>
                    )}
                    {companions.map(p => (
                      <tr key={p.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                        <td className={`px-4 py-3 font-semibold text-slate-900 border-l-4 ${unitColor(p.unit).borderL}`}>{p.room}<div className="mt-1"><UnitBadge unit={p.unit} /></div></td>
                        <td className="px-4 py-3 text-slate-700">{p.name}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {p.companion_name}
                          {p.companion_swapped_at && <div className="mt-1"><SwapAlert patient={p} compact /></div>}
                          {p.companion_overrides && (
                          <div className="mt-1 text-[11px] text-purple-700 flex items-center gap-1 flex-wrap">
                            <ShieldCheck className="h-3 w-3" /> Corrigido pelo Serviço Social{p.companion_edited_by && ` — ${p.companion_edited_by}`}
                            {fromMv && (
                              <button className="underline text-slate-500 hover:text-slate-700 ml-1" onClick={() => { if (confirm('Desfazer as correções e voltar aos dados do MV?')) undoCorrections.mutate(p); }}>
                                desfazer
                              </button>
                            )}
                          </div>
                    )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{formatDoc(p.companion_document_type, p.companion_document)}</td>
                        <td className="px-4 py-3 text-slate-600">{p.companion_relationship || '-'}</td>
                        <td className="px-4 py-3 text-slate-600">{p.companion_phone || '-'}</td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="icon" title="Imprimir etiqueta" onClick={() => printCompanionLabel(p, cfg)}>
                              <Printer className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" title="Corrigir dados do acompanhante" onClick={() => setEditing(p)}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                            {!fromMv && <>
                            <Button variant="ghost" size="icon" title="Registrar saída"
                              onClick={() => { if (confirm(`Registrar saída de ${p.companion_name}?`)) checkout.mutate(p); }}>
                              <LogOut className="h-4 w-4 text-amber-600" />
                            </Button>
                            <Button variant="ghost" size="icon" title="Excluir (corrigir cadastro, sem registrar saída)"
                              onClick={() => { if (confirm(`Excluir o acompanhante ${p.companion_name} deste paciente? Não será registrada saída no histórico.`)) remove.mutate(p); }}>
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                            </>}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </TabsContent>

          <TabsContent value="historico" className="space-y-4 mt-4">
            <Card className="p-4 border-0 shadow-md grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="relative sm:col-span-2">
                <Label className="text-xs text-slate-500">Buscar</Label>
                <Search className="absolute left-3 bottom-2.5 h-4 w-4 text-slate-400" />
                <Input value={logSearch} onChange={(e) => setLogSearch(e.target.value)} placeholder="Paciente, acompanhante ou documento" className="pl-9 mt-1" />
              </div>
              <div>
                <Label className="text-xs text-slate-500">De</Label>
                <Input type="date" className="mt-1" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs text-slate-500">Até</Label>
                <Input type="date" className="mt-1" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
              </div>
            </Card>

            <Card className="border-0 shadow-md overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="text-left font-medium px-4 py-3">Data/Hora</th>
                      <th className="text-left font-medium px-4 py-3">Tipo</th>
                      <th className="text-left font-medium px-4 py-3">Paciente</th>
                      <th className="text-left font-medium px-4 py-3">Acompanhante</th>
                      <th className="text-left font-medium px-4 py-3">Anterior</th>
                      <th className="text-left font-medium px-4 py-3">Leito</th>
                      <th className="px-4 py-3"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingLogs && <tr><td colSpan={7} className="py-12 text-center"><Loader2 className="h-6 w-6 animate-spin text-teal-600 inline" /></td></tr>}
                    {!loadingLogs && filteredLogs.length === 0 && (
                      <tr><td colSpan={7} className="text-center text-slate-500 py-12">Nenhum registro no período</td></tr>
                    )}
                    {filteredLogs.map(l => {
                      const st = LOG_STYLE[l.type] || { label: l.type, cls: 'bg-slate-100 text-slate-600' };
                      return (
                        <tr key={l.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                          <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{formatDateTime(l.created_date)}</td>
                          <td className="px-4 py-3"><Badge className={`${st.cls} border-0`}>{st.label}</Badge>{l.source === 'MV' && <span className="ml-1 text-[10px] text-slate-400">MV</span>}</td>
                          <td className="px-4 py-3 text-slate-700">{l.patient_name}</td>
                          <td className="px-4 py-3 font-medium text-slate-900">
                            {l.companion_name}
                            {l.companion_document && <div className="text-xs font-normal text-slate-500">{l.companion_document}</div>}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{l.previous_companion_name || '-'}</td>
                          <td className="px-4 py-3 text-slate-600">{l.room} {l.unit && `• ${l.unit}`}</td>
                          <td className="px-4 py-3 text-right">
                            <Button variant="ghost" size="icon" title="Excluir registro"
                              onClick={() => { if (confirm('Excluir este registro do histórico?')) deleteLog.mutate(l.id); }}>
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </TabsContent>
        </Tabs>
      </main>

      <CompanionDialog
        open={!!editing}
        mode="editar"
        patient={editing}
        isLoading={save.isPending}
        onClose={() => setEditing(null)}
        onSubmit={(data) => save.mutate({ patient: editing, mode: 'editar', data }, { onSuccess: () => setEditing(null) })}
      />
    </div>
  );
}
