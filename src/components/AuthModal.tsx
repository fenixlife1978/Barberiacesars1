import React, { useEffect, useState } from 'react';
import { KeyRound, ShieldCheck, UserPlus, X } from 'lucide-react';
import { apiFetch } from '../lib/pwa';
import { AuthUser, PublicBarber } from '../types';

interface AuthModalProps {
  open: boolean;
  adminClaimed: boolean;
  barbers: PublicBarber[];
  onClose: () => void;
  onSuccess: (token: string, user: AuthUser) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  adminClaimed,
  barbers,
  onClose,
  onSuccess,
}) => {
  const [mode, setMode] = useState<'LOGIN' | 'REGISTER_CLIENT' | 'CLAIM_ADMIN'>('LOGIN');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nombre, setNombre] = useState('');
  const [telefono, setTelefono] = useState('');
  const [barberoId, setBarberoId] = useState<number>(barbers[0]?.id || 0);
  const [codigoReferido, setCodigoReferido] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (adminClaimed && mode === 'CLAIM_ADMIN') {
      setMode('LOGIN');
    }
  }, [adminClaimed, mode]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'LOGIN') {
        const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
          method: 'POST',
          body: { email, password },
        });
        if (res.data) onSuccess(res.data.token, res.data.user);
      } else if (mode === 'REGISTER_CLIENT') {
        const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/register', {
          method: 'POST',
          body: {
            nombre,
            telefono,
            email,
            password,
            barberoId: barberoId || barbers[0]?.id,
            codigoReferido,
          },
        });
        if (res.data) onSuccess(res.data.token, res.data.user);
      } else if (mode === 'CLAIM_ADMIN') {
        const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/claim-admin', {
          method: 'POST',
          body: { nombre, telefono, email, password },
        });
        if (res.data) onSuccess(res.data.token, res.data.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ocurrió un error al autenticar.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 overflow-y-auto">
      <div className="w-full max-w-md rounded-xl bg-white border border-stone-200 shadow-2xl p-6 text-stone-900">
        <div className="flex items-center justify-between pb-4 border-b border-stone-200">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/IMG-20260110-WA0009_56fc4c60.jpg"
              alt="Barbería Cesar's"
              className="w-11 h-11 rounded-lg object-contain bg-white border border-stone-200 p-0.5 shrink-0"
            />
            <div>
              <h2 className="text-xl font-semibold font-editorial text-stone-900">
                Acceso al Sistema
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Administrador, Barbero o Cliente en un solo acceso
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-stone-500 hover:bg-stone-100"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 flex gap-1 p-1 bg-stone-100 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setMode('LOGIN');
              setError('');
            }}
            className={`flex-1 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'LOGIN' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Iniciar Sesión
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('REGISTER_CLIENT');
              setError('');
            }}
            className={`flex-1 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              mode === 'REGISTER_CLIENT'
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Soy Cliente Nuevo
          </button>
          {!adminClaimed && (
            <button
              type="button"
              onClick={() => {
                setMode('CLAIM_ADMIN');
                setError('');
              }}
              className={`flex-1 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'CLAIM_ADMIN'
                  ? 'bg-amber-700 text-white shadow-sm'
                  : 'text-amber-800 hover:bg-amber-100/70'
              }`}
            >
              Crear Dueño
            </button>
          )}
        </div>

        {!adminClaimed && mode === 'LOGIN' && (
          <div className="mt-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start justify-between gap-3">
            <div>
              <strong>Primer inicio:</strong> Aún no se ha configurado la cuenta del dueño/administrador.
            </div>
            <button
              type="button"
              onClick={() => setMode('CLAIM_ADMIN')}
              className="px-2.5 py-1 rounded bg-amber-700 text-white font-medium whitespace-nowrap shrink-0 hover:bg-amber-800"
            >
              Configurar Dueño
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {mode !== 'LOGIN' && (
            <>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Andrés Bolívar"
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Teléfono / WhatsApp
                </label>
                <input
                  type="tel"
                  required
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  placeholder="+58 412-0000000"
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Correo electrónico
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="correo@ejemplo.com"
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-amber-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Contraseña
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="w-full px-3 py-2.5 text-sm rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-amber-600"
            />
          </div>

          {mode === 'REGISTER_CLIENT' && (
            <>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Elige tu barbero inicial (puedes cambiarlo luego)
                </label>
                <select
                  value={barberoId || barbers[0]?.id || ''}
                  onChange={(e) => setBarberoId(Number(e.target.value))}
                  className="w-full px-3 py-2.5 text-sm rounded-lg border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-600"
                >
                  {barbers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.nombre} — Silla #{b.silla_numero}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Código de referido (opcional)
                </label>
                <input
                  type="text"
                  value={codigoReferido}
                  onChange={(e) => setCodigoReferido(e.target.value)}
                  placeholder="Ej. REF-CAR12"
                  className="w-full px-3 py-2.5 text-sm font-mono rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-amber-600"
                />
              </div>
            </>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-[#111215] text-white text-sm font-medium hover:bg-stone-800 transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {mode === 'LOGIN' && <KeyRound className="w-4 h-4" />}
            {mode === 'REGISTER_CLIENT' && <UserPlus className="w-4 h-4" />}
            {mode === 'CLAIM_ADMIN' && <ShieldCheck className="w-4 h-4" />}
            {loading
              ? 'Procesando...'
              : mode === 'LOGIN'
              ? 'Entrar a mi Panel'
              : mode === 'REGISTER_CLIENT'
              ? 'Crear Cuenta de Cliente'
              : 'Activar Cuenta de Administrador'}
          </button>
        </form>
      </div>
    </div>
  );
};
