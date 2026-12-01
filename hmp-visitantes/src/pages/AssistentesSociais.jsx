import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { HeartHandshake, Plus, Pencil, Trash2, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import SignaturePad from "@/components/companions/SignaturePad";

const EMPTY = { name: '', cress: '', signature_url: '', is_active: true };

export default function AssistentesSociais() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [uploading, setUploading] = useState(false);
  const [padKey, setPadKey] = useState(0);

  const { data: workers = [], isLoading } = useQuery({
    queryKey: ['social-workers'],
    queryFn: () => base44.entities.SocialWorker.list('name'),
  });

  const saveMut = useMutation({
    mutationFn: (data) => editing?.id
      ? base44.entities.SocialWorker.update(editing.id, data)
      : base44.entities.SocialWorker.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['social-workers'] });
      toast.success(editing?.id ? 'Assistente atualizada' : 'Assistente cadastrada');
      setEditing(null);
    },
    onError: (e) => toast.error(`Erro: ${e.message}`),
  });

  const removeMut = useMutation({
    mutationFn: (id) => base44.entities.SocialWorker.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['social-workers'] }); toast.success('Assistente excluída'); },
  });

  const open = (w) => {
    setForm(w ? { ...EMPTY, ...w } : EMPTY);
    setEditing(w || {});
    setPadKey(k => k + 1);
  };

  const upload = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setForm(f => ({ ...f, signature_url: file_url }));
      setPadKey(k => k + 1);
    } catch (e) {
      toast.error('Não foi possível enviar a imagem');
    } finally {
      setUploading(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    const { id, created_date, updated_date, created_by, ...data } = form;
    saveMut.mutate(data);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/30">
      <PageHeader icon={HeartHandshake} title="Assistentes Sociais" subtitle="Responsáveis pelos termos e declarações">
        <Button onClick={() => open(null)} className="bg-teal-600 hover:bg-teal-700 gap-1.5">
          <Plus className="h-4 w-4" /> Nova Assistente
        </Button>
      </PageHeader>

      <main className="max-w-5xl mx-auto px-4 py-6">
        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-teal-600" /></div>
        ) : workers.length === 0 ? (
          <Card className="p-12 text-center border-0 shadow-md">
            <HeartHandshake className="h-12 w-12 mx-auto text-slate-300 mb-3" />
            <p className="text-slate-600">Nenhuma assistente social cadastrada.</p>
            <p className="text-sm text-slate-500">Cadastre ao menos uma para poder emitir termos.</p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {workers.map(w => (
              <Card key={w.id} className="p-5 border-0 shadow-md">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-slate-900">{w.name}</h3>
                    <p className="text-sm text-slate-500">{w.cress ? `CRESS ${w.cress}` : 'CRESS não informado'}</p>
                  </div>
                  <Badge className={w.is_active !== false ? 'bg-teal-100 text-teal-700 border-0' : 'bg-slate-100 text-slate-500 border-0'}>
                    {w.is_active !== false ? 'Ativa' : 'Inativa'}
                  </Badge>
                </div>
                <div className="mt-3 h-20 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center overflow-hidden">
                  {w.signature_url
                    ? <img src={w.signature_url} alt="Assinatura" className="max-h-16 object-contain" />
                    : <span className="text-xs text-slate-400">Sem assinatura</span>}
                </div>
                <div className="flex justify-end gap-2 mt-3">
                  <Button size="sm" variant="outline" className="gap-1.5" onClick={() => open(w)}>
                    <Pencil className="h-4 w-4" /> Editar
                  </Button>
                  <Button size="sm" variant="outline" className="gap-1.5 text-red-600 hover:bg-red-50"
                    onClick={() => { if (confirm(`Excluir ${w.name}?`)) removeMut.mutate(w.id); }}>
                    <Trash2 className="h-4 w-4" /> Excluir
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </main>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.id ? 'Editar Assistente Social' : 'Nova Assistente Social'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <Label>Nome completo *</Label>
              <Input className="mt-1.5" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <Label>CRESS</Label>
              <Input className="mt-1.5" value={form.cress} onChange={(e) => setForm({ ...form, cress: e.target.value })} />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <Label>Assinatura</Label>
                <label className="text-xs text-teal-700 hover:underline cursor-pointer flex items-center gap-1">
                  {uploading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                  Enviar imagem
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => upload(e.target.files?.[0])} />
                </label>
              </div>
              <SignaturePad key={padKey} value={form.signature_url} height={140}
                onChange={(data) => setForm(f => ({ ...f, signature_url: data }))} />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <Checkbox checked={form.is_active !== false} onCheckedChange={(v) => setForm({ ...form, is_active: !!v })} />
              Ativa (aparece na lista ao emitir termos)
            </label>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700" disabled={saveMut.isPending}>
                {saveMut.isPending && <Loader2 className="h-4 w-4 animate-spin" />} Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
