import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Syringe, Search, Loader2, CheckCircle2, Printer, Download, Plus, Trash2, Database } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import SignaturePad from "@/components/companions/SignaturePad";
import { isActivePatient } from '@/components/unitColors';
import { formatDateTime } from "@/components/companions/companionPrint";
import { downloadHtmlPdf } from "@/components/companions/termPdf";
import { useAuth } from '@/lib/AuthContext';
import {
  ANESTHESIA_TYPES, ASA_OPTIONS, ANESTHESIA_STYLES, buildAnesthesiaBody, anesthesiaFileName, printAnesthesiaTerm,
} from "@/components/anesthesia/anesthesiaPrint";

const EMPTY = {
  patient_id: '', patient_name: '', social_name: '', patient_code: '', attendance_number: '', room: '', unit: '',
  patient_birth_date: '', surgery_datetime: '', surgeon_name: '', surgeon_crm: '', anesthetist_name: '', anesthetist_crm: '', anesthesia_description: '',
  asa: '', anesthesia_types: [], anesthesia_other: '', transfusion: '', mv_surgery_code: '', surgery_description: '',
  signer_type: 'paciente', signer_name: '', signer_relationship: '', signature_data: '',
};

export default function TermoAnestesico() {
  const presetPatientId = new URLSearchParams(window.location.search).get('patientId');
  const [tab, setTab] = useState('novo');
  const [saved, setSaved] = useState(null);
  const [formKey, setFormKey] = useState(0);
  const queryClient = useQueryClient();

  const create = useMutation({
    mutationFn: (form) => base44.entities.AnesthesiaTerm.create(form),
    onSuccess: (t) => {
      queryClient.invalidateQueries({ queryKey: ['anesthesia-terms'] });
      toast.success('Termo de consentimento salvo');
      setSaved(t);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    onError: (e) => toast.error(`Erro ao salvar: ${e.message}`),
  });

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/30">
      <PageHeader icon={Syringe} title="Consentimento Anestésico" subtitle="Termo assinado pelo paciente ou responsável" />
      <main className="max-w-5xl mx-auto px-4 py-6 space-y-4">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="novo">Novo termo</TabsTrigger>
            <TabsTrigger value="salvos">Termos salvos</TabsTrigger>
          </TabsList>
        </Tabs>

        {tab === 'salvos' ? <SavedList /> : saved ? (
          <Card className="p-8 border-0 shadow-md text-center space-y-4 max-w-3xl mx-auto">
            <CheckCircle2 className="h-14 w-14 text-teal-600 mx-auto" />
            <div>
              <h2 className="text-xl font-bold text-slate-900">Termo assinado e salvo</h2>
              <p className="text-slate-500 mt-1">{saved.patient_name} — Leito {saved.room}</p>
            </div>
            <DocActions term={saved} />
            <Button variant="outline" className="gap-1.5" onClick={() => { setSaved(null); setFormKey(k => k + 1); }}>
              <Plus className="h-4 w-4" /> Novo termo
            </Button>
          </Card>
        ) : (
          <Card className="p-6 border-0 shadow-md max-w-3xl mx-auto">
            <AnesthesiaForm key={formKey} presetPatientId={presetPatientId} isLoading={create.isPending} onSubmit={(f) => create.mutate(f)} />
          </Card>
        )}
      </main>
    </div>
  );
}

function DocActions({ term, compact = false }) {
  const [busy, setBusy] = useState(false);
  const pdf = async () => {
    setBusy(true);
    try { await downloadHtmlPdf(buildAnesthesiaBody(term), anesthesiaFileName(term), ANESTHESIA_STYLES); }
    catch (e) { toast.error('Não foi possível gerar o PDF: ' + e.message); }
    finally { setBusy(false); }
  };
  if (compact) {
    return (
      <>
        <Button variant="ghost" size="icon" title="Baixar PDF" onClick={pdf} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        </Button>
        <Button variant="ghost" size="icon" title="Imprimir" onClick={() => printAnesthesiaTerm(term)}><Printer className="h-4 w-4" /></Button>
      </>
    );
  }
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <Button className="bg-teal-600 hover:bg-teal-700 gap-1.5" onClick={() => printAnesthesiaTerm(term)}>
        <Printer className="h-4 w-4" /> Imprimir
      </Button>
      <Button variant="outline" className="gap-1.5" onClick={pdf} disabled={busy}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Baixar PDF
      </Button>
    </div>
  );
}

