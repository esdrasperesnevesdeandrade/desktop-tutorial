import { Link } from 'react-router-dom';
import { useDados } from '../../useDados.js';
import { idsEmConflito } from '../../lib/escala.js';
import { calcularRepasse, plantoesDoMes } from '../../lib/repasse.js';
import { hora, mesAtual, mesmoDia, moeda } from '../../lib/formato.js';

export default function Painel() {
  const { profissionais, unidades, plantoes, registros_ponto } = useDados();
  const mes = mesAtual();
  const doMes = plantoesDoMes(plantoes, mes);
  const conflitos = idsEmConflito(plantoes.filter((p) => new Date(p.fim) > new Date()));
  const repasse = calcularRepasse({ mes, profissionais, plantoes, registros: registros_ponto });
  const confirmados = repasse.linhas.reduce((s, l) => s + l.confirmados, 0);
  const pendencias = repasse.linhas.reduce((s, l) => s + l.pendentes.length, 0);
  const hoje = plantoes
    .filter((p) => p.status !== 'cancelado' && (mesmoDia(p.inicio, new Date()) || (new Date(p.inicio) < new Date() && new Date(p.fim) > new Date())))
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
  const nome = (lista, id) => lista.find((x) => x.id === id)?.nome || '—';
  const situacao = (p) => {
    const regs = registros_ponto.filter((r) => r.plantao_id === p.id);
    if (regs.some((r) => r.tipo === 'saida')) return <span className="etiqueta ok">Concluído</span>;
    if (regs.some((r) => r.tipo === 'entrada')) return <span className="etiqueta ok">Em andamento</span>;
    if (new Date(p.inicio) < new Date()) return <span className="etiqueta erro">Sem entrada</span>;
    return <span className="etiqueta neutra">Aguardando</span>;
  };

  return (
    <div className="pilha">
      <div>
        <p className="mudo">{new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</p>
        <h1>Visão geral</h1>
      </div>
      <div className="grade-kpi">
        <div className="cartao"><p className="kpi-rotulo">Plantões no mês</p><p className="kpi-valor">{doMes.length}</p><p className="kpi-nota" style={{ color: 'var(--verde)' }}>{confirmados} confirmados pelo ponto</p></div>
        <div className="cartao"><p className="kpi-rotulo">Pendências de ponto</p><p className="kpi-valor" style={{ color: pendencias ? 'var(--ambar-escuro)' : undefined }}>{pendencias}</p><p className="kpi-nota mudo">Plantões passados sem entrada ou saída</p></div>
        <div className="cartao"><p className="kpi-rotulo">Conflitos na escala</p><p className="kpi-valor" style={{ color: conflitos.size ? 'var(--vermelho)' : undefined }}>{conflitos.size / 2}</p><p className="kpi-nota mudo">{conflitos.size ? <Link to="/escala">Resolver na escala</Link> : 'Nenhum conflito'}</p></div>
        <div className="cartao escuro"><p className="kpi-rotulo">Repasse previsto no mês</p><p className="kpi-valor" style={{ color: 'var(--ambar)' }}>{moeda(repasse.total)}</p><p className="kpi-nota kpi-rotulo">Só plantões confirmados</p></div>
      </div>
      <section className="pilha" style={{ gap: 12 }}>
        <h2>Plantões de hoje</h2>
        {hoje.length === 0 ? <p className="mudo">Nenhum plantão hoje.</p> : (
          <div className="tabela-caixa">
            <table className="tabela" style={{ minWidth: 640 }}>
              <thead><tr><th scope="col" style={{ width: '28%' }}>Profissional</th><th scope="col" style={{ width: '28%' }}>Unidade</th><th scope="col" style={{ width: '24%' }}>Horário</th><th scope="col" style={{ width: '20%' }}>Situação</th></tr></thead>
              <tbody>
                {hoje.map((p) => (
                  <tr key={p.id}>
                    <th scope="row">{nome(profissionais, p.profissional_id)}</th>
                    <td>{nome(unidades, p.unidade_id)}{p.setor ? ` · ${p.setor}` : ''}</td>
                    <td>{hora(p.inicio)} – {hora(p.fim)}</td>
                    <td>{situacao(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
