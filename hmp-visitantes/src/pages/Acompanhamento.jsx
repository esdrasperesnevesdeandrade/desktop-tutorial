import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { ArrowLeftRight, Search, Loader2, ShieldCheck, UserCheck, UserX, Settings2 } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import UnitBadge from "@/components/UnitBadge";
import { unitColor, isActivePatient } from "@/components/unitColors";
import SwapAlert, { hasPendingSwap } from "@/components/companions/SwapAlert";
import { useSwapAuthorizations, authorizationFor, authorizationStatus, SCOPE_LABEL } from "@/components/companions/useSwapAuthorizations";
import { formatDate } from "@/components/companions/companionPrint";

// Pacientes com troca de acompanhante autorizada pelo Serviço Social.
// O motivo da autorização NÃO aparece aqui (fica só na tela de Autorizações).
export default function Acompanhamento() {
  const { isAdmin, user } = useAuth();
  const isSocial = isAdmin || user?.role === 'assistente_social';
  const [search, setSearch] = useState('');
  const [unit, setUnit] = useState('TODAS');

  const { data: patients = [], isLoading } = useQuery({
    queryKey: ['patients'],
    queryFn: () => base44.entities.Patient.list('-created_date', 1000),
    refetchInterval: 60000, // reavalia a cada minuto (altas e transferências chegam do MV)
  });
  const { auths, isLoading: loadingAuths } = useSwapAuthorizations();

  const authorized = useMemo(() => patients
    .filter(isActivePatient)
    .map(p => ({ p, auth: authorizationFor(p, auths) }))
    .filter(x => x.auth), [patients, auths]);

  const activeAuths = auths.filter(a => a.active !== false);
  const emptyBeds = activeAuths.filter(a => a.scope === 'leito' && authorizationStatus(a, patients.filter(isActivePatient)).empty).length;
  const withCompanion = authorized.filter(x => x.p.has_companion).length;

  const units = [...new Set(authorized.map(x => x.p.unit).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));

  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return authorized
      .filter(({ p }) => unit === 'TODAS' || p.unit === unit)
      .filter(({ p }) => !q || p.name?.toLowerCase().includes(q) || String(p.room || '').toLowerCase().includes(q) || p.companion_name?.toLowerCase().includes(q))
      .sort((a, b) => (a.p.unit || '').localeCompare(b.p.unit || '', 'pt-BR') || String(a.p.room).localeCompare(String(b.p.room), 'pt-BR', { numeric: true }));
  }, [authorized, search, unit]);

  const groups = list.reduce((acc, x) => { (acc[x.p.unit || 'Sem unidade'] ||= []).push(x); return acc; }, {});

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/30">
      <PageHeader icon={ArrowLeftRight} title="Acompanhamento" subtitle={`${authorized.length} paciente(s) com troca de acompanhante autorizada`}>
        {isSocial && (
          <Link to={createPageUrl('AutorizacoesTroca')}>
            <Button variant="outline" className="gap-1.5"><Settings2 className="h-4 w-4" /> Gerenciar autorizações</Button>
          </Link>
        )}
      </PageHeader>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Card className="p-4 border-0 shadow-md">
            <p className="text-2xl font-bold text-slate-900">{authorized.length}</p>
            <p className="text-xs text-slate-500">Internados em leitos autorizados</p>
          </Card>
          <Card className="p-4 border-0 shadow-md">
            <p className="text-2xl font-bold text-slate-900">{withCompanion}</p>
            <p className="text-xs text-slate-500">Com acompanhante agora</p>
          </Card>
          <Card className="p-4 border-0 shadow-md">
            <p className="text-2xl font-bold text-slate-900">{emptyBeds}</p>
            <p className="text-xs text-slate-500">Leitos autorizados vazios (não aparecem abaixo)</p>
          </Card>
        </div>
        <p className="text-[11px] text-slate-400 -mt-2">Atualiza sozinho a cada minuto. Mostra apenas pacientes internados; a alta vem do MV.</p>

        <Card className="p-4 border-0 shadow-md space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar paciente, leito ou acompanhante..." className="pl-9" />
          </div>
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
        </Card>

        {isLoading || loadingAuths ? (
          <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-teal-600" /></div>
        ) : list.length === 0 ? (
          <Card className="p-12 text-center border-0 shadow-md">
            <ShieldCheck className="h-12 w-12 mx-auto text-slate-300 mb-3" />
            <p className="text-slate-600 font-medium">Nenhum paciente com troca de acompanhante autorizada</p>
            <p className="text-sm text-slate-500 mt-1">As autorizações são feitas pelo Serviço Social.</p>
          </Card>
        ) : (
          <div className="space-y-8">
            {Object.entries(groups).map(([unitName, items]) => (
              <section key={unitName}>
                <div className="flex items-center gap-2 mb-3">
                  <span className={`h-3 w-3 rounded-full ${unitColor(unitName).bar}`} />
                  <h3 className={`text-sm font-semibold uppercase tracking-wide ${unitColor(unitName).text}`}>{unitName}</h3>
                  <span className="text-xs text-slate-500">{items.length} leito(s)</span>
                  <div className={`flex-1 h-0.5 ml-2 rounded ${unitColor(unitName).bar} opacity-30`} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {items.map(({ p, auth }) => (
                    <Card key={p.id} className={`p-5 border-0 border-l-[6px] ${unitColor(p.unit).borderL} shadow-md flex flex-col gap-3 ${hasPendingSwap(p) ? 'ring-2 ring-amber-400' : ''}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500">Leito <b className="text-slate-800 text-sm">{p.room}</b> <UnitBadge unit={p.unit} /></div>
                          <h4 className="font-semibold text-slate-900 truncate mt-1">{p.name}</h4>
                        </div>
                      </div>

                      <div className="inline-flex items-center gap-1.5 self-start rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-1 text-xs font-semibold">
                        <ShieldCheck className="h-3.5 w-3.5" /> Troca autorizada
                        <span className="font-normal text-emerald-700">• {SCOPE_LABEL[auth.scope]}</span>
                      </div>

                      <SwapAlert patient={p} />

                      {p.has_companion ? (
                        <div className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900 flex items-center gap-2">
                          <UserCheck className="h-4 w-4 shrink-0" />
                          <span className="truncate">Acompanhante: <b>{p.companion_name}</b>{p.companion_relationship && ` (${p.companion_relationship})`}</span>
                        </div>
                      ) : (
                        <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-400 flex items-center gap-2">
                          <UserX className="h-4 w-4" /> Sem acompanhante no momento
                        </div>
                      )}

                      <div className="text-[11px] text-slate-400 mt-auto">
                        Autorizado por {auth.authorized_by || '-'} em {formatDate(auth.authorized_at || auth.created_date)}
                      </div>
                    </Card>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
