import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('lg7_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('lg7_token'));
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('lg7_token')));

  useEffect(() => {
    const verifySession = async () => {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const { data } = await api.get('/auth/me');
        setUser(data.data);
        localStorage.setItem('lg7_user', JSON.stringify(data.data));
      } catch {
        setToken(null);
        setUser(null);
        localStorage.removeItem('lg7_token');
        localStorage.removeItem('lg7_user');
      } finally {
        setLoading(false);
      }
    };
    verifySession();
  }, [token]);

  const login = useCallback(async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    const { token: newToken, user: newUser } = data.data;
    localStorage.setItem('lg7_token', newToken);
    localStorage.setItem('lg7_user', JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
    return newUser;
  }, []);

  const register = useCallback(async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    const { token: newToken, user: newUser } = data.data;
    localStorage.setItem('lg7_token', newToken);
    localStorage.setItem('lg7_user', JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
    return newUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (token) await api.post('/auth/logout');
    } catch {
      // ignore stateless logout errors
    } finally {
      localStorage.removeItem('lg7_token');
      localStorage.removeItem('lg7_user');
      setToken(null);
      setUser(null);
    }
  }, [token]);

  const getHomePath = useCallback((role) => {
    if (role === 'chair') return '/chair/dashboard';
    if (role === 'reviewer') return '/reviewer/dashboard';
    return '/author/dashboard';
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, getHomePath }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
