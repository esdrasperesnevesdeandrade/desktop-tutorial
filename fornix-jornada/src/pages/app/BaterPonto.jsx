import { useState } from 'react';
import { db } from '../../data/index.js';
import { useDados } from '../../useDados.js';
import { dentroDaArea } from '../../lib/geo.js';
import { meusPlantoes, plantaoParaPonto } from './comum.js';
import { dataHora, hora } from '../../lib/formato.js';
import Icone from '../../components/Icone.jsx';

export default function BaterPonto() {
  const { plantoes, unidades, registros_ponto, usuario, recarregar } = useDados();
  const [estado, setEstado] = useState({ fase: 'pronto' });
  const plantao = plantaoParaPonto(meusPlantoes(plantoes, usuario));
  const unidade = plantao && unidades.find((u) => u.id === plantao.unidade_id);
  const regs = plantao ? registros_ponto.filter((r) => r.plantao_id === plantao.id) : [];
  const temEntrada = regs.some((r) => r.tipo === 'entrada');
  const temSaida = regs.some((r) => r.tipo === 'saida');
  const tipo = temEntrada ? 'saida' : 'entrada';

  const registrar = async (posicao, metodo) => {
    const area = dentroDaArea(posicao, unidade);
    if (!area.dentro) {
      setEstado({ fase: 'fora', distancia: area.distancia });
      return;
    }
    try {
      const reg = await db.inserir('registros_ponto', {
        plantao_id: plantao.id, profissional_id: usuario.profissional_id, tipo,
        registrado_em: new Date().toISOString(), lat: posicao.lat, lng: posicao.lng,
        distancia_m: area.distancia, dentro_area: true, metodo,
      });
      setEstado({ fase: 'feito', reg });
      await recarregar();
    } catch (e) {
      setEstado({ fase: 'erro', msg: e.message });
    }
  };

  const baterComGps = () => {
    if (!navigator.geolocation) return setEstado({ fase: 'erro', msg: 'Este aparelho não informa a localização.' });
    setEstado({ fase: 'localizando' });
    navigator.geolocation.getCurrentPosition(
      (pos) => registrar({ lat: pos.coords.latitude, lng: pos.coords.longitude }, 'gps'),
      () => setEstado({ fase: 'erro', msg: 'Não foi possível pegar sua localização. Ative o GPS e permita o acesso à localização.' }),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  };

  if (!plantao) {
    return (
      <>
        <h1 style={{ fontSize: 22 }}>Registro de ponto</h1>
        <p className="cartao mudo">Nenhum plantão seu agora. O ponto abre 1 hora antes do início e fica aberto até 2 horas depois do fim.</p>
      </>
    );
  }

  return (
    <>
      <h1 style={{ fontSize: 22 }}>Registro de ponto</h1>
      <div className="cartao pilha" style={{ gap: 6 }}>
        <p className="mudo">Plantão · {unidade?.nome}{plantao.setor ? ` · ${plantao.setor}` : ''}</p>
        <p style={{ margin: 0, fontFamily: 'var(--titulo)', fontSize: 24, fontWeight: 800 }}>{hora(plantao.inicio)} – {hora(plantao.fim)}</p>
        <p className="mudo">Área permitida: até {unidade?.raio_m} m da unidade.</p>
        {regs.map((r) => (
          <p key={r.id} style={{ margin: 0, fontSize: 14 }}><span className="etiqueta ok">{r.tipo === 'entrada' ? 'Entrada' : 'Saída'}</span> {dataHora(r.registrado_em)}</p>
        ))}
      </div>

      {temSaida ? (
        <p className="sucesso">Plantão concluído. Entrada e saída registradas.</p>
      ) : (
        <div className="pilha" style={{ gap: 14, alignItems: 'center' }}>
          <button className="botao-ponto" onClick={baterComGps} disabled={estado.fase === 'localizando'}>
            <Icone nome="relogio" tamanho={34} cor="#F2A516" />
            {estado.fase === 'localizando' ? 'Localizando…' : tipo === 'entrada' ? 'Registrar entrada' : 'Registrar saída'}
          </button>
          {db.modo === 'demo' && (
            <button className="botao pequeno" onClick={() => registrar({ lat: unidade.lat, lng: unidade.lng }, 'simulado')}>
              Demonstração: simular que estou na unidade
            </button>
          )}
        </div>
      )}

      {estado.fase === 'fora' && <p className="erros" role="alert">Você está a {estado.distancia} m da unidade, fora da área permitida ({unidade.raio_m} m). Aproxime-se e tente de novo.</p>}
      {estado.fase === 'erro' && <p className="erros" role="alert">{estado.msg}</p>}
      {estado.fase === 'feito' && <p className="sucesso" role="status">{estado.reg.tipo === 'entrada' ? 'Entrada' : 'Saída'} registrada às {hora(estado.reg.registrado_em)}, a {estado.reg.distancia_m} m da unidade.</p>}
    </>
  );
}
