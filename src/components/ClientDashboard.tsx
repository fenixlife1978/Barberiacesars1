import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Copy,
  LogOut,
  Scissors,
  Star,
  Tag,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/pwa';
import { AuthUser, PublicShopPayload } from '../types';
import { PWAInstallButton } from './PWAWidgets';

interface ClientDashboardData {
  preference: {
    barbero_id: number;
    barbero_nombre: string;
    silla_numero: number;
    estado_vivo: string;
    foto_url: string;
    especialidades: string;
    notas_corte: string;
    frecuencia_dias: number;
    codigo_referido: string;
  } | null;
  appointments: Array<{
    id: number;
    barbero_nombre: string;
    servicio_nombre: string;
    precio_usd: number;
    fecha_hora: string;
    estado: 'PENDIENTE' | 'CONFIRMADA' | 'COMPLETADA' | 'CANCELADA';
    notas: string;
    tiene_resena: number;
  }>;
  coupons: Array<{
    id: number;
    promo_titulo: string;
    promo_descripcion: string;
    barbero_nombre: string;
    codigo: string;
    estado: 'ACEPTADA' | 'CANJEADA' | 'VENCIDA';
  }>;
  completedCount: number;
  broadcasts: Array<{
    id: number;
    titulo: string;
    descripcion: string;
    barbero_nombre: string;
    created_at: string;
  }>;
}

type ClientTab = 'AGENDA' | 'BARBEROS' | 'OFERTAS';

