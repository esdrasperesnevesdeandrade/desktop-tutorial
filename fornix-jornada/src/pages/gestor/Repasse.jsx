import { useState } from 'react';
import { useDados } from '../../useDados.js';
import { calcularRepasse, repasseParaCsv } from '../../lib/repasse.js';
import { dataHora, mesAtual, moeda } from '../../lib/formato.js';

export default function Repasse() {
  const { profissionais, plantoes, registros_ponto, unidades } = useDados();
  const [mes, setMes] = useState(mesAtual());
  const r = calcularRepasse({ mes, profissionais, plantoes, registros: registros_ponto });
  const pendentes = r.linhas.flatMap((l) => l.pendentes.map((p) => ({ ...p, prof: l.profissional.nome })));

  const exportar = () => {
    const blob = new Blob(['﻿' + repasseParaCsv(r)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `repasse-${mes}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="pilha">
      <div className="linha entre">
        <h1>Repasse</h1>
        <div className="linha">
          <label className="campo" style={{ flexDirection: 'row', alignItems: 'center' }}><span className="mudo">Mês</span><input type="month" value={mes} onChange={(e) => setMes(e.target.value)} /></label>
          <button className="botao primario" onClick={exportar} disabled={!r.linhas.length}>Exportar planilha (CSV)</button>
        </div>
      </div>
      <p className="mudo">Regra desta versão: paga as horas da escala de cada plantão com entrada e saída registradas, limitado ao horário escalado. Plantão sem ponto completo fica pendente até ser resolvido.</p>
      <div className="tabela-caixa">
        <table className="tabela" style={{ minWidth: 800 }}>
          <thead><tr>
            <th scope="col" style={{ width: '28%' }}>Profissional</th><th scope="col" style={{ width: '12%' }} className="num">Plantões</th><th scope="col" style={{ width: '12%' }} className="num">Confirmados</th>
            <th scope="col" style={{ width: '12%' }} className="num">Horas</th><th scope="col" style={{ width: '18%' }} className="num">Valor</th><th scope="col" style={{ width: '18%' }}>Situação</th>
          </tr></thead>
          <tbody>
            {r.linhas.length === 0 && <tr><td colSpan={6} className="mudo">Nenhum plantão neste mês.</td></tr>}
            {r.linhas.map((l) => (
              <tr key={l.profissional.id}>
                <th scope="row">{l.profissional.nome}<br /><span className="mudo" style={{ fontWeight: 400, fontSize: 12 }}>{l.profissional.categoria} · {moeda(l.profissional.valor_hora)}/h</span></th>
                <td className="num">{l.plantoes}</td><td className="num">{l.confirmados}</td><td className="num">{l.horas.toLocaleString('pt-BR')}h</td>
                <td className="num" style={{ fontWeight: 600 }}>{moeda(l.valor)}</td>
                <td>{l.pendentes.length ? <span className="etiqueta aviso">{l.pendentes.length} pendência{l.pendentes.length > 1 ? 's' : ''}</span> : <span className="etiqueta ok">Conferido</span>}</td>
              </tr>
            ))}
          </tbody>
          <tfoot><tr><th scope="row">Total</th><td><br /></td><td><br /></td><td><br /></td><td className="num">{moeda(r.total)}</td><td><br /></td></tr></tfoot>
        </table>
      </div>
      {pendentes.length > 0 && (
        <section className="pilha" style={{ gap: 12 }}>
          <h2>Pendências de ponto</h2>
          <div className="tabela-caixa">
            <table className="tabela" style={{ minWidth: 600 }}>
              <thead><tr><th scope="col" style={{ width: '34%' }}>Profissional</th><th scope="col" style={{ width: '33%' }}>Plantão</th><th scope="col" style={{ width: '33%' }}>Unidade</th></tr></thead>
              <tbody>
                {pendentes.map((p) => (
                  <tr key={p.id}><th scope="row">{p.prof}</th><td>{dataHora(p.inicio)} – {dataHora(p.fim)}</td><td>{unidades.find((u) => u.id === p.unidade_id)?.nome}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
