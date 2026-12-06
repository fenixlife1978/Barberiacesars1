import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarCheck,
  Check,
  CheckCircle2,
  CreditCard,
  Download,
  Image as ImageIcon,
  Lock,
  LogOut,
  Megaphone,
  Scissors,
  ShieldCheck,
  Tag,
  User,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/pwa';
import { AuthUser, PortfolioItem, PromotionItem, QueueItem } from '../types';
import { PWAInstallButton } from './PWAWidgets';

interface BarberDashboardData {
  shop: { id: number; nombre: string; tasa_bcv: number; direccion: string };
  profile: {
    id: number;
    nombre: string;
    telefono: string;
    email: string;
    silla_numero: number;
    canon_alquiler: number;
    periodo_alquiler: string;
    bio: string;
    especialidades: string;
    foto_url: string;
    horarios_propios: string;
    estado_vivo: 'DISPONIBLE' | 'EN_CORTE' | 'NO_DISPONIBLE';
  };
  appointments: Array<{
    id: number;
    cliente_nombre: string;
    cliente_telefono: string;
    servicio_nombre: string;
    precio_usd: number;
    fecha_hora: string;
    estado: 'PENDIENTE' | 'CONFIRMADA' | 'COMPLETADA' | 'CANCELADA';
    notas: string;
  }>;
  queue: QueueItem[];
  workLogs: Array<{
    id: number;
    cliente_nombre: string;
    concepto: string;
    metodo_pago: 'EFECTIVO_USD' | 'EFECTIVO_BS' | 'PAGO_MOVIL';
    banco: string;
    referencia_pago: string;
    monto_usd: number;
    monto_bs: number;
    propina_usd: number;
    tasa_cambio: number;
    fecha: string;
  }>;
  personalFinances: Array<{
    id: number;
    tipo: 'INGRESO' | 'EGRESO';
    ambito: 'SILLA_INSUMOS' | 'CUENTA_PERSONAL';
    categoria: string;
    descripcion: string;
    banco: string;
    referencia_bancaria: string;
    monto_usd: number;
    monto_bs: number;
    tasa_cambio: number;
    conciliado: number;
    fecha: string;
  }>;
  portfolio: PortfolioItem[];
  promotions: PromotionItem[];
  coupons: Array<{
    id: number;
    promo_titulo: string;
    cliente_nombre: string;
    codigo: string;
    estado: 'ACEPTADA' | 'CANJEADA' | 'VENCIDA';
    accepted_at: string;
  }>;
  clients: Array<{
    id: number;
    nombre: string;
    telefono: string;
    email: string;
    notas_corte: string;
    frecuencia_dias: number;
    codigo_referido: string;
    visitas_completadas: number;
    ultima_visita: string | null;
  }>;
  chairPayments: Array<{
    id: number;
    semana_correspondiente: string;
    monto_usd: number;
    monto_bs: number;
    estado: string;
    fecha: string;
  }>;
}

type BarberTab = 'CITAS' | 'CAJA' | 'PRIVADO' | 'CLIENTES' | 'PORTAFOLIO' | 'PROMOS' | 'PERFIL';

