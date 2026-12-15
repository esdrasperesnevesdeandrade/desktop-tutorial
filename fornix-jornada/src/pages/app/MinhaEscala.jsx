import { Link, useOutletContext } from 'react-router-dom';
import { useDados } from '../../useDados.js';
import { meusPlantoes } from './comum.js';
import { dataCurta, hora, mesmoDia } from '../../lib/formato.js';

function tempoAte(d) {
  const min = Math.round((new Date(d) - new Date()) / 60000);
  if (min <= 0) return 'agora';
  const h = Math.floor(min / 60);
  return h > 0 ? `em ${h}h ${min % 60}min` : `em ${min} min`;
}

export default function MinhaEscala() {
  const { plantoes, unidades, registros_ponto, usuario } = useDados();
  const { aoSair } = useOutletContext();
  const meus = meusPlantoes(plantoes, usuario);
  const futuros = meus.filter((p) => new Date(p.fim) > new Date());
  const proximo = futuros[0];
  const unidade = (id) => unidades.find((u) => u.id === id)?.nome || '—';
  const situacao = (p) => {
    const regs = registros_ponto.filter((r) => r.plantao_id === p.id);
    if (regs.some((r) => r.tipo === 'saida')) return <span className="etiqueta ok">Concluído</span>;
    if (regs.some((r) => r.tipo === 'entrada')) return <span className="etiqueta ok">Em andamento</span>;
    return <span className="etiqueta neutra">Agendado</span>;
  };

  return (
    <>
      <div className="linha entre">
        <div>
          <p className="mudo">{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 style={{ fontSize: 22 }}>Olá, {usuario.nome?.split(' ')[0]}</h1>
        </div>
        <button className="botao pequeno" onClick={aoSair}>Sair</button>
      </div>

      {proximo ? (
        <div className="cartao escuro pilha" style={{ gap: 10, borderRadius: 22 }}>
          <div className="linha entre">
            <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--ambar)' }}>
              {new Date(proximo.inicio) < new Date() ? 'Plantão em andamento' : 'Próximo plantão'}
            </span>
            <span style={{ fontSize: 12, background: 'var(--grafite-2)', borderRadius: 999, padding: '4px 10px' }}>
              {mesmoDia(proximo.inicio, new Date()) ? 'hoje' : dataCurta(proximo.inicio)} · {tempoAte(proximo.inicio)}
            </span>
          </div>
          <p style={{ margin: 0, fontFamily: 'var(--titulo)', fontSize: 28, fontWeight: 800 }}>{hora(proximo.inicio)} – {hora(proximo.fim)}</p>
          <p style={{ margin: 0, color: '#D9D4C8', fontSize: 14 }}>{unidade(proximo.unidade_id)}{proximo.setor ? ` · ${proximo.setor}` : ''}</p>
          <Link to="/ponto" className="botao primario" style={{ marginTop: 6 }}>Bater ponto</Link>
        </div>
      ) : <p className="cartao mudo">Você não tem plantões futuros na escala.</p>}

      <section className="pilha" style={{ gap: 10 }}>
        <h2 style={{ fontSize: 16 }}>Próximos plantões</h2>
        {futuros.slice(proximo ? 1 : 0, 12).map((p) => (
          <div key={p.id} className="cartao linha" style={{ padding: '12px 14px', flexWrap: 'nowrap' }}>
            <div style={{ width: 64, fontSize: 12, color: 'var(--texto-2)', textTransform: 'capitalize' }}>{dataCurta(p.inicio)}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ margin: 0, fontWeight: 600, fontSize: 14 }}>{hora(p.inicio)} – {hora(p.fim)}</p>
              <p className="mudo" style={{ fontSize: 13 }}>{unidade(p.unidade_id)}{p.setor ? ` · ${p.setor}` : ''}</p>
            </div>
            {situacao(p)}
          </div>
        ))}
        {futuros.length <= 1 && <p className="mudo">Nada mais na escala por enquanto.</p>}
      </section>
    </>
  );
}
