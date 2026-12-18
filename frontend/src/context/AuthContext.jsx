import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { auth, TOKEN_KEY } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false); // true once we know whether a saved session is valid

  // Remembers when the user chose to log out, so protected pages send them home
  // instead of to the login form
  const loggedOutAt = useRef(0);

  const logout = useCallback(() => {
    loggedOutAt.current = Date.now();
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
  }, []);

  // Restore the session on page load
  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return setReady(true);
    auth
      .me()
      .then((r) => setUser(r.data))
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setReady(true));
  }, []);

  // The API client fires this when the server says the token expired
  useEffect(() => {
    const handler = () => logout();
    window.addEventListener('ajc:logout', handler);
    return () => window.removeEventListener('ajc:logout', handler);
  }, [logout]);

  const startSession = (res) => {
    localStorage.setItem(TOKEN_KEY, res.data.token);
    setUser(res.data.user);
    return res.data.user;
  };

  const login = async (email, password) => startSession(await auth.login({ email, password }));
  const register = async (data) => startSession(await auth.register(data));

  return (
    <AuthContext.Provider value={{ user, ready, login, register, logout, setUser, loggedOutAt, isAdmin: user?.role === 'admin' }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
