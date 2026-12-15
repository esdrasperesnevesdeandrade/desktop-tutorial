import { useState } from 'react';
import { db } from '../../data/index.js';
import { useDados } from '../../useDados.js';
import { moeda } from '../../lib/formato.js';

const CATEGORIAS = ['Médico', 'Enfermeiro', 'Técnico de enfermagem', 'Fisioterapeuta', 'Outro'];
const vazio = { nome: '', categoria: 'Médico', registro: '', email: '', valor_hora: '' };

export default function Profissionais() {
  const { profissionais, recarregar } = useDados();
  const [form, setForm] = useState(vazio);
  const [erro, setErro] = useState('');
  const campo = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const salvar = async (e) => {
    e.preventDefault();
    const valor = Number(String(form.valor_hora).replace(',', '.'));
    if (!form.nome.trim()) return setErro('Informe o nome.');
    if (!(valor >= 0)) return setErro('Valor por hora inválido.');
    const { id, ...campos } = { ...form, nome: form.nome.trim(), email: form.email.trim().toLowerCase(), valor_hora: valor, ativo: form.ativo ?? true };
    try {
      if (id) await db.atualizar('profissionais', id, campos); else await db.inserir('profissionais', campos);
      setForm(vazio); setErro('');
      await recarregar();
    } catch (err) { setErro(err.message); }
  };

  const alternarAtivo = async (p) => {
    await db.atualizar('profissionais', p.id, { ativo: p.ativo === false });
    await recarregar();
  };

  const lista = [...profissionais].sort((a, b) => a.nome.localeCompare(b.nome));

  return (
    <div className="pilha">
      <h1>Profissionais</h1>
      <form className="cartao pilha" style={{ gap: 14 }} onSubmit={salvar}>
        <h2>{form.id ? `Editar ${form.nome}` : 'Cadastrar profissional'}</h2>
        <div className="formulario">
          <label className="campo">Nome<input value={form.nome} onChange={campo('nome')} required /></label>
          <label className="campo">Categoria
            <select value={form.categoria} onChange={campo('categoria')}>{CATEGORIAS.map((c) => <option key={c}>{c}</option>)}</select>
          </label>
          <label className="campo">Registro (CRM, COREN…)<input value={form.registro || ''} onChange={campo('registro')} /></label>
          <label className="campo">E-mail<input type="email" value={form.email || ''} onChange={campo('email')} /></label>
          <label className="campo">Valor por hora (R$)<input inputMode="decimal" value={form.valor_hora} onChange={campo('valor_hora')} required /></label>
        </div>
        {erro && <p className="erros" role="alert">{erro}</p>}
        <div className="linha">
          <button className="botao primario">{form.id ? 'Salvar' : 'Cadastrar'}</button>
          {form.id && <button type="button" className="botao" onClick={() => setForm(vazio)}>Cancelar edição</button>}
        </div>
      </form>
      <div className="tabela-caixa">
        <table className="tabela" style={{ minWidth: 760 }}>
          <thead><tr>
            <th scope="col" style={{ width: '26%' }}>Nome</th><th scope="col" style={{ width: '20%' }}>Categoria</th><th scope="col" style={{ width: '16%' }}>Registro</th>
            <th scope="col" style={{ width: '14%' }} className="num">Valor/hora</th><th scope="col" style={{ width: '10%' }}>Situação</th><th scope="col" style={{ width: '14%' }}>Ações</th>
          </tr></thead>
          <tbody>
            {lista.map((p) => (
              <tr key={p.id}>
                <th scope="row">{p.nome}<br /><span className="mudo" style={{ fontWeight: 400, fontSize: 12 }}>{p.email}</span></th>
                <td>{p.categoria}</td><td>{p.registro}</td><td className="num">{moeda(p.valor_hora)}</td>
                <td>{p.ativo === false ? <span className="etiqueta neutra">Inativo</span> : <span className="etiqueta ok">Ativo</span>}</td>
                <td><div className="linha" style={{ gap: 6 }}>
                  <button className="botao pequeno" onClick={() => setForm({ ...p, valor_hora: String(p.valor_hora) })}>Editar</button>
                  <button className="botao pequeno" onClick={() => alternarAtivo(p)}>{p.ativo === false ? 'Reativar' : 'Desativar'}</button>
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
