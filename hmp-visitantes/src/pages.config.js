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
import Acompanhantes from './pages/Acompanhantes';
import Admin from './pages/Admin';
import Dashboard from './pages/Dashboard';
import DeclaracaoAcompanhante from './pages/DeclaracaoAcompanhante';
import EtiquetaSetor from './pages/EtiquetaSetor';
import GerenciarAcompanhantes from './pages/GerenciarAcompanhantes';
import GerenciarUsuarios from './pages/GerenciarUsuarios';
import Home from './pages/Home';
import ImportarCenso from './pages/ImportarCenso';
import Notificacoes from './pages/Notificacoes';
import PatientVisitors from './pages/PatientVisitors';
import Patients from './pages/Patients';
import RelatorioSetores from './pages/RelatorioSetores';
import Relatorios from './pages/Relatorios';
import RelatoriosAvancados from './pages/RelatoriosAvancados';
import ScanQRCode from './pages/ScanQRCode';
import SyncHistory from './pages/SyncHistory';
import TermoAcompanhante from './pages/TermoAcompanhante';
import TermosSalvos from './pages/TermosSalvos';
import VisitHistory from './pages/VisitHistory';


export const PAGES = {
    "Acompanhantes": Acompanhantes,
    "Admin": Admin,
    "Dashboard": Dashboard,
    "DeclaracaoAcompanhante": DeclaracaoAcompanhante,
    "EtiquetaSetor": EtiquetaSetor,
    "GerenciarAcompanhantes": GerenciarAcompanhantes,
    "GerenciarUsuarios": GerenciarUsuarios,
    "Home": Home,
    "ImportarCenso": ImportarCenso,
    "Notificacoes": Notificacoes,
    "PatientVisitors": PatientVisitors,
    "Patients": Patients,
    "RelatorioSetores": RelatorioSetores,
    "Relatorios": Relatorios,
    "RelatoriosAvancados": RelatoriosAvancados,
    "ScanQRCode": ScanQRCode,
    "SyncHistory": SyncHistory,
    "TermoAcompanhante": TermoAcompanhante,
    "TermosSalvos": TermosSalvos,
    "VisitHistory": VisitHistory,
}

export const pagesConfig = {
    mainPage: "Home",
    Pages: PAGES,
};