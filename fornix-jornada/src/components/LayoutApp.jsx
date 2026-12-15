import { NavLink, Outlet } from 'react-router-dom';
import Icone from './Icone.jsx';

export default function LayoutApp({ aoSair }) {
  return (
    <div className="app">
      <main className="app-corpo"><Outlet context={{ aoSair }} /></main>
      <nav className="app-nav" aria-label="Menu do aplicativo">
        <div>
          <NavLink to="/" end><Icone nome="calendario" tamanho={22} />Escala</NavLink>
          <NavLink to="/ponto"><Icone nome="relogio" tamanho={22} />Ponto</NavLink>
          <NavLink to="/repasse"><Icone nome="dinheiro" tamanho={22} />Repasse</NavLink>
        </div>
      </nav>
    </div>
  );
}
