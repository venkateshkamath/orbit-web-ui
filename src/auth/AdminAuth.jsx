import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet } from 'react-router-dom';
import Login from '../components/Login';
import { AdminAuthContext, useAdminAuth } from './adminAuthContext';
import { UNAUTHORIZED_EVENT, clearToken, getToken, verifySession } from '../services/adminApi';

/**
 * Holds admin auth state. On load it validates any stored token with the server so a page
 * refresh keeps you signed in (and an expired/forged token is discarded).
 */
export function AdminAuthProvider({ children }) {
  const [status, setStatus] = useState(() => (getToken() ? 'checking' : 'anonymous'));

  useEffect(() => {
    if (status !== 'checking') return undefined;
    const controller = new AbortController();
    verifySession(controller.signal)
      .then(() => setStatus('authenticated'))
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        clearToken();
        setStatus('anonymous');
      });
    return () => controller.abort();
  }, [status]);

  // Any 401 from the admin API signs the user out.
  useEffect(() => {
    const onUnauthorized = () => setStatus('anonymous');
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const markAuthenticated = useCallback(() => setStatus('authenticated'), []);
  const logout = useCallback(() => {
    clearToken();
    setStatus('anonymous');
  }, []);

  const value = useMemo(
    () => ({ status, isAuthenticated: status === 'authenticated', markAuthenticated, logout }),
    [status, markAuthenticated, logout],
  );

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

/** Layout route: renders the nested admin page when signed in, otherwise the login form. */
export function RequireAdmin() {
  const { status, markAuthenticated } = useAdminAuth();

  if (status === 'checking') {
    return (
      <div className="dashboard-loading" role="status">
        <div className="loader" />
        <p>Verifying session…</p>
      </div>
    );
  }
  if (status !== 'authenticated') return <Login onLogin={markAuthenticated} />;
  return <Outlet />;
}
