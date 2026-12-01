import { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Stethoscope, Plus, Search, Pencil, Trash2, Loader2, LogOut, RotateCcw, HeartPulse } from "lucide-react";
import { toast } from "sonner";
import UnitBadge from "@/components/UnitBadge";
import { unitColor } from "@/components/unitColors";
import PageHeader from "@/components/PageHeader";

const UNITS = ['SRAG1', 'SRAG2', 'NEURO', 'CIRURGICO', 'UTI'];

const EMPTY = {
  name: '', code: '', attendance_number: '', phone: '', room: '', unit: '',
  status: 'internado', is_palliative: false, birth_date: '', health_insurance: '', doctor: '',
};

export default function Patients() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('internado');
  const [editing, setEditing] = useState(null); // null = fechado, {} = novo, {id..} = edição
  const [form, setForm] = useState(EMPTY);

  const { data: patients = [], isLoading } = useQuery({
    queryKey: ['patients'],
    queryFn: () => base44.entities.Patient.list('-created_date', 1000),
  });

  const save = useMutation({
    mutationFn: (data) => editing?.id
      ? base44.entities.Patient.update(editing.id, data)
      : base44.entities.Patient.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['patients'] });
      toast.success(editing?.id ? 'Paciente atualizado' : 'Paciente cadastrado');
      setEditing(null);
    },
    onError: (e) => toast.error(`Erro ao salvar: ${e.message}`),
  });

  const update = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Patient.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['patients'] }),
  });

  const remove = useMutation({
    mutationFn: (id) => base44.entities.Patient.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['patients'] });
      toast.success('Paciente excluído');
    },
  });

  const openNew = () => { setForm(EMPTY); setEditing({}); };
  const openEdit = (p) => { setForm({ ...EMPTY, ...p }); setEditing(p); };

  const handleSubmit = (e) => {
    e.preventDefault();
    const { id, created_date, updated_date, created_by, ...data } = form;
    save.mutate(data);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patients
      .filter(p => statusFilter === 'todos' || (p.status || 'internado') === statusFilter)
      .filter(p => !q ||
        p.name?.toLowerCase().includes(q) ||
        String(p.room || '').toLowerCase().includes(q) ||
        String(p.code || '').toLowerCase().includes(q) ||
        String(p.unit || '').toLowerCase().includes(q))
      .sort((a, b) => String(a.room).localeCompare(String(b.room), 'pt-BR', { numeric: true }));
  }, [patients, search, statusFilter]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/30">
      <PageHeader icon={Stethoscope} title="Gerenciar Pacientes" subtitle={`${filtered.length} pacientes`}>
        <Button onClick={openNew} className="bg-teal-600 hover:bg-teal-700 gap-1.5">
          <Plus className="h-4 w-4" /> Novo Paciente
        </Button>
      </PageHeader>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-4">
        <Card className="p-4 border-0 shadow-md flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nome, leito, código ou unidade..." className="pl-9" />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="sm:w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="internado">Internados</SelectItem>
              <SelectItem value="alta">Com alta</SelectItem>
              <SelectItem value="unidade_inativa">Unidades desativadas</SelectItem>
              <SelectItem value="todos">Todos</SelectItem>
            </SelectContent>
          </Select>
        </Card>

        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-teal-600" /></div>
        ) : (
          <Card className="border-0 shadow-md overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="text-left font-medium px-4 py-3">Leito</th>
                    <th className="text-left font-medium px-4 py-3">Paciente</th>
                    <th className="text-left font-medium px-4 py-3">Unidade</th>
                    <th className="text-left font-medium px-4 py-3">Código</th>
                    <th className="text-left font-medium px-4 py-3">Acompanhante</th>
                    <th className="text-left font-medium px-4 py-3">Status</th>
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 && (
                    <tr><td colSpan={7} className="text-center text-slate-500 py-12">Nenhum paciente encontrado</td></tr>
                  )}
                  {filtered.map(p => (
                    <tr key={p.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                      <td className={`px-4 py-3 font-semibold text-slate-900 border-l-4 ${unitColor(p.unit).borderL}`}>{p.room}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 flex items-center gap-1.5">
                          {p.name}
                          {p.is_palliative && (
                            <Badge className="bg-purple-100 text-purple-700 border-0 gap-1"><HeartPulse className="h-3 w-3" />Paliativo</Badge>
                          )}
                        </div>
                        {p.health_insurance && <div className="text-xs text-slate-500">{p.health_insurance}</div>}
                      </td>
                      <td className="px-4 py-3"><UnitBadge unit={p.unit} /></td>
                      <td className="px-4 py-3 text-slate-600">{p.code || '-'}</td>
                      <td className="px-4 py-3 text-slate-600">{p.has_companion ? p.companion_name : '-'}</td>
                      <td className="px-4 py-3">
                        <Badge className={p.status === 'alta' ? 'bg-slate-100 text-slate-600 border-0' : 'bg-teal-100 text-teal-700 border-0'}>
                          {p.status === 'alta' ? 'Alta' : p.status === 'unidade_inativa' ? 'Unidade desativada' : 'Internado'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" title="Editar" onClick={() => openEdit(p)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          {p.status === 'alta' ? (
                            <Button variant="ghost" size="icon" title="Reinternar"
                              onClick={() => update.mutate({ id: p.id, data: { status: 'internado' } })}>
                              <RotateCcw className="h-4 w-4 text-teal-600" />
                            </Button>
                          ) : (
                            <Button variant="ghost" size="icon" title="Dar alta"
                              onClick={() => { if (confirm(`Dar alta para ${p.name}?`)) update.mutate({ id: p.id, data: { status: 'alta' } }); }}>
                              <LogOut className="h-4 w-4 text-amber-600" />
                            </Button>
                          )}
                          <Button variant="ghost" size="icon" title="Excluir"
                            onClick={() => { if (confirm(`Excluir ${p.name}? Esta ação não pode ser desfeita.`)) remove.mutate(p.id); }}>
                            <Trash2 className="h-4 w-4 text-red-500" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </main>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing?.id ? 'Editar Paciente' : 'Novo Paciente'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <Label>Nome completo *</Label>
                <Input className="mt-1.5" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div>
                <Label>Leito / Quarto *</Label>
                <Input className="mt-1.5" required value={form.room} onChange={(e) => setForm({ ...form, room: e.target.value })} />
              </div>
              <div>
                <Label>Unidade *</Label>
                <Input className="mt-1.5" required list="units" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="Ex: UTI" />
                <datalist id="units">{UNITS.map(u => <option key={u} value={u} />)}</datalist>
              </div>
              <div>
                <Label>Código do paciente</Label>
                <Input className="mt-1.5" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
              </div>
              <div>
                <Label>Nº de atendimento</Label>
                <Input className="mt-1.5" value={form.attendance_number} onChange={(e) => setForm({ ...form, attendance_number: e.target.value })} />
              </div>
              <div>
                <Label>Data de nascimento</Label>
                <Input type="date" className="mt-1.5" value={form.birth_date || ''} onChange={(e) => setForm({ ...form, birth_date: e.target.value })} />
              </div>
              <div>
                <Label>Telefone</Label>
                <Input className="mt-1.5" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div>
                <Label>Convênio</Label>
                <Input className="mt-1.5" value={form.health_insurance} onChange={(e) => setForm({ ...form, health_insurance: e.target.value })} placeholder="Ex: SUS" />
              </div>
              <div>
                <Label>Médico responsável</Label>
                <Input className="mt-1.5" value={form.doctor} onChange={(e) => setForm({ ...form, doctor: e.target.value })} />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <Checkbox checked={!!form.is_palliative} onCheckedChange={(v) => setForm({ ...form, is_palliative: !!v })} />
              Cuidados paliativos (sem limite de visitas)
            </label>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700" disabled={save.isPending}>
                {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
