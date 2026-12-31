import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import Login from '../components/Login';
import { AdminAuthContext, useAdminAuth } from './adminAuthContext';
import { UNAUTHORIZED_EVENT, clearToken, getToken, verifySession } from '../services/adminApi';

/**
 * Holds admin auth state. On load it validates any stored token with the server so a page
 * refresh keeps you signed in (and an expired/forged token is discarded).
 */
export function AdminAuthProvider({ children }) {
  const [status, setStatus] = useState(() => (getToken() ? 'checking' : 'anonymous'));
  const [capabilities, setCapabilities] = useState({});

  const markAuthenticated = useCallback((session) => {
    setCapabilities({
      reportStatusUpdates: session.capabilities?.reportStatusUpdates === true,
      moderation: session.capabilities?.moderation === true,
    });
    setStatus('authenticated');
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setCapabilities({});
    setStatus('anonymous');
  }, []);

  useEffect(() => {
    if (status !== 'checking') return undefined;
    const controller = new AbortController();
    verifySession(controller.signal)
      .then((session) => {
        if (controller.signal.aborted) return;
        if (session?.ok) markAuthenticated(session);
        else logout();
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        logout();
      });
    return () => controller.abort();
  }, [status, markAuthenticated, logout]);

  // Any 401 from the admin API signs the user out.
  useEffect(() => {
    window.addEventListener(UNAUTHORIZED_EVENT, logout);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, logout);
  }, [logout]);

  const value = useMemo(
    () => ({ status, isAuthenticated: status === 'authenticated', capabilities, markAuthenticated, logout }),
    [status, capabilities, markAuthenticated, logout],
  );

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function RequireModeration({ children }) {
  const { capabilities } = useAdminAuth();
  return capabilities.moderation ? children : <Navigate to="/orbit-admin/reports" replace />;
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
