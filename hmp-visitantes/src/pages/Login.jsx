import { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Hospital, Loader2, LogIn, UserPlus, CheckCircle2, AlertCircle } from "lucide-react";

const ROLES = [
  ['assistente_social', 'Assistente Social'],
  ['portaria', 'Portaria'],
  ['enfermagem', 'Enfermagem'],
];

export default function Login() {
  const { login } = useAuth();
  const [tab, setTab] = useState('entrar');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [form, setForm] = useState({ username: '', password: '', name: '', confirm: '', role: 'assistente_social', cress: '' });
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const switchTab = (t) => { setTab(t); setError(''); setSuccess(''); };

  const doLogin = async (e) => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      await login(form.username, form.password);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const doRegister = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password !== form.confirm) return setError('As senhas não conferem');
    setLoading(true);
    try {
      const r = await base44.auth.register({
        name: form.name, username: form.username, password: form.password, role: form.role, cress: form.cress,
      });
      setSuccess(r.message);
      setTab('entrar');
      setForm(f => ({ ...f, password: '', confirm: '' }));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-teal-50/40 flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          <div className="h-14 w-14 mx-auto rounded-2xl bg-gradient-to-br from-teal-500 to-teal-600 flex items-center justify-center shadow-lg shadow-teal-500/30">
            <Hospital className="h-7 w-7 text-white" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Acompanha<span className="text-teal-600">HMP</span></h1>
            <p className="text-sm text-slate-500">Visitantes e Acompanhantes • Hospital Memorial de Pernambuco</p>
          </div>
        </div>

        <Card className="p-6 border-0 shadow-xl">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 mb-6">
            {[['entrar', 'Entrar'], ['cadastro', 'Criar conta']].map(([v, l]) => (
              <button key={v} type="button" onClick={() => switchTab(v)}
                className={`rounded-md py-1.5 text-sm font-medium transition ${tab === v ? 'bg-white shadow text-slate-900' : 'text-slate-500 hover:text-slate-700'}`}>
                {l}
              </button>
            ))}
          </div>

          {success && (
            <div className="mb-4 flex gap-2 rounded-lg bg-teal-50 border border-teal-200 px-3 py-2 text-sm text-teal-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" /> {success}
            </div>
          )}
          {error && (
            <div className="mb-4 flex gap-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /> {error}
            </div>
          )}

          {tab === 'entrar' ? (
            <form onSubmit={doLogin} className="space-y-4">
              <div>
                <Label htmlFor="login-user">Usuário</Label>
                <Input id="login-user" className="mt-1.5" autoFocus autoComplete="username" required value={form.username} onChange={(e) => set('username', e.target.value)} />
              </div>
              <div>
                <Label htmlFor="login-pass">Senha</Label>
                <Input id="login-pass" className="mt-1.5" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => set('password', e.target.value)} />
              </div>
              <Button type="submit" className="w-full bg-teal-600 hover:bg-teal-700" disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />} Entrar
              </Button>
            </form>
          ) : (
            <form onSubmit={doRegister} className="space-y-4">
              <div>
                <Label htmlFor="reg-name">Nome completo *</Label>
                <Input id="reg-name" className="mt-1.5" required value={form.name} onChange={(e) => set('name', e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Função *</Label>
                  <Select value={form.role} onValueChange={(v) => set('role', v)}>
                    <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {ROLES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="reg-cress">CRESS {form.role === 'assistente_social' && '*'}</Label>
                  <Input id="reg-cress" className="mt-1.5" required={form.role === 'assistente_social'} value={form.cress} onChange={(e) => set('cress', e.target.value)} />
                </div>
              </div>
              <div>
                <Label htmlFor="reg-user">Usuário (para entrar) *</Label>
                <Input id="reg-user" className="mt-1.5" required autoComplete="username" value={form.username} onChange={(e) => set('username', e.target.value)} placeholder="ex: fernanda.costa" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="reg-pass">Senha *</Label>
                  <Input id="reg-pass" className="mt-1.5" type="password" required minLength={6} autoComplete="new-password" value={form.password} onChange={(e) => set('password', e.target.value)} />
                </div>
                <div>
                  <Label htmlFor="reg-confirm">Confirmar *</Label>
                  <Input id="reg-confirm" className="mt-1.5" type="password" required minLength={6} autoComplete="new-password" value={form.confirm} onChange={(e) => set('confirm', e.target.value)} />
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Depois do cadastro, o administrador aprova o acesso e, para assistentes sociais, adiciona a imagem da assinatura com carimbo.
              </p>
              <Button type="submit" className="w-full bg-teal-600 hover:bg-teal-700" disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />} Criar conta
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}
