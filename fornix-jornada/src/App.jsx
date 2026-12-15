import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { db } from './data/index.js';
import { DadosContexto, useCarregarDados } from './useDados.js';
import Login from './pages/Login.jsx';
import LayoutGestor from './components/LayoutGestor.jsx';
import LayoutApp from './components/LayoutApp.jsx';
import Painel from './pages/gestor/Painel.jsx';
import Escala from './pages/gestor/Escala.jsx';
import Profissionais from './pages/gestor/Profissionais.jsx';
import Unidades from './pages/gestor/Unidades.jsx';
import Registros from './pages/gestor/Registros.jsx';
import Repasse from './pages/gestor/Repasse.jsx';
import MinhaEscala from './pages/app/MinhaEscala.jsx';
import BaterPonto from './pages/app/BaterPonto.jsx';
import MeuRepasse from './pages/app/MeuRepasse.jsx';

export default function App() {
  const [usuario, setUsuario] = useState(undefined);
  const { dados, erro, recarregar } = useCarregarDados(usuario);

  useEffect(() => {
    db.usuarioAtual().then(setUsuario).catch(() => setUsuario(null));
  }, []);

  const sair = async () => {
    await db.sair();
    setUsuario(null);
  };

  if (usuario === undefined) return <p className="mudo" style={{ padding: 24 }}>Carregando…</p>;
  if (!usuario) return <Login aoEntrar={setUsuario} />;
  if (usuario.papel === 'sem_acesso') {
    return (
      <div className="login"><div className="cartao">
        <h1>Acesso pendente</h1>
        <p className="mudo">Seu login ({usuario.email}) ainda não foi liberado. Peça ao gestor para cadastrar seu acesso.</p>
        <button className="botao" onClick={sair}>Sair</button>
      </div></div>
    );
  }
  if (erro) return <p className="erros" style={{ margin: 24 }}>Não foi possível carregar os dados: {erro}</p>;
  if (!dados) return <p className="mudo" style={{ padding: 24 }}>Carregando dados…</p>;

  const valor = { ...dados, usuario, recarregar };

  return (
    <DadosContexto.Provider value={valor}>
      {usuario.papel === 'gestor' ? (
        <Routes>
          <Route element={<LayoutGestor usuario={usuario} aoSair={sair} />}>
            <Route path="/" element={<Painel />} />
            <Route path="/escala" element={<Escala />} />
            <Route path="/profissionais" element={<Profissionais />} />
            <Route path="/unidades" element={<Unidades />} />
            <Route path="/ponto" element={<Registros />} />
            <Route path="/repasse" element={<Repasse />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      ) : (
        <Routes>
          <Route element={<LayoutApp aoSair={sair} />}>
            <Route path="/" element={<MinhaEscala />} />
            <Route path="/ponto" element={<BaterPonto />} />
            <Route path="/repasse" element={<MeuRepasse />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
    </DadosContexto.Provider>
  );
}
