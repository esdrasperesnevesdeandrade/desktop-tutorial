import { useState } from 'react';
import { db } from '../data/index.js';

export default function Login({ aoEntrar }) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const entrar = async (e) => {
    e.preventDefault();
    setEnviando(true);
    setErro('');
    try {
      aoEntrar(await db.entrar(email, senha));
    } catch {
      setErro('E-mail ou senha incorretos.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="login">
      <div className="cartao">
        <img src="/logo.png" alt="FÓRNIX Jornada · Escalas e registro de ponto" style={{ width: 200, height: 200, objectFit: 'contain', alignSelf: 'center' }} />
        {db.modo === 'demo' ? (
          <>
            <p className="mudo" style={{ textAlign: 'center' }}>
              Modo demonstração: os dados de exemplo ficam salvos só neste navegador.
            </p>
            <button className="botao escuro" onClick={async () => aoEntrar(await db.entrarDemo('gestor'))}>Entrar como gestor</button>
            <button className="botao primario" onClick={async () => aoEntrar(await db.entrarDemo('profissional'))}>Entrar como profissional (Ana Lima)</button>
          </>
        ) : (
          <form onSubmit={entrar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label className="campo">E-mail<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label className="campo">Senha<input type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} /></label>
            {erro && <p className="erros" role="alert">{erro}</p>}
            <button className="botao primario" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
          </form>
        )}
      </div>
    </div>
  );
}
