import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  Plus,
  QrCode,
  Receipt,
  RefreshCw,
  Settings,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/pwa';
import { AuthUser, ServiceItem, ShopInfo } from '../types';
import { PWAInstallButton, ShareQRModal } from './PWAWidgets';

interface AdminOverview {
  shop: ShopInfo;
  barbers: Array<{
    id: number;
    nombre: string;
    telefono: string;
    email: string;
    activo: number;
    has_password: number;
    silla_numero: number;
    canon_alquiler: number;
    periodo_alquiler: 'SEMANAL' | 'MENSUAL';
    porcentaje_comision: number;
    estado_vivo: string;
    total_servicios: number;
    produccion_usd: number;
    produccion_bs: number;
    alquiler_pagado_usd: number;
  }>;
  chairPayments: Array<{
    id: number;
    barbero_id: number;
    barbero_nombre: string;
    silla_numero: number;
    semana_correspondiente: string;
    cuenta_destino: 'PERSONAL' | 'EMPRESARIAL';
    metodo_pago: string;
    referencia_bancaria: string;
    monto_usd: number;
    monto_bs: number;
    tasa_cambio: number;
    estado: 'PAGADO' | 'PARCIAL' | 'PENDIENTE';
    comprobante_ref: string;
    fecha: string;
  }>;
  expenses: Array<{
    id: number;
    categoria: string;
    descripcion: string;
    proveedor: string;
    rif_proveedor: string;
    numero_factura: string;
    base_imponible_bs: number;
    monto_iva_bs: number;
    total_bs: number;
    total_usd: number;
    cuenta_origen: 'PERSONAL' | 'EMPRESARIAL';
    fecha: string;
  }>;
  journalEntries: Array<{
    id: number;
    origen_tipo: string;
    numero_asiento: string;
    fecha: string;
    descripcion: string;
    cuenta_codigo: string;
    cuenta_nombre: string;
    debe_bs: number;
    haber_bs: number;
    debe_usd: number;
    haber_usd: number;
  }>;
  workLogsByBarber: Array<{
    id: number;
    barbero_nombre: string;
    concepto: string;
    metodo_pago: string;
    monto_usd: number;
    monto_bs: number;
    fecha: string;
  }>;
  seniatDeclarations: Array<{
    id: number;
    periodo_mes: number;
    periodo_anio: number;
    total_ingresos_empresarial_bs: number;
    total_ingresos_personal_bs: number;
    debito_fiscal_iva_bs: number;
    credito_fiscal_iva_bs: number;
    cuota_iva_bs: number;
    estado_declaracion: string;
    created_at: string;
  }>;
  services: ServiceItem[];
}

type AdminTab =
  | 'RESUMEN'
  | 'BARBEROS'
  | 'PAGOS_SILLA'
  | 'GASTOS'
  | 'CONTABILIDAD'
  | 'SENIAT'
  | 'CONFIG';

