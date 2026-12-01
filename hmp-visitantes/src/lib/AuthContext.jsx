import { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { base44 } from '@/api/base44Client';
import { queryClientInstance } from '@/lib/query-client';

// Sessão do usuário: carrega /api/me; se não houver sessão, o App mostra a tela de login.
const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState(null);

  const checkAppState = useCallback(async () => {
    setIsLoadingAuth(true);
    try {
      setUser(await base44.auth.me());
      setAuthError(null);
    } catch (error) {
      setUser(null);
      setAuthError(error.status === 401 ? null : { type: 'server_unavailable', message: error.message });
    } finally {
      setIsLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    checkAppState();
    const onUnauthorized = () => setUser(null);
    window.addEventListener('hmp:unauthorized', onUnauthorized);
    return () => window.removeEventListener('hmp:unauthorized', onUnauthorized);
  }, [checkAppState]);

  const login = async (username, password) => {
    const { user: u } = await base44.auth.login(username, password);
    queryClientInstance.clear();
    setUser(u);
    return u;
  };

  const logout = async () => {
    try { await base44.auth.logout(); } catch { /* ignora */ }
    queryClientInstance.clear();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated: !!user,
      isAdmin: user?.role === 'admin',
      canSign: !!user?.can_sign,
      isLoadingAuth,
      isLoadingPublicSettings: false,
      authError,
      login,
      logout,
      refreshUser: checkAppState,
      navigateToLogin: () => setUser(null),
      checkAppState,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
