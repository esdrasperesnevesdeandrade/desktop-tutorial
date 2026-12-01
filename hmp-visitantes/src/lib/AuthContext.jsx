import { createContext, useState, useContext, useEffect } from 'react';
import { base44 } from '@/api/base44Client';

// Versão local: não há login. O usuário vem do servidor (/api/me).
const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState(null);

  const checkAppState = async () => {
    setIsLoadingAuth(true);
    try {
      setUser(await base44.auth.me());
      setAuthError(null);
    } catch (error) {
      setAuthError({ type: 'server_unavailable', message: error.message });
    } finally {
      setIsLoadingAuth(false);
    }
  };

  useEffect(() => { checkAppState(); }, []);

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated: !!user,
      isLoadingAuth,
      isLoadingPublicSettings: false,
      authError,
      appPublicSettings: null,
      logout: () => {},
      navigateToLogin: () => {},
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