export const ClientDashboard: React.FC<{
  token: string;
  user: AuthUser;
  publicData: PublicShopPayload;
  onLogout: () => void;
  onPublicUpdated: () => void;
}> = ({ token, user, publicData, onLogout, onPublicUpdated }) => {
  const [tab, setTab] = useState<ClientTab>('AGENDA');
  const [data, setData] = useState<ClientDashboardData | null>(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const [selectedBarberId, setSelectedBarberId] = useState<number>(publicData.barbers[0]?.id || 0);
  const [servicioId, setServicioId] = useState<number>(publicData.services[0]?.id || 0);
  const [fechaHora, setFechaHora] = useState(() => {
    const d = new Date(Date.now() + 3600000);
    return d.toISOString().slice(0, 16);
  });
  const [notas, setNotas] = useState('');

  const [reviewCitaId, setReviewCitaId] = useState<number | null>(null);
  const [reviewScore, setReviewScore] = useState(5);
  const [reviewText, setReviewText] = useState('');

  const loadData = useCallback(async () => {
    try {
      const res = await apiFetch<ClientDashboardData>('/api/client/dashboard', { token });
      if (res.data) {
        setData(res.data);
        if (res.data.preference?.barbero_id) {
          setSelectedBarberId(res.data.preference.barbero_id);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando tu cuenta.');
    }
  }, [token]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const notify = (msg: string) => {
    setFeedback(msg);
    setError('');
    setTimeout(() => setFeedback(''), 3500);
  };

  const handleSelectBarber = async (barbero_id: number) => {
    try {
      await apiFetch('/api/client/preferred-barber', {
        method: 'PUT',
        body: { barbero_id },
        token,
      });
      setSelectedBarberId(barbero_id);
      notify('Barbero preferido actualizado.');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar de barbero.');
    }
  };

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/client/appointments', {
        method: 'POST',
        body: {
          barbero_id: selectedBarberId,
          servicio_id: servicioId,
          fecha_hora: fechaHora,
          notas,
        },
        token,
        queueOffline: true,
      });
      setNotas('');
      notify(
        res.queuedOffline
          ? 'Cita guardada sin conexión; se enviará automáticamente al volver la señal.'
          : 'Solicitud de cita enviada al barbero para confirmación.'
      );
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error agendando cita.');
    }
  };

  const handleJoinQueue = async () => {
    const svc = publicData.services.find((s) => s.id === servicioId);
    try {
      await apiFetch('/api/client/queue', {
        method: 'POST',
        body: {
          barbero_id: selectedBarberId,
          servicio_nombre: svc?.nombre || 'Corte',
        },
        token,
      });
      notify('Te uniste a la fila virtual en vivo.');
      onPublicUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error uniéndose a la fila.');
    }
  };

  const handleAcceptPromo = async (promoId: number) => {
    try {
      const res = await apiFetch<{ codigo: string }>(`/api/client/promotions/${promoId}/accept`, {
        method: 'POST',
        token,
      });
      notify(`¡Cupón obtenido! Código: ${res.data?.codigo}`);
      loadData();
      onPublicUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo aceptar la promoción.');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewCitaId) return;
    try {
      await apiFetch('/api/client/reviews', {
        method: 'POST',
        body: { cita_id: reviewCitaId, calificacion: reviewScore, comentario: reviewText },
        token,
      });
      setReviewCitaId(null);
      setReviewText('');
      notify('Reseña publicada. ¡Gracias!');
      loadData();
      onPublicUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error enviando reseña.');
    }
  };

  const handleCopyRef = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      notify(`Código de referido ${code} copiado.`);
    } catch {
      // ignore
    }
  };

  if (!data) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center text-sm text-stone-600">
        Cargando tu espacio de cliente...
      </div>
    );
  }

  const progressVisits = data.completedCount % 5;

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#111215] pb-20 lg:pb-8">
      <header className="sticky top-0 z-30 bg-[#111215] text-white border-b border-stone-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/assets/aistudio/IMG-20260110-WA0009_56fc4c60.jpg"
              alt={publicData.shop.nombre}
              className="w-9 h-9 rounded-lg object-contain bg-white p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs text-amber-400 truncate">{publicData.shop.nombre}</p>
              <h1 className="text-base font-semibold font-editorial truncate">Hola, {user.nombre}</h1>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('AGENDA')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium ${
                tab === 'AGENDA' ? 'bg-amber-600 text-white' : 'text-stone-300 hover:text-white'
              }`}
            >
              Mi Agenda y Citas
            </button>
            <button
              type="button"
              onClick={() => setTab('BARBEROS')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium ${
                tab === 'BARBEROS' ? 'bg-amber-600 text-white' : 'text-stone-300 hover:text-white'
              }`}
            >
              Barberos y Portafolio
            </button>
            <button
              type="button"
              onClick={() => setTab('OFERTAS')}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium ${
                tab === 'OFERTAS' ? 'bg-amber-600 text-white' : 'text-stone-300 hover:text-white'
              }`}
            >
              Ofertas y Asistencia
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton variant="dark" />
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-700 text-xs text-stone-200 hover:bg-stone-800"
            >
              <LogOut className="w-3.5 h-3.5" />
              Salir
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {feedback && (
          <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
            {error}
          </div>
        )}

        {/* Active Barber & Attendance Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-xl border border-stone-200 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-stone-500">Tu Barbero Seleccionado</p>
              <p className="mt-1 text-base font-semibold font-editorial text-stone-900">
                {data.preference?.barbero_nombre || 'Sin elegir'}
              </p>
              <p className="text-xs text-stone-500">
                Silla #{data.preference?.silla_numero || '—'} ·{' '}
                {data.preference?.estado_vivo === 'DISPONIBLE'
                  ? 'Disponible'
                  : data.preference?.estado_vivo === 'EN_CORTE'
                  ? 'En corte'
                  : 'Fuera de turno'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTab('BARBEROS')}
              className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium hover:bg-stone-100 whitespace-nowrap"
            >
              Cambiar
            </button>
          </div>

          <div className="bg-white p-5 rounded-xl border border-stone-200">
            <p className="text-xs text-stone-500">Progreso de Asistencia (5to corte 50%)</p>
            <div className="mt-2 flex items-center justify-between text-sm font-mono font-semibold tabular-nums">
              <span>{progressVisits} / 5 visitas</span>
              <span className="text-amber-700">{data.completedCount} totales</span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-stone-100 overflow-hidden">
              <div
                className="h-full bg-amber-600 transition-all"
                style={{ width: `${(progressVisits / 5) * 100}%` }}
              />
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-stone-200 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-stone-500">Tu Código de Referido</p>
              <p className="mt-1 text-base font-mono font-semibold text-stone-900">
                {data.preference?.codigo_referido || 'ATELIER'}
              </p>
              <p className="text-xs text-stone-500">Comparte y gana beneficios</p>
            </div>
            {data.preference?.codigo_referido && (
              <button
                type="button"
                onClick={() => handleCopyRef(data.preference!.codigo_referido)}
                className="p-2.5 rounded-lg border border-stone-300 hover:bg-stone-100"
                aria-label="Copiar código"
              >
                <Copy className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* TAB: AGENDA */}
        {tab === 'AGENDA' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white rounded-xl border border-stone-200 p-5">
              <h2 className="text-base font-semibold text-stone-900">Solicitar Cita o Turno en Vivo</h2>
              <form onSubmit={handleBookAppointment} className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Barbero</label>
                  <select
                    value={selectedBarberId}
                    onChange={(e) => setSelectedBarberId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white"
                  >
                    {publicData.barbers.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nombre} (Silla #{b.silla_numero})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Servicio</label>
                  <select
                    value={servicioId}
                    onChange={(e) => setServicioId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white"
                  >
                    {publicData.services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nombre} — ${s.precio_usd.toFixed(2)} (Bs. {(s.precio_usd * publicData.shop.tasa_bcv).toFixed(0)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Fecha y Hora</label>
                  <input
                    type="datetime-local"
                    required
                    value={fechaHora}
                    onChange={(e) => setFechaHora(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Notas de estilo (opcional)</label>
                  <input
                    type="text"
                    value={notas}
                    onChange={(e) => setNotas(e.target.value)}
                    placeholder="Ej. Igual que la última vez, degradado bajo"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                  />
                </div>
                <div className="pt-1 flex flex-col gap-2">
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-lg bg-[#111215] text-white text-xs font-medium hover:bg-stone-800"
                  >
                    Solicitar Cita
                  </button>
                  <button
                    type="button"
                    onClick={handleJoinQueue}
                    className="w-full py-2.5 rounded-lg border border-stone-300 text-stone-800 text-xs font-medium hover:bg-stone-100"
                  >
                    Llegué sin cita · Entrar a Fila Virtual
                  </button>
                </div>
              </form>

              {data.preference?.notas_corte && (
                <div className="mt-5 pt-4 border-t border-stone-100 text-xs text-stone-600">
                  <strong className="text-stone-900">Tu ficha técnica de corte:</strong>{' '}
                  {data.preference.notas_corte}
                </div>
              )}
            </div>

            <div className="lg:col-span-7 bg-white rounded-xl border border-stone-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-stone-200">
                <h2 className="text-base font-semibold text-stone-900">Mis Citas</h2>
              </div>
              {data.appointments.length === 0 ? (
                <p className="p-6 text-sm text-stone-500">Aún no has solicitado citas.</p>
              ) : (
                <div className="divide-y divide-stone-100">
                  {data.appointments.map((a) => (
                    <div key={a.id} className="p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-stone-900">
                            {a.servicio_nombre} · {a.barbero_nombre}
                          </p>
                          <p className="text-xs font-mono text-stone-500 mt-0.5 tabular-nums">
                            {a.fecha_hora.replace('T', ' ')} · ${a.precio_usd.toFixed(2)}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-medium ${
                            a.estado === 'CONFIRMADA' || a.estado === 'COMPLETADA'
                              ? 'text-emerald-700'
                              : a.estado === 'PENDIENTE'
                              ? 'text-amber-700'
                              : 'text-red-700'
                          }`}
                        >
                          {a.estado}
                        </span>
                      </div>

                      {a.estado === 'COMPLETADA' && !a.tiene_resena && (
                        <div>
                          {reviewCitaId === a.id ? (
                            <form onSubmit={handleSubmitReview} className="mt-2 p-3 rounded-lg bg-stone-50 border border-stone-200 space-y-2">
                              <div className="flex items-center gap-2 text-xs">
                                <span>Calificación:</span>
                                <select
                                  value={reviewScore}
                                  onChange={(e) => setReviewScore(Number(e.target.value))}
                                  className="px-2 py-1 rounded border border-stone-300 bg-white font-mono"
                                >
                                  {[5, 4, 3, 2, 1].map((n) => (
                                    <option key={n} value={n}>
                                      {n} estrellas
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <input
                                type="text"
                                required
                                value={reviewText}
                                onChange={(e) => setReviewText(e.target.value)}
                                placeholder="Cuéntanos cómo te quedó el corte..."
                                className="w-full px-3 py-1.5 text-xs rounded border border-stone-300 bg-white"
                              />
                              <div className="flex gap-2">
                                <button
                                  type="submit"
                                  className="px-3 py-1 rounded bg-amber-600 text-white text-xs font-medium"
                                >
                                  Publicar Reseña
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setReviewCitaId(null)}
                                  className="text-xs text-stone-500"
                                >
                                  Cancelar
                                </button>
                              </div>
                            </form>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setReviewCitaId(a.id)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800"
                            >
                              <Star className="w-3.5 h-3.5" />
                              Dejar reseña verificada
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: BARBEROS Y PORTAFOLIO */}
        {tab === 'BARBEROS' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {publicData.barbers.map((b) => {
                const isSelected = data.preference?.barbero_id === b.id;
                return (
                  <div key={b.id} className="bg-white rounded-xl border border-stone-200 overflow-hidden flex flex-col">
                    <div className="aspect-square bg-stone-900 overflow-hidden">
                      {b.foto_url ? (
                        <img
                          src={b.foto_url}
                          alt={b.nombre}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-stone-400">
                          <Scissors className="w-10 h-10 text-amber-500" />
                        </div>
                      )}
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        <p className="text-xs font-mono text-stone-500">Silla #{b.silla_numero}</p>
                        <h3 className="mt-1 text-lg font-semibold font-editorial text-stone-900">{b.nombre}</h3>
                        <p className="mt-1 text-xs text-stone-500">{b.especialidades}</p>
                        <p className="mt-2 text-sm text-stone-600">{b.bio}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSelectBarber(b.id)}
                        className={`mt-4 w-full py-2.5 rounded-lg text-xs font-medium transition-colors ${
                          isSelected
                            ? 'bg-emerald-700 text-white'
                            : 'bg-[#111215] text-white hover:bg-stone-800'
                        }`}
                      >
                        {isSelected ? 'Tu Barbero Seleccionado' : 'Elegir este Barbero'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="bg-white rounded-xl border border-stone-200 p-5">
              <h3 className="text-base font-semibold text-stone-900 mb-4">Portafolio de Trabajos</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {publicData.portfolio.map((p) => (
                  <div key={p.id} className="rounded-lg border border-stone-200 overflow-hidden">
                    <img
                      src={p.media_url}
                      alt={p.titulo}
                      referrerPolicy="no-referrer"
                      className="w-full h-56 object-cover"
                    />
                    <div className="p-3">
                      <p className="text-xs text-stone-500">
                        {p.estilo} · {p.barbero_nombre}
                      </p>
                      <p className="text-sm font-medium text-stone-900">{p.titulo}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB: OFERTAS Y CUPONES */}
        {tab === 'OFERTAS' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              <h2 className="text-base font-semibold text-stone-900">Ofertas del Día y Beneficios Disponibles</h2>
              {publicData.promotions.map((pr) => (
                <div key={pr.id} className="bg-white rounded-xl border border-stone-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-amber-800">
                      {pr.tipo} · {pr.barbero_nombre}
                    </p>
                    <h3 className="mt-1 text-base font-semibold text-stone-900">{pr.titulo}</h3>
                    <p className="mt-1 text-sm text-stone-600">{pr.descripcion}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAcceptPromo(pr.id)}
                    className="px-4 py-2.5 rounded-lg bg-[#111215] text-white text-xs font-medium hover:bg-stone-800 whitespace-nowrap shrink-0"
                  >
                    Aceptar Oferta
                  </button>
                </div>
              ))}

              {data.broadcasts.length > 0 && (
                <div className="bg-white rounded-xl border border-stone-200 p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-stone-900">Avisos de tus Barberos</h3>
                  {data.broadcasts.map((br) => (
                    <div key={br.id} className="p-3 rounded-lg bg-stone-50 border border-stone-200 text-xs">
                      <p className="font-semibold text-stone-900">{br.titulo}</p>
                      <p className="text-stone-600 mt-0.5">{br.descripcion}</p>
                      <p className="text-stone-400 mt-1">De: {br.barbero_nombre}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white rounded-xl border border-stone-200 p-5">
              <h2 className="text-base font-semibold text-stone-900 flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-700" />
                Mis Cupones Obtenidos
              </h2>
              {data.coupons.length === 0 ? (
                <p className="mt-4 text-sm text-stone-500">
                  Acepta una oferta del día para generar tu código de cupón aquí.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {data.coupons.map((cp) => (
                    <div key={cp.id} className="p-3.5 rounded-lg border border-stone-200">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold text-stone-900">{cp.codigo}</span>
                        <span className={cp.estado === 'ACEPTADA' ? 'text-emerald-700 font-medium' : 'text-stone-500'}>
                          {cp.estado}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-stone-800 mt-1">{cp.promo_titulo}</p>
                      <p className="text-xs text-stone-500 mt-0.5">Válido con {cp.barbero_nombre}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Mobile Bottom Tab Bar (<= 15% viewport height, 44px+ hit targets) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-stone-200 grid grid-cols-3 h-16 pb-safe">
        <button
          type="button"
          onClick={() => setTab('AGENDA')}
          className={`flex flex-col items-center justify-center text-[11px] font-medium ${
            tab === 'AGENDA' ? 'text-amber-700' : 'text-stone-600'
          }`}
        >
          <Calendar className="w-5 h-5 mb-0.5" />
          Agenda
        </button>
        <button
          type="button"
          onClick={() => setTab('BARBEROS')}
          className={`flex flex-col items-center justify-center text-[11px] font-medium ${
            tab === 'BARBEROS' ? 'text-amber-700' : 'text-stone-600'
          }`}
        >
          <Users className="w-5 h-5 mb-0.5" />
          Barberos
        </button>
        <button
          type="button"
          onClick={() => setTab('OFERTAS')}
          className={`flex flex-col items-center justify-center text-[11px] font-medium ${
            tab === 'OFERTAS' ? 'text-amber-700' : 'text-stone-600'
          }`}
        >
          <Tag className="w-5 h-5 mb-0.5" />
          Ofertas
        </button>
      </nav>
    </div>
  );
};
