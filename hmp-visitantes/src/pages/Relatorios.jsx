import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FileText, Printer, Download, Search } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { formatDoc } from "@/components/companions/docType";
import { formatDateTime, HOSPITAL_NAME } from "@/components/companions/companionPrint";

const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Definição de cada relatório: colunas exibidas, impressas e exportadas
const REPORTS = {
  visitas: {
    label: 'Visitas',
    columns: [
      ['Data/Hora', r => formatDateTime(r.created_date)],
      ['Tipo', r => r.type === 'check_in' ? 'Entrada' : 'Saída'],
      ['Visitante', r => r.visitor_name],
      ['Documento', r => r.visitor_document],
      ['Paciente', r => r.patient_name],
      ['Crachá', r => r.badge_number],
    ],
    search: r => [r.visitor_name, r.visitor_document, r.patient_name],
    type: r => r.type,
    types: [['check_in', 'Entradas'], ['check_out', 'Saídas']],
  },
  acompanhantes: {
    label: 'Acompanhantes',
    columns: [
      ['Data/Hora', r => formatDateTime(r.created_date)],
      ['Tipo', r => ({ entrada: 'Entrada', saida: 'Saída', troca: 'Troca' }[r.type] || r.type)],
      ['Acompanhante', r => r.companion_name],
      ['Documento', r => r.companion_document],
      ['Anterior', r => r.previous_companion_name],
      ['Paciente', r => r.patient_name],
      ['Leito', r => [r.room, r.unit].filter(Boolean).join(' • ')],
    ],
    search: r => [r.companion_name, r.companion_document, r.patient_name, r.previous_companion_name],
    type: r => r.type,
    types: [['entrada', 'Entradas'], ['troca', 'Trocas'], ['saida', 'Saídas']],
  },
  termos: {
    label: 'Termos',
    columns: [
      ['Assinado em', r => formatDateTime(r.signed_at || r.created_date)],
      ['Acompanhante', r => r.companion_name],
      ['Documento', r => formatDoc(r.companion_document_type, r.companion_document)],
      ['Paciente', r => r.patient_name],
      ['Leito', r => [r.room, r.unit].filter(Boolean).join(' • ')],
      ['Motivo', r => r.authorization_reason === 'Outro' ? r.other_reason : r.authorization_reason],
    ],
    search: r => [r.companion_name, r.companion_document, r.patient_name],
    date: r => r.signed_at || r.created_date,
  },
};

