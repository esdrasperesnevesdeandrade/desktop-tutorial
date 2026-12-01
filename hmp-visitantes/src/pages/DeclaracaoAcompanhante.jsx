import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { FileText, Plus, Search, Printer, Pencil, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import { printDeclaration, formatDate, formatDateTime } from "@/components/companions/companionPrint";

const today = () => new Date().toISOString().slice(0, 10);

const EMPTY = {
  patient_id: '', patient_name: '', room: '', unit: '',
  companion_name: '', companion_document: '', relationship: '',
  start_date: today(), end_date: '', hours: '', purpose: '', social_worker: '',
};

const findWorker = (workers, ref) => workers.find(w => w.id === ref || w.name === ref);

export default function DeclaracaoAcompanhante() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [patientSearch, setPatientSearch] = useState('');
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const { data: declarations = [], isLoading } = useQuery({
    queryKey: ['companion-declarations'],
    queryFn: () => base44.entities.CompanionDeclaration.list('-created_date', 2000),
  });
  const { data: patients = [] } = useQuery({
    queryKey: ['patients'],
    queryFn: () => base44.entities.Patient.list('-created_date', 1000),
  });
  const { data: workers = [] } = useQuery({
    queryKey: ['social-workers'],
    queryFn: () => base44.entities.SocialWorker.list('name'),
  });

  const saveMut = useMutation({
    mutationFn: (data) => editing?.id
      ? base44.entities.CompanionDeclaration.update(editing.id, data)
      : base44.entities.CompanionDeclaration.create(data),
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['companion-declarations'] });
      toast.success(editing?.id ? 'Declaração atualizada' : 'Declaração gerada');
      const doc = { ...form, ...saved };
      setEditing(null);
      printDeclaration(doc, findWorker(workers, doc.social_worker));
    },
    onError: (e) => toast.error(`Erro: ${e.message}`),
  });

  const deleteMut = useMutation({
    mutationFn: (id) => base44.entities.CompanionDeclaration.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['companion-declarations'] }); toast.success('Declaração excluída'); },
  });

  const open = (d) => {
    setForm(d ? { ...EMPTY, ...d } : { ...EMPTY, social_worker: workers.find(w => w.is_active !== false)?.id || '' });
    setPatientSearch('');
    setEditing(d || {});
  };

  const matches = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    if (!q) return [];
    return patients
      .filter(p => p.name?.toLowerCase().includes(q) || p.companion_name?.toLowerCase().includes(q) || String(p.room || '').toLowerCase().includes(q))
      .slice(0, 8);
  }, [patients, patientSearch]);

  const pick = (p) => {
    setForm(f => ({
      ...f,
      patient_id: p.id, patient_name: p.name, room: p.room || '', unit: p.unit || '',
      companion_name: p.companion_name || f.companion_name,
      companion_document: p.companion_document || f.companion_document,
      relationship: p.companion_relationship || f.relationship,
    }));
    setPatientSearch('');
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return declarations.filter(d => !q ||
      d.patient_name?.toLowerCase().includes(q) ||
      d.companion_name?.toLowerCase().includes(q) ||
      d.companion_document?.toLowerCase().includes(q));
  }, [declarations, search]);

  const submit = (e) => {
    e.preventDefault();
    const { id, created_date, updated_date, created_by, ...data } = form;
    saveMut.mutate(data);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/30">
      <PageHeader icon={FileText} title="Declaração de Acompanhamento" subtitle={`${filtered.length} declarações`}>
        <Button onClick={() => open(null)} className="bg-teal-600 hover:bg-teal-700 gap-1.5">
          <Plus className="h-4 w-4" /> Nova declaração
        </Button>
      </PageHeader>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-4">
        <Card className="p-4 border-0 shadow-md">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar paciente, acompanhante ou documento..." className="pl-9" />
          </div>
        </Card>

        <Card className="border-0 shadow-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="text-left font-medium px-4 py-3">Gerada em</th>
                  <th className="text-left font-medium px-4 py-3">Acompanhante</th>
                  <th className="text-left font-medium px-4 py-3">Paciente</th>
                  <th className="text-left font-medium px-4 py-3">Período</th>
                  <th className="text-left font-medium px-4 py-3">Assistente social</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {isLoading && <tr><td colSpan={6} className="py-12 text-center"><Loader2 className="h-6 w-6 animate-spin text-teal-600 inline" /></td></tr>}
                {!isLoading && filtered.length === 0 && (
                  <tr><td colSpan={6} className="text-center text-slate-500 py-12">Nenhuma declaração gerada</td></tr>
                )}
                {filtered.map(d => {
                  const w = findWorker(workers, d.social_worker);
                  return (
                    <tr key={d.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{formatDateTime(d.created_date)}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{d.companion_name}</div>
                        <div className="text-xs text-slate-500">{[d.companion_document, d.relationship].filter(Boolean).join(' • ')}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{d.patient_name}<div className="text-xs text-slate-500">Leito {d.room} • {d.unit}</div></td>
                      <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{formatDate(d.start_date)} — {d.end_date ? formatDate(d.end_date) : 'atual'}</td>
                      <td className="px-4 py-3 text-slate-600">{w?.name || '-'}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" title="Imprimir / gerar PDF" onClick={() => printDeclaration(d, w)}><Printer className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" title="Editar" onClick={() => open(d)}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" title="Excluir"
                            onClick={() => { if (confirm(`Excluir a declaração de ${d.companion_name}?`)) deleteMut.mutate(d.id); }}>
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

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{editing?.id ? 'Editar Declaração' : 'Nova Declaração'}</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="relative">
              <Label>Buscar paciente ou acompanhante</Label>
              <Input className="mt-1.5" value={patientSearch} onChange={(e) => setPatientSearch(e.target.value)} placeholder="Digite para preencher automaticamente..." />
              {matches.length > 0 && (
                <div className="absolute z-20 mt-1 w-full rounded-lg border bg-white shadow-lg overflow-hidden">
                  {matches.map(p => (
                    <button type="button" key={p.id} onClick={() => pick(p)} className="w-full text-left px-3 py-2 hover:bg-teal-50 text-sm border-b last:border-0">
                      <span className="font-medium">{p.name}</span>
                      <span className="text-slate-500"> — Leito {p.room}{p.companion_name ? ` • Acomp.: ${p.companion_name}` : ''}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <Label>Paciente *</Label>
                <Input className="mt-1.5" required value={form.patient_name} onChange={(e) => set('patient_name', e.target.value)} />
              </div>
              <div><Label>Leito</Label><Input className="mt-1.5" value={form.room} onChange={(e) => set('room', e.target.value)} /></div>
              <div><Label>Unidade</Label><Input className="mt-1.5" value={form.unit} onChange={(e) => set('unit', e.target.value)} /></div>
              <div className="sm:col-span-2">
                <Label>Acompanhante *</Label>
                <Input className="mt-1.5" required value={form.companion_name} onChange={(e) => set('companion_name', e.target.value)} />
              </div>
              <div><Label>Documento</Label><Input className="mt-1.5" value={form.companion_document} onChange={(e) => set('companion_document', e.target.value)} /></div>
              <div><Label>Parentesco</Label><Input className="mt-1.5" value={form.relationship} onChange={(e) => set('relationship', e.target.value)} /></div>
              <div><Label>Início *</Label><Input type="date" className="mt-1.5" required value={form.start_date} onChange={(e) => set('start_date', e.target.value)} /></div>
              <div><Label>Fim (vazio = até hoje)</Label><Input type="date" className="mt-1.5" value={form.end_date || ''} onChange={(e) => set('end_date', e.target.value)} /></div>
              <div><Label>Horário (opcional)</Label><Input className="mt-1.5" value={form.hours} onChange={(e) => set('hours', e.target.value)} placeholder="Ex: 07h às 19h" /></div>
              <div><Label>Finalidade (opcional)</Label><Input className="mt-1.5" value={form.purpose} onChange={(e) => set('purpose', e.target.value)} placeholder="Ex: apresentar ao empregador" /></div>
              <div className="sm:col-span-2">
                <Label>Assistente social que assina *</Label>
                <Select value={form.social_worker} onValueChange={(v) => set('social_worker', v)}>
                  <SelectTrigger className="mt-1.5"><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent>
                    {workers.filter(w => w.is_active !== false || w.id === form.social_worker).map(w => (
                      <SelectItem key={w.id} value={w.id}>{w.name}{w.cress ? ` — CRESS ${w.cress}` : ''}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700 gap-1.5" disabled={saveMut.isPending || !form.social_worker}>
                {saveMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
                {editing?.id ? 'Salvar e imprimir' : 'Gerar e imprimir'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
