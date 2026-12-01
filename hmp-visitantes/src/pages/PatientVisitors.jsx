import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Users, UserPlus, ShieldCheck, Loader2, MapPin, HeartPulse, UserCheck, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import { toBrasiliaISOString } from '@/components/utils/timezone';
import VisitorForm from "@/components/visitors/VisitorForm";
import VisitorBadge from "@/components/visitors/VisitorBadge";
import VisitorRow from "@/components/visitors/VisitorRow";

const MAX_VISITORS = 3;

export default function PatientVisitors() {
  const queryClient = useQueryClient();
  const patientId = new URLSearchParams(window.location.search).get('patientId');
  const [showForm, setShowForm] = useState(false);
  const [extraVisit, setExtraVisit] = useState(false);
  const [badgeVisitor, setBadgeVisitor] = useState(null);

  const { data: patient, isLoading } = useQuery({
    queryKey: ['patient', patientId],
    queryFn: async () => {
      const list = await base44.entities.Patient.filter({ id: patientId });
      return list[0] || null;
    },
    enabled: !!patientId,
  });

  const { data: visitors = [] } = useQuery({
    queryKey: ['visitors', patientId],
    queryFn: () => base44.entities.Visitor.filter({ patient_id: patientId }),
    enabled: !!patientId,
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['visitors'] });
  };

  const createVisitor = useMutation({
    mutationFn: (data) => base44.entities.Visitor.create(data),
    onSuccess: () => {
      refresh();
      setShowForm(false);
      setExtraVisit(false);
      toast.success('Visitante cadastrado');
    },
    onError: (e) => toast.error(`Erro ao cadastrar: ${e.message}`),
  });

  const deleteVisitor = useMutation({
    mutationFn: (id) => base44.entities.Visitor.delete(id),
    onSuccess: () => { refresh(); toast.success('Visitante removido'); },
  });

  const checkIn = useMutation({
    mutationFn: async (visitor) => {
      const now = toBrasiliaISOString();
      await base44.entities.Visitor.update(visitor.id, { is_checked_in: true, last_check_in: now });
      await base44.entities.VisitLog.create({
        visitor_id: visitor.id, visitor_name: visitor.name, visitor_document: visitor.document,
        patient_id: patient.id, patient_name: patient.name, type: 'check_in', badge_number: visitor.badge_number,
      });
      return visitor;
    },
    onSuccess: (visitor) => {
      refresh();
      toast.success(`Entrada registrada: ${visitor.name}`);
      setBadgeVisitor({ ...visitor, is_checked_in: true });
    },
  });

  const checkOut = useMutation({
    mutationFn: async (visitor) => {
      const now = toBrasiliaISOString();
      await base44.entities.Visitor.update(visitor.id, { is_checked_in: false, last_check_out: now });
      await base44.entities.VisitLog.create({
        visitor_id: visitor.id, visitor_name: visitor.name, visitor_document: visitor.document,
        patient_id: patient.id, patient_name: patient.name, type: 'check_out', badge_number: visitor.badge_number,
      });
      return visitor;
    },
    onSuccess: (visitor) => { refresh(); toast.success(`Saída registrada: ${visitor.name}`); },
  });

  if (!patientId) {
    return <EmptyState text="Nenhum paciente selecionado." />;
  }
  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-teal-600" /></div>;
  }
  if (!patient) {
    return <EmptyState text="Paciente não encontrado." />;
  }

  const unlimited = !!patient.is_palliative;
  const activeCount = visitors.filter(v => v.is_checked_in).length;
  const canRegister = unlimited || visitors.length < MAX_VISITORS;
  const canCheckIn = unlimited || activeCount < MAX_VISITORS;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/30">
      <PageHeader icon={Users} title="Visitantes do Paciente" subtitle={patient.name} />

      <main className="max-w-4xl mx-auto px-4 py-6 space-y-5">
        <Card className="p-5 border-0 shadow-md">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{patient.name}</h2>
              <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500 mt-1">
                <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> Leito {patient.room} • {patient.unit}</span>
                {patient.code && <span>Cód. {patient.code}</span>}
                {patient.has_companion && (
                  <span className="flex items-center gap-1"><UserCheck className="h-3.5 w-3.5" /> Acompanhante: {patient.companion_name}</span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {unlimited && (
                <Badge className="bg-purple-100 text-purple-700 border-0 gap-1"><HeartPulse className="h-3 w-3" />Paliativo — sem limite</Badge>
              )}
              <Badge className="bg-teal-100 text-teal-700 border-0">
                {activeCount}{unlimited ? '' : `/${MAX_VISITORS}`} presentes
              </Badge>
              <Badge variant="secondary" className="bg-slate-100 text-slate-600">
                {visitors.length}{unlimited ? '' : `/${MAX_VISITORS}`} cadastrados
              </Badge>
            </div>
          </div>
        </Card>

        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => { setExtraVisit(false); setShowForm(true); }}
            disabled={!canRegister}
            className="bg-teal-600 hover:bg-teal-700 gap-1.5"
          >
            <UserPlus className="h-4 w-4" /> Novo Visitante
          </Button>
          <Button
            variant="outline"
            onClick={() => { setExtraVisit(true); setShowForm(true); }}
            className="gap-1.5 border-amber-300 text-amber-700 hover:bg-amber-50"
          >
            <ShieldCheck className="h-4 w-4" /> Visita Extra (Serviço Social)
          </Button>
        </div>

        {!canRegister && (
          <div className="flex items-center gap-2 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Limite de {MAX_VISITORS} visitantes cadastrados atingido. Remova um visitante ou use a visita extra autorizada pelo Serviço Social.
          </div>
        )}

        <div className="space-y-3">
          {visitors.length === 0 ? (
            <Card className="p-10 text-center border-0 shadow-md">
              <Users className="h-10 w-10 mx-auto text-slate-300 mb-2" />
              <p className="text-slate-600">Nenhum visitante cadastrado para este paciente.</p>
            </Card>
          ) : visitors.map(v => (
            <VisitorRow
              key={v.id}
              visitor={v}
              canCheckIn={canCheckIn}
              onCheckIn={(vis) => checkIn.mutate(vis)}
              onCheckOut={(vis) => checkOut.mutate(vis)}
              onDelete={(vis) => { if (confirm(`Remover ${vis.name}?`)) deleteVisitor.mutate(vis.id); }}
              onShowBadge={setBadgeVisitor}
            />
          ))}
        </div>
      </main>

      {showForm && (
        <VisitorForm
          patient={patient}
          isExtraVisit={extraVisit}
          isLoading={createVisitor.isPending}
          onCancel={() => { setShowForm(false); setExtraVisit(false); }}
          onSubmit={(data) => createVisitor.mutate(data)}
        />
      )}

      {badgeVisitor && (
        <VisitorBadge visitor={badgeVisitor} patient={patient} onClose={() => setBadgeVisitor(null)} />
      )}
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <PageHeader icon={Users} title="Visitantes do Paciente" />
      <p className="text-center text-slate-500 py-16">{text}</p>
    </div>
  );
}
