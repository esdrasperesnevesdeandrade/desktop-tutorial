import React, { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { X, UserPlus, Loader2, ShieldCheck, Search, CheckCircle2 } from "lucide-react";

export default function VisitorForm({ patient, onSubmit, onCancel, isLoading, isExtraVisit = false, editingVisitor = null }) {
  const [form, setForm] = useState({
    name: editingVisitor?.name || '',
    document: editingVisitor?.document || '',
    phone: editingVisitor?.phone || '',
    relationship: editingVisitor?.relationship || ''
  });
  const [searching, setSearching] = useState(false);
  const [foundVisitor, setFoundVisitor] = useState(null);

  // Buscar visitante pelo documento em todas as fontes
  const searchByDocument = async (doc) => {
    if (doc.length < 5) {
      setFoundVisitor(null);
      return;
    }

    setSearching(true);

    // Buscar em visitantes cadastrados
    const visitors = await base44.entities.Visitor.list();
    const foundInVisitors = visitors.find(v => v.document === doc);

    if (foundInVisitors) {
      setForm({
        name: foundInVisitors.name || '',
        document: foundInVisitors.document || '',
        phone: foundInVisitors.phone || '',
        relationship: foundInVisitors.relationship || ''
      });
      setFoundVisitor(foundInVisitors);
      setSearching(false);
      return;
    }

    // Buscar em acompanhantes (pacientes com companion)
    const allPatients = await base44.entities.Patient.list();
    const foundAsCompanion = allPatients.find(p => p.companion_document === doc);

    if (foundAsCompanion) {
      setForm({
        name: foundAsCompanion.companion_name || '',
        document: foundAsCompanion.companion_document || '',
        phone: foundAsCompanion.companion_phone || '',
        relationship: foundAsCompanion.companion_relationship || ''
      });
      setFoundVisitor(foundAsCompanion);
      setSearching(false);
      return;
    }

    // Buscar em logs de acompanhantes
    const companionLogs = await base44.entities.CompanionLog.list('-created_date');
    const foundInLogs = companionLogs.find(l => l.companion_document === doc);

    if (foundInLogs) {
      setForm({
        name: foundInLogs.companion_name || '',
        document: foundInLogs.companion_document || '',
        phone: form.phone,
        relationship: foundInLogs.companion_relationship || ''
      });
      setFoundVisitor(foundInLogs);
      setSearching(false);
      return;
    }

    setFoundVisitor(null);
    setSearching(false);
  };

  const handleDocumentChange = (value) => {
    setForm({...form, document: value});
    // Debounce da busca
    clearTimeout(window.visitorSearchTimeout);
    window.visitorSearchTimeout = setTimeout(() => searchByDocument(value), 500);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (editingVisitor) {
      onSubmit(form);
    } else {
      onSubmit({
        ...form,
        patient_id: patient.id,
        patient_name: patient.name,
        is_checked_in: false,
        badge_number: `V${Date.now().toString().slice(-6)}`
      });
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <Card className="max-w-md w-full p-6 shadow-2xl border-0">
        <div className="flex items-center justify-between mb-6">
                        <div>
                          <h2 className="text-xl font-bold text-slate-900">
                            {editingVisitor ? 'Editar Visitante' : (isExtraVisit ? 'Visita Extra - Assistente Social' : 'Novo Visitante')}
                          </h2>
                          <p className="text-sm text-slate-500">Para: {patient.name}</p>
                          {isExtraVisit && (
                            <p className="text-xs text-amber-600 mt-1 flex items-center gap-1">
                              <ShieldCheck className="h-3 w-3" />
                              Liberação especial autorizada pelo Serviço Social
                            </p>
                          )}
                        </div>
                        <Button variant="ghost" size="icon" onClick={onCancel} className="rounded-full">
                          <X className="h-5 w-5" />
                        </Button>
                      </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="document" className="text-slate-700">CPF ou RG *</Label>
            <div className="relative mt-1.5">
              <Input
                id="document"
                value={form.document}
                onChange={(e) => handleDocumentChange(e.target.value)}
                placeholder="000.000.000-00"
                required
              />
              {searching && (
                <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-slate-400" />
              )}
              {foundVisitor && !searching && (
                <CheckCircle2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-green-500" />
              )}
            </div>
            {foundVisitor && (
              <p className="text-xs text-green-600 mt-1 flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3" />
                Cadastro anterior encontrado - dados preenchidos
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="name" className="text-slate-700">Nome completo *</Label>
            <Input
              id="name"
              value={form.name}
              onChange={(e) => setForm({...form, name: e.target.value})}
              placeholder="Digite o nome do visitante"
              required
              className="mt-1.5"
            />
          </div>

          <div>
            <Label htmlFor="phone" className="text-slate-700">Telefone</Label>
            <Input
              id="phone"
              value={form.phone}
              onChange={(e) => setForm({...form, phone: e.target.value})}
              placeholder="(00) 00000-0000"
              className="mt-1.5"
            />
          </div>

          <div>
            <Label htmlFor="relationship" className="text-slate-700">Parentesco</Label>
            <Input
              id="relationship"
              value={form.relationship}
              onChange={(e) => setForm({...form, relationship: e.target.value})}
              placeholder="Ex: Filho, Esposa, Amigo"
              className="mt-1.5"
            />
          </div>

          <div className="flex gap-3 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onCancel}
              className="flex-1"
              disabled={isLoading}
            >
              Cancelar
            </Button>
            <Button
                              type="submit"
                              className={`flex-1 ${isExtraVisit ? 'bg-amber-600 hover:bg-amber-700' : 'bg-teal-600 hover:bg-teal-700'}`}
                              disabled={isLoading}
                            >
                              {isLoading ? (
                                <Loader2 className="h-4 w-4 animate-spin mr-2" />
                              ) : isExtraVisit ? (
                                <ShieldCheck className="h-4 w-4 mr-2" />
                              ) : (
                                <UserPlus className="h-4 w-4 mr-2" />
                              )}
                              {editingVisitor ? 'Salvar' : (isExtraVisit ? 'Liberar Visita Extra' : 'Cadastrar')}
                            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}