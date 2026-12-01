import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import {
  UserCheck, Search, LogIn, LogOut, ArrowLeftRight, Printer, Loader2, FileSignature, UserX, Settings2, Pencil, ShieldCheck,
} from "lucide-react";
import { unitColor, isActivePatient } from "@/components/unitColors";
import UnitBadge from "@/components/UnitBadge";
import SwapAlert, { hasPendingSwap } from "@/components/companions/SwapAlert";
import PageHeader from "@/components/PageHeader";
import { formatDoc } from "@/components/companions/docType";
import MvNotice from "@/components/companions/MvNotice";
import { useAppConfig } from "@/components/useAppConfig";
import { formatDateTime } from "@/components/companions/companionPrint";
import CompanionDialog from "@/components/companions/CompanionDialog";
import { useCompanionActions } from "@/components/companions/useCompanionActions";
import { printCompanionLabel } from "@/components/companions/companionPrint";
import { loadLabelConfig, LABEL_DEFAULTS } from '@/components/utils/labelConfig';

export default function Acompanhantes() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('todos'); // todos | com | sem | troca
  const [unit, setUnit] = useState('TODAS');
  const [dialog, setDialog] = useState(null); // { mode, patient }
  const [cfg, setCfg] = useState(LABEL_DEFAULTS);
  const { save, checkout, undoCorrections } = useCompanionActions();
  const fromMv = useAppConfig().companionsSource === 'mv';

  useEffect(() => { loadLabelConfig().then(setCfg).catch(() => {}); }, []);

  const { data: patients = [], isLoading } = useQuery({
    queryKey: ['patients'],
    queryFn: () => base44.entities.Patient.list('-created_date', 1000),
  });

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patients
      .filter(isActivePatient)
      .filter(p => unit === 'TODAS' || p.unit === unit)
      .filter(p => filter === 'todos' || (filter === 'troca' ? hasPendingSwap(p) : filter === 'com' ? p.has_companion : !p.has_companion))
      .filter(p => !q ||
        p.name?.toLowerCase().includes(q) ||
        String(p.room || '').toLowerCase().includes(q) ||
        p.companion_name?.toLowerCase().includes(q) ||
        p.companion_document?.toLowerCase().includes(q))
      .sort((a, b) => String(a.room).localeCompare(String(b.room), 'pt-BR', { numeric: true }));
  }, [patients, search, filter, unit]);

  const internados = patients.filter(isActivePatient);
  const units = [...new Set(internados.map(p => p.unit).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const swaps = internados.filter(hasPendingSwap).length;
  const com = internados.filter(p => p.has_companion).length;

  const submit = (data) => {
    save.mutate({ patient: dialog.patient, mode: dialog.mode, data }, {
      onSuccess: () => {
        const updated = { ...dialog.patient, ...data, has_companion: true };
        setDialog(null);
        if (dialog.mode !== 'editar' && confirm('Imprimir a etiqueta do acompanhante?')) {
          printCompanionLabel(updated, cfg);
        }
      },
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/30">
      <PageHeader icon={UserCheck} title="Gestão de Acompanhantes" subtitle={`${com} de ${internados.length} pacientes com acompanhante`}>
        <Link to={createPageUrl('GerenciarAcompanhantes')}>
          <Button variant="outline" className="gap-1.5"><Settings2 className="h-4 w-4" /> Gerenciar</Button>
        </Link>
        <Link to={createPageUrl('TermoAcompanhante')}>
          <Button className="bg-teal-600 hover:bg-teal-700 gap-1.5"><FileSignature className="h-4 w-4" /> Novo Termo</Button>
        </Link>
      </PageHeader>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-4">
        {fromMv && <MvNotice />}
        <Card className="p-4 border-0 shadow-md flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar paciente, leito, acompanhante ou documento..." className="pl-9" />
          </div>
          <div className="flex gap-2">
            {[['todos', 'Todos'], ['com', 'Com acompanhante'], ['sem', 'Sem acompanhante'], ...(swaps ? [['troca', `Trocas (${swaps})`]] : [])].map(([v, l]) => (
              <button key={v} onClick={() => setFilter(v)}
                className={`text-xs px-3 py-1.5 rounded-full whitespace-nowrap ${filter === v ? 'bg-teal-600 text-white shadow' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                {l}
              </button>
            ))}
          </div>
        </Card>

        <div className="flex gap-2 flex-wrap">
          {['TODAS', ...units].map(u => {
            const c = unitColor(u); const on = unit === u;
            return (
              <button key={u} onClick={() => setUnit(u)}
                className={`text-xs px-3 py-1.5 rounded-full inline-flex items-center gap-1.5 ${u === 'TODAS' ? (on ? 'bg-teal-600 text-white shadow' : 'bg-slate-100 text-slate-600') : (on ? `${c.solid} shadow` : c.chip)}`}>
                {u !== 'TODAS' && <span className={`h-2 w-2 rounded-full ${on ? 'bg-white' : c.bar}`} />}
                {u === 'TODAS' ? 'Todas as unidades' : u}
              </button>
            );
          })}
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-teal-600" /></div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {list.map(p => (
              <Card key={p.id} className={`p-5 border-0 border-l-[6px] ${unitColor(p.unit).borderL} shadow-md flex flex-col gap-4 ${hasPendingSwap(p) ? 'ring-2 ring-amber-400' : ''}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500">Leito <b className="text-slate-800 text-sm">{p.room}</b> <UnitBadge unit={p.unit} /></div>
                    <h3 className="font-semibold text-slate-900 truncate">{p.name}</h3>
                  </div>
                  <Badge className={p.has_companion ? 'bg-teal-100 text-teal-700 border-0' : 'bg-slate-100 text-slate-500 border-0'}>
                    {p.has_companion ? 'Com acompanhante' : 'Sem acompanhante'}
                  </Badge>
                </div>

                <SwapAlert patient={p} />
                {p.has_companion ? (
                  <div className="rounded-lg bg-teal-50/60 border border-teal-100 px-3 py-2 text-sm">
                    <div className="font-medium text-slate-900">{p.companion_name}</div>
                    <div className="text-xs text-slate-500">
                      {[p.companion_document && formatDoc(p.companion_document_type, p.companion_document), p.companion_relationship, p.companion_phone].filter(Boolean).join(' • ')}
                      {p.companion_since && <div>Desde {formatDateTime(p.companion_since)}</div>}
                    </div>
                    {p.companion_overrides && (
                      <div className="mt-1 text-[11px] text-purple-700 flex items-center gap-1 flex-wrap">
                        <ShieldCheck className="h-3 w-3" /> Corrigido pelo Serviço Social{p.companion_edited_by && ` — ${p.companion_edited_by}`}
                        {fromMv && (
                          <button className="underline text-slate-500 hover:text-slate-700 ml-1" onClick={() => { if (confirm('Desfazer as correções e voltar aos dados do MV?')) undoCorrections.mutate(p); }}>
                            desfazer
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg bg-slate-50 border border-dashed border-slate-200 px-3 py-3 text-sm text-slate-400 flex items-center gap-2">
                    <UserX className="h-4 w-4" /> Nenhum acompanhante registrado
                  </div>
                )}

                <div className="flex flex-wrap gap-2 mt-auto">
                  {p.has_companion ? (
                    <>
                      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => printCompanionLabel(p, cfg)}>
                        <Printer className="h-4 w-4" /> Etiqueta
                      </Button>
                      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setDialog({ mode: 'editar', patient: p })}>
                        <Pencil className="h-4 w-4" /> Corrigir dados
                      </Button>
                      {!fromMv && <>
                      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setDialog({ mode: 'troca', patient: p })}>
                        <ArrowLeftRight className="h-4 w-4" /> Trocar
                      </Button>
                      <Button size="sm" className="bg-amber-500 hover:bg-amber-600 gap-1.5"
                        onClick={() => { if (confirm(`Registrar saída de ${p.companion_name}?`)) checkout.mutate(p); }}>
                        <LogOut className="h-4 w-4" /> Saída
                      </Button>
                      </>}
                    </>
                  ) : fromMv ? null : (
                    <Button size="sm" className="bg-teal-600 hover:bg-teal-700 gap-1.5" onClick={() => setDialog({ mode: 'entrada', patient: p })}>
                      <LogIn className="h-4 w-4" /> Registrar entrada
                    </Button>
                  )}
                </div>
              </Card>
            ))}
            {list.length === 0 && (
              <Card className="p-10 text-center border-0 shadow-md md:col-span-2 xl:col-span-3 text-slate-500">
                Nenhum paciente encontrado
              </Card>
            )}
          </div>
        )}
      </main>

      <CompanionDialog
        open={!!dialog}
        mode={dialog?.mode}
        patient={dialog?.patient}
        isLoading={save.isPending}
        onClose={() => setDialog(null)}
        onSubmit={submit}
      />
    </div>
  );
}