export const AdminDashboard: React.FC<{
  token: string;
  user: AuthUser;
  liveTasaBcv?: number;
  onLogout: () => void;
  onShopUpdated: () => void;
}> = ({ token, user, liveTasaBcv, onLogout, onShopUpdated }) => {
  const [tab, setTab] = useState<AdminTab>('RESUMEN');
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [shareOpen, setShareOpen] = useState(false);

  // Forms
  const [newBarber, setNewBarber] = useState({
    nombre: '',
    telefono: '',
    email: '',
    password: '',
    silla_numero: 3,
    canon_alquiler: 40,
    periodo_alquiler: 'SEMANAL',
    especialidades: '',
  });

  const [resetPwdTarget, setResetPwdTarget] = useState<{ id: number; nombre: string } | null>(null);
  const [resetPwdValue, setResetPwdValue] = useState('');

  const [chairPay, setChairPay] = useState({
    barbero_id: 0,
    semana_correspondiente: 'Semana actual',
    cuenta_destino: 'EMPRESARIAL' as 'PERSONAL' | 'EMPRESARIAL',
    metodo_pago: 'PAGO_MOVIL',
    referencia_bancaria: '',
    monto_usd: 40,
    estado: 'PAGADO',
    comprobante_ref: '',
  });

  const [expenseForm, setExpenseForm] = useState({
    categoria: 'MANTENIMIENTO',
    descripcion: '',
    proveedor: '',
    rif_proveedor: '',
    numero_factura: '',
    base_imponible_bs: '',
    aplica_iva: true,
    cuenta_origen: 'EMPRESARIAL' as 'PERSONAL' | 'EMPRESARIAL',
    soporte_url: '',
  });

  const [seniatForm, setSeniatForm] = useState({
    mes: new Date().getMonth() + 1,
    anio: new Date().getFullYear(),
    debito_fiscal_iva_bs: '0',
  });

  const [shopForm, setShopForm] = useState({
    nombre: '',
    rif: '',
    direccion: '',
    referencia: '',
    url_mapa: '',
    tasa_bcv: '',
    politicas: '',
    promo_general: '',
  });

  const [newService, setNewService] = useState({ nombre: '', precio_usd: '', duracion_min: '30' });

  const loadData = useCallback(async () => {
    try {
      const res = await apiFetch<AdminOverview>('/api/admin/overview', { token });
      if (res.data) {
        setData(res.data);
        setShopForm({
          nombre: res.data.shop.nombre,
          rif: res.data.shop.rif,
          direccion: res.data.shop.direccion,
          referencia: res.data.shop.referencia,
          url_mapa: res.data.shop.url_mapa,
          tasa_bcv: String(res.data.shop.tasa_bcv),
          politicas: res.data.shop.politicas,
          promo_general: res.data.shop.promo_general,
        });
        if (res.data.barbers.length > 0 && chairPay.barbero_id === 0) {
          setChairPay((prev) => ({
            ...prev,
            barbero_id: res.data!.barbers[0].id,
            monto_usd: res.data!.barbers[0].canon_alquiler,
          }));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando panel.');
    } finally {
      setLoading(false);
    }
  }, [token, chairPay.barbero_id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const notify = (msg: string) => {
    setFeedback(msg);
    setError('');
    setTimeout(() => setFeedback(''), 3500);
  };

  const handleCreateBarber = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/barbers', { method: 'POST', body: newBarber, token });
      setNewBarber({
        nombre: '',
        telefono: '',
        email: '',
        password: '',
        silla_numero: (data?.barbers.length || 0) + 1,
        canon_alquiler: 40,
        periodo_alquiler: 'SEMANAL',
        especialidades: '',
      });
      notify('Cuenta de barbero creada y activada.');
      loadData();
      onShopUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al crear barbero.');
    }
  };

  const handleToggleBarber = async (id: number, currentActive: number) => {
    try {
      await apiFetch(`/api/admin/barbers/${id}`, {
        method: 'PATCH',
        body: { activo: currentActive ? 0 : 1 },
        token,
      });
      notify(currentActive ? 'Acceso de barbero suspendido.' : 'Acceso de barbero activado.');
      loadData();
      onShopUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar.');
    }
  };

  const handleAssignPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPwdTarget || resetPwdValue.length < 6) return;
    try {
      await apiFetch(`/api/admin/barbers/${resetPwdTarget.id}`, {
        method: 'PATCH',
        body: { new_password: resetPwdValue },
        token,
      });
      notify(`Contraseña asignada para ${resetPwdTarget.nombre}.`);
      setResetPwdTarget(null);
      setResetPwdValue('');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error asignando contraseña.');
    }
  };

  const handleChairPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/admin/chair-payments', {
        method: 'POST',
        body: chairPay,
        token,
        queueOffline: true,
      });
      notify(
        res.queuedOffline
          ? 'Pago guardado sin conexión; se sincronizará automáticamente.'
          : 'Pago semanal registrado y asiento contable generado automáticamente.'
      );
      setChairPay((prev) => ({ ...prev, referencia_bancaria: '', comprobante_ref: '' }));
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error registrando pago.');
    }
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/admin/expenses', {
        method: 'POST',
        body: expenseForm,
        token,
        queueOffline: true,
      });
      notify(
        res.queuedOffline
          ? 'Gasto guardado localmente para sincronización.'
          : 'Gasto registrado con asiento contable e IVA crédito fiscal automático.'
      );
      setExpenseForm({
        categoria: 'MANTENIMIENTO',
        descripcion: '',
        proveedor: '',
        rif_proveedor: '',
        numero_factura: '',
        base_imponible_bs: '',
        aplica_iva: true,
        cuenta_origen: 'EMPRESARIAL',
        soporte_url: '',
      });
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error registrando gasto.');
    }
  };

  const handleCalculateSeniat = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/seniat/calculate', {
        method: 'POST',
        body: seniatForm,
        token,
      });
      notify('Cálculo fiscal IVA y conciliación SUDEBAN–SENIAT guardados.');
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error calculando declaración.');
    }
  };

  const handleDownloadTxt = async () => {
    try {
      const res = await fetch('/api/admin/seniat/export-txt', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('No se pudo generar el archivo .TXT');
      const text = await res.text();
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `SENIAT_${data?.shop.rif || 'BARBERIA'}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      notify('Archivo .TXT SENIAT / SUDEBAN descargado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error exportando TXT.');
    }
  };

  const handleUpdateShop = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/shop', {
        method: 'PUT',
        body: { ...shopForm, horarios_json: data?.shop.horarios_json },
        token,
      });
      notify('Configuración del local y tasa BCV actualizadas.');
      loadData();
      onShopUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando configuración.');
    }
  };

  const handleSyncBcvNow = async () => {
    try {
      const res = await apiFetch<{ rate: number }>('/api/admin/bcv/sync', { method: 'POST', token });
      notify(`Tasa BCV sincronizada: Bs. ${Number(res.data?.rate || 0).toFixed(2)}`);
      loadData();
      onShopUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error sincronizando tasa BCV.');
    }
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/services', { method: 'POST', body: newService, token });
      setNewService({ nombre: '', precio_usd: '', duracion_min: '30' });
      notify('Servicio agregado al catálogo público.');
      loadData();
      onShopUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creando servicio.');
    }
  };

  if (loading || !data) {
    return (
      <div className="min-h-screen bg-[#F7F6F2] flex items-center justify-center p-6 text-sm text-stone-600">
        Cargando consola administrativa...
      </div>
    );
  }

  const totalChairUsd = data.chairPayments
    .filter((p) => p.estado !== 'PENDIENTE')
    .reduce((acc, p) => acc + p.monto_usd, 0);
  const totalChairBs = data.chairPayments
    .filter((p) => p.estado !== 'PENDIENTE')
    .reduce((acc, p) => acc + p.monto_bs, 0);
  const totalEmpresarialBs = data.chairPayments
    .filter((p) => p.cuenta_destino === 'EMPRESARIAL' && p.estado !== 'PENDIENTE')
    .reduce((acc, p) => acc + p.monto_bs, 0);
  const totalPersonalBs = data.chairPayments
    .filter((p) => p.cuenta_destino === 'PERSONAL' && p.estado !== 'PENDIENTE')
    .reduce((acc, p) => acc + p.monto_bs, 0);
  const totalExpensesBs = data.expenses.reduce((acc, g) => acc + g.total_bs, 0);
  const totalExpensesUsd = data.expenses.reduce((acc, g) => acc + g.total_usd, 0);
  const totalIvaCreditoBs = data.expenses.reduce((acc, g) => acc + g.monto_iva_bs, 0);

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'RESUMEN', label: 'Producción & Resumen', icon: <Building2 className="w-4 h-4" /> },
    { id: 'BARBEROS', label: 'Barberos y Sillas', icon: <Users className="w-4 h-4" /> },
    { id: 'PAGOS_SILLA', label: 'Pagos de Silla', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'GASTOS', label: 'Gastos e Impuestos', icon: <Receipt className="w-4 h-4" /> },
    { id: 'CONTABILIDAD', label: 'Contabilidad Auto', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'SENIAT', label: 'SUDEBAN / SENIAT', icon: <FileSpreadsheet className="w-4 h-4" /> },
    { id: 'CONFIG', label: 'Local y Servicios', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#111215] flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="w-full lg:w-64 bg-[#111215] text-stone-100 shrink-0 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-stone-800">
        <div className="p-5">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/IMG-20260110-WA0009_56fc4c60.jpg"
              alt={data.shop.nombre}
              className="w-10 h-10 rounded-lg object-contain bg-white p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs text-amber-400 font-medium">Administrador · Dueño</p>
              <h1 className="text-base font-bold font-editorial text-white truncate">{data.shop.nombre}</h1>
              <p className="text-xs text-stone-400 truncate">{user.nombre}</p>
            </div>
          </div>

          <nav className="mt-6 flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0">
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

        <div className="p-5 border-t border-stone-800 hidden lg:flex flex-col gap-2.5">
          <PWAInstallButton variant="dark" />
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-stone-700 text-xs text-stone-200 hover:bg-stone-800"
          >
            <QrCode className="w-3.5 h-3.5" />
            Enlace y QR
          </button>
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

      {/* Main Content */}
      <main className="flex-1 min-w-0">
        <header className="bg-white border-b border-stone-200 px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-stone-500">
              {data.shop.nombre} / {navItems.find((n) => n.id === tab)?.label}
            </p>
            <p className="text-sm font-mono text-stone-900 tabular-nums mt-0.5">
              Tasa BCV: Bs. {Number(liveTasaBcv ?? data.shop.tasa_bcv).toFixed(2)} / USD · Auto 30s
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSyncBcvNow}
              className="px-3 py-2 rounded-lg border border-stone-300 text-stone-800 text-xs font-medium hover:bg-stone-100 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sincronizar BCV
            </button>
            <button
              type="button"
              onClick={handleDownloadTxt}
              className="px-3.5 py-2 rounded-lg bg-[#111215] text-white text-xs font-medium hover:bg-stone-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar .TXT SENIAT
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="lg:hidden px-3 py-2 rounded-lg border border-stone-300 text-xs font-medium text-stone-700"
            >
              Salir
            </button>
          </div>
        </header>

        <div className="p-6 max-w-6xl space-y-6">
          {feedback && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}
          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* TAB: RESUMEN */}
          {tab === 'RESUMEN' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-xl border border-stone-200">
                  <p className="text-xs text-stone-500">Ingresos Alquiler Sillas</p>
                  <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-stone-900">
                    ${totalChairUsd.toFixed(2)}
                  </p>
                  <p className="text-xs font-mono text-stone-500 tabular-nums mt-0.5">
                    Bs. {totalChairBs.toFixed(2)}
                  </p>
                </div>
                <div className="bg-white p-5 rounded-xl border border-stone-200">
                  <p className="text-xs text-stone-500">Gastos Local e Impuestos</p>
                  <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-stone-900">
                    ${totalExpensesUsd.toFixed(2)}
                  </p>
                  <p className="text-xs font-mono text-stone-500 tabular-nums mt-0.5">
                    Bs. {totalExpensesBs.toFixed(2)}
                  </p>
                </div>
                <div className="bg-white p-5 rounded-xl border border-stone-200">
                  <p className="text-xs text-stone-500">Balance Neto del Local</p>
                  <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-emerald-700">
                    ${(totalChairUsd - totalExpensesUsd).toFixed(2)}
                  </p>
                  <p className="text-xs font-mono text-stone-500 tabular-nums mt-0.5">
                    Bs. {(totalChairBs - totalExpensesBs).toFixed(2)}
                  </p>
                </div>
                <div className="bg-white p-5 rounded-xl border border-stone-200">
                  <p className="text-xs text-stone-500">IVA Crédito Fiscal Deducible</p>
                  <p className="mt-1 text-2xl font-mono font-semibold tabular-nums text-amber-700">
                    Bs. {totalIvaCreditoBs.toFixed(2)}
                  </p>
                  <p className="text-xs text-stone-500 mt-0.5">Facturas registradas</p>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-stone-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-stone-900">
                      Producción por Concepto de Trabajo (Barbería)
                    </h2>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Privacidad garantizada: solo muestra servicios reportados en la barbería y alquiler de silla. No incluye gastos ni cuentas personales privadas de los barberos.
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-stone-200 bg-stone-50 text-xs text-stone-600">
                        <th className="py-3 px-4 font-medium">Barbero</th>
                        <th className="py-3 px-4 font-medium">Silla</th>
                        <th className="py-3 px-4 font-medium text-right">Servicios</th>
                        <th className="py-3 px-4 font-medium text-right">Producción USD</th>
                        <th className="py-3 px-4 font-medium text-right">Producción Bs.</th>
                        <th className="py-3 px-4 font-medium text-right">Alquiler Pagado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {data.barbers.map((b) => (
                        <tr key={b.id} className="hover:bg-stone-50/70">
                          <td className="py-3 px-4 font-medium text-stone-900">{b.nombre}</td>
                          <td className="py-3 px-4 font-mono tabular-nums text-stone-600">#{b.silla_numero}</td>
                          <td className="py-3 px-4 font-mono tabular-nums text-right">{b.total_servicios}</td>
                          <td className="py-3 px-4 font-mono tabular-nums text-right font-medium">
                            ${Number(b.produccion_usd).toFixed(2)}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-right text-stone-600">
                            Bs. {Number(b.produccion_bs).toFixed(2)}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-right text-emerald-700 font-medium">
                            ${Number(b.alquiler_pagado_usd).toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: BARBEROS */}
          {tab === 'BARBEROS' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-white rounded-xl border border-stone-200 p-5">
                <h2 className="text-base font-semibold text-stone-900">Crear Cuenta de Barbero</h2>
                <p className="text-xs text-stone-500 mt-1">
                  Asigna silla, canon de alquiler semanal o mensual y credenciales iniciales.
                </p>

                <form onSubmit={handleCreateBarber} className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Nombre completo</label>
                    <input
                      type="text"
                      required
                      value={newBarber.nombre}
                      onChange={(e) => setNewBarber({ ...newBarber, nombre: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Teléfono</label>
                      <input
                        type="text"
                        required
                        value={newBarber.telefono}
                        onChange={(e) => setNewBarber({ ...newBarber, telefono: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Silla #</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={newBarber.silla_numero}
                        onChange={(e) => setNewBarber({ ...newBarber, silla_numero: Number(e.target.value) })}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Correo de acceso</label>
                    <input
                      type="email"
                      required
                      value={newBarber.email}
                      onChange={(e) => setNewBarber({ ...newBarber, email: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Contraseña inicial</label>
                    <input
                      type="password"
                      minLength={6}
                      required
                      value={newBarber.password}
                      onChange={(e) => setNewBarber({ ...newBarber, password: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Canon Alquiler ($)</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={newBarber.canon_alquiler}
                        onChange={(e) => setNewBarber({ ...newBarber, canon_alquiler: Number(e.target.value) })}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Periodicidad</label>
                      <select
                        value={newBarber.periodo_alquiler}
                        onChange={(e) => setNewBarber({ ...newBarber, periodo_alquiler: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white"
                      >
                        <option value="SEMANAL">Semanal</option>
                        <option value="MENSUAL">Mensual</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Especialidades</label>
                    <input
                      type="text"
                      value={newBarber.especialidades}
                      onChange={(e) => setNewBarber({ ...newBarber, especialidades: e.target.value })}
                      placeholder="Fade, Barba, Tijera..."
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-lg bg-[#111215] text-white text-xs font-medium hover:bg-stone-800 inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Crear Barbero y Asignar Silla
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7 bg-white rounded-xl border border-stone-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-stone-200">
                  <h2 className="text-base font-semibold text-stone-900">Inquilinos de Silla Activos</h2>
                </div>
                <div className="divide-y divide-stone-100">
                  {data.barbers.map((b) => (
                    <div key={b.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
                          <span>{b.nombre}</span>
                          <span className="text-xs font-mono text-stone-500">Silla #{b.silla_numero}</span>
                        </div>
                        <p className="text-xs text-stone-500 mt-0.5">
                          {b.email} · {b.telefono} · Canon: ${b.canon_alquiler} ({b.periodo_alquiler})
                        </p>
                        <p className="text-xs mt-1">
                          Estado:{' '}
                          <span className={b.activo ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                            {b.activo ? 'Acceso Activo' : 'Suspendido'}
                          </span>
                          {' · '}
                          <span className={b.has_password ? 'text-stone-600' : 'text-amber-700 font-medium'}>
                            {b.has_password ? 'Clave configurada' : 'Sin contraseña asignada'}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setResetPwdTarget({ id: b.id, nombre: b.nombre });
                            setResetPwdValue('');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-medium text-stone-700 hover:bg-stone-100 inline-flex items-center gap-1"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          {b.has_password ? 'Cambiar Clave' : 'Asignar Clave'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleBarber(b.id, b.activo)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                            b.activo
                              ? 'border border-red-200 text-red-700 hover:bg-red-50'
                              : 'bg-emerald-700 text-white hover:bg-emerald-800'
                          }`}
                        >
                          {b.activo ? 'Suspender' : 'Activar'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {resetPwdTarget && (
                  <form onSubmit={handleAssignPassword} className="p-4 bg-amber-50 border-t border-amber-200 flex flex-wrap items-center gap-3">
                    <span className="text-xs font-medium text-amber-900">
                      Nueva clave para {resetPwdTarget.nombre}:
                    </span>
                    <input
                      type="password"
                      minLength={6}
                      required
                      value={resetPwdValue}
                      onChange={(e) => setResetPwdValue(e.target.value)}
                      placeholder="Mín. 6 caracteres"
                      className="px-3 py-1.5 text-xs rounded-lg border border-amber-300 bg-white"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-amber-700 text-white text-xs font-medium hover:bg-amber-800"
                    >
                      Guardar Clave
                    </button>
                    <button
                      type="button"
                      onClick={() => setResetPwdTarget(null)}
                      className="text-xs text-stone-600 hover:text-stone-900"
                    >
                      Cancelar
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}

          {/* TAB: PAGOS SEMANALES SILLA */}
          {tab === 'PAGOS_SILLA' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-white rounded-xl border border-stone-200 p-5">
                <h2 className="text-base font-semibold text-stone-900">Registrar Pago de Silla</h2>
                <p className="text-xs text-stone-500 mt-1">
                  Indica explícitamente si ingresó a la Cuenta Personal del Dueño o a la Cuenta Empresarial. Genera asiento contable automático.
                </p>
                <form onSubmit={handleChairPayment} className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Barbero</label>
                    <select
                      value={chairPay.barbero_id}
                      onChange={(e) => setChairPay({ ...chairPay, barbero_id: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white"
                    >
                      {data.barbers.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.nombre} (Silla #{b.silla_numero})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Semana Liquidada</label>
                      <input
                        type="text"
                        required
                        value={chairPay.semana_correspondiente}
                        onChange={(e) => setChairPay({ ...chairPay, semana_correspondiente: e.target.value })}
                        placeholder="Ej. Sem 49 - Dic 2026"
                        className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Monto USD</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={chairPay.monto_usd}
                        onChange={(e) => setChairPay({ ...chairPay, monto_usd: Number(e.target.value) })}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Cuenta Destino</label>
                    <select
                      value={chairPay.cuenta_destino}
                      onChange={(e) =>
                        setChairPay({
                          ...chairPay,
                          cuenta_destino: e.target.value as 'PERSONAL' | 'EMPRESARIAL',
                        })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white"
                    >
                      <option value="EMPRESARIAL">Cuenta Empresarial / Jurídica Barbería</option>
                      <option value="PERSONAL">Cuenta Personal del Administrador</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Método de Pago</label>
                      <select
                        value={chairPay.metodo_pago}
                        onChange={(e) => setChairPay({ ...chairPay, metodo_pago: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white"
                      >
                        <option value="PAGO_MOVIL">Pago Móvil</option>
                        <option value="TRANSFERENCIA">Transferencia</option>
                        <option value="EFECTIVO_USD">Efectivo USD</option>
                        <option value="EFECTIVO_BS">Efectivo Bs.</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Estado</label>
                      <select
                        value={chairPay.estado}
                        onChange={(e) => setChairPay({ ...chairPay, estado: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white"
                      >
                        <option value="PAGADO">Al día (Pagado)</option>
                        <option value="PARCIAL">Abono parcial</option>
                        <option value="PENDIENTE">Pendiente</option>
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Referencia Bancaria</label>
                      <input
                        type="text"
                        value={chairPay.referencia_bancaria}
                        onChange={(e) => setChairPay({ ...chairPay, referencia_bancaria: e.target.value })}
                        placeholder="Últimos 6 dígitos"
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Comprobante</label>
                      <input
                        type="text"
                        value={chairPay.comprobante_ref}
                        onChange={(e) => setChairPay({ ...chairPay, comprobante_ref: e.target.value })}
                        placeholder="Nro recibo"
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-lg bg-[#111215] text-white text-xs font-medium hover:bg-stone-800"
                  >
                    Registrar Cobro y Asiento Contable
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7 bg-white rounded-xl border border-stone-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-stone-200">
                  <h2 className="text-base font-semibold text-stone-900">Historial de Pagos por Silla</h2>
                </div>
                {data.chairPayments.length === 0 ? (
                  <p className="p-6 text-sm text-stone-500">Aún no se han registrado pagos de alquiler de silla.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-stone-50 border-b border-stone-200 text-stone-600">
                          <th className="py-2.5 px-3">Barbero</th>
                          <th className="py-2.5 px-3">Semana</th>
                          <th className="py-2.5 px-3">Cuenta Destino</th>
                          <th className="py-2.5 px-3">Método / Ref</th>
                          <th className="py-2.5 px-3 text-right">USD</th>
                          <th className="py-2.5 px-3 text-right">Bs.</th>
                          <th className="py-2.5 px-3">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {data.chairPayments.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2.5 px-3 font-medium text-stone-900">{p.barbero_nombre}</td>
                            <td className="py-2.5 px-3">{p.semana_correspondiente}</td>
                            <td className="py-2.5 px-3 font-medium">
                              {p.cuenta_destino === 'EMPRESARIAL' ? 'Empresarial' : 'Personal Admin'}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-stone-600">
                              {p.metodo_pago} {p.referencia_bancaria ? `· ${p.referencia_bancaria}` : ''}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium">
                              ${p.monto_usd.toFixed(2)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-600">
                              {p.monto_bs.toFixed(2)}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-emerald-700">{p.estado}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: GASTOS OPERATIVOS Y FISCALES */}
          {tab === 'GASTOS' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 bg-white rounded-xl border border-stone-200 p-5">
                <h2 className="text-base font-semibold text-stone-900">Registrar Gasto o Impuesto</h2>
                <form onSubmit={handleCreateExpense} className="mt-4 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Categoría</label>
                    <select
                      value={expenseForm.categoria}
                      onChange={(e) => setExpenseForm({ ...expenseForm, categoria: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 bg-white"
                    >
                      <option value="MEJORAS">Mejoras del local</option>
                      <option value="MANTENIMIENTO">Mantenimiento y reparaciones</option>
                      <option value="LIMPIEZA">Útiles de limpieza</option>
                      <option value="IMPUESTOS_MUNICIPALES">Impuestos municipales (Patente / Aseo)</option>
                      <option value="SERVICIOS">Servicios públicos y alquiler inmueble</option>
                      <option value="OTROS">Otros insumos generales</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Descripción</label>
                    <input
                      type="text"
                      required
                      value={expenseForm.descripcion}
                      onChange={(e) => setExpenseForm({ ...expenseForm, descripcion: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Proveedor / Alcaldía</label>
                      <input
                        type="text"
                        required
                        value={expenseForm.proveedor}
                        onChange={(e) => setExpenseForm({ ...expenseForm, proveedor: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">RIF Proveedor</label>
                      <input
                        type="text"
                        value={expenseForm.rif_proveedor}
                        onChange={(e) => setExpenseForm({ ...expenseForm, rif_proveedor: e.target.value })}
                        placeholder="J-12345678-9"
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Nro. Factura / Planilla</label>
                      <input
                        type="text"
                        value={expenseForm.numero_factura}
                        onChange={(e) => setExpenseForm({ ...expenseForm, numero_factura: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Base Imponible (Bs.)</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={expenseForm.base_imponible_bs}
                        onChange={(e) => setExpenseForm({ ...expenseForm, base_imponible_bs: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <label className="inline-flex items-center gap-2 text-xs text-stone-700">
                      <input
                        type="checkbox"
                        checked={expenseForm.aplica_iva}
                        onChange={(e) => setExpenseForm({ ...expenseForm, aplica_iva: e.target.checked })}
                        className="rounded border-stone-300"
                      />
                      Aplica IVA 16% (Crédito Fiscal)
                    </label>
                    <select
                      value={expenseForm.cuenta_origen}
                      onChange={(e) =>
                        setExpenseForm({
                          ...expenseForm,
                          cuenta_origen: e.target.value as 'PERSONAL' | 'EMPRESARIAL',
                        })
                      }
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-stone-300 bg-white"
                    >
                      <option value="EMPRESARIAL">Cuenta Empresarial</option>
                      <option value="PERSONAL">Cuenta Personal</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-lg bg-[#111215] text-white text-xs font-medium hover:bg-stone-800"
                  >
                    Guardar Gasto y Generar Asiento
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7 bg-white rounded-xl border border-stone-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-stone-200">
                  <h2 className="text-base font-semibold text-stone-900">Libro de Compras y Gastos del Local</h2>
                </div>
                {data.expenses.length === 0 ? (
                  <p className="p-6 text-sm text-stone-500">Sin gastos registrados aún.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-stone-50 border-b border-stone-200 text-stone-600">
                          <th className="py-2.5 px-3">Categoría / Factura</th>
                          <th className="py-2.5 px-3">Proveedor (RIF)</th>
                          <th className="py-2.5 px-3 text-right">Base Bs.</th>
                          <th className="py-2.5 px-3 text-right">IVA 16%</th>
                          <th className="py-2.5 px-3 text-right">Total Bs.</th>
                          <th className="py-2.5 px-3">Origen</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {data.expenses.map((g) => (
                          <tr key={g.id}>
                            <td className="py-2.5 px-3">
                              <span className="font-medium text-stone-900 block">{g.descripcion}</span>
                              <span className="text-stone-500 font-mono">
                                {g.categoria} {g.numero_factura ? `· Fac ${g.numero_factura}` : ''}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              {g.proveedor}
                              {g.rif_proveedor ? <span className="block font-mono text-stone-500">{g.rif_proveedor}</span> : null}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">{g.base_imponible_bs.toFixed(2)}</td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700">
                              {g.monto_iva_bs.toFixed(2)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                              {g.total_bs.toFixed(2)}
                            </td>
                            <td className="py-2.5 px-3">{g.cuenta_origen}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: CONTABILIDAD AUTOMÁTICA */}
          {tab === 'CONTABILIDAD' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white p-5 rounded-xl border border-stone-200">
                  <p className="text-xs text-stone-500">Estado de Resultados · Ingresos</p>
                  <p className="mt-1 text-xl font-mono font-semibold tabular-nums text-emerald-700">
                    Bs. {totalChairBs.toFixed(2)}
                  </p>
                </div>
                <div className="bg-white p-5 rounded-xl border border-stone-200">
                  <p className="text-xs text-stone-500">Estado de Resultados · Egresos</p>
                  <p className="mt-1 text-xl font-mono font-semibold tabular-nums text-red-700">
                    Bs. {totalExpensesBs.toFixed(2)}
                  </p>
                </div>
                <div className="bg-white p-5 rounded-xl border border-stone-200">
                  <p className="text-xs text-stone-500">Resultado del Ejercicio</p>
                  <p className="mt-1 text-xl font-mono font-semibold tabular-nums text-stone-900">
                    Bs. {(totalChairBs - totalExpensesBs).toFixed(2)}
                  </p>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-stone-200 overflow-hidden">
                <div className="px-5 py-4 border-b border-stone-200">
                  <h2 className="text-base font-semibold text-stone-900">
                    Libro Diario Automático (Partida Doble Debe / Haber)
                  </h2>
                </div>
                {data.journalEntries.length === 0 ? (
                  <p className="p-6 text-sm text-stone-500">
                    Registra un pago de silla o gasto del local para generar asientos automáticos.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-stone-50 border-b border-stone-200 text-stone-600">
                          <th className="py-2.5 px-3">Asiento</th>
                          <th className="py-2.5 px-3">Fecha</th>
                          <th className="py-2.5 px-3">Cuenta Contable</th>
                          <th className="py-2.5 px-3">Concepto</th>
                          <th className="py-2.5 px-3 text-right">Debe Bs.</th>
                          <th className="py-2.5 px-3 text-right">Haber Bs.</th>
                          <th className="py-2.5 px-3 text-right">Debe $</th>
                          <th className="py-2.5 px-3 text-right">Haber $</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {data.journalEntries.map((j) => (
                          <tr key={j.id}>
                            <td className="py-2.5 px-3 font-mono font-medium text-stone-900">{j.numero_asiento}</td>
                            <td className="py-2.5 px-3 font-mono text-stone-500">{j.fecha.slice(0, 10)}</td>
                            <td className="py-2.5 px-3">
                              <span className="font-mono text-stone-500 mr-1.5">{j.cuenta_codigo}</span>
                              <span className="font-medium text-stone-800">{j.cuenta_nombre}</span>
                            </td>
                            <td className="py-2.5 px-3 text-stone-600">{j.descripcion}</td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {j.debe_bs > 0 ? j.debe_bs.toFixed(2) : '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {j.haber_bs > 0 ? j.haber_bs.toFixed(2) : '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-500">
                              {j.debe_usd > 0 ? j.debe_usd.toFixed(2) : '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-stone-500">
                              {j.haber_usd > 0 ? j.haber_usd.toFixed(2) : '—'}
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

          {/* TAB: SUDEBAN / SENIAT */}
          {tab === 'SENIAT' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white p-5 rounded-xl border border-stone-200">
                  <p className="text-xs text-stone-500">Ingresos Cuenta Empresarial (Bs.)</p>
                  <p className="mt-1 text-xl font-mono font-semibold tabular-nums text-stone-900">
                    Bs. {totalEmpresarialBs.toFixed(2)}
                  </p>
                  <p className="text-xs text-stone-500 mt-1">Respaldo jurídico directo</p>
                </div>
                <div className="bg-white p-5 rounded-xl border border-stone-200">
                  <p className="text-xs text-stone-500">Ingresos Cuenta Personal Admin (Bs.)</p>
                  <p className="mt-1 text-xl font-mono font-semibold tabular-nums text-amber-700">
                    Bs. {totalPersonalBs.toFixed(2)}
                  </p>
                  <p className="text-xs text-stone-500 mt-1">Conciliado ante cruce SUDEBAN–SENIAT</p>
                </div>
                <div className="bg-white p-5 rounded-xl border border-stone-200">
                  <p className="text-xs text-stone-500">Crédito Fiscal IVA Acumulado</p>
                  <p className="mt-1 text-xl font-mono font-semibold tabular-nums text-emerald-700">
                    Bs. {totalIvaCreditoBs.toFixed(2)}
                  </p>
                  <p className="text-xs text-stone-500 mt-1">Deducible de declaración mensual</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 bg-white rounded-xl border border-stone-200 p-5">
                  <h2 className="text-base font-semibold text-stone-900">Declaración Directa de IVA</h2>
                  <p className="text-xs text-stone-500 mt-1">
                    Calcula la cuota tributaria o excedente de IVA cruzando débito fiscal vs facturas de compras.
                  </p>
                  <form onSubmit={handleCalculateSeniat} className="mt-4 space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Mes</label>
                        <input
                          type="number"
                          min={1}
                          max={12}
                          value={seniatForm.mes}
                          onChange={(e) => setSeniatForm({ ...seniatForm, mes: Number(e.target.value) })}
                          className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">Año</label>
                        <input
                          type="number"
                          min={2024}
                          max={2035}
                          value={seniatForm.anio}
                          onChange={(e) => setSeniatForm({ ...seniatForm, anio: Number(e.target.value) })}
                          className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Débito Fiscal IVA del período (Bs.)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={seniatForm.debito_fiscal_iva_bs}
                        onChange={(e) => setSeniatForm({ ...seniatForm, debito_fiscal_iva_bs: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-lg bg-[#111215] text-white text-xs font-medium hover:bg-stone-800"
                    >
                      Calcular Declaración IVA
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadTxt}
                      className="w-full py-2.5 rounded-lg border border-stone-300 text-stone-800 text-xs font-medium hover:bg-stone-100 inline-flex items-center justify-center gap-2"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Descargar .TXT SENIAT y Conciliación
                    </button>
                  </form>
                </div>

                <div className="lg:col-span-7 bg-white rounded-xl border border-stone-200 overflow-hidden">
                  <div className="px-5 py-4 border-b border-stone-200">
                    <h2 className="text-base font-semibold text-stone-900">Historial de Declaraciones IVA</h2>
                  </div>
                  {data.seniatDeclarations.length === 0 ? (
                    <p className="p-6 text-sm text-stone-500">
                      Genera tu primer cálculo mensual de IVA para obtener el resumen listo para el portal SENIAT.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-stone-50 border-b border-stone-200 text-stone-600">
                            <th className="py-2.5 px-3">Período</th>
                            <th className="py-2.5 px-3 text-right">Empresarial Bs.</th>
                            <th className="py-2.5 px-3 text-right">Personal Bs.</th>
                            <th className="py-2.5 px-3 text-right">Débito IVA</th>
                            <th className="py-2.5 px-3 text-right">Crédito IVA</th>
                            <th className="py-2.5 px-3 text-right">Cuota / Excedente</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                          {data.seniatDeclarations.map((d) => (
                            <tr key={d.id}>
                              <td className="py-2.5 px-3 font-mono font-medium">
                                {String(d.periodo_mes).padStart(2, '0')}/{d.periodo_anio}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                {d.total_ingresos_empresarial_bs.toFixed(2)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                {d.total_ingresos_personal_bs.toFixed(2)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                {d.debito_fiscal_iva_bs.toFixed(2)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700">
                                {d.credito_fiscal_iva_bs.toFixed(2)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                                {d.cuota_iva_bs >= 0
                                  ? `A pagar Bs. ${d.cuota_iva_bs.toFixed(2)}`
                                  : `Excedente Bs. ${Math.abs(d.cuota_iva_bs).toFixed(2)}`}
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

          {/* TAB: CONFIGURACIÓN DEL LOCAL Y SERVICIOS */}
          {tab === 'CONFIG' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-white rounded-xl border border-stone-200 p-5">
                <h2 className="text-base font-semibold text-stone-900">Datos del Local y Tasa BCV</h2>
                <form onSubmit={handleUpdateShop} className="mt-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Nombre de la Barbería</label>
                      <input
                        type="text"
                        required
                        value={shopForm.nombre}
                        onChange={(e) => setShopForm({ ...shopForm, nombre: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">RIF</label>
                      <input
                        type="text"
                        required
                        value={shopForm.rif}
                        onChange={(e) => setShopForm({ ...shopForm, rif: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Dirección exacta</label>
                    <input
                      type="text"
                      required
                      value={shopForm.direccion}
                      onChange={(e) => setShopForm({ ...shopForm, direccion: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Punto de referencia</label>
                      <input
                        type="text"
                        value={shopForm.referencia}
                        onChange={(e) => setShopForm({ ...shopForm, referencia: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Tasa BCV del día (Bs./USD)</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={shopForm.tasa_bcv}
                        onChange={(e) => setShopForm({ ...shopForm, tasa_bcv: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Enlace Google Maps</label>
                    <input
                      type="url"
                      value={shopForm.url_mapa}
                      onChange={(e) => setShopForm({ ...shopForm, url_mapa: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Promoción general del local</label>
                    <input
                      type="text"
                      value={shopForm.promo_general}
                      onChange={(e) => setShopForm({ ...shopForm, promo_general: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Políticas</label>
                    <textarea
                      rows={2}
                      value={shopForm.politicas}
                      onChange={(e) => setShopForm({ ...shopForm, politicas: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-[#111215] text-white text-xs font-medium hover:bg-stone-800"
                  >
                    Guardar Configuración del Local
                  </button>
                </form>
              </div>

              <div className="lg:col-span-5 bg-white rounded-xl border border-stone-200 p-5">
                <h2 className="text-base font-semibold text-stone-900">Catálogo de Servicios</h2>
                <form onSubmit={handleCreateService} className="mt-4 space-y-3 pb-4 border-b border-stone-200">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">Nuevo servicio</label>
                    <input
                      type="text"
                      required
                      value={newService.nombre}
                      onChange={(e) => setNewService({ ...newService, nombre: e.target.value })}
                      placeholder="Ej. Hidratación Facial + Barba"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Precio USD</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={newService.precio_usd}
                        onChange={(e) => setNewService({ ...newService, precio_usd: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">Minutos</label>
                      <input
                        type="number"
                        required
                        value={newService.duracion_min}
                        onChange={(e) => setNewService({ ...newService, duracion_min: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-stone-300"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2 rounded-lg bg-amber-600 text-white text-xs font-medium hover:bg-amber-700"
                  >
                    Agregar Servicio
                  </button>
                </form>

                <div className="mt-3 divide-y divide-stone-100">
                  {data.services.map((s) => (
                    <div key={s.id} className="py-2.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-stone-800">{s.nombre}</span>
                      <span className="font-mono tabular-nums text-stone-700">${s.precio_usd.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <ShareQRModal shopName={data.shop.nombre} open={shareOpen} onClose={() => setShareOpen(false)} />
    </div>
  );
};
