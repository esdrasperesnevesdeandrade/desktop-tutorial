import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import {
  Hospital, Search, Users, UserCheck, BedDouble, Loader2,
  UserCog, FileSignature, FolderOpen, BarChart3, FileText, RefreshCw, Stethoscope, UsersRound, LogOut, ArrowLeftRight, ShieldCheck, Syringe
} from "lucide-react";
import PatientCard from "@/components/visitors/PatientCard";
import { unitColor, isActivePatient } from "@/components/unitColors";
import { hasPendingSwap, isSwapBlinking } from "@/components/companions/SwapAlert";
import NotificationBadge from "../components/NotificationBadge";
import { useAuth } from "@/lib/AuthContext";
import { canAccessPage } from "@/lib/pagesCatalog";

const MENU = [
  { page: 'Patients', label: 'Pacientes', icon: Stethoscope },
  { page: 'Acompanhantes', label: 'Acompanhantes', icon: UserCheck },
  { page: 'Acompanhamento', label: 'Acompanhamento', icon: ArrowLeftRight },
  { page: 'GerenciarAcompanhantes', label: 'Gerenciar Acompanhantes', icon: UserCog },
  { page: 'TermoAcompanhante', label: 'Termo', icon: FileSignature },
  { page: 'TermosSalvos', label: 'Termos Salvos', icon: FolderOpen },
  { page: 'TermoAnestesico', label: 'Consentimento Anestésico', icon: Syringe },
  { page: 'Dashboard', label: 'Dashboard', icon: BarChart3 },
  { page: 'Relatorios', label: 'Relatórios', icon: FileText },
  { page: 'SyncHistory', label: 'Sincronização', icon: RefreshCw },
];

