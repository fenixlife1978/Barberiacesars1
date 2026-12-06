import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthModal } from './components/AuthModal';
import { BarberDashboard } from './components/BarberDashboard';
import { ClientDashboard } from './components/ClientDashboard';
import { OfflineIndicator } from './components/PWAWidgets';
import { PublicLanding } from './components/PublicLanding';
import { apiFetch } from './lib/pwa';
import { AuthUser, PublicShopPayload } from './types';

export default function App() {
  const [publicData, setPublicData] = useState<PublicShopPayload | null>(null);
  const [loadError, setLoadError] = useState('');
  // Auth token and user kept strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const loadPublic = useCallback(async () => {
    try {
      const res = await apiFetch<PublicShopPayload>('/api/public/shop');
      if (res.data) {
        setPublicData(res.data);
        setLoadError('');
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'No se pudo cargar la barbería.');
    }
  }, []);

  useEffect(() => {
    loadPublic();
    const timer = setInterval(() => {
      if (navigator.onLine) {
        loadPublic();
      }
    }, 30_000);
    return () => clearInterval(timer);
  }, [loadPublic]);

  const handleAuthSuccess = (newToken: string, newUser: AuthUser) => {
    setToken(newToken);
    setUser(newUser);
    setAuthModalOpen(false);
    loadPublic();
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    loadPublic();
  };

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-2xl font-bold font-editorial text-stone-900">Barbería Cesar's</h1>
        <p className="mt-2 text-sm text-red-700">{loadError}</p>
        <button
          type="button"
          onClick={loadPublic}
          className="mt-4 px-4 py-2 rounded-lg bg-[#111215] text-white text-xs font-medium"
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (!publicData) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center text-sm text-stone-600">
        Cargando barbería...
      </div>
    );
  }

  return (
    <>
      {!token || !user ? (
        <>
          <PublicLanding data={publicData} onOpenAuth={() => setAuthModalOpen(true)} />
          <AuthModal
            open={authModalOpen}
            adminClaimed={publicData.adminClaimed}
            barbers={publicData.barbers}
            onClose={() => setAuthModalOpen(false)}
            onSuccess={handleAuthSuccess}
          />
        </>
      ) : user.rol === 'ADMIN' ? (
        <AdminDashboard
          token={token}
          user={user}
          liveTasaBcv={publicData.shop.tasa_bcv}
          onLogout={handleLogout}
          onShopUpdated={loadPublic}
        />
      ) : user.rol === 'BARBERO' ? (
        <BarberDashboard
          token={token}
          user={user}
          liveTasaBcv={publicData.shop.tasa_bcv}
          onLogout={handleLogout}
          onPublicUpdated={loadPublic}
        />
      ) : (
        <ClientDashboard
          token={token}
          user={user}
          publicData={publicData}
          onLogout={handleLogout}
          onPublicUpdated={loadPublic}
        />
      )}

      <OfflineIndicator token={token} onSynced={loadPublic} />
    </>
  );
}
