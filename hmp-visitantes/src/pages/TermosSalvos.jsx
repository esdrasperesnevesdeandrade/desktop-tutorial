import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { FolderOpen, Search, Printer, Pencil, Trash2, Eye, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import { formatDoc } from "@/components/companions/docType";
import TermForm from "@/components/companions/TermForm";
import { printTerm, formatDateTime } from "@/components/companions/companionPrint";


export default function TermosSalvos() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [viewing, setViewing] = useState(null);
  const [editing, setEditing] = useState(null);

  const { data: terms = [], isLoading } = useQuery({
    queryKey: ['companion-terms'],
    queryFn: () => base44.entities.CompanionTerm.list('-created_date', 2000),
  });


  const updateTerm = useMutation({
    mutationFn: ({ id, data }) => base44.entities.CompanionTerm.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['companion-terms'] });
      toast.success('Termo atualizado');
      setEditing(null);
    },
    onError: (e) => toast.error(`Erro: ${e.message}`),
  });

  const deleteTerm = useMutation({
    mutationFn: (id) => base44.entities.CompanionTerm.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['companion-terms'] }); toast.success('Termo excluído'); },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const from = dateFrom ? new Date(`${dateFrom}T00:00:00`) : null;
    const to = dateTo ? new Date(`${dateTo}T23:59:59`) : null;
    return terms.filter(t => {
      const d = new Date(t.signed_at || t.created_date);
      if (from && d < from) return false;
      if (to && d > to) return false;
      return !q ||
        t.patient_name?.toLowerCase().includes(q) ||
        t.companion_name?.toLowerCase().includes(q) ||
        t.companion_document?.toLowerCase().includes(q) ||
        String(t.room || '').toLowerCase().includes(q) ||
        String(t.patient_code || '').includes(q);
    });
  }, [terms, search, dateFrom, dateTo]);

  const saveEdit = (form) => {
    const { id, created_date, updated_date, created_by, ...data } = form;
    updateTerm.mutate({ id: editing.id, data });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/30">
      <PageHeader icon={FolderOpen} title="Termos de Acompanhante" subtitle={`${filtered.length} termos`}>
        <Link to={createPageUrl('TermoAcompanhante')}>
          <Button className="bg-teal-600 hover:bg-teal-700 gap-1.5"><Plus className="h-4 w-4" /> Novo termo</Button>
        </Link>
      </PageHeader>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-4">
        <Card className="p-4 border-0 shadow-md grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="relative sm:col-span-2">
            <Label className="text-xs text-slate-500">Buscar</Label>
            <Search className="absolute left-3 bottom-2.5 h-4 w-4 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Paciente, acompanhante, documento ou leito" className="pl-9 mt-1" />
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
                  <th className="text-left font-medium px-4 py-3">Assinado em</th>
                  <th className="text-left font-medium px-4 py-3">Paciente</th>
                  <th className="text-left font-medium px-4 py-3">Acompanhante</th>
                  <th className="text-left font-medium px-4 py-3">Motivo</th>
                  <th className="text-left font-medium px-4 py-3">Assistente social</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {isLoading && <tr><td colSpan={6} className="py-12 text-center"><Loader2 className="h-6 w-6 animate-spin text-teal-600 inline" /></td></tr>}
                {!isLoading && filtered.length === 0 && (
                  <tr><td colSpan={6} className="text-center text-slate-500 py-12">Nenhum termo encontrado</td></tr>
                )}
                {filtered.map(t => {
                  return (
                    <tr key={t.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{formatDateTime(t.signed_at || t.created_date)}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{t.patient_name}</div>
                        <div className="text-xs text-slate-500">Leito {t.room} • {t.unit}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{t.companion_name}</div>
                        <div className="text-xs text-slate-500">{[t.companion_document && formatDoc(t.companion_document_type, t.companion_document), t.companion_relationship].filter(Boolean).join(' • ')}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 max-w-[220px]">
                        <span className="line-clamp-2">{t.authorization_reason === 'Outro' ? t.other_reason : t.authorization_reason}</span>
                        {t.will_exchange === 'sim' && <Badge className="bg-blue-100 text-blue-700 border-0 mt-1">Com troca</Badge>}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{t.social_worker_name || '-'}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" title="Visualizar" onClick={() => setViewing(t)}><Eye className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" title="Imprimir / gerar PDF" onClick={() => printTerm(t)}><Printer className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" title="Editar" onClick={() => setEditing(t)}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" title="Excluir"
                            onClick={() => { if (confirm(`Excluir o termo de ${t.companion_name}? Esta ação não pode ser desfeita.`)) deleteTerm.mutate(t.id); }}>
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </main>

      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Termo de Acompanhante</DialogTitle></DialogHeader>
          {viewing && (() => {
            return (
              <div className="space-y-4 text-sm">
                <Info title="Paciente" rows={[
                  ['Nome', viewing.patient_name], ['Leito', `${viewing.room || '-'} • ${viewing.unit || '-'}`],
                  ['Código', viewing.patient_code], ['Atendimento', viewing.attendance_number],
                ]} />
                <Info title="Acompanhante" rows={[
                  ['Nome', viewing.companion_name], ['Documento', formatDoc(viewing.companion_document_type, viewing.companion_document)],
                  ['Parentesco', viewing.companion_relationship], ['Telefone', viewing.companion_phone],
                ]} />
                <Info title="Autorização" rows={[
                  ['Motivo', viewing.authorization_reason === 'Outro' ? `Outro: ${viewing.other_reason}` : viewing.authorization_reason],
                  ['Troca de acompanhantes', viewing.will_exchange === 'sim' ? 'Sim' : 'Não'],
                  ['Assinado por', `${viewing.social_worker_name || '-'}${viewing.social_worker_cress ? ` — CRESS ${viewing.social_worker_cress}` : ''}`],
                  ['Assinado em', formatDateTime(viewing.signed_at || viewing.created_date)],
                ]} />
                {viewing.social_worker_signature_url && (
                  <div>
                    <div className="text-xs font-semibold text-slate-500 uppercase mb-1">Assinatura do Serviço Social</div>
                    <div className="rounded-lg border bg-white p-2 flex justify-center">
                      <img src={viewing.social_worker_signature_url} alt="Assinatura e carimbo" className="max-h-28 object-contain" />
                    </div>
                  </div>
                )}
                {viewing.signature_data && (
                  <div>
                    <div className="text-xs font-semibold text-slate-500 uppercase mb-1">Assinatura do acompanhante</div>
                    <div className="rounded-lg border bg-white p-2 flex justify-center">
                      <img src={viewing.signature_data} alt="Assinatura" className="max-h-28 object-contain" />
                    </div>
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <Button variant="outline" className="gap-1.5" onClick={() => { setEditing(viewing); setViewing(null); }}>
                    <Pencil className="h-4 w-4" /> Editar
                  </Button>
                  <Button className="bg-teal-600 hover:bg-teal-700 gap-1.5" onClick={() => printTerm(viewing)}>
                    <Printer className="h-4 w-4" /> Imprimir
                  </Button>
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>Editar Termo</DialogTitle></DialogHeader>
          {editing && (
            <TermForm
              key={editing.id}
              initial={editing}
              isLoading={updateTerm.isPending}
              submitLabel="Salvar alterações"
              onCancel={() => setEditing(null)}
              onSubmit={saveEdit}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Info({ title, rows }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <div className="text-xs font-semibold text-slate-500 uppercase mb-2">{title}</div>
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
        {rows.map(([k, v]) => (
          <div key={k}><dt className="inline text-slate-500">{k}: </dt><dd className="inline text-slate-900">{v || '-'}</dd></div>
        ))}
      </dl>
    </div>
  );
}
