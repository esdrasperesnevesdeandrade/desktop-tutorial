import { useMemo, useState } from 'react';
import { db } from '../../data/index.js';
import { useDados } from '../../useDados.js';
import { idsEmConflito, validarPlantao } from '../../lib/escala.js';
import { dataCurta, hora, inicioDaSemana, mesmoDia, paraInputLocal } from '../../lib/formato.js';

function plantaoVazio(dia) {
  const ini = new Date(dia); ini.setHours(7, 0, 0, 0);
  const fim = new Date(dia); fim.setHours(19, 0, 0, 0);
  return { profissional_id: '', unidade_id: '', setor: '', inicio: paraInputLocal(ini), fim: paraInputLocal(fim) };
}

export default function Escala() {
  const { profissionais, unidades, plantoes, recarregar } = useDados();
  const [semana, setSemana] = useState(() => inicioDaSemana());
  const [filtroUnidade, setFiltroUnidade] = useState('');
  const [form, setForm] = useState(() => plantaoVazio(new Date()));
  const [erros, setErros] = useState([]);
  const [aviso, setAviso] = useState('');

  const dias = useMemo(() => Array.from({ length: 7 }, (_, i) => { const d = new Date(semana); d.setDate(d.getDate() + i); return d; }), [semana]);
  const ativos = profissionais.filter((p) => p.ativo !== false);
  const visiveis = plantoes.filter((p) => p.status !== 'cancelado' && (!filtroUnidade || p.unidade_id === filtroUnidade));
  const conflitos = idsEmConflito(plantoes);
  const nomeUnidade = (id) => unidades.find((u) => u.id === id)?.nome || '—';

  const mudarSemana = (n) => { const d = new Date(semana); d.setDate(d.getDate() + 7 * n); setSemana(d); };
  const editar = (p) => { setForm({ ...p, inicio: paraInputLocal(p.inicio), fim: paraInputLocal(p.fim) }); setErros([]); setAviso(''); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const campo = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const salvar = async (e) => {
    e.preventDefault();
    const registro = { ...form, inicio: new Date(form.inicio).toISOString(), fim: new Date(form.fim).toISOString(), status: 'agendado' };
    const problemas = validarPlantao(registro, plantoes);
    setErros(problemas);
    if (problemas.length) return;
    try {
      const { id, ...campos } = registro;
      if (id) await db.atualizar('plantoes', id, campos); else await db.inserir('plantoes', campos);
      setAviso(id ? 'Plantão atualizado.' : 'Plantão incluído na escala.');
      setForm({ ...plantaoVazio(new Date(form.inicio)), profissional_id: '', unidade_id: form.unidade_id, setor: form.setor });
      await recarregar();
    } catch (err) { setErros([err.message]); }
  };

  const cancelar = async () => {
    if (!form.id || !confirm('Cancelar este plantão? Ele sai da escala e do repasse.')) return;
    await db.atualizar('plantoes', form.id, { status: 'cancelado' });
    setForm(plantaoVazio(new Date())); setAviso('Plantão cancelado.');
    await recarregar();
  };

  return (
    <div className="pilha">
      <h1>Escala</h1>

      <form className="cartao pilha" style={{ gap: 14 }} onSubmit={salvar}>
        <h2>{form.id ? 'Editar plantão' : 'Novo plantão'}</h2>
        <div className="formulario">
          <label className="campo">Profissional
            <select value={form.profissional_id} onChange={campo('profissional_id')} required>
              <option value="">Escolha…</option>
              {ativos.map((p) => <option key={p.id} value={p.id}>{p.nome} · {p.categoria}</option>)}
            </select>
          </label>
          <label className="campo">Unidade
            <select value={form.unidade_id} onChange={campo('unidade_id')} required>
              <option value="">Escolha…</option>
              {unidades.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </select>
          </label>
          <label className="campo">Setor<input value={form.setor || ''} onChange={campo('setor')} placeholder="Ex.: UTI Adulto" /></label>
          <label className="campo">Início<input type="datetime-local" value={form.inicio} onChange={campo('inicio')} required /></label>
          <label className="campo">Fim<input type="datetime-local" value={form.fim} onChange={campo('fim')} required /></label>
        </div>
        {erros.length > 0 && <p className="erros" role="alert">{erros.join(' ')}</p>}
        {aviso && <p className="sucesso" role="status">{aviso}</p>}
        <div className="linha">
          <button className="botao primario">{form.id ? 'Salvar alterações' : 'Adicionar à escala'}</button>
          {form.id && <button type="button" className="botao perigo" onClick={cancelar}>Cancelar plantão</button>}
          {form.id && <button type="button" className="botao" onClick={() => setForm(plantaoVazio(new Date()))}>Novo plantão</button>}
        </div>
      </form>

      <section className="pilha" style={{ gap: 12 }}>
        <div className="linha entre">
          <h2>Semana de {dias[0].toLocaleDateString('pt-BR')} a {dias[6].toLocaleDateString('pt-BR')}</h2>
          <div className="linha">
            <label className="campo" style={{ flexDirection: 'row', alignItems: 'center' }}>
              <span className="mudo">Unidade</span>
              <select value={filtroUnidade} onChange={(e) => setFiltroUnidade(e.target.value)}>
                <option value="">Todas</option>
                {unidades.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
              </select>
            </label>
            <button className="botao pequeno" onClick={() => mudarSemana(-1)} aria-label="Semana anterior">‹ Anterior</button>
            <button className="botao pequeno" onClick={() => setSemana(inicioDaSemana())}>Hoje</button>
            <button className="botao pequeno" onClick={() => mudarSemana(1)} aria-label="Próxima semana">Próxima ›</button>
          </div>
        </div>
        <div className="tabela-caixa">
          <table className="tabela" style={{ minWidth: 980 }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: '16%' }}>Profissional</th>
                {dias.map((d) => <th scope="col" key={d.toISOString()} style={{ width: '12%', color: mesmoDia(d, new Date()) ? 'var(--ambar-escuro)' : undefined }}>{dataCurta(d)}</th>)}
              </tr>
            </thead>
            <tbody>
              {ativos.map((prof) => (
                <tr key={prof.id}>
                  <th scope="row">{prof.nome}<br /><span className="mudo" style={{ fontWeight: 400, fontSize: 12 }}>{prof.categoria}</span></th>
                  {dias.map((d) => {
                    const doDia = visiveis.filter((p) => p.profissional_id === prof.id && mesmoDia(p.inicio, d));
                    return (
                      <td key={d.toISOString()}>
                        {doDia.length === 0 ? <br /> : doDia.map((p) => {
                          const noite = new Date(p.inicio).getHours() >= 18;
                          const cls = conflitos.has(p.id) ? 'chip conflito' : noite ? 'chip noite' : 'chip';
                          return (
                            <button key={p.id} className={cls} onClick={() => editar(p)} title="Editar plantão">
                              {conflitos.has(p.id) ? 'Conflito · ' : ''}{hora(p.inicio)}–{hora(p.fim)}
                              <small>{nomeUnidade(p.unidade_id)}</small>
                            </button>
                          );
                        })}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mudo">Clique em um plantão para editar ou cancelar. Plantões noturnos aparecem em grafite; conflitos em vermelho.</p>
      </section>
    </div>
  );
}