export default function Home() {
  const { user, isAdmin, logout } = useAuth();
  const isSocial = isAdmin || user?.role === 'assistente_social';
  const menu = [
    ...MENU,
    ...(isSocial ? [{ page: 'AutorizacoesTroca', label: 'Autorizações de Troca', icon: ShieldCheck }] : []),
    ...(isAdmin ? [{ page: 'Usuarios', label: 'Usuários', icon: UsersRound }] : []),
  ].filter(item => canAccessPage(user, item.page));
  const [search, setSearch] = useState('');
  const [unit, setUnit] = useState('TODAS');

  const { data: patients = [], isLoading } = useQuery({
    queryKey: ['patients'],
    queryFn: () => base44.entities.Patient.list('-created_date', 1000),
  });

  const { data: visitors = [] } = useQuery({
    queryKey: ['visitors'],
    queryFn: () => base44.entities.Visitor.list('-created_date', 2000),
  });

  // Enfermarias marcadas na tela de Sincronização (vazio = todas)
  const { data: syncUnits } = useQuery({ queryKey: ['sync-units'], queryFn: () => base44.sync.getUnits() });
  const activeUnitsList = syncUnits?.active || [];
  const internados = useMemo(
    () => patients.filter(isActivePatient).filter(p => !activeUnitsList.length || activeUnitsList.includes(p.unit)),
    [patients, activeUnitsList]
  );
  const [onlySwaps, setOnlySwaps] = useState(false);
  const pendingSwaps = internados.filter(hasPendingSwap);

  const units = useMemo(() => {
    const set = new Set(internados.map(p => p.unit).filter(Boolean));
    return ['TODAS', ...Array.from(set).sort()];
  }, [internados]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return internados
      .filter(p => unit === 'TODAS' || p.unit === unit)
      .filter(p => !onlySwaps || hasPendingSwap(p))
      .filter(p => !q ||
        p.name?.toLowerCase().includes(q) ||
        String(p.room || '').toLowerCase().includes(q) ||
        String(p.code || '').toLowerCase().includes(q) ||
        p.companion_name?.toLowerCase().includes(q))
      .sort((a, b) => String(a.room).localeCompare(String(b.room), 'pt-BR', { numeric: true }));
  }, [internados, search, unit, onlySwaps]);

  const visitorsInside = visitors.filter(v => v.is_checked_in).length;
  const withCompanion = internados.filter(p => p.has_companion).length;

  const stats = [
    { label: 'Pacientes internados', value: internados.length, icon: BedDouble, color: 'from-teal-500 to-teal-600' },
    { label: 'Visitantes presentes', value: visitorsInside, icon: Users, color: 'from-amber-500 to-amber-600' },
    { label: 'Com acompanhante', value: withCompanion, icon: UserCheck, color: 'from-blue-500 to-blue-600' },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/30">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-teal-500 to-teal-600 flex items-center justify-center shadow-lg shadow-teal-500/20">
                <Hospital className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">Acompanha<span className="text-teal-600">HMP</span></h1>
                <p className="text-sm text-slate-500">Visitantes e Acompanhantes • Hospital Memorial de Pernambuco</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right hidden sm:block">
                <div className="text-sm font-medium text-slate-900">{user?.name}</div>
                <div className="text-xs text-slate-500">{user?.role_label}</div>
              </div>
              <NotificationBadge />
              <Button variant="outline" size="icon" title="Sair" onClick={logout}>
                <LogOut className="h-5 w-5" />
              </Button>
            </div>
          </div>

          <nav className="mt-4 flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            {menu.map(({ page, label, icon: Icon }) => (
              <Link key={page} to={createPageUrl(page)}>
                <Button variant="outline" size="sm" className="gap-1.5 whitespace-nowrap hover:border-teal-300 hover:text-teal-700">
                  <Icon className="h-4 w-4" />
                  {label}
                </Button>
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {stats.map(({ label, value, icon: Icon, color }) => (
            <Card key={label} className="p-5 border-0 shadow-md flex items-center gap-4">
              <div className={`h-12 w-12 rounded-xl bg-gradient-to-br ${color} flex items-center justify-center shadow-lg`}>
                <Icon className="h-6 w-6 text-white" />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-900">{value}</p>
                <p className="text-sm text-slate-500">{label}</p>
              </div>
            </Card>
          ))}
        </div>

        <Card className="p-4 border-0 shadow-md space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por paciente, leito, código ou acompanhante..."
              className="pl-9 h-11"
            />
          </div>
          <div className="flex gap-2 flex-wrap">
            {units.map(u => {
              const c = unitColor(u);
              const n = u === 'TODAS' ? internados.length : internados.filter(p => p.unit === u).length;
              const on = unit === u;
              return (
                <button
                  key={u}
                  onClick={() => setUnit(u)}
                  className={`text-xs px-3 py-1.5 rounded-full transition-all inline-flex items-center gap-1.5 ${
                    u === 'TODAS'
                      ? (on ? 'bg-teal-600 text-white shadow' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')
                      : (on ? `${c.solid} shadow` : `${c.chip} hover:brightness-95`)
                  }`}
                >
                  {u !== 'TODAS' && <span className={`h-2 w-2 rounded-full ${on ? 'bg-white' : c.bar}`} />}
                  {u === 'TODAS' ? 'Todas as unidades' : u}
                  <span className="opacity-70">({n})</span>
                </button>
              );
            })}
          </div>
        </Card>

        {pendingSwaps.length > 0 && (
          <button
            onClick={() => setOnlySwaps(v => !v)}
            className={`w-full text-left rounded-xl border-2 px-4 py-3 flex items-center gap-3 transition ${onlySwaps ? 'border-amber-500 bg-amber-100' : 'border-amber-300 bg-amber-50 hover:bg-amber-100'}`}
          >
            <span className={`h-3 w-3 rounded-full bg-amber-500 ${pendingSwaps.some(isSwapBlinking) ? 'animate-ping' : ''}`} />
            <span className="text-sm text-amber-900 flex-1">
              <b>{pendingSwaps.length} troca(s) de acompanhante</b> aguardando ciência
              {' — '}{pendingSwaps.slice(0, 3).map(p => `Leito ${p.room}`).join(', ')}{pendingSwaps.length > 3 ? '...' : ''}
            </span>
            <span className="text-xs font-semibold text-amber-800">{onlySwaps ? 'Mostrar todos' : 'Ver só estes'}</span>
          </button>
        )}

        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Pacientes</h2>
          <Badge variant="secondary" className="bg-slate-100 text-slate-600">{filtered.length} encontrados</Badge>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
          </div>
        ) : filtered.length === 0 ? (
          <Card className="p-12 text-center border-0 shadow-md">
            <BedDouble className="h-12 w-12 mx-auto text-slate-300 mb-3" />
            <p className="text-slate-600 font-medium">Nenhum paciente encontrado</p>
            <p className="text-sm text-slate-500 mt-1">Ajuste a busca ou cadastre pacientes.</p>
            <Link to={createPageUrl('Patients')}>
              <Button className="mt-4 bg-teal-600 hover:bg-teal-700">Gerenciar pacientes</Button>
            </Link>
          </Card>
        ) : (
          <div className="space-y-8">
            {Object.entries(filtered.reduce((acc, p) => {
              (acc[p.unit || 'Sem unidade'] ||= []).push(p);
              return acc;
            }, {})).sort(([a], [b]) => a.localeCompare(b, 'pt-BR')).map(([unitName, list]) => (
              <section key={unitName}>
                <div className="flex items-center gap-2 mb-3">
                  <span className={`h-3 w-3 rounded-full ${unitColor(unitName).bar}`} />
                  <h3 className={`text-sm font-semibold uppercase tracking-wide ${unitColor(unitName).text}`}>{unitName}</h3>
                  <span className="text-xs text-slate-500">{list.length} leito(s) ocupado(s) • {list.filter(p => p.has_companion).length} com acompanhante</span>
                  <div className={`flex-1 h-0.5 ml-2 rounded ${unitColor(unitName).bar} opacity-30`} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {list.map(p => (
                    <PatientCard key={p.id} patient={p} visitors={visitors} />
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
