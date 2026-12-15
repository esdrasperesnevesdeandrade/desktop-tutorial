import { NavLink, Outlet } from 'react-router-dom';
import { db } from '../data/index.js';
import { Marca } from './Icone.jsx';

const itens = [
  ['/', 'Visão geral'],
  ['/escala', 'Escala'],
  ['/ponto', 'Registros de ponto'],
  ['/repasse', 'Repasse'],
  ['/profissionais', 'Profissionais'],
  ['/unidades', 'Unidades'],
];

export default function LayoutGestor({ usuario, aoSair }) {
  return (
    <div className="casca">
      <aside className="menu">
        <div className="menu-marca"><Marca /><span><strong style={{ fontWeight: 800 }}>FÓRNIX</strong> Jornada</span></div>
        <nav aria-label="Menu principal">
          {itens.map(([para, rotulo]) => (
            <NavLink key={para} to={para} end={para === '/'}>{rotulo}</NavLink>
          ))}
        </nav>
        <div className="menu-rodape">
          <span>{usuario.nome}</span>
          {db.modo === 'demo' && (
            <button className="botao pequeno" onClick={async () => { await db.reiniciar(); location.reload(); }}>Restaurar dados de exemplo</button>
          )}
          <button className="botao pequeno" onClick={aoSair}>Sair</button>
        </div>
      </aside>
      <main className="conteudo"><Outlet /></main>
    </div>
  );
}