export const BarberDashboard: React.FC<{
  token: string;
  user: AuthUser;
  liveTasaBcv?: number;
  onLogout: () => void;
  onPublicUpdated: () => void;
}> = ({ token, user, liveTasaBcv, onLogout, onPublicUpdated }) => {
  const [tab, setTab] = useState<BarberTab>('CITAS');
  const [data, setData] = useState<BarberDashboardData | null>(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  // Forms
  const [workForm, setWorkForm] = useState({
    cliente_nombre: '',
    concepto: 'Corte Clásico / Skin Fade',
    metodo_pago: 'EFECTIVO_USD',
    banco: '',
    referencia_pago: '',
    monto_usd: '12',
    propina_usd: '0',
  });

  const [privateForm, setPrivateForm] = useState({
    tipo: 'EGRESO',
    ambito: 'SILLA_INSUMOS',
    categoria: 'Alquiler de silla / Insumos',
    descripcion: '',
    banco: '',
    referencia_bancaria: '',
    monto_usd: '',
  });

  const [portfolioForm, setPortfolioForm] = useState({
    tipo: 'FOTO',
    media_url: '/src/assets/images/portfolio_skin_fade_1796427945929.jpg',
    titulo: '',
    estilo: 'Skin Fade',
  });

  const [promoForm, setPromoForm] = useState({
    tipo: 'OFERTA_DIA',
    titulo: '',
    descripcion: '',
    cupos_max: '15',
    vence_en: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    segmento: 'TODOS',
  });

  const [profileForm, setProfileForm] = useState({
    bio: '',
    especialidades: '',
    horarios_propios: '',
    foto_url: '',
  });

  const [editingClient, setEditingClient] = useState<{
    id: number;
    nombre: string;
    notas_corte: string;
    frecuencia_dias: number;
  } | null>(null);

  const [completingCita, setCompletingCita] = useState<number | null>(null);
  const [completeMethod, setCompleteMethod] = useState('EFECTIVO_USD');

  const loadData = useCallback(async () => {
    try {
      const res = await apiFetch<BarberDashboardData>('/api/barber/dashboard', { token });
      if (res.data) {
        setData(res.data);
        setProfileForm({
          bio: res.data.profile.bio || '',
          especialidades: res.data.profile.especialidades || '',
          horarios_propios: res.data.profile.horarios_propios || '',
          foto_url: res.data.profile.foto_url || '',
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando panel del barbero.');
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

  const handleStatusChange = async (estado_vivo: 'DISPONIBLE' | 'EN_CORTE' | 'NO_DISPONIBLE') => {
    try {
      await apiFetch('/api/barber/profile', { method: 'PUT', body: { estado_vivo }, token });
      notify('Estado en vivo actualizado.');
      loadData();
      onPublicUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cambiando estado.');
    }
  };

  const handleAppointmentAction = async (
    id: number,
    estado: string,
    extra: Record<string, unknown> = {}
  ) => {
    try {
      await apiFetch(`/api/barber/appointments/${id}`, {
        method: 'PATCH',
        body: { estado, ...extra },
        token,
      });
      setCompletingCita(null);
      notify(
        estado === 'COMPLETADA'
          ? 'Cita completada y registrada en tu caja de trabajo.'
          : `Cita actualizada a ${estado}.`
      );
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando cita.');
    }
  };

  const handleQueueAction = async (id: number, estado: string) => {
    try {
      await apiFetch(`/api/barber/queue/${id}`, { method: 'PATCH', body: { estado }, token });
      notify('Turno de fila virtual actualizado.');
      loadData();
      onPublicUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error en fila.');
    }
  };

  const handleCreateWorkLog = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/barber/work-logs', {
        method: 'POST',
        body: workForm,
        token,
        queueOffline: true,
      });
      notify(
        res.queuedOffline
          ? 'Cobro guardado sin conexión para sincronizar.'
          : 'Cobro de servicio registrado en tu caja.'
      );
      setWorkForm((prev) => ({ ...prev, cliente_nombre: '', referencia_pago: '', propina_usd: '0' }));
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error registrando cobro.');
    }
  };

  const handleCreatePrivateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/barber/personal-finances', {
        method: 'POST',
        body: privateForm,
        token,
        queueOffline: true,
      });
      notify(
        res.queuedOffline
          ? 'Movimiento privado guardado offline.'
          : 'Movimiento privado registrado en tu conciliación personal.'
      );
      setPrivateForm((prev) => ({ ...prev, descripcion: '', referencia_bancaria: '', monto_usd: '' }));
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando movimiento privado.');
    }
  };

  const handleToggleReconcile = async (id: number, current: number) => {
    try {
      await apiFetch(`/api/barber/personal-finances/${id}/reconcile`, {
        method: 'PATCH',
        body: { conciliado: !current },
        token,
      });
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error conciliando.');
    }
  };

  const handleExportPersonalReconciliation = () => {
    if (!data) return;
    const lines = [
      `RESPALDO PERSONAL SUDEBAN / SENIAT - ${data.profile.nombre}`,
      'FECHA,TIPO,AMBITO,CATEGORIA,DESCRIPCION,BANCO,REFERENCIA,MONTO_USD,MONTO_BS,CONCILIADO',
      ...data.personalFinances.map(
        (f) =>
          `${f.fecha.slice(0, 10)},${f.tipo},${f.ambito},"${f.categoria}","${f.descripcion}",${f.banco},${f.referencia_bancaria},${f.monto_usd.toFixed(2)},${f.monto_bs.toFixed(2)},${f.conciliado ? 'SI' : 'NO'}`
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Conciliacion_Personal_${user.nombre.replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notify('Respaldo de conciliación personal descargado.');
  };

  const handlePublishPortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/barber/portfolio', { method: 'POST', body: portfolioForm, token });
      setPortfolioForm((prev) => ({ ...prev, titulo: '' }));
      notify('Trabajo publicado en tu portafolio.');
      loadData();
      onPublicUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error publicando.');
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/barber/promotions', {
        method: 'POST',
        body: {
          ...promoForm,
          reglas_json: { segmento: promoForm.segmento },
        },
        token,
      });
      setPromoForm((prev) => ({ ...prev, titulo: '', descripcion: '' }));
      notify('Promoción publicada para tus clientes.');
      loadData();
      onPublicUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creando promoción.');
    }
  };

  const handleRedeemCoupon = async (id: number) => {
    try {
      await apiFetch(`/api/barber/coupons/${id}/redeem`, { method: 'PATCH', token });
      notify('Cupón validado y canjeado.');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error canjeando cupón.');
    }
  };

  const handleSaveClientNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient) return;
    try {
      await apiFetch(`/api/barber/clients/${editingClient.id}/notes`, {
        method: 'PATCH',
        body: {
          notas_corte: editingClient.notas_corte,
          frecuencia_dias: editingClient.frecuencia_dias,
        },
        token,
      });
      setEditingClient(null);
      notify('Ficha técnica del cliente actualizada.');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando notas.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/barber/profile', { method: 'PUT', body: profileForm, token });
      notify('Perfil profesional actualizado.');
      loadData();
      onPublicUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando perfil.');
    }
  };

  if (!data) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center text-sm text-stone-600">
        Cargando tu puesto de trabajo...
      </div>
    );
  }

  const totalWorkUsd = data.workLogs.reduce((acc, w) => acc + w.monto_usd + w.propina_usd, 0);
  const totalPrivateInBs = data.personalFinances
    .filter((f) => f.tipo === 'INGRESO')
    .reduce((acc, f) => acc + f.monto_bs, 0);
  const totalPrivateOutBs = data.personalFinances
    .filter((f) => f.tipo === 'EGRESO')
    .reduce((acc, f) => acc + f.monto_bs, 0);

  const navItems: Array<{ id: BarberTab; label: string; icon: React.ReactNode }> = [
    { id: 'CITAS', label: 'Citas y Fila', icon: <CalendarCheck className="w-4 h-4" /> },
    { id: 'CAJA', label: 'Caja Trabajo', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'PRIVADO', label: 'Privado / SENIAT', icon: <Lock className="w-4 h-4" /> },
    { id: 'CLIENTES', label: 'Fichas Clientes', icon: <Users className="w-4 h-4" /> },
    { id: 'PORTAFOLIO', label: 'Fotos y Reels', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'PROMOS', label: 'Ofertas y Difusión', icon: <Tag className="w-4 h-4" /> },
    { id: 'PERFIL', label: 'Mi Perfil', icon: <User className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#111215] flex flex-col lg:flex-row">
      <aside className="w-full lg:w-64 bg-[#111215] text-stone-100 shrink-0 flex flex-col justify-between">
        <div className="p-5">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/IMG-20260110-WA0009_56fc4c60.jpg"
              alt={data.shop.nombre}
              className="w-10 h-10 rounded-lg object-contain bg-white p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs text-amber-400 font-medium">
                Barbero · Silla #{data.profile.silla_numero}
              </p>
              <h1 className="text-base font-bold font-editorial text-white truncate">
                {data.profile.nombre}
              </h1>
              <p className="text-xs text-stone-400 truncate">{data.shop.nombre}</p>
            </div>
          </div>

          {/* Live status switch */}
          <div className="mt-4">
            <p className="text-[11px] text-stone-400 mb-1.5">Estado en vivo</p>
            <div className="grid grid-cols-3 gap-1 p-1 bg-stone-900 rounded-lg">
              {(['DISPONIBLE', 'EN_CORTE', 'NO_DISPONIBLE'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => handleStatusChange(st)}
                  className={`py-1.5 px-1 rounded text-[11px] font-medium transition-colors ${
                    data.profile.estado_vivo === st
                      ? st === 'DISPONIBLE'
                        ? 'bg-emerald-700 text-white'
                        : st === 'EN_CORTE'
                        ? 'bg-amber-600 text-white'
                        : 'bg-stone-700 text-white'
                      : 'text-stone-400 hover:text-white'
                  }`}
                >
                  {st === 'DISPONIBLE' ? 'Libre' : st === 'EN_CORTE' ? 'Cortando' : 'Pausa'}
                </button>
              ))}
            </div>
          </div>

          <nav className="mt-5 flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  tab === item.id
                    ? 'bg-amber-600 text-white'
                    : 'text-stone-300 hover:bg-stone-800 hover:text-white'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="p-5 border-t border-stone-800 hidden lg:flex flex-col gap-2">
          <PWAInstallButton variant="dark" />
          <button
            type="button"
            onClick={onLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs text-stone-400 hover:text-white hover:bg-stone-800"
          >
            <LogOut className="w-3.5 h-3.5" />
            Cerrar Sesión
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0">
        <header className="bg-white border-b border-stone-200 px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-stone-500">
              Puesto #{data.profile.silla_numero} / {navItems.find((n) => n.id === tab)?.label}
            </p>
            <p className="text-sm font-mono tabular-nums text-stone-900 mt-0.5">
              Tasa BCV: Bs. {Number(liveTasaBcv ?? data.shop.tasa_bcv).toFixed(2)} (Auto 30s) · Canon: ${data.profile.canon_alquiler}/{data.profile.periodo_alquiler}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="lg:hidden px-3 py-2 rounded-lg border border-stone-300 text-xs font-medium"
          >
            Salir
          </button>
        </header>

        <div className="p-6 max-w-6xl space-y-6">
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

          {/* TAB: CITAS Y FILA */}
          {tab === 'CITAS' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white rounded-xl border border-stone-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-stone-200">
                  <h2 className="text-base font-semibold text-stone-900">Solicitudes y Agenda de Citas</h2>
                </div>
                {data.appointments.length === 0 ? (
                  <p className="p-6 text-sm text-stone-500">No tienes citas agendadas todavía.</p>
                ) : (
                  <div className="divide-y divide-stone-100">
                    {data.appointments.map((c) => (
                      <div key={c.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-stone-900">
                              {c.cliente_nombre} · {c.servicio_nombre}
                            </p>
                            <p className="text-xs font-mono text-stone-500 mt-0.5 tabular-nums">
                              {c.fecha_hora.replace('T', ' ')} · ${c.precio_usd.toFixed(2)} · Tel: {c.cliente_telefono}
                            </p>
                            {c.notas && <p className="text-xs text-stone-600 mt-1">Nota: {c.notas}</p>}
                          </div>
                          <span className="text-xs font-medium text-stone-700">{c.estado}</span>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {c.estado === 'PENDIENTE' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleAppointmentAction(c.id, 'CONFIRMADA')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAppointmentAction(c.id, 'CANCELADA')}
                                className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50"
                              >
                                Rechazar
                              </button>
                            </>
                          )}
                          {(c.estado === 'CONFIRMADA' || c.estado === 'PENDIENTE') && (
                            <button
                              type="button"
                              onClick={() => setCompletingCita(c.id)}
                              className="px-3 py-1.5 rounded-lg bg-[#111215] text-white text-xs font-medium hover:bg-stone-800"
                            >
                              Completar y Cobrar
                            </button>
                          )}
                        </div>

                        {completingCita === c.id && (
                          <div className="p-3 rounded-lg bg-stone-50 border border-stone-200 flex flex-wrap items-center gap-2">
                            <select
                              value={completeMethod}
                              onChange={(e) => setCompleteMethod(e.target.value)}
                              className="px-2.5 py-1.5 text-xs rounded border border-stone-300 bg-white"
                            >
                              <option value="EFECTIVO_USD">Efectivo USD</option>
                              <option value="EFECTIVO_BS">Efectivo Bs.</option>
                              <option value="PAGO_MOVIL">Pago Móvil</option>
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                handleAppointmentAction(c.id, 'COMPLETADA', { metodo_pago: completeMethod })
                              }
                              className="px-3 py-1.5 rounded bg-amber-600 text-white text-xs font-medium hover:bg-amber-700"
                            >
                              Registrar Ingreso
                            </button>
                            <button
                              type="button"
                              onClick={() => setCompletingCita(null)}
                              className="text-xs text-stone-500"
                            >
                              Cancelar
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 bg-white rounded-xl border border-stone-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-stone-200">
                  <h2 className="text-base font-semibold text-stone-900">Fila Virtual Sin Cita (Walk-in)</h2>
                </div>
                {data.queue.length === 0 ? (
                  <p className="p-6 text-sm text-stone-500">No hay clientes en espera en la fila virtual.</p>
                ) : (
                  <div className="divide-y divide-stone-100">
                    {data.queue.map((q) => (
                      <div key={q.id} className="p-4 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-stone-900">{q.cliente_nombre}</p>
                          <p className="text-xs text-stone-500">
                            {q.servicio_nombre} · {q.estado}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {q.estado === 'ESPERANDO' && (
                            <button
                              type="button"
                              onClick={() => handleQueueAction(q.id, 'ATENDIENDO')}
                              className="px-2.5 py-1.5 rounded bg-amber-600 text-white text-xs font-medium"
                            >
                              Pasar a silla
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleQueueAction(q.id, 'COMPLETADO')}
                            className="px-2.5 py-1.5 rounded bg-stone-900 text-white text-xs font-medium"
                          >
                            Listo
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: CAJA DE TRABAJO */}
          {tab === 'CAJA' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-white rounded-xl border border-stone-200 p-5">
                <h2 className="text-base font-semibold text-stone-900">Registrar Cobro por Servicio</h2>
                <p className="text-xs text-stone-500 mt-1">
                  Los cobros por Pago Móvil se reflejan también en tu conciliación bancaria privada.
                </p>
                <form onSubmit={handleCreateWorkLog} className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Cliente</label>
                    <input
                      type="text"
                      value={workForm.cliente_nombre}
                      onChange={(e) => setWorkForm({ ...workForm, cliente_nombre: e.target.value })}
                      placeholder="Nombre o Cliente directo"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Servicio / Concepto</label>
                    <input
                      type="text"
                      required
                      value={workForm.concepto}
                      onChange={(e) => setWorkForm({ ...workForm, concepto: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Monto USD</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={workForm.monto_usd}
                        onChange={(e) => setWorkForm({ ...workForm, monto_usd: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Propina USD</label>
                      <input
                        type="number"
                        step="0.01"
                        value={workForm.propina_usd}
                        onChange={(e) => setWorkForm({ ...workForm, propina_usd: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Método de Pago</label>
                    <select
                      value={workForm.metodo_pago}
                      onChange={(e) => setWorkForm({ ...workForm, metodo_pago: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white"
                    >
                      <option value="EFECTIVO_USD">Efectivo USD</option>
                      <option value="EFECTIVO_BS">Efectivo Bolívares (Bs.)</option>
                      <option value="PAGO_MOVIL">Pago Móvil</option>
                    </select>
                  </div>
                  {workForm.metodo_pago === 'PAGO_MOVIL' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Banco</label>
                        <input
                          type="text"
                          value={workForm.banco}
                          onChange={(e) => setWorkForm({ ...workForm, banco: e.target.value })}
                          placeholder="Ej. Banesco / Mercantil"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Referencia</label>
                        <input
                          type="text"
                          value={workForm.referencia_pago}
                          onChange={(e) => setWorkForm({ ...workForm, referencia_pago: e.target.value })}
                          placeholder="Últimos 6 dígitos"
                          className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                        />
                      </div>
                    </div>
                  )}
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-lg bg-[#111215] text-white text-xs font-medium hover:bg-stone-800"
                  >
                    Registrar Cobro
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7 bg-white rounded-xl border border-stone-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
                  <h2 className="text-base font-semibold text-stone-900">Servicios Cobrados</h2>
                  <span className="text-sm font-mono font-semibold tabular-nums text-emerald-700">
                    Total: ${totalWorkUsd.toFixed(2)}
                  </span>
                </div>
                {data.workLogs.length === 0 ? (
                  <p className="p-6 text-sm text-stone-500">Aún no hay servicios cobrados.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-stone-50 border-b border-stone-200 text-stone-600">
                          <th className="py-2.5 px-3">Concepto / Cliente</th>
                          <th className="py-2.5 px-3">Método / Ref</th>
                          <th className="py-2.5 px-3 text-right">USD + Propina</th>
                          <th className="py-2.5 px-3 text-right">Equiv. Bs.</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {data.workLogs.map((w) => (
                          <tr key={w.id}>
                            <td className="py-2.5 px-3">
                              <span className="font-medium text-stone-900 block">{w.concepto}</span>
                              <span className="text-stone-500">{w.cliente_nombre}</span>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-stone-600">
                              {w.metodo_pago} {w.referencia_pago ? `· ${w.referencia_pago}` : ''}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                              ${(w.monto_usd + w.propina_usd).toFixed(2)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-600">
                              Bs. {w.monto_bs.toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: FINANZAS PRIVADAS & CONCILIACION SUDEBAN-SENIAT */}
          {tab === 'PRIVADO' && (
            <div className="space-y-6">
              <div className="p-4 rounded-xl bg-stone-900 text-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      Bóveda Financiera Privada (Invisible para el Dueño)
                    </h2>
                    <p className="text-xs text-stone-300 mt-0.5">
                      Control exclusivo de tus insumos de silla, gastos personales y conciliación bancaria de tu cuenta personal ante fiscalizaciones individuales SUDEBAN–SENIAT.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleExportPersonalReconciliation}
                  className="px-3.5 py-2 rounded-lg bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exportar Respaldo CSV
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white p-4 rounded-xl border border-stone-200">
                  <p className="text-xs text-stone-500">Entradas en Cuenta Personal</p>
                  <p className="mt-1 text-xl font-mono font-semibold tabular-nums text-emerald-700">
                    Bs. {totalPrivateInBs.toFixed(2)}
                  </p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-stone-200">
                  <p className="text-xs text-stone-500">Egresos Silla + Personales</p>
                  <p className="mt-1 text-xl font-mono font-semibold tabular-nums text-red-700">
                    Bs. {totalPrivateOutBs.toFixed(2)}
                  </p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-stone-200">
                  <p className="text-xs text-stone-500">Balance Conciliación Personal</p>
                  <p className="mt-1 text-xl font-mono font-semibold tabular-nums text-stone-900">
                    Bs. {(totalPrivateInBs - totalPrivateOutBs).toFixed(2)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 bg-white rounded-xl border border-stone-200 p-5">
                  <h3 className="text-base font-semibold text-stone-900">Registrar Movimiento Privado</h3>
                  <form onSubmit={handleCreatePrivateEntry} className="mt-4 space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Tipo</label>
                        <select
                          value={privateForm.tipo}
                          onChange={(e) => setPrivateForm({ ...privateForm, tipo: e.target.value })}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white"
                        >
                          <option value="EGRESO">Egreso / Gasto</option>
                          <option value="INGRESO">Ingreso Cuenta Personal</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Ámbito</label>
                        <select
                          value={privateForm.ambito}
                          onChange={(e) => setPrivateForm({ ...privateForm, ambito: e.target.value })}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white"
                        >
                          <option value="SILLA_INSUMOS">Silla e Insumos</option>
                          <option value="CUENTA_PERSONAL">Cuenta Personal</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Categoría</label>
                      <input
                        type="text"
                        required
                        value={privateForm.categoria}
                        onChange={(e) => setPrivateForm({ ...privateForm, categoria: e.target.value })}
                        placeholder="Navajas, ceras, alquiler silla, mercado personal..."
                        className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Descripción</label>
                      <input
                        type="text"
                        required
                        value={privateForm.descripcion}
                        onChange={(e) => setPrivateForm({ ...privateForm, descripcion: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Monto USD</label>
                        <input
                          type="number"
                          step="0.01"
                          required
                          value={privateForm.monto_usd}
                          onChange={(e) => setPrivateForm({ ...privateForm, monto_usd: e.target.value })}
                          className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Banco</label>
                        <input
                          type="text"
                          value={privateForm.banco}
                          onChange={(e) => setPrivateForm({ ...privateForm, banco: e.target.value })}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Ref. Bancaria</label>
                        <input
                          type="text"
                          value={privateForm.referencia_bancaria}
                          onChange={(e) => setPrivateForm({ ...privateForm, referencia_bancaria: e.target.value })}
                          className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-lg bg-[#111215] text-white text-xs font-medium hover:bg-stone-800"
                    >
                      Guardar en Registro Privado
                    </button>
                  </form>
                </div>

                <div className="lg:col-span-7 bg-white rounded-xl border border-stone-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-stone-200">
                    <h3 className="text-base font-semibold text-stone-900">Conciliación de Movimientos Privados</h3>
                  </div>
                  {data.personalFinances.length === 0 ? (
                    <p className="p-6 text-sm text-stone-500">
                      Registra aquí tus egresos de insumos/silla y gastos o entradas de tu cuenta bancaria personal.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-stone-50 border-b border-stone-200 text-stone-600">
                            <th className="py-2.5 px-3">Detalle</th>
                            <th className="py-2.5 px-3">Ámbito</th>
                            <th className="py-2.5 px-3 text-right">USD</th>
                            <th className="py-2.5 px-3 text-right">Bs.</th>
                            <th className="py-2.5 px-3 text-center">Conciliado</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {data.personalFinances.map((f) => (
                            <tr key={f.id}>
                              <td className="py-2.5 px-3">
                                <span className="font-medium text-stone-900 block">{f.descripcion}</span>
                                <span className="text-stone-500 font-mono">
                                  {f.categoria} {f.referencia_bancaria ? `· Ref ${f.referencia_bancaria}` : ''}
                                </span>
                              </td>
                              <td className="py-2.5 px-3">{f.ambito === 'SILLA_INSUMOS' ? 'Silla/Insumos' : 'Personal'}</td>
                              <td
                                className={`py-2.5 px-3 text-right font-mono tabular-nums font-medium ${
                                  f.tipo === 'INGRESO' ? 'text-emerald-700' : 'text-red-700'
                                }`}
                              >
                                {f.tipo === 'INGRESO' ? '+' : '-'}${f.monto_usd.toFixed(2)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-600">
                                {f.monto_bs.toFixed(2)}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleToggleReconcile(f.id, f.conciliado)}
                                  className={`px-2 py-1 rounded text-[11px] font-medium inline-flex items-center gap-1 ${
                                    f.conciliado
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                                  }`}
                                >
                                  <Check className="w-3 h-3" />
                                  {f.conciliado ? 'Conciliado' : 'Pendiente'}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB: FICHAS DE CLIENTES */}
          {tab === 'CLIENTES' && (
            <div className="bg-white rounded-xl border border-stone-200 overflow-hidden">
              <div className="px-5 py-4 border-b border-stone-200">
                <h2 className="text-base font-semibold text-stone-900">Fichas Técnicas y Recordatorios</h2>
              </div>
              {data.clients.length === 0 ? (
                <p className="p-6 text-sm text-stone-500">
                  Cuando los clientes te elijan como su barbero preferido aparecerán aquí.
                </p>
              ) : (
                <div className="divide-y divide-stone-100">
                  {data.clients.map((cl) => {
                    const daysSince = cl.ultima_visita
                      ? Math.floor((Date.now() - new Date(cl.ultima_visita).getTime()) / 86400000)
                      : null;
                    const needsTouchup = daysSince !== null && daysSince >= cl.frecuencia_dias;
                    const waReminder = encodeURIComponent(
                      `Hola ${cl.nombre}, te saluda ${data.profile.nombre} de ${data.shop.nombre}. Ya han pasado ${daysSince || cl.frecuencia_dias} días desde tu último corte, ¿agendamos tu retoque?`
                    );
                    return (
                      <div key={cl.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-stone-900">{cl.nombre}</span>
                            <span className="text-xs font-mono text-stone-500">
                              {cl.visitas_completadas} visitas · Cada {cl.frecuencia_dias} días
                            </span>
                            {needsTouchup && (
                              <span className="text-xs font-medium text-amber-700">· Toca retoque</span>
                            )}
                          </div>
                          <p className="text-xs text-stone-600 mt-1">
                            Ficha técnica: {cl.notas_corte || 'Sin notas técnicas todavía (peine, degradado, barba).'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingClient({
                                id: cl.id,
                                nombre: cl.nombre,
                                notas_corte: cl.notas_corte || '',
                                frecuencia_dias: cl.frecuencia_dias || 15,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium hover:bg-stone-100"
                          >
                            Editar Ficha
                          </button>
                          <a
                            href={`https://wa.me/${cl.telefono.replace(/[^0-9]/g, '')}?text=${waReminder}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800"
                          >
                            Recordar Retoque
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {editingClient && (
                <form onSubmit={handleSaveClientNotes} className="p-5 bg-stone-50 border-t border-stone-200 space-y-3">
                  <p className="text-xs font-semibold text-stone-900">
                    Notas técnicas para {editingClient.nombre}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <input
                      type="text"
                      value={editingClient.notas_corte}
                      onChange={(e) => setEditingClient({ ...editingClient, notas_corte: e.target.value })}
                      placeholder="Ej. Skin fade medio con #0.5, arriba tijera 2 dedos, barba cuadrada"
                      className="sm:col-span-3 px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white"
                    />
                    <input
                      type="number"
                      min={5}
                      max={60}
                      value={editingClient.frecuencia_dias}
                      onChange={(e) =>
                        setEditingClient({ ...editingClient, frecuencia_dias: Number(e.target.value) })
                      }
                      className="px-3 py-2 text-sm font-mono rounded-lg border border-stone-300 bg-white"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-[#111215] text-white text-xs font-medium"
                    >
                      Guardar Ficha
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingClient(null)}
                      className="px-4 py-2 text-xs text-stone-600"
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* TAB: PORTAFOLIO */}
          {tab === 'PORTAFOLIO' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-white rounded-xl border border-stone-200 p-5">
                <h2 className="text-base font-semibold text-stone-900">Publicar Foto o Reel</h2>
                <form onSubmit={handlePublishPortfolio} className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Tipo</label>
                    <select
                      value={portfolioForm.tipo}
                      onChange={(e) => setPortfolioForm({ ...portfolioForm, tipo: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white"
                    >
                      <option value="FOTO">Foto de Corte</option>
                      <option value="REEL">Reel Corto (Video URL)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Título del trabajo</label>
                    <input
                      type="text"
                      required
                      value={portfolioForm.titulo}
                      onChange={(e) => setPortfolioForm({ ...portfolioForm, titulo: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Estilo</label>
                    <input
                      type="text"
                      required
                      value={portfolioForm.estilo}
                      onChange={(e) => setPortfolioForm({ ...portfolioForm, estilo: e.target.value })}
                      placeholder="Skin Fade, Taper, Barba, Clásico..."
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">URL Multimedia</label>
                    <input
                      type="text"
                      required
                      value={portfolioForm.media_url}
                      onChange={(e) => setPortfolioForm({ ...portfolioForm, media_url: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-lg bg-[#111215] text-white text-xs font-medium"
                  >
                    Publicar en Galería
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {data.portfolio.map((p) => (
                  <div key={p.id} className="bg-white rounded-xl border border-stone-200 overflow-hidden">
                    <div className="aspect-[4/3] bg-stone-900 overflow-hidden">
                      <img
                        src={p.media_url}
                        alt={p.titulo}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-3.5">
                      <p className="text-xs text-stone-500">
                        {p.tipo} · {p.estilo}
                      </p>
                      <p className="text-sm font-semibold text-stone-900 mt-0.5">{p.titulo}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB: PROMOCIONES, CUPONES Y DIFUSIÓN */}
          {tab === 'PROMOS' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-white rounded-xl border border-stone-200 p-5">
                <h2 className="text-base font-semibold text-stone-900">Crear Oferta o Difusión Masiva</h2>
                <form onSubmit={handleCreatePromo} className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Modalidad</label>
                    <select
                      value={promoForm.tipo}
                      onChange={(e) => setPromoForm({ ...promoForm, tipo: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white"
                    >
                      <option value="OFERTA_DIA">Oferta del Día (con cupos limitados)</option>
                      <option value="ASISTENCIA">Promoción por Asistencia</option>
                      <option value="REFERIDO">Programa de Referidos</option>
                      <option value="MASIVA">Difusión Masiva a Clientes</option>
                    </select>
                  </div>
                  {promoForm.tipo === 'MASIVA' && (
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Segmento</label>
                      <select
                        value={promoForm.segmento}
                        onChange={(e) => setPromoForm({ ...promoForm, segmento: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white"
                      >
                        <option value="TODOS">Todos mis clientes</option>
                        <option value="INACTIVOS">Clientes inactivos</option>
                        <option value="VIP">Clientes frecuentes / VIP</option>
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Título</label>
                    <input
                      type="text"
                      required
                      value={promoForm.titulo}
                      onChange={(e) => setPromoForm({ ...promoForm, titulo: e.target.value })}
                      placeholder="Ej. Hora Feliz Barba $7 hoy 2-5 PM"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Descripción y condiciones</label>
                    <textarea
                      rows={2}
                      required
                      value={promoForm.descripcion}
                      onChange={(e) => setPromoForm({ ...promoForm, descripcion: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Cupos máximos</label>
                      <input
                        type="number"
                        min={1}
                        value={promoForm.cupos_max}
                        onChange={(e) => setPromoForm({ ...promoForm, cupos_max: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Vence el</label>
                      <input
                        type="date"
                        value={promoForm.vence_en}
                        onChange={(e) => setPromoForm({ ...promoForm, vence_en: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-lg bg-[#111215] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    <Megaphone className="w-3.5 h-3.5" />
                    Publicar Campaña
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7 space-y-5">
                <div className="bg-white rounded-xl border border-stone-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-stone-200">
                    <h3 className="text-base font-semibold text-stone-900">Cupones Aceptados por Clientes</h3>
                  </div>
                  {data.coupons.length === 0 ? (
                    <p className="p-5 text-sm text-stone-500">Ningún cliente ha reclamado un cupón todavía.</p>
                  ) : (
                    <div className="divide-y divide-stone-100">
                      {data.coupons.map((cp) => (
                        <div key={cp.id} className="p-4 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-stone-900">{cp.cliente_nombre}</p>
                            <p className="text-xs text-stone-500">
                              {cp.promo_titulo} · <span className="font-mono">{cp.codigo}</span>
                            </p>
                          </div>
                          {cp.estado === 'ACEPTADA' ? (
                            <button
                              type="button"
                              onClick={() => handleRedeemCoupon(cp.id)}
                              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium hover:bg-amber-700"
                            >
                              Canjear Cupón
                            </button>
                          ) : (
                            <span className="text-xs font-medium text-emerald-700">{cp.estado}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-white rounded-xl border border-stone-200 p-5">
                  <h3 className="text-sm font-semibold text-stone-900 mb-3">Tus Campañas Activas</h3>
                  <div className="space-y-2.5">
                    {data.promotions.map((pr) => (
                      <div key={pr.id} className="p-3 rounded-lg border border-stone-200 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <span className="font-semibold text-stone-900 block">{pr.titulo}</span>
                          <span className="text-stone-500">{pr.tipo} · Cupos {pr.cupos_usados || 0}/{pr.cupos_max}</span>
                        </div>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(`${pr.titulo}: ${pr.descripcion}`)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded border border-stone-300 text-stone-700 hover:bg-stone-100 whitespace-nowrap"
                        >
                          Difundir WhatsApp
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: PERFIL */}
          {tab === 'PERFIL' && (
            <div className="max-w-xl bg-white rounded-xl border border-stone-200 p-6">
              <h2 className="text-base font-semibold text-stone-900 flex items-center gap-2">
                <Scissors className="w-4 h-4 text-amber-700" />
                Perfil Profesional y Horarios
              </h2>
              <form onSubmit={handleSaveProfile} className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Biografía</label>
                  <textarea
                    rows={3}
                    value={profileForm.bio}
                    onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Especialidades</label>
                  <input
                    type="text"
                    value={profileForm.especialidades}
                    onChange={(e) => setProfileForm({ ...profileForm, especialidades: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">Horarios propios</label>
                  <input
                    type="text"
                    value={profileForm.horarios_propios}
                    onChange={(e) => setProfileForm({ ...profileForm, horarios_propios: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1">URL de Foto</label>
                  <input
                    type="text"
                    value={profileForm.foto_url}
                    onChange={(e) => setProfileForm({ ...profileForm, foto_url: e.target.value })}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-lg bg-[#111215] text-white text-xs font-medium"
                >
                  Guardar Perfil
                </button>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
