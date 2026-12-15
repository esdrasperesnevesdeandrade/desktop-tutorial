import { createClient } from '@supabase/supabase-js';

export function criarSupabase(url, chave) {
  const sb = createClient(url, chave);
  const ok = ({ data, error }) => {
    if (error) throw new Error(error.message);
    return data;
  };
  return {
    modo: 'supabase',
    async listar(tabela) {
      return ok(await sb.from(tabela).select('*'));
    },
    async inserir(tabela, obj) {
      return ok(await sb.from(tabela).insert(obj).select().single());
    },
    async atualizar(tabela, id, campos) {
      ok(await sb.from(tabela).update(campos).eq('id', id));
    },
    async remover(tabela, id) {
      ok(await sb.from(tabela).delete().eq('id', id));
    },
    async usuarioAtual() {
      const { data } = await sb.auth.getUser();
      if (!data.user) return null;
      const perfil = ok(await sb.from('perfis').select('*').eq('id', data.user.id).maybeSingle());
      if (!perfil) return { id: data.user.id, email: data.user.email, nome: data.user.email, papel: 'sem_acesso' };
      return { id: data.user.id, email: data.user.email, ...perfil };
    },
    async entrar(email, senha) {
      ok(await sb.auth.signInWithPassword({ email, password: senha }));
      return this.usuarioAtual();
    },
    async sair() {
      await sb.auth.signOut();
    },
  };
}
