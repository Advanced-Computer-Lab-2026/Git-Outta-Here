import React, { useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { chefOrderService, chefTokenStorage, SOCKET_URL } from './services/chefApi';
import ChefAppShell from './components/layout/ChefAppShell';
import ChefLoginPage from './pages/ChefLoginPage';
import ChefMenuPage from './pages/ChefMenuPage';
import ChefOrdersPage from './pages/ChefOrdersPage';
import ChefOutletProfilePage from './pages/ChefOutletProfilePage';
import ChefOrderHistoryPage from './pages/ChefOrderHistoryPage';
import ChefOrderHistoryDetailsPage from './pages/ChefOrderHistoryDetailsPage';
import ChefNotificationsPage from './pages/ChefNotificationsPage';
import './styles/chef-portal.css';

export default function App() {
  const [token, setToken] = useState(() => chefTokenStorage.get());
  const [pathname, setPathname] = useState(() => window.location.pathname || '/menu');
  const [outlet, setOutlet] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [liveOrders, setLiveOrders] = useState([]);
  const [socketStatus, setSocketStatus] = useState('disconnected');
  const [toast, setToast] = useState(null);

  const notify = useCallback((type, message) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const navigate = useCallback((nextPath) => {
    if (nextPath === window.location.pathname) return;
    window.history.pushState({}, '', nextPath);
    setPathname(nextPath);
  }, []);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname || '/menu');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadOutlet = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setLoadError('');
    try {
      const res = await chefOrderService.getMyOutlet();
      setOutlet(res?.data?.data || res?.data || null);
    } catch (err) {
      setOutlet(null);
      setLoadError(err.response?.data?.message || 'Could not load your assigned Chef/Cafe outlet.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadOutlet();
  }, [loadOutlet]);

  useEffect(() => {
    if (!token) return undefined;

    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => setSocketStatus('connected'));
    socket.on('disconnect', () => setSocketStatus('disconnected'));
    socket.on('connect_error', () => setSocketStatus('error'));

    socket.on('foodOrder:new', (orderEvt) => {
      setLiveOrders((prev) => {
        if (prev.some((o) => String(o.orderId) === String(orderEvt.orderId))) return prev;
        return [{ ...orderEvt, receivedAt: new Date().toLocaleTimeString() }, ...prev];
      });
      notify(
        'success',
        `New order ${orderEvt.orderNumber} (${orderEvt.fulfillmentType}) · EGP ${Number(
          orderEvt.totalAmount || 0
        ).toFixed(2)}`
      );
    });

    return () => socket.disconnect();
  }, [token, notify]);

  const handleLogout = () => {
    chefTokenStorage.set('');
    setToken('');
    setOutlet(null);
    setLiveOrders([]);
  };

  if (!token) {
    return (
      <ChefLoginPage
        onAuthenticated={(newToken) => {
          setToken(newToken);
          navigate('/menu');
        }}
      />
    );
  }

  return (
    <ChefAppShell
      pathname={pathname}
      onNavigate={navigate}
      outlet={outlet}
      socketStatus={socketStatus}
      liveOrderCount={liveOrders.length}
      onLogout={handleLogout}
    >
      {toast && (
        <div className={`chef-toast chef-toast--${toast.type}`} role="status">
          <span>{toast.message}</span>
          <button
            type="button"
            className="chef-toast__close"
            onClick={() => setToast(null)}
            aria-label="Dismiss"
          >
            ×
            {/* <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg> */}
          </button>
        </div>
      )}

      {loading ? (
        <div className="chef-card">
          <p className="chef-card__sub" style={{ margin: 0 }}>
            Loading assigned Chef / Cafe outlet…
          </p>
        </div>
      ) : loadError ? (
        <div className="chef-notice chef-notice--error" role="alert">
          <p style={{ margin: '0 0 10px' }}>{loadError}</p>
          <button type="button" className="chef-btn chef-btn--secondary" onClick={loadOutlet}>
            Try Again
          </button>
        </div>
      ) : pathname === '/orders' ? (
        <ChefOrdersPage
          outlet={outlet}
          liveOrders={liveOrders}
          setLiveOrders={setLiveOrders}
          socketStatus={socketStatus}
          onOpenOrder={(id) => navigate(`/orders/history/${id}`)}
        />
      ) : pathname === '/orders/history' ? (
        <ChefOrderHistoryPage
          outlet={outlet}
          onOpenOrder={(id) => navigate(`/orders/history/${id}`)}
        />
      ) : pathname.startsWith('/orders/history/') ? (
        <ChefOrderHistoryDetailsPage
          orderId={pathname.replace('/orders/history/', '')}
          onBack={() => navigate('/orders/history')}
        />
      ) : pathname === '/notifications' ? (
        <ChefNotificationsPage onNavigate={navigate} />
      ) : pathname === '/profile' ? (
        <ChefOutletProfilePage outlet={outlet} />
      ) : (
        <ChefMenuPage outlet={outlet} onOutletChange={setOutlet} notify={notify} />
      )}
    </ChefAppShell>
  );
}