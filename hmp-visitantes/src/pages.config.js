/**
 * pages.config.js - Page routing configuration
 * 
 * This file is AUTO-GENERATED. Do not add imports or modify PAGES manually.
 * Pages are auto-registered when you create files in the ./pages/ folder.
 * 
 * THE ONLY EDITABLE VALUE: mainPage
 * This controls which page is the landing page (shown when users visit the app).
 * 
 * Example file structure:
 * 
 *   import HomePage from './pages/HomePage';
 *   import Dashboard from './pages/Dashboard';
 *   import Settings from './pages/Settings';
 *   
 *   export const PAGES = {
 *       "HomePage": HomePage,
 *       "Dashboard": Dashboard,
 *       "Settings": Settings,
 *   }
 *   
 *   export const pagesConfig = {
 *       mainPage: "HomePage",
 *       Pages: PAGES,
 *   };
 * 
 * Example with Layout (wraps all pages):
 *
 *   import Home from './pages/Home';
 *   import Settings from './pages/Settings';
 *   import __Layout from './Layout.jsx';
 *
 *   export const PAGES = {
 *       "Home": Home,
 *       "Settings": Settings,
 *   }
 *
 *   export const pagesConfig = {
 *       mainPage: "Home",
 *       Pages: PAGES,
 *       Layout: __Layout,
 *   };
 *
 * To change the main page from HomePage to Dashboard, use find_replace:
 *   Old: mainPage: "HomePage",
 *   New: mainPage: "Dashboard",
 *
 * The mainPage value must match a key in the PAGES object exactly.
 */
import Acompanhamento from './pages/Acompanhamento';
import Acompanhantes from './pages/Acompanhantes';
import AutorizacoesTroca from './pages/AutorizacoesTroca';
import Dashboard from './pages/Dashboard';
import GerenciarAcompanhantes from './pages/GerenciarAcompanhantes';
import Home from './pages/Home';
import Notificacoes from './pages/Notificacoes';
import PatientVisitors from './pages/PatientVisitors';
import Patients from './pages/Patients';
import Relatorios from './pages/Relatorios';
import SyncHistory from './pages/SyncHistory';
import TermoAcompanhante from './pages/TermoAcompanhante';
import TermoAnestesico from './pages/TermoAnestesico';
import TermosSalvos from './pages/TermosSalvos';
import Usuarios from './pages/Usuarios';


export const PAGES = {
    "Acompanhamento": Acompanhamento,
    "Acompanhantes": Acompanhantes,
    "AutorizacoesTroca": AutorizacoesTroca,
    "Dashboard": Dashboard,
    "GerenciarAcompanhantes": GerenciarAcompanhantes,
    "Home": Home,
    "Notificacoes": Notificacoes,
    "PatientVisitors": PatientVisitors,
    "Patients": Patients,
    "Relatorios": Relatorios,
    "SyncHistory": SyncHistory,
    "TermoAcompanhante": TermoAcompanhante,
    "TermoAnestesico": TermoAnestesico,
    "TermosSalvos": TermosSalvos,
    "Usuarios": Usuarios,
}

export const pagesConfig = {
    mainPage: "Home",
    Pages: PAGES,
};