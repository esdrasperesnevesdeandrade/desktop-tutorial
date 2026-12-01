import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { useAuth } from '@/lib/AuthContext';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DOC_TYPES, detectDocType } from './docType';
import { Loader2, CheckCircle2 } from "lucide-react";

const EMPTY = { companion_name: '', companion_document: '', companion_document_type: '', companion_relationship: '', companion_phone: '' };

// Formulário de acompanhante. mode: 'entrada' | 'troca' | 'editar'
export default function CompanionDialog({ open, mode, patient, onClose, onSubmit, isLoading }) {
  const [form, setForm] = useState(EMPTY);
  const [found, setFound] = useState(false);
  const isEdit = mode === 'editar';
  const mv = isEdit ? patient?.companion_mv_data : null;

  const { user } = useAuth();

  useEffect(() => {
    if (!open) return;
    setFound(false);
    if (mode === 'editar' && patient) {
      setForm({
        companion_name: patient.companion_name || '',
        companion_document: patient.companion_document || '',
        companion_document_type: patient.companion_document_type || detectDocType(patient.companion_document),
        companion_relationship: patient.companion_relationship || '',
        companion_phone: patient.companion_phone || '',
      });
    } else {
      setForm(EMPTY);
    }
  }, [open, mode, patient]);

  // Preenche automaticamente se o documento já existe em visitantes, pacientes ou histórico
  const lookup = async (doc) => {
    if (mode === 'editar' || doc.length < 5) return;
    const [visitors, patients] = await Promise.all([
      base44.entities.Visitor.filter({ document: doc }),
      base44.entities.Patient.filter({ companion_document: doc }),
    ]);
    const v = visitors[0];
    const p = patients[0];
    if (p) {
      setForm(f => ({ ...f, companion_name: p.companion_name || f.companion_name, companion_relationship: p.companion_relationship || f.companion_relationship, companion_phone: p.companion_phone || f.companion_phone }));
      setFound(true);
    } else if (v) {
      setForm(f => ({ ...f, companion_name: v.name || f.companion_name, companion_relationship: v.relationship || f.companion_relationship, companion_phone: v.phone || f.companion_phone }));
      setFound(true);
    }
  };

  const onDoc = (value) => {
    setForm({ ...form, companion_document: value, companion_document_type: form.companion_document_type || detectDocType(value) });
    clearTimeout(window.companionLookupTimeout);
    window.companionLookupTimeout = setTimeout(() => lookup(value), 500);
  };

  const titles = { entrada: 'Registrar Acompanhante', troca: 'Trocar Acompanhante', editar: 'Corrigir dados do Acompanhante' };
  const mvHint = (field) => mv && mv[field] !== form[field]
    ? <p className="text-[11px] text-slate-400 mt-1">No MV: {mv[field] || '(vazio)'}</p>
    : null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titles[mode]}</DialogTitle>
          <DialogDescription>
            {patient?.name} — Leito {patient?.room} • {patient?.unit}
            {mode === 'troca' && patient?.companion_name && <><br />Acompanhante atual: <b>{patient.companion_name}</b></>}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); onSubmit(form); }} className="space-y-4">
          {mv && (
            <p className="text-xs rounded-md bg-blue-50 text-blue-800 px-3 py-2">
              Dados vindos da Portaria do MV. A correção fica salva neste sistema e é mantida nas próximas sincronizações
              enquanto o acompanhante for o mesmo. O MV não é alterado.
            </p>
          )}
          <div>
            <Label>Documento *</Label>
            <div className="mt-1.5 flex gap-2">
              <Select value={form.companion_document_type || ''} onValueChange={(v) => setForm({ ...form, companion_document_type: v })}>
                <SelectTrigger className="w-40 shrink-0"><SelectValue placeholder="Tipo" /></SelectTrigger>
                <SelectContent>{DOC_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
              <Input required={!isEdit} value={form.companion_document} onChange={(e) => onDoc(e.target.value)} placeholder="Número" />
            </div>
            {mvHint('companion_document_type')}
            {mvHint('companion_document')}
            {found && (
              <p className="text-xs text-green-600 mt-1 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" /> Cadastro anterior encontrado — dados preenchidos
              </p>
            )}
          </div>
          <div>
            <Label>Nome completo *</Label>
            <Input className="mt-1.5" required value={form.companion_name} onChange={(e) => setForm({ ...form, companion_name: e.target.value })} />
            {mvHint('companion_name')}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Parentesco</Label>
              <Input className="mt-1.5" value={form.companion_relationship} onChange={(e) => setForm({ ...form, companion_relationship: e.target.value })} placeholder="Ex: Filha" />
              {mvHint('companion_relationship')}
            </div>
            <div>
              <Label>Telefone</Label>
              <Input className="mt-1.5" value={form.companion_phone} onChange={(e) => setForm({ ...form, companion_phone: e.target.value })} placeholder="(00) 00000-0000" />
              {mvHint('companion_phone')}
            </div>
          </div>
          {isEdit && (
            <p className="text-xs text-slate-500">A correção ficará registrada em nome de <b>{user?.name}</b>.</p>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" className="bg-teal-600 hover:bg-teal-700" disabled={isLoading}>
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'editar' ? 'Salvar correção' : mode === 'troca' ? 'Confirmar troca' : 'Registrar entrada'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
