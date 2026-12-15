import { useState } from 'react';
import { useDados } from '../../useDados.js';
import { calcularRepasse } from '../../lib/repasse.js';
import { dataCurta, hora, mesAtual, moeda } from '../../lib/formato.js';

export default function MeuRepasse() {
  const { profissionais, plantoes, registros_ponto, usuario } = useDados();
  const [mes, setMes] = useState(mesAtual());
  const eu = profissionais.filter((p) => p.id === usuario.profissional_id);
  const linha = calcularRepasse({ mes, profissionais: eu, plantoes, registros: registros_ponto }).linhas[0];

  return (
    <>
      <div className="linha entre">
        <h1 style={{ fontSize: 22 }}>Meu repasse</h1>
        <label className="campo"><span className="mudo" style={{ fontWeight: 400 }}>Mês</span><input type="month" value={mes} onChange={(e) => setMes(e.target.value)} /></label>
      </div>
      {!linha ? <p className="cartao mudo">Nenhum plantão neste mês.</p> : (
        <>
          <div className="cartao escuro">
            <p className="kpi-rotulo">Valor confirmado no mês</p>
            <p className="kpi-valor" style={{ color: 'var(--ambar)' }}>{moeda(linha.valor)}</p>
            <p className="kpi-nota kpi-rotulo">{linha.confirmados} de {linha.plantoes} plantões confirmados · {linha.horas.toLocaleString('pt-BR')}h</p>
          </div>
          {linha.pendentes.length > 0 && (
            <div className="cartao pilha" style={{ gap: 8 }}>
              <h2 style={{ fontSize: 16 }}>Pendências</h2>
              <p className="mudo">Estes plantões não têm entrada ou saída registrada e ainda não entram no valor. Fale com a gestão.</p>
              {linha.pendentes.map((p) => <p key={p.id} style={{ margin: 0, fontSize: 14, textTransform: 'capitalize' }}>{dataCurta(p.inicio)} · {hora(p.inicio)}–{hora(p.fim)}</p>)}
            </div>
          )}
          <p className="mudo">Valor estimado a partir do ponto. O valor final é o do fechamento feito pela gestão.</p>
        </>
      )}
    </>
  );
}
