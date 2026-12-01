import './App.css'
import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import VisualEditAgent from '@/lib/VisualEditAgent'
import NavigationTracker from '@/lib/NavigationTracker'
import { pagesConfig } from './pages.config'
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import Login from '@/pages/Login';
import Credit from '@/components/Credit';
import { canAccessPage } from '@/lib/pagesCatalog';
import { setHospitalLogo } from '@/components/companions/companionPrint';
import { useEffect } from 'react';

function NoAccess() {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
      <div className="max-w-sm text-center space-y-2">
        <div className="text-5xl">🔒</div>
        <h1 className="text-xl font-bold text-slate-800">Acesso não autorizado</h1>
        <p className="text-sm text-slate-500">Você não tem permissão para esta tela. Fale com o administrador.</p>
        <a href="/" className="inline-block mt-3 text-sm text-teal-700 font-medium">Voltar ao início</a>
      </div>
    </div>
  );
}

const { Pages, Layout, mainPage } = pagesConfig;
const mainPageKey = mainPage ?? Object.keys(Pages)[0];
const MainPage = mainPageKey ? Pages[mainPageKey] : <></>;

const LayoutWrapper = ({ children, currentPageName }) => Layout ?
  <Layout currentPageName={currentPageName}>{children}</Layout>
  : <>{children}</>;

const AuthenticatedApp = () => {
  const { user, isLoadingAuth, isLoadingPublicSettings, authError, isAuthenticated, navigateToLogin } = useAuth();
  useEffect(() => {
    if (!isAuthenticated) return;
    fetch('/api/config').then(r => r.json()).then(c => {
      setHospitalLogo(c.hospitalLogo ? window.location.origin + c.hospitalLogo : '');
    }).catch(() => {});
  }, [isAuthenticated]);

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'server_unavailable') {
      return (
        <div className="fixed inset-0 flex items-center justify-center p-6 bg-slate-50">
          <div className="max-w-md text-center space-y-3">
            <h1 className="text-xl font-bold text-slate-900">Servidor local não respondeu</h1>
            <p className="text-slate-600 text-sm">
              Inicie o sistema com <code className="bg-slate-200 px-1.5 py-0.5 rounded">npm run dev</code> (ou <code className="bg-slate-200 px-1.5 py-0.5 rounded">npm start</code>) e recarregue a página.
            </p>
            <p className="text-xs text-slate-400">{authError.message}</p>
          </div>
        </div>
      );
    } else if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      // Redirect to login automatically
      navigateToLogin();
      return null;
    }
  }

  if (!isAuthenticated) {
    return <Login />;
  }

  // Render the main app
  return (
    <Routes>
      <Route path="/" element={
        <LayoutWrapper currentPageName={mainPageKey}>
          <MainPage />
        </LayoutWrapper>
      } />
      {Object.entries(Pages).map(([path, Page]) => (
        <Route
          key={path}
          path={`/${path}`}
          element={
            <LayoutWrapper currentPageName={path}>
              {canAccessPage(user, path) ? <Page /> : <NoAccess />}
            </LayoutWrapper>
          }
        />
      ))}
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <NavigationTracker />
          <AuthenticatedApp />
        </Router>
        <Toaster />
        <Credit />
        <VisualEditAgent />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App
