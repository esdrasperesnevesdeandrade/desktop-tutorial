import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Search, Loader2 } from "lucide-react";
import SignaturePad from "./SignaturePad";
import { AUTHORIZATION_REASONS } from "./companionPrint";
import { useAppConfig } from "@/components/useAppConfig";
import { useAuth } from '@/lib/AuthContext';
import SignerCard from './SignerCard';
import { DOC_TYPES, detectDocType } from './docType';
import { isActivePatient } from '@/components/unitColors';

export const EMPTY_TERM = {
  patient_id: '', patient_name: '', patient_code: '', attendance_number: '', room: '', unit: '',
  patient_birth_date: '', companion_name: '', companion_document: '', companion_document_type: '', companion_relationship: '', companion_phone: '',
  authorization_reason: '', other_reason: '', will_exchange: 'nao', signature_data: '',
};

// Formulário do termo, usado para criar (TermoAcompanhante) e editar (TermosSalvos)
export default function TermForm({ initial = EMPTY_TERM, presetPatientId = null, onSubmit, onCancel, isLoading, submitLabel = 'Salvar termo' }) {
  const [form, setForm] = useState({ ...EMPTY_TERM, ...initial });
  const [patientSearch, setPatientSearch] = useState('');
  const [registerCompanion, setRegisterCompanion] = useState(!initial?.id);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const fromMv = useAppConfig().companionsSource === 'mv';
  const { canSign } = useAuth();

  const { data: patients = [] } = useQuery({
    queryKey: ['patients'],
    queryFn: () => base44.entities.Patient.list('-created_date', 1000),
  });


  const matches = useMemo(() => {
    const q = patientSearch.trim().toLowerCase();
    if (!q) return [];
    return patients
      .filter(isActivePatient)
      .filter(p => p.name?.toLowerCase().includes(q) || String(p.room || '').toLowerCase().includes(q) || String(p.code || '').includes(q))
      .slice(0, 8);
  }, [patients, patientSearch]);

  const pickPatient = (p) => {
    setForm(f => ({
      ...f,
      patient_id: p.id, patient_name: p.name, patient_code: p.code || '', attendance_number: p.attendance_number || '',
      room: p.room || '', unit: p.unit || '', patient_birth_date: p.birth_date || '',
      companion_name: f.companion_name || p.companion_name || '',
      companion_document: f.companion_document || p.companion_document || '',
      companion_document_type: f.companion_document_type || p.companion_document_type || detectDocType(f.companion_document || p.companion_document),
      companion_relationship: f.companion_relationship || p.companion_relationship || '',
      companion_phone: f.companion_phone || p.companion_phone || '',
    }));
    setPatientSearch('');
  };

  // Veio do cartão do paciente: já seleciona o paciente (uma vez, quando a lista carregar)
  const [presetDone, setPresetDone] = useState(false);
  useEffect(() => {
    if (presetDone || !presetPatientId || initial?.id || !patients.length) return;
    const p = patients.find(x => x.id === presetPatientId);
    if (p) pickPatient(p);
    setPresetDone(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patients, presetPatientId]);

  const valid = (initial?.id || canSign) && form.patient_id && form.companion_name && form.authorization_reason && form.signature_data
    && (form.authorization_reason !== 'Outro' || form.other_reason);

  const submit = (e) => {
    e.preventDefault();
    if (!valid) return;
    onSubmit(form, { registerCompanion: !fromMv && !initial?.id && registerCompanion });
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <section className="space-y-3">
        <h3 className="font-semibold text-slate-900">1. Paciente</h3>
        {!initial?.id && (
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input value={patientSearch} onChange={(e) => setPatientSearch(e.target.value)} placeholder="Buscar paciente por nome, leito ou código..." className="pl-9" />
            {matches.length > 0 && (
              <div className="absolute z-20 mt-1 w-full rounded-lg border bg-white shadow-lg overflow-hidden">
                {matches.map(p => (
                  <button type="button" key={p.id} onClick={() => pickPatient(p)}
                    className="w-full text-left px-3 py-2 hover:bg-teal-50 text-sm border-b last:border-0">
                    <span className="font-medium text-slate-900">{p.name}</span>
                    <span className="text-slate-500"> — Leito {p.room} • {p.unit}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {form.patient_id ? (
          <div className="rounded-lg bg-teal-50/60 border border-teal-100 px-4 py-3 text-sm grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="col-span-2 sm:col-span-4 font-semibold text-slate-900">{form.patient_name}</div>
            <div><span className="text-slate-500">Leito:</span> {form.room}</div>
            <div><span className="text-slate-500">Unidade:</span> {form.unit}</div>
            <div><span className="text-slate-500">Código:</span> {form.patient_code || '-'}</div>
            <div><span className="text-slate-500">Atend.:</span> {form.attendance_number || '-'}</div>
          </div>
        ) : (
          <p className="text-sm text-slate-500">Selecione o paciente na busca acima.</p>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold text-slate-900">2. Acompanhante</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <Label>Nome completo *</Label>
            <Input className="mt-1.5" required value={form.companion_name} onChange={(e) => set('companion_name', e.target.value)} />
          </div>
          <div>
            <Label>Documento</Label>
            <div className="mt-1.5 flex gap-2">
              <Select value={form.companion_document_type || ''} onValueChange={(v) => set('companion_document_type', v)}>
                <SelectTrigger className="w-40 shrink-0"><SelectValue placeholder="Tipo" /></SelectTrigger>
                <SelectContent>{DOC_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
              <Input value={form.companion_document} placeholder="Número"
                onChange={(e) => { const v = e.target.value; setForm(f => ({ ...f, companion_document: v, companion_document_type: f.companion_document_type || detectDocType(v) })); }} />
            </div>
          </div>
          <div>
            <Label>Parentesco</Label>
            <Input className="mt-1.5" value={form.companion_relationship} onChange={(e) => set('companion_relationship', e.target.value)} />
          </div>
          <div>
            <Label>Telefone</Label>
            <Input className="mt-1.5" value={form.companion_phone} onChange={(e) => set('companion_phone', e.target.value)} />
          </div>
        </div>
        {!initial?.id && !fromMv && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <Checkbox checked={registerCompanion} onCheckedChange={(v) => setRegisterCompanion(!!v)} />
            Registrar também como acompanhante atual do paciente
          </label>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold text-slate-900">3. Motivo da autorização *</h3>
        <RadioGroup value={form.authorization_reason} onValueChange={(v) => set('authorization_reason', v)} className="gap-2">
          {AUTHORIZATION_REASONS.map(r => (
            <label key={r} className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <RadioGroupItem value={r} /> {r}
            </label>
          ))}
        </RadioGroup>
        {form.authorization_reason === 'Outro' && (
          <Textarea value={form.other_reason} onChange={(e) => set('other_reason', e.target.value)} placeholder="Descreva o motivo" required />
        )}
        <div className="flex flex-wrap items-center gap-4 pt-1">
          <span className="text-sm text-slate-700">Haverá troca de acompanhantes?</span>
          <RadioGroup value={form.will_exchange} onValueChange={(v) => set('will_exchange', v)} className="flex gap-4">
            <label className="flex items-center gap-2 text-sm cursor-pointer"><RadioGroupItem value="sim" /> Sim</label>
            <label className="flex items-center gap-2 text-sm cursor-pointer"><RadioGroupItem value="nao" /> Não</label>
          </RadioGroup>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold text-slate-900">4. Assistente social responsável</h3>
        {initial?.id ? (
          <p className="text-sm text-slate-600">
            Assinado por <b>{initial.social_worker_name || '-'}</b>{initial.social_worker_cress ? ` — CRESS ${initial.social_worker_cress}` : ''}.
            A assinatura original não muda ao editar.
          </p>
        ) : <SignerCard />}
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold text-slate-900">5. Assinatura do acompanhante *</h3>
        <SignaturePad value={form.signature_data} onChange={(v) => set('signature_data', v)} />
      </section>

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-slate-100">
        {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Cancelar</Button>}
        <Button type="submit" disabled={!valid || isLoading} className="bg-teal-600 hover:bg-teal-700">
          {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitLabel}
        </Button>
      </div>
      {!valid && (
        <p className="text-xs text-slate-500 text-right">
          Para salvar: paciente, nome do acompanhante, motivo e assinatura do acompanhante (e você precisa ter assinatura cadastrada).
        </p>
      )}
    </form>
  );
}
