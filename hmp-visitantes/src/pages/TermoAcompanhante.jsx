import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { FileSignature, CheckCircle2, Printer, Plus, FolderOpen } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import TermForm, { EMPTY_TERM } from "@/components/companions/TermForm";
import { printTerm, HOSPITAL_NAME } from "@/components/companions/companionPrint";
import { toBrasiliaISOString } from '@/components/utils/timezone';

const findWorker =(workers, ref) => workers.find(w => w.id === ref || w.name === ref);

export default function TermoAcompanhante() {
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(null);
  const [formKey, setFormKey] = useState(0);

  const { data: workers = [] } = useQuery({
    queryKey: ['social-workers'],
    queryFn: () => base44.entities.SocialWorker.list('name'),
  });

  const createTerm = useMutation({
    mutationFn: async ({ form, registerCompanion }) => {
      const term = await base44.entities.CompanionTerm.create({ ...form, signed_at: toBrasiliaISOString() });
      if (registerCompanion) {
        const list = await base44.entities.Patient.filter({ id: form.patient_id });
        const patient = list[0];
        if (patient) {
          const isSame = patient.has_companion && patient.companion_document && patient.companion_document === form.companion_document;
          await base44.entities.Patient.update(patient.id, {
            has_companion: true,
            companion_name: form.companion_name,
            companion_document: form.companion_document,
            companion_relationship: form.companion_relationship,
            companion_phone: form.companion_phone,
          });
          if (!isSame) {
            await base44.entities.CompanionLog.create({
              patient_id: patient.id, patient_name: patient.name,
              type: patient.has_companion ? 'troca' : 'entrada',
              companion_name: form.companion_name, companion_document: form.companion_document,
              companion_relationship: form.companion_relationship,
              previous_companion_name: patient.has_companion ? patient.companion_name : undefined,
              room: patient.room, unit: patient.unit,
            });
          }
        }
      }
      return term;
    },
    onSuccess: (term) => {
      queryClient.invalidateQueries({ queryKey: ['companion-terms'] });
      queryClient.invalidateQueries({ queryKey: ['patients'] });
      queryClient.invalidateQueries({ queryKey: ['companion-logs'] });
      toast.success('Termo salvo');
      setSaved(term);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    onError: (e) => toast.error(`Erro ao salvar termo: ${e.message}`),
  });

  const newTerm = () => { setSaved(null); setFormKey(k => k + 1); };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/30">
      <PageHeader icon={FileSignature} title="Termo de Acompanhante" subtitle="Autorização e responsabilidade">
        <Link to={createPageUrl('TermosSalvos')}>
          <Button variant="outline" className="gap-1.5"><FolderOpen className="h-4 w-4" /> Termos salvos</Button>
        </Link>
      </PageHeader>

      <main className="max-w-3xl mx-auto px-4 py-6">
        {saved ? (
          <Card className="p-8 border-0 shadow-md text-center space-y-4">
            <CheckCircle2 className="h-14 w-14 text-teal-600 mx-auto" />
            <div>
              <h2 className="text-xl font-bold text-slate-900">Termo assinado e salvo</h2>
              <p className="text-slate-500 mt-1">{saved.companion_name} — acompanhante de {saved.patient_name}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button className="bg-teal-600 hover:bg-teal-700 gap-1.5" onClick={() => printTerm(saved, findWorker(workers, saved.social_worker))}>
                <Printer className="h-4 w-4" /> Imprimir / gerar PDF
              </Button>
              <Button variant="outline" className="gap-1.5" onClick={newTerm}>
                <Plus className="h-4 w-4" /> Novo termo
              </Button>
            </div>
          </Card>
        ) : (
          <Card className="p-6 border-0 shadow-md">
            <div className="text-center mb-6 pb-4 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900">{HOSPITAL_NAME}</h2>
              <p className="text-sm text-slate-500">Termo de Autorização e Responsabilidade de Acompanhante</p>
            </div>
            <TermForm
              key={formKey}
              initial={EMPTY_TERM}
              isLoading={createTerm.isPending}
              submitLabel="Assinar e salvar termo"
              onSubmit={(form, opts) => createTerm.mutate({ form, ...opts })}
            />
          </Card>
        )}
      </main>
    </div>
  );
}
