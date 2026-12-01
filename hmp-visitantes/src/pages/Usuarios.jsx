import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import {
  UsersRound, Upload, Check, Ban, RotateCcw, Trash2, KeyRound, Loader2, PenLine, ImageOff, ShieldAlert, LayoutGrid,
} from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/PageHeader";
import BackupCard from "@/components/BackupCard";
import LogoCard from "@/components/LogoCard";
import { MANAGEABLE_PAGES, MANAGEABLE_KEYS } from "@/lib/pagesCatalog";

const ROLES = { admin: 'Administrador', assistente_social: 'Assistente Social', portaria: 'Portaria', enfermagem: 'Enfermagem' };
const STATUS = {
  pendente: { label: 'Aguardando aprovação', cls: 'bg-amber-100 text-amber-700' },
  ativo: { label: 'Ativo', cls: 'bg-teal-100 text-teal-700' },
  inativo: { label: 'Desativado', cls: 'bg-slate-100 text-slate-500' },
};

export default function Usuarios() {
  const queryClient = useQueryClient();
  const { user: me, isAdmin, refreshUser } = useAuth();
  const [pwUser, setPwUser] = useState(null);
  const [newPw, setNewPw] = useState('');
  const [cressEdit, setCressEdit] = useState({});
  const [pagesEdit, setPagesEdit] = useState({});
  const fileRefs = useRef({});

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: () => base44.users.list(),
    enabled: isAdmin,
  });

  const done = (msg) => () => {
    queryClient.invalidateQueries({ queryKey: ['users'] });
    refreshUser();
    if (msg) toast.success(msg);
  };
  const fail = (e) => toast.error(e.message);

  const update = useMutation({ mutationFn: ({ id, data }) => base44.users.update(id, data), onSuccess: done('Usuário atualizado'), onError: fail });
  const remove = useMutation({ mutationFn: (id) => base44.users.delete(id), onSuccess: done('Usuário excluído'), onError: fail });
  const uploadSig = useMutation({ mutationFn: ({ id, file }) => base44.users.uploadSignature(id, file), onSuccess: done('Assinatura atualizada'), onError: fail });
  const removeSig = useMutation({ mutationFn: (id) => base44.users.removeSignature(id), onSuccess: done('Assinatura removida'), onError: fail });

  const sorted = useMemo(() => {
    const order = { pendente: 0, ativo: 1, inativo: 2 };
    return [...users].sort((a, b) => (order[a.status] - order[b.status]) || a.name.localeCompare(b.name, 'pt-BR'));
  }, [users]);

  const pending = users.filter(u => u.status === 'pendente').length;
  const swWithoutSignature = users.filter(u => u.status === 'ativo' && u.role === 'assistente_social' && !u.signature_url).length;

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-slate-50">
        <PageHeader icon={UsersRound} title="Usuários" />
        <div className="max-w-md mx-auto mt-16 text-center text-slate-500">
          <ShieldAlert className="h-10 w-10 mx-auto mb-2 text-slate-300" />
          Apenas o administrador acessa esta tela.
        </div>
      </div>
    );
  }

  const onFile = (u, file) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type)) return toast.error('Envie uma imagem PNG (ou JPG)');
    uploadSig.mutate({ id: u.id, file });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/30">
      <PageHeader icon={UsersRound} title="Usuários" subtitle="Acessos e assinaturas do Serviço Social" />

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-4">
        <LogoCard />
        <BackupCard />
        {(pending > 0 || swWithoutSignature > 0) && (
          <div className="flex flex-wrap gap-2">
            {pending > 0 && <Badge className="bg-amber-100 text-amber-800 border-0">{pending} cadastro(s) aguardando aprovação</Badge>}
            {swWithoutSignature > 0 && <Badge className="bg-red-100 text-red-700 border-0">{swWithoutSignature} assistente(s) social(is) sem assinatura</Badge>}
          </div>
        )}

        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-teal-600" /></div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {sorted.map(u => {
              const st = STATUS[u.status] || STATUS.inativo;
              const isMe = u.id === me?.id;
              const signer = u.role === 'assistente_social' || u.role === 'admin';
              return (
                <Card key={u.id} className={`p-5 border-0 shadow-md space-y-4 ${u.status === 'pendente' ? 'ring-2 ring-amber-300' : ''}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-900 truncate">{u.name} {isMe && <span className="text-xs font-normal text-slate-400">(você)</span>}</h3>
                      <p className="text-sm text-slate-500">usuário: {u.username}</p>
                    </div>
                    <Badge className={`${st.cls} border-0 shrink-0`}>{st.label}</Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-xs text-slate-500">Perfil</Label>
                      <Select value={u.role} disabled={isMe} onValueChange={(v) => update.mutate({ id: u.id, data: { role: v } })}>
                        <SelectTrigger className="mt-1 h-8"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {Object.entries(ROLES).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label className="text-xs text-slate-500">CRESS</Label>
                      <Input className="mt-1 h-8" value={cressEdit[u.id] ?? u.cress}
                        onChange={(e) => setCressEdit(c => ({ ...c, [u.id]: e.target.value }))}
                        onBlur={() => { if ((cressEdit[u.id] ?? u.cress) !== u.cress) update.mutate({ id: u.id, data: { cress: cressEdit[u.id] } }); }} />
                    </div>
                  </div>

                  {signer && (
                    <div>
                      <Label className="text-xs text-slate-500 flex items-center gap-1"><PenLine className="h-3 w-3" /> Assinatura e carimbo (imagem PNG)</Label>
                      <div className="mt-1 h-28 rounded-lg border border-dashed border-slate-300 bg-[repeating-conic-gradient(#f1f5f9_0%_25%,#fff_0%_50%)] bg-[length:16px_16px] flex items-center justify-center overflow-hidden">
                        {u.signature_url
                          ? <img src={u.signature_url} alt="Assinatura" className="max-h-24 max-w-full object-contain" />
                          : <span className="text-xs text-red-500 flex items-center gap-1"><ImageOff className="h-4 w-4" /> Sem assinatura — não pode assinar termos</span>}
                      </div>
                      <div className="flex gap-2 mt-2">
                        <input type="file" accept="image/png,image/jpeg" className="hidden" ref={el => { fileRefs.current[u.id] = el; }}
                          onChange={(e) => { onFile(u, e.target.files?.[0]); e.target.value = ''; }} />
                        <Button size="sm" variant="outline" className="gap-1.5" disabled={uploadSig.isPending} onClick={() => fileRefs.current[u.id]?.click()}>
                          {uploadSig.isPending && uploadSig.variables?.id === u.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                          {u.signature_url ? 'Trocar imagem' : 'Enviar PNG'}
                        </Button>
                        {u.signature_url && (
                          <Button size="sm" variant="ghost" className="text-red-600" onClick={() => { if (confirm('Remover a assinatura? Termos já assinados não são afetados.')) removeSig.mutate(u.id); }}>
                            Remover
                          </Button>
                        )}
                      </div>
                    </div>
                  )}

                  {u.role !== 'admin' && (
                    <div className="rounded-lg border border-slate-200 p-3">
                      <Label className="text-xs text-slate-500 flex items-center gap-1 mb-2"><LayoutGrid className="h-3 w-3" /> Telas que este usuário pode acessar</Label>
                      {(() => {
                        const current = pagesEdit[u.id] ?? (u.allowed_pages == null ? MANAGEABLE_KEYS : u.allowed_pages);
                        const toggle = (key) => {
                          const next = current.includes(key) ? current.filter(k => k !== key) : [...current, key];
                          setPagesEdit(p => ({ ...p, [u.id]: next }));
                        };
                        const dirty = JSON.stringify([...current].sort()) !== JSON.stringify([...(u.allowed_pages == null ? MANAGEABLE_KEYS : u.allowed_pages)].sort());
                        return (
                          <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {MANAGEABLE_PAGES.map(pg => (
                                <label key={pg.key} className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                                  <Checkbox checked={current.includes(pg.key)} onCheckedChange={() => toggle(pg.key)} />
                                  {pg.label}
                                </label>
                              ))}
                            </div>
                            <div className="flex items-center gap-2 mt-2">
                              <button type="button" className="text-xs text-teal-700 hover:underline" onClick={() => setPagesEdit(p => ({ ...p, [u.id]: MANAGEABLE_KEYS }))}>marcar todas</button>
                              <button type="button" className="text-xs text-slate-500 hover:underline" onClick={() => setPagesEdit(p => ({ ...p, [u.id]: [] }))}>limpar</button>
                              {dirty && (
                                <Button size="sm" className="ml-auto bg-teal-600 hover:bg-teal-700 h-7 gap-1.5"
                                  onClick={() => update.mutate({ id: u.id, data: { allowed_pages: current } }, { onSuccess: () => setPagesEdit(p => { const n = { ...p }; delete n[u.id]; return n; }) })}>
                                  <Check className="h-3.5 w-3.5" /> Salvar telas
                                </Button>
                              )}
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-100">
                    {u.status === 'pendente' && (
                      <Button size="sm" className="bg-teal-600 hover:bg-teal-700 gap-1.5" onClick={() => update.mutate({ id: u.id, data: { status: 'ativo' } })}>
                        <Check className="h-4 w-4" /> Aprovar
                      </Button>
                    )}
                    {u.status === 'ativo' && !isMe && (
                      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => update.mutate({ id: u.id, data: { status: 'inativo' } })}>
                        <Ban className="h-4 w-4" /> Desativar
                      </Button>
                    )}
                    {u.status === 'inativo' && (
                      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => update.mutate({ id: u.id, data: { status: 'ativo' } })}>
                        <RotateCcw className="h-4 w-4" /> Reativar
                      </Button>
                    )}
                    <Button size="sm" variant="outline" className="gap-1.5" onClick={() => { setPwUser(u); setNewPw(''); }}>
                      <KeyRound className="h-4 w-4" /> Nova senha
                    </Button>
                    {!isMe && (
                      <Button size="sm" variant="outline" className="gap-1.5 text-red-600 hover:bg-red-50 ml-auto"
                        onClick={() => { if (confirm(`Excluir o usuário ${u.name}? Documentos já assinados por ele continuam válidos.`)) remove.mutate(u.id); }}>
                        <Trash2 className="h-4 w-4" /> {u.status === 'pendente' ? 'Recusar' : 'Excluir'}
                      </Button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </main>

      <Dialog open={!!pwUser} onOpenChange={(o) => !o && setPwUser(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Definir nova senha</DialogTitle>
            <DialogDescription>{pwUser?.name}</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); update.mutate({ id: pwUser.id, data: { password: newPw } }, { onSuccess: () => setPwUser(null) }); }} className="space-y-4">
            <div>
              <Label>Nova senha (mín. 6 caracteres)</Label>
              <Input className="mt-1.5" type="password" minLength={6} required value={newPw} onChange={(e) => setNewPw(e.target.value)} />
            </div>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setPwUser(null)}>Cancelar</Button>
              <Button type="submit" className="bg-teal-600 hover:bg-teal-700">Salvar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
