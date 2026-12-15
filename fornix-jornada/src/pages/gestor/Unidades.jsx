import { useState } from 'react';
import { db } from '../../data/index.js';
import { useDados } from '../../useDados.js';

const vazio = { nome: '', endereco: '', lat: '', lng: '', raio_m: '150' };

export default function Unidades() {
  const { unidades, recarregar } = useDados();
  const [form, setForm] = useState(vazio);
  const [erro, setErro] = useState('');
  const [buscando, setBuscando] = useState(false);
  const campo = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const num = (v) => Number(String(v).replace(',', '.'));

  const usarMinhaLocalizacao = () => {
    if (!navigator.geolocation) return setErro('Este navegador não informa a localização.');
    setBuscando(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setForm({ ...form, lat: pos.coords.latitude.toFixed(6), lng: pos.coords.longitude.toFixed(6) }); setBuscando(false); setErro(''); },
      () => { setErro('Não foi possível obter a localização. Verifique a permissão do navegador.'); setBuscando(false); },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const salvar = async (e) => {
    e.preventDefault();
    const lat = num(form.lat); const lng = num(form.lng); const raio = Math.round(num(form.raio_m));
    if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) return setErro('Latitude ou longitude inválida.');
    if (!(raio >= 20 && raio <= 2000)) return setErro('O raio deve ficar entre 20 e 2000 metros.');
    const { id, ...campos } = { ...form, nome: form.nome.trim(), lat, lng, raio_m: raio };
    try {
      if (id) await db.atualizar('unidades', id, campos); else await db.inserir('unidades', campos);
      setForm(vazio); setErro('');
      await recarregar();
    } catch (err) { setErro(err.message); }
  };

  return (
    <div className="pilha">
      <h1>Unidades</h1>
      <form className="cartao pilha" style={{ gap: 14 }} onSubmit={salvar}>
        <h2>{form.id ? `Editar ${form.nome}` : 'Cadastrar unidade'}</h2>
        <p className="mudo">A área de ponto é um círculo em volta do endereço: o profissional só registra entrada ou saída dentro dele. Para pegar as coordenadas, vá até a unidade e toque em "Usar minha localização".</p>
        <div className="formulario">
          <label className="campo">Nome<input value={form.nome} onChange={campo('nome')} required /></label>
          <label className="campo">Endereço<input value={form.endereco || ''} onChange={campo('endereco')} /></label>
          <label className="campo">Latitude<input inputMode="decimal" value={form.lat} onChange={campo('lat')} required /></label>
          <label className="campo">Longitude<input inputMode="decimal" value={form.lng} onChange={campo('lng')} required /></label>
          <label className="campo">Raio da área (metros)<input inputMode="numeric" value={form.raio_m} onChange={campo('raio_m')} required /></label>
        </div>
        {erro && <p className="erros" role="alert">{erro}</p>}
        <div className="linha">
          <button className="botao primario">{form.id ? 'Salvar' : 'Cadastrar'}</button>
          <button type="button" className="botao" onClick={usarMinhaLocalizacao} disabled={buscando}>{buscando ? 'Localizando…' : 'Usar minha localização'}</button>
          {form.id && <button type="button" className="botao" onClick={() => setForm(vazio)}>Cancelar edição</button>}
        </div>
      </form>
      <div className="tabela-caixa">
        <table className="tabela" style={{ minWidth: 700 }}>
          <thead><tr>
            <th scope="col" style={{ width: '26%' }}>Unidade</th><th scope="col" style={{ width: '30%' }}>Endereço</th><th scope="col" style={{ width: '22%' }}>Coordenadas</th>
            <th scope="col" style={{ width: '10%' }} className="num">Raio</th><th scope="col" style={{ width: '12%' }}>Ações</th>
          </tr></thead>
          <tbody>
            {unidades.map((u) => (
              <tr key={u.id}>
                <th scope="row">{u.nome}</th><td>{u.endereco}</td>
                <td><a href={`https://www.google.com/maps?q=${u.lat},${u.lng}`} target="_blank" rel="noreferrer">{Number(u.lat).toFixed(5)}, {Number(u.lng).toFixed(5)}</a></td>
                <td className="num">{u.raio_m} m</td>
                <td><button className="botao pequeno" onClick={() => setForm({ ...u, lat: String(u.lat), lng: String(u.lng), raio_m: String(u.raio_m) })}>Editar</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