export default function Relatorios() {
  const [tab, setTab] = useState('visitas');
  const [from, setFrom] = useState(daysAgo(6));
  const [to, setTo] = useState(daysAgo(0));
  const [search, setSearch] = useState('');
  const [type, setType] = useState('todos');

  const { data: visitLogs = [] } = useQuery({ queryKey: ['visit-logs'], queryFn: () => base44.entities.VisitLog.list('-created_date', 5000) });
  const { data: companionLogs = [] } = useQuery({ queryKey: ['companion-logs'], queryFn: () => base44.entities.CompanionLog.list('-created_date', 2000) });
  const { data: terms = [] } = useQuery({ queryKey: ['companion-terms'], queryFn: () => base44.entities.CompanionTerm.list('-created_date', 2000) });

  const source = { visitas: visitLogs, acompanhantes: companionLogs, termos: terms }[tab];
  const def = REPORTS[tab];

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const f = new Date(`${from}T00:00:00`);
    const t = new Date(`${to}T23:59:59`);
    return source.filter(r => {
      const d = new Date(def.date ? def.date(r) : r.created_date);
      if (d < f || d > t) return false;
      if (type !== 'todos' && def.type && def.type(r) !== type) return false;
      return !q || def.search(r).some(v => v?.toLowerCase().includes(q));
    });
  }, [source, def, search, from, to, type]);

  const title = `Relatório de ${def.label}`;
  const period = `${from.split('-').reverse().join('/')} a ${to.split('-').reverse().join('/')}`;

  const print = () => {
    const w = window.open('', '', 'width=1000,height=800');
    if (!w) return alert('Libere as janelas pop-up para imprimir.');
    const head = def.columns.map(([h]) => `<th>${h}</th>`).join('');
    const body = rows.map(r => `<tr>${def.columns.map(([, fn]) => `<td>${esc(fn(r) || '-')}</td>`).join('')}</tr>`).join('');
    w.document.write(`<html><head><meta charset="utf-8"><title>${title}</title><style>
      @page{size:A4 landscape}body{font-family:Arial;padding:16px}h1{font-size:14pt;text-align:center;margin:0}
      h2{font-size:12pt;text-align:center;margin:4px 0}.p{text-align:center;font-size:9pt;margin-bottom:12px}
      table{width:100%;border-collapse:collapse;font-size:8.5pt}th,td{border:1px solid #000;padding:3px 5px;text-align:left}th{background:#eee}
    </style></head><body><h1>${HOSPITAL_NAME}</h1><h2>${title}</h2><div class="p">Período: ${period} — Total: ${rows.length}</div>
    <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></body></html>`);
    w.document.close();
    setTimeout(() => w.print(), 300);
  };

  const exportCsv = () => {
    const quote = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [def.columns.map(([h]) => quote(h)).join(';'), ...rows.map(r => def.columns.map(([, fn]) => quote(fn(r))).join(';'))];
    const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${title.replace(/ /g, '_')}_${from}_${to}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/30">
      <PageHeader icon={FileText} title="Relatórios" subtitle={`${title} — ${period}`}>
        <Button variant="outline" className="gap-1.5" onClick={exportCsv}><Download className="h-4 w-4" /> Excel (CSV)</Button>
        <Button className="bg-teal-600 hover:bg-teal-700 gap-1.5" onClick={print}><Printer className="h-4 w-4" /> Imprimir</Button>
      </PageHeader>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-4">
        <Tabs value={tab} onValueChange={(v) => { setTab(v); setType('todos'); }}>
          <TabsList>
            {Object.entries(REPORTS).map(([k, r]) => <TabsTrigger key={k} value={k}>{r.label}</TabsTrigger>)}
          </TabsList>

          <TabsContent value={tab} className="space-y-4 mt-4">
            <Card className="p-4 border-0 shadow-md grid grid-cols-1 sm:grid-cols-5 gap-3">
              <div className="relative sm:col-span-2">
                <Label className="text-xs text-slate-500">Buscar</Label>
                <Search className="absolute left-3 bottom-2.5 h-4 w-4 text-slate-400" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 mt-1" placeholder="Nome ou documento" />
              </div>
              <div><Label className="text-xs text-slate-500">De</Label><Input type="date" className="mt-1" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
              <div><Label className="text-xs text-slate-500">Até</Label><Input type="date" className="mt-1" value={to} onChange={(e) => setTo(e.target.value)} /></div>
              <div>
                <Label className="text-xs text-slate-500">Tipo</Label>
                <Select value={type} onValueChange={setType} disabled={!def.types}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos</SelectItem>
                    {(def.types || []).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </Card>

            <div className="flex items-center gap-2">
              <Badge className="bg-teal-100 text-teal-700 border-0">{rows.length} registros</Badge>
            </div>

            <Card className="border-0 shadow-md overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>{def.columns.map(([h]) => <th key={h} className="text-left font-medium px-4 py-3 whitespace-nowrap">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 && <tr><td colSpan={def.columns.length} className="text-center text-slate-500 py-12">Nenhum registro no período</td></tr>}
                    {rows.slice(0, 500).map(r => (
                      <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                        {def.columns.map(([h, fn]) => <td key={h} className="px-4 py-2.5 text-slate-700">{fn(r) || '-'}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rows.length > 500 && <p className="text-xs text-slate-500 p-3">Mostrando 500 de {rows.length}. A impressão e o CSV incluem todos.</p>}
            </Card>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
