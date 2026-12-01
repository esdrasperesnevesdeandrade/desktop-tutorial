import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Loader2, CheckCircle2 } from "lucide-react";

const EMPTY = { companion_name: '', companion_document: '', companion_relationship: '', companion_phone: '' };

// Formulário de acompanhante. mode: 'entrada' | 'troca' | 'editar'
export default function CompanionDialog({ open, mode, patient, onClose, onSubmit, isLoading }) {
  const [form, setForm] = useState(EMPTY);
  const [found, setFound] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFound(false);
    if (mode === 'editar' && patient) {
      setForm({
        companion_name: patient.companion_name || '',
        companion_document: patient.companion_document || '',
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
    setForm({ ...form, companion_document: value });
    clearTimeout(window.companionLookupTimeout);
    window.companionLookupTimeout = setTimeout(() => lookup(value), 500);
  };

  const titles = { entrada: 'Registrar Acompanhante', troca: 'Trocar Acompanhante', editar: 'Editar Acompanhante' };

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
          <div>
            <Label>CPF ou RG *</Label>
            <Input className="mt-1.5" required value={form.companion_document} onChange={(e) => onDoc(e.target.value)} placeholder="000.000.000-00" />
            {found && (
              <p className="text-xs text-green-600 mt-1 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" /> Cadastro anterior encontrado — dados preenchidos
              </p>
            )}
          </div>
          <div>
            <Label>Nome completo *</Label>
            <Input className="mt-1.5" required value={form.companion_name} onChange={(e) => setForm({ ...form, companion_name: e.target.value })} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label>Parentesco</Label>
              <Input className="mt-1.5" value={form.companion_relationship} onChange={(e) => setForm({ ...form, companion_relationship: e.target.value })} placeholder="Ex: Filha" />
            </div>
            <div>
              <Label>Telefone</Label>
              <Input className="mt-1.5" value={form.companion_phone} onChange={(e) => setForm({ ...form, companion_phone: e.target.value })} placeholder="(00) 00000-0000" />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
            <Button type="submit" className="bg-teal-600 hover:bg-teal-700" disabled={isLoading}>
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'editar' ? 'Salvar' : mode === 'troca' ? 'Confirmar troca' : 'Registrar entrada'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
