import { useState } from 'react';
import { useDados } from '../../useDados.js';
import { dataHora, paraInputLocal } from '../../lib/formato.js';

export default function Registros() {
  const { registros_ponto, profissionais, plantoes, unidades } = useDados();
  const [prof, setProf] = useState('');
  const [dia, setDia] = useState('');
  const nome = (lista, id) => lista.find((x) => x.id === id)?.nome || '—';

  const lista = registros_ponto
    .filter((r) => (!prof || r.profissional_id === prof) && (!dia || paraInputLocal(r.registrado_em).slice(0, 10) === dia))
    .sort((a, b) => b.registrado_em.localeCompare(a.registrado_em))
    .slice(0, 300);

  return (
    <div className="pilha">
      <h1>Registros de ponto</h1>
      <div className="formulario" style={{ maxWidth: 640 }}>
        <label className="campo">Profissional
          <select value={prof} onChange={(e) => setProf(e.target.value)}>
            <option value="">Todos</option>
            {profissionais.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </label>
        <label className="campo">Dia<input type="date" value={dia} onChange={(e) => setDia(e.target.value)} /></label>
      </div>
      <div className="tabela-caixa">
        <table className="tabela" style={{ minWidth: 820 }}>
          <thead><tr>
            <th scope="col" style={{ width: '20%' }}>Data e hora</th><th scope="col" style={{ width: '22%' }}>Profissional</th><th scope="col" style={{ width: '12%' }}>Tipo</th>
            <th scope="col" style={{ width: '22%' }}>Unidade</th><th scope="col" style={{ width: '12%' }} className="num">Distância</th><th scope="col" style={{ width: '12%' }}>Área</th>
          </tr></thead>
          <tbody>
            {lista.length === 0 && <tr><td colSpan={6} className="mudo">Nenhum registro encontrado.</td></tr>}
            {lista.map((r) => {
              const pl = plantoes.find((p) => p.id === r.plantao_id);
              return (
                <tr key={r.id}>
                  <th scope="row" style={{ fontWeight: 500 }}>{dataHora(r.registrado_em)}</th>
                  <td>{nome(profissionais, r.profissional_id)}</td>
                  <td>{r.tipo === 'entrada' ? 'Entrada' : 'Saída'}</td>
                  <td>{pl ? nome(unidades, pl.unidade_id) : '—'}</td>
                  <td className="num">{r.distancia_m != null ? `${r.distancia_m} m` : '—'}</td>
                  <td>{r.dentro_area ? <span className="etiqueta ok">Dentro</span> : <span className="etiqueta erro">Fora</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mudo">Mostra os 300 registros mais recentes do filtro. A hora gravada é a do servidor.</p>
    </div>
  );
}
