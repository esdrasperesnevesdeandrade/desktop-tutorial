import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BarChart3, BedDouble, Users, UserCheck, FileSignature, LogIn, Loader2 } from "lucide-react";
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LineChart, Line, PieChart, Pie, Cell, Legend,
} from 'recharts';
import PageHeader from "@/components/PageHeader";
import { isActivePatient } from "@/components/unitColors";

const COLORS = ['#0d9488', '#f59e0b', '#3b82f6', '#8b5cf6', '#ef4444', '#10b981', '#64748b'];
const dayKey = (d) => new Date(d).toISOString().slice(0, 10);
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };

export default function Dashboard() {
  const [from, setFrom] = useState(daysAgo(13));
  const [to, setTo] = useState(daysAgo(0));

  const { data: patients = [], isLoading } = useQuery({ queryKey: ['patients'], queryFn: () => base44.entities.Patient.list('-created_date', 1000) });
  const { data: visitors = [] } = useQuery({ queryKey: ['visitors'], queryFn: () => base44.entities.Visitor.list('-created_date', 2000) });
  const { data: visitLogs = [] } = useQuery({ queryKey: ['visit-logs'], queryFn: () => base44.entities.VisitLog.list('-created_date', 5000) });
  const { data: companionLogs = [] } = useQuery({ queryKey: ['companion-logs'], queryFn: () => base44.entities.CompanionLog.list('-created_date', 2000) });
  const { data: terms = [] } = useQuery({ queryKey: ['companion-terms'], queryFn: () => base44.entities.CompanionTerm.list('-created_date', 2000) });

  const inRange = (d) => { const k = dayKey(d); return k >= from && k <= to; };

  const internados = patients.filter(isActivePatient);
  const periodCheckins = visitLogs.filter(l => l.type === 'check_in' && inRange(l.created_date));
  const periodTerms = terms.filter(t => inRange(t.signed_at || t.created_date));

  const perDay = useMemo(() => {
    const map = {};
    for (let d = new Date(from); dayKey(d) <= to; d.setDate(d.getDate() + 1)) {
      map[dayKey(d)] = { dia: dayKey(d).slice(8, 10) + '/' + dayKey(d).slice(5, 7), visitas: 0, acompanhantes: 0 };
    }
    visitLogs.forEach(l => { if (l.type === 'check_in' && map[dayKey(l.created_date)]) map[dayKey(l.created_date)].visitas++; });
    companionLogs.forEach(l => { if (l.type !== 'saida' && map[dayKey(l.created_date)]) map[dayKey(l.created_date)].acompanhantes++; });
    return Object.values(map);
  }, [visitLogs, companionLogs, from, to]);

  const perUnit = useMemo(() => {
    const map = {};
    internados.forEach(p => {
      const u = p.unit || 'Sem unidade';
      map[u] = map[u] || { unidade: u, pacientes: 0, acompanhantes: 0 };
      map[u].pacientes++;
      if (p.has_companion) map[u].acompanhantes++;
    });
    return Object.values(map).sort((a, b) => b.pacientes - a.pacientes);
  }, [internados]);

  const reasons = useMemo(() => {
    const map = {};
    periodTerms.forEach(t => {
      const r = (t.authorization_reason || 'Não informado').split(' — ')[0];
      map[r] = (map[r] || 0) + 1;
    });
    return Object.entries(map).map(([name, value]) => ({ name, value }));
  }, [periodTerms]);

  const stats = [
    { label: 'Pacientes internados', value: internados.length, icon: BedDouble, color: 'from-teal-500 to-teal-600' },
    { label: 'Visitantes presentes', value: visitors.filter(v => v.is_checked_in).length, icon: Users, color: 'from-amber-500 to-amber-600' },
    { label: 'Com acompanhante', value: internados.filter(p => p.has_companion).length, icon: UserCheck, color: 'from-blue-500 to-blue-600' },
    { label: 'Visitas no período', value: periodCheckins.length, icon: LogIn, color: 'from-emerald-500 to-emerald-600' },
    { label: 'Termos no período', value: periodTerms.length, icon: FileSignature, color: 'from-purple-500 to-purple-600' },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/30">
      <PageHeader icon={BarChart3} title="Dashboard Estatístico" subtitle="Visão geral de visitas e acompanhantes">
        <div className="flex items-end gap-2">
          <div><Label className="text-xs text-slate-500">De</Label><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-8" /></div>
          <div><Label className="text-xs text-slate-500">Até</Label><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-8" /></div>
        </div>
      </PageHeader>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-teal-600" /></div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              {stats.map(({ label, value, icon: Icon, color }) => (
                <Card key={label} className="p-4 border-0 shadow-md">
                  <div className={`h-10 w-10 rounded-xl bg-gradient-to-br ${color} flex items-center justify-center shadow mb-3`}>
                    <Icon className="h-5 w-5 text-white" />
                  </div>
                  <p className="text-2xl font-bold text-slate-900">{value}</p>
                  <p className="text-xs text-slate-500">{label}</p>
                </Card>
              ))}
            </div>

            <Card className="p-5 border-0 shadow-md">
              <h3 className="font-semibold text-slate-900 mb-4">Visitas e acompanhantes por dia</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={perDay}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="dia" fontSize={12} />
                    <YAxis allowDecimals={false} fontSize={12} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="visitas" name="Visitas" stroke="#0d9488" strokeWidth={2} />
                    <Line type="monotone" dataKey="acompanhantes" name="Entradas/trocas de acompanhante" stroke="#f59e0b" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="p-5 border-0 shadow-md">
                <h3 className="font-semibold text-slate-900 mb-4">Pacientes por unidade</h3>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={perUnit}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="unidade" fontSize={11} />
                      <YAxis allowDecimals={false} fontSize={12} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="pacientes" name="Pacientes" fill="#0d9488" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="acompanhantes" name="Com acompanhante" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="p-5 border-0 shadow-md">
                <h3 className="font-semibold text-slate-900 mb-4">Motivos dos termos no período</h3>
                <div className="h-72">
                  {reasons.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-sm text-slate-400">Nenhum termo no período</div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={reasons} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90} paddingAngle={2}>
                          {reasons.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                        </Pie>
                        <Tooltip />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </Card>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