function AnesthesiaForm({ presetPatientId, onSubmit, isLoading }) {
  const [form, setForm] = useState(EMPTY);
  const [search, setSearch] = useState('');
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const { data: patients = [] } = useQuery({
    queryKey: ['patients'],
    queryFn: () => base44.entities.Patient.list('-created_date', 1000),
  });

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return patients.filter(isActivePatient)
      .filter(p => p.name?.toLowerCase().includes(q) || String(p.room || '').toLowerCase().includes(q) || String(p.code || '').includes(q))
      .slice(0, 8);
  }, [patients, search]);

  // Cirurgias do paciente no MV (aviso de cirurgia), buscadas ao escolher o paciente
  const [mv, setMv] = useState(null); // { loading, reason, surgeries }

  const applySurgery = (s) => setForm(f => ({
    ...f,
    mv_surgery_code: s?.cd_aviso || '', surgery_description: s?.surgery_description || '',
    surgery_datetime: s?.surgery_datetime || '',
    surgeon_name: s?.surgeon_name || f.surgeon_name, surgeon_crm: s?.surgeon_crm || '',
    anesthetist_name: s?.anesthetist_name || '', anesthetist_crm: s?.anesthetist_crm || '',
    anesthesia_types: s?.anesthesia_types?.length ? s.anesthesia_types : f.anesthesia_types,
    anesthesia_other: s?.anesthesia_other || f.anesthesia_other,
    anesthesia_description: s?.anesthesia_description || '',
  }));

  const loadSurgeries = async (p) => {
    const atend = p.attendance_number || p.code;
    if (!atend) { setMv(null); return; }
    setMv({ loading: true, surgeries: [] });
    try {
      const r = await base44.mv.surgeries(atend);
      setMv({ loading: false, reason: r.available ? '' : r.reason, surgeries: r.surgeries || [], missing: r.missing_columns || [] });
      const list = r.surgeries || [];
      if (list.length) {
        // A próxima cirurgia (a partir de hoje); se não houver, a mais recente
        const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Recife' });
        const futuras = list.filter(x => x.surgery_datetime && x.surgery_datetime.slice(0, 10) >= hoje)
          .sort((a, b) => a.surgery_datetime.localeCompare(b.surgery_datetime));
        applySurgery(futuras[0] || list[0]);
      }
    } catch (e) {
      setMv({ loading: false, reason: e.message, surgeries: [] });
    }
  };

  const pick = (p) => {
    setForm(f => ({
      ...f,
      patient_id: p.id, patient_name: p.name, patient_code: p.code || '', attendance_number: p.attendance_number || p.code || '',
      room: p.room || '', unit: p.unit || '', patient_birth_date: p.birth_date || '',
      surgeon_name: p.doctor || '', surgeon_crm: '', anesthetist_name: '', anesthetist_crm: '', anesthesia_types: [], anesthesia_other: '', anesthesia_description: '', surgery_datetime: '',
      mv_surgery_code: '', surgery_description: '',
    }));
    setSearch('');
    loadSurgeries(p);
  };

  const [presetDone, setPresetDone] = useState(false);
  useEffect(() => {
    if (presetDone || !presetPatientId || !patients.length) return;
    const p = patients.find(x => x.id === presetPatientId);
    if (p) pick(p);
    setPresetDone(true);
  }, [patients, presetPatientId]);

  const toggleType = (t) => set('anesthesia_types', form.anesthesia_types.includes(t)
    ? form.anesthesia_types.filter(x => x !== t) : [...form.anesthesia_types, t]);

  const valid = form.patient_id && form.signature_data && (form.signer_type === 'paciente' || form.signer_name.trim());

  const submit = (e) => {
    e.preventDefault();
    if (valid) onSubmit(form);
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="text-center pb-4 border-b border-slate-100">
        <h2 className="text-lg font-bold text-slate-900">Termo de Consentimento Anestésico</h2>
        <p className="text-sm text-slate-500">Os dados do paciente vêm do sistema. O texto do termo é fixo.</p>
      </div>

      <section className="space-y-3">
        <h3 className="font-semibold text-slate-900">1. Paciente</h3>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar paciente por nome, leito ou atendimento..." className="pl-9" />
          {matches.length > 0 && (
            <div className="absolute z-20 mt-1 w-full rounded-lg border bg-white shadow-lg overflow-hidden">
              {matches.map(p => (
                <button type="button" key={p.id} onClick={() => pick(p)} className="w-full text-left px-3 py-2 hover:bg-teal-50 text-sm border-b last:border-0">
                  <span className="font-medium text-slate-900">{p.name}</span>
                  <span className="text-slate-500"> — Leito {p.room} • {p.unit}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        {form.patient_id ? (
          <div className="rounded-lg bg-teal-50/60 border border-teal-100 px-4 py-3 text-sm grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="col-span-2 sm:col-span-4 font-semibold text-slate-900">{form.patient_name}</div>
            <div><span className="text-slate-500">Leito:</span> {form.room}</div>
            <div><span className="text-slate-500">Unidade:</span> {form.unit}</div>
            <div><span className="text-slate-500">Atend.:</span> {form.attendance_number || '-'}</div>
            <div><span className="text-slate-500">Nasc.:</span> {form.patient_birth_date ? form.patient_birth_date.split('-').reverse().join('/') : '-'}</div>
          </div>
        ) : <p className="text-sm text-slate-500">Selecione o paciente na busca acima.</p>}
        <div>
          <Label>Nome social (se houver)</Label>
          <Input className="mt-1.5" value={form.social_name} onChange={(e) => set('social_name', e.target.value)} />
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold text-slate-900">2. Cirurgia e anestesia</h3>
        {mv?.loading && <p className="text-sm text-slate-500 flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Buscando a cirurgia no MV...</p>}
        {mv && !mv.loading && mv.surgeries.length > 0 && (
          <div className="rounded-lg border border-teal-200 bg-teal-50/50 px-4 py-3 text-sm space-y-2">
            <div className="flex items-center gap-2 text-teal-800 font-medium"><Database className="h-4 w-4" /> Dados trazidos do aviso de cirurgia do MV</div>
            {mv.surgeries.length > 1 && (
              <Select value={form.mv_surgery_code || ''} onValueChange={(v) => applySurgery(mv.surgeries.find(x => x.cd_aviso === v))}>
                <SelectTrigger className="bg-white"><SelectValue placeholder="Escolha a cirurgia" /></SelectTrigger>
                <SelectContent>
                  {mv.surgeries.map(x => (
                    <SelectItem key={x.cd_aviso} value={x.cd_aviso}>
                      {x.surgery_datetime ? `${x.surgery_datetime.slice(0, 10).split('-').reverse().join('/')} ${x.surgery_datetime.slice(11, 16)} — ` : ''}{x.surgery_description || `Aviso ${x.cd_aviso}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {mv.surgeries.length === 1 && form.surgery_description && <div className="text-slate-700">{form.surgery_description}</div>}
            {mv.missing?.length > 0 && (
              <div className="text-xs text-amber-700">Alguns dados não existem nesta versão do MV e vieram em branco ({mv.missing.join(', ')}). Complete à mão.</div>
            )}
          </div>
        )}
        {mv && !mv.loading && !mv.surgeries.length && (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
            {mv.reason ? `Não foi possível trazer a cirurgia do MV: ${mv.reason}` : 'Nenhum aviso de cirurgia encontrado no MV para este atendimento.'} Preencha à mão abaixo.
          </p>
        )}
        <p className="text-xs text-slate-500">Confira os dados. Campos em branco saem em branco no termo, para preencher à mão se preferir.</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <Label>Cirurgião(ã)</Label>
            <Input className="mt-1.5" value={form.surgeon_name} onChange={(e) => set('surgeon_name', e.target.value)} />
          </div>
          <div>
            <Label>CRM do cirurgião</Label>
            <Input className="mt-1.5" value={form.surgeon_crm} onChange={(e) => set('surgeon_crm', e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Label>Médico(a) anestesista</Label>
            <Input className="mt-1.5" value={form.anesthetist_name} placeholder="Se vazio, o termo usa o cirurgião" onChange={(e) => set('anesthetist_name', e.target.value)} />
          </div>
          <div>
            <Label>CRM do anestesista</Label>
            <Input className="mt-1.5" value={form.anesthetist_crm} onChange={(e) => set('anesthetist_crm', e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <Label>Anestesia a realizar</Label>
            <Input className="mt-1.5" value={form.anesthesia_description} placeholder="Ex.: PORTE ANESTÉSICO 03" onChange={(e) => set('anesthesia_description', e.target.value)} />
          </div>
          <div>
            <Label>Data e hora da cirurgia</Label>
            <Input type="datetime-local" className="mt-1.5" value={form.surgery_datetime} onChange={(e) => set('surgery_datetime', e.target.value)} />
          </div>
          <div>
            <Label>Classificação ASA</Label>
            <Select value={form.asa || 'nenhum'} onValueChange={(v) => set('asa', v === 'nenhum' ? '' : v)}>
              <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="nenhum">Em branco</SelectItem>
                {ASA_OPTIONS.map(a => <SelectItem key={a} value={a}>ASA {a}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label>Tipo de anestesia proposta</Label>
          <div className="mt-2 grid grid-cols-2 sm:grid-cols-3 gap-2">
            {ANESTHESIA_TYPES.map(t => (
              <label key={t} className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <Checkbox checked={form.anesthesia_types.includes(t)} onCheckedChange={() => toggleType(t)} /> {t}
              </label>
            ))}
          </div>
          <Input className="mt-2" value={form.anesthesia_other} placeholder="Outra (descreva)" onChange={(e) => set('anesthesia_other', e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <span className="text-sm text-slate-700">Autoriza transfusão de sangue e hemocomponentes?</span>
          <RadioGroup value={form.transfusion} onValueChange={(v) => set('transfusion', v)} className="flex gap-4">
            <label className="flex items-center gap-2 text-sm cursor-pointer"><RadioGroupItem value="sim" /> Sim</label>
            <label className="flex items-center gap-2 text-sm cursor-pointer"><RadioGroupItem value="nao" /> Não</label>
          </RadioGroup>
          {form.transfusion && <button type="button" className="text-xs text-slate-500 hover:underline" onClick={() => set('transfusion', '')}>deixar em branco</button>}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold text-slate-900">3. Quem assina *</h3>
        <RadioGroup value={form.signer_type} onValueChange={(v) => set('signer_type', v)} className="flex gap-6">
          <label className="flex items-center gap-2 text-sm cursor-pointer"><RadioGroupItem value="paciente" /> O próprio paciente</label>
          <label className="flex items-center gap-2 text-sm cursor-pointer"><RadioGroupItem value="responsavel" /> Responsável legal</label>
        </RadioGroup>
        {form.signer_type === 'responsavel' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <Label>Nome do responsável *</Label>
              <Input className="mt-1.5" value={form.signer_name} onChange={(e) => set('signer_name', e.target.value)} />
            </div>
            <div>
              <Label>Parentesco / vínculo</Label>
              <Input className="mt-1.5" value={form.signer_relationship} onChange={(e) => set('signer_relationship', e.target.value)} />
            </div>
          </div>
        )}
        <SignaturePad value={form.signature_data} onChange={(v) => set('signature_data', v)} />
      </section>

      <div className="flex justify-end pt-2 border-t border-slate-100">
        <Button type="submit" disabled={!valid || isLoading} className="bg-teal-600 hover:bg-teal-700">
          {isLoading && <Loader2 className="h-4 w-4 animate-spin" />} Assinar e salvar termo
        </Button>
      </div>
      {!valid && <p className="text-xs text-slate-500 text-right">Para salvar: paciente, assinatura (e nome do responsável, se for o caso).</p>}
    </form>
  );
}

function SavedList() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const { data: terms = [], isLoading } = useQuery({
    queryKey: ['anesthesia-terms'],
    queryFn: () => base44.entities.AnesthesiaTerm.list('-created_date', 2000),
  });
  const remove = useMutation({
    mutationFn: (id) => base44.entities.AnesthesiaTerm.delete(id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['anesthesia-terms'] }); toast.success('Termo excluído'); },
    onError: (e) => toast.error(e.message),
  });
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return terms.filter(t => !q || t.patient_name?.toLowerCase().includes(q) || String(t.room || '').toLowerCase().includes(q)
      || String(t.attendance_number || '').includes(q) || t.surgeon_name?.toLowerCase().includes(q) || t.anesthetist_name?.toLowerCase().includes(q));
  }, [terms, search]);

  return (
    <div className="space-y-4">
      <Card className="p-4 border-0 shadow-md relative">
        <Search className="absolute left-7 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Paciente, leito, atendimento ou médico" className="pl-9" />
      </Card>
      <Card className="border-0 shadow-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-left font-medium px-4 py-3">Assinado em</th>
                <th className="text-left font-medium px-4 py-3">Paciente</th>
                <th className="text-left font-medium px-4 py-3">Médico(a)</th>
                <th className="text-left font-medium px-4 py-3">Assinado por</th>
                <th className="text-left font-medium px-4 py-3">Registrado por</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {isLoading && <tr><td colSpan={6} className="py-12 text-center"><Loader2 className="h-6 w-6 animate-spin text-teal-600 inline" /></td></tr>}
              {!isLoading && filtered.length === 0 && <tr><td colSpan={6} className="text-center text-slate-500 py-12">Nenhum termo encontrado</td></tr>}
              {filtered.map(t => (
                <tr key={t.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                  <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{formatDateTime(t.signed_at || t.created_date)}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{t.patient_name}</div>
                    <div className="text-xs text-slate-500">Leito {t.room} • Atend. {t.attendance_number || '-'}</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    <div>{t.surgeon_name || '-'}{t.surgeon_crm ? ` — CRM ${t.surgeon_crm}` : ''}</div>
                    {t.anesthetist_name && <div className="text-xs text-slate-500">Anest.: {t.anesthetist_name}{t.anesthetist_crm ? ` — CRM ${t.anesthetist_crm}` : ''}</div>}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{t.signer_type === 'responsavel' ? `${t.signer_name} (responsável)` : 'Paciente'}</td>
                  <td className="px-4 py-3 text-slate-600">{t.registered_by_name || '-'}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <DocActions term={t} compact />
                      {isAdmin && (
                        <Button variant="ghost" size="icon" title="Excluir"
                          onClick={() => { if (confirm(`Excluir o termo de ${t.patient_name}? Esta ação não pode ser desfeita.`)) remove.mutate(t.id); }}>
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
