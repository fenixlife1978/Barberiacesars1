import React, { useState } from 'react';
import {
  Clock,
  ExternalLink,
  MapPin,
  Scissors,
  Share2,
  Star,
  UserCheck,
  Users,
} from 'lucide-react';
import { PublicShopPayload } from '../types';
import { PWAInstallButton, ShareQRModal } from './PWAWidgets';

interface PublicLandingProps {
  data: PublicShopPayload;
  onOpenAuth: () => void;
}

const ESTADO_LABELS: Record<string, { label: string; textClass: string }> = {
  DISPONIBLE: { label: 'Disponible ahora', textClass: 'text-emerald-700' },
  EN_CORTE: { label: 'En corte actual', textClass: 'text-amber-700' },
  NO_DISPONIBLE: { label: 'Fuera de turno', textClass: 'text-stone-500' },
};

export const PublicLanding: React.FC<PublicLandingProps> = ({ data, onOpenAuth }) => {
  const { shop, barbers, services, portfolio, promotions, queue, reviews } = data;
  const [shareOpen, setShareOpen] = useState(false);
  const [styleFilter, setStyleFilter] = useState<string>('Todos');

  let horarios = {
    lunes_viernes: '9:00 AM – 7:30 PM',
    sabado: '8:30 AM – 8:00 PM',
    domingo: '10:00 AM – 3:00 PM',
  };
  try {
    horarios = JSON.parse(shop.horarios_json);
  } catch {
    // default fallback
  }

  const uniqueStyles = ['Todos', ...Array.from(new Set(portfolio.map((p) => p.estilo)))];
  const filteredPortfolio =
    styleFilter === 'Todos' ? portfolio : portfolio.filter((p) => p.estilo === styleFilter);

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#111215]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#F7F6F2]/95 backdrop-blur-md border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#inicio"
            className="inline-flex items-center gap-2.5 text-xl font-bold font-editorial tracking-tight text-[#111215] whitespace-nowrap shrink-0"
          >
            <img
              src="/assets/aistudio/IMG-20260110-WA0009_56fc4c60.jpg"
              alt={`Logo ${shop.nombre}`}
              className="w-9 h-9 rounded-md object-contain bg-white border border-stone-200 p-0.5 shrink-0"
            />
            <span>{shop.nombre}</span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600">
            <a href="#servicios" className="hover:text-[#111215] transition-colors whitespace-nowrap shrink-0">
              Servicios
            </a>
            <a href="#barberos" className="hover:text-[#111215] transition-colors whitespace-nowrap shrink-0">
              Barberos
            </a>
            <a href="#portafolio" className="hover:text-[#111215] transition-colors whitespace-nowrap shrink-0">
              Portafolio
            </a>
            <a href="#ubicacion" className="hover:text-[#111215] transition-colors whitespace-nowrap shrink-0">
              Ubicación
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2 text-xs font-medium text-white bg-[#111215] rounded-lg hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              Iniciar Sesión / Registrarse
            </button>
          </div>
        </div>
      </header>

      {/* Hero Split */}
      <section id="inicio" className="bg-[#111215] text-[#F7F6F2]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between py-2">
              <div>
                <div className="mb-5 inline-flex items-center gap-3.5">
                  <div className="bg-white rounded-xl p-1.5 border border-stone-700 shrink-0">
                    <img
                      src="/assets/aistudio/IMG-20260110-WA0009_56fc4c60.jpg"
                      alt={`Emblema ${shop.nombre}`}
                      className="w-16 h-16 object-contain"
                    />
                  </div>
                  <p className="text-xs font-medium tracking-wide text-amber-400">
                    {shop.nombre} · RIF {shop.rif}
                    <span className="block text-stone-300 mt-0.5">{shop.referencia}</span>
                  </p>
                </div>
                <h1 className="text-4xl sm:text-5xl font-semibold font-editorial leading-[1.1] tracking-tight text-balance">
                  Oficio clásico, precisión moderna y reserva directa en tu silla.
                </h1>
                <p className="mt-4 text-base text-stone-300 leading-relaxed max-w-xl">
                  Explora el trabajo real de nuestros barberos, únete a la fila virtual o agenda tu cita en segundos. Control transparente en USD y Bolívares al cambio BCV del día.
                </p>

                {shop.promo_general && (
                  <p className="mt-4 text-sm text-amber-200 border-t border-stone-800 pt-4">
                    Promoción vigente del local: {shop.promo_general}
                  </p>
                )}
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-6 py-3 rounded-lg bg-amber-600 text-white text-sm font-medium hover:bg-amber-700 transition-colors whitespace-nowrap min-h-[44px]"
                >
                  Reservar Cita o Entrar
                </button>
                <PWAInstallButton variant="dark" />
                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-stone-700 text-stone-200 text-xs font-medium hover:bg-stone-800 transition-colors whitespace-nowrap min-h-[40px]"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Compartir QR
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] lg:min-h-[420px] rounded-xl overflow-hidden border border-stone-800 bg-stone-900">
                <img
                  src="/src/assets/images/hero_barbershop_atelier_1796427944983.jpg"
                  alt={`Interior de ${shop.nombre}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Full-width 4-column Strip below Hero */}
          <div className="mt-10 pt-8 border-t border-stone-800 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-xs text-stone-400">Horario Lun – Vie</p>
              <p className="mt-1 text-sm font-medium text-stone-100 tabular-nums">{horarios.lunes_viernes}</p>
            </div>
            <div>
              <p className="text-xs text-stone-400">Tasa Oficial BCV (Auto 30s)</p>
              <p className="mt-1 text-sm font-mono font-medium text-amber-400 tabular-nums">
                Bs. {Number(shop.tasa_bcv).toFixed(2)} / USD
              </p>
              {data.bcvMeta?.effectiveDate && (
                <p className="text-[11px] text-stone-400 mt-0.5 tabular-nums">
                  Fecha valor: {data.bcvMeta.effectiveDate} · bcv.today
                </p>
              )}
            </div>
            <div>
              <p className="text-xs text-stone-400">Barberos Activos</p>
              <p className="mt-1 text-sm font-mono font-medium text-stone-100 tabular-nums">
                {barbers.length} Sillas en servicio
              </p>
            </div>
            <div>
              <p className="text-xs text-stone-400">Fila Virtual en Vivo</p>
              <p className="mt-1 text-sm font-mono font-medium text-stone-100 tabular-nums">
                {queue.length} Clientes en espera
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 01: Services */}
      <section id="servicios" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-b border-stone-200">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4">
            <h2 className="text-2xl sm:text-3xl font-semibold font-editorial text-stone-900 text-balance">
              01. Menú de Servicios y Tarifas
            </h2>
            <p className="mt-3 text-sm text-stone-600 leading-relaxed">
              Precios claros en dólares con conversión automática al cambio BCV vigente del día ({Number(shop.tasa_bcv).toFixed(2)} Bs.).
            </p>
          </div>
          <div className="lg:col-span-8 bg-white rounded-xl border border-stone-200 divide-y divide-stone-200">
            {services.map((svc) => (
              <div
                key={svc.id}
                className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-stone-50/70 transition-colors"
              >
                <div>
                  <h3 className="text-sm font-semibold text-stone-900">{svc.nombre}</h3>
                  <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
                    Duración estimada: {svc.duracion_min} min
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-mono font-semibold text-stone-900 tabular-nums">
                    ${Number(svc.precio_usd).toFixed(2)}
                  </p>
                  <p className="text-xs font-mono text-stone-500 tabular-nums">
                    Bs. {(Number(svc.precio_usd) * Number(shop.tasa_bcv)).toFixed(2)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 02: Active Barbers & Live Queue */}
      <section id="barberos" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-b border-stone-200">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-semibold font-editorial text-stone-900">
              02. Barberos y Disponibilidad en Vivo
            </h2>
            <p className="mt-2 text-sm text-stone-600">
              Elige a tu barbero de confianza al registrarte y cambia libremente cuando desees.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-medium text-stone-800 hover:bg-stone-100 whitespace-nowrap self-start sm:self-auto"
          >
            Unirse a la Fila Virtual
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {barbers.map((barber) => {
            const status = ESTADO_LABELS[barber.estado_vivo] || ESTADO_LABELS.DISPONIBLE;
            const barberQueue = queue.filter((q) => q.barbero_id === barber.id);
            return (
              <article
                key={barber.id}
                className="bg-white rounded-xl border border-stone-200 overflow-hidden flex flex-col"
              >
                <div className="aspect-square bg-stone-900 relative overflow-hidden">
                  {barber.foto_url ? (
                    <img
                      src={barber.foto_url}
                      alt={barber.nombre}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-stone-400 bg-gradient-to-br from-stone-900 to-stone-800">
                      <Scissors className="w-10 h-10 mb-2 text-amber-500" />
                      <span className="text-sm font-editorial text-stone-200">{barber.nombre}</span>
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-stone-500 tabular-nums">
                        Silla #{barber.silla_numero}
                      </span>
                      <span className={`font-medium inline-flex items-center gap-1 ${status.textClass}`}>
                        <UserCheck className="w-3.5 h-3.5" />
                        {status.label}
                      </span>
                    </div>

                    <h3 className="mt-2 text-lg font-semibold font-editorial text-stone-900">
                      {barber.nombre}
                    </h3>
                    <p className="mt-1 text-xs text-stone-500">
                      {barber.especialidades}
                    </p>
                    <p className="mt-3 text-sm text-stone-600 leading-relaxed">
                      {barber.bio}
                    </p>
                  </div>

                  <div className="mt-5 pt-4 border-t border-stone-100 flex items-center justify-between gap-2 text-xs text-stone-600">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-stone-400" />
                      {barber.horarios_propios}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums text-stone-700">
                      <Users className="w-3.5 h-3.5 text-stone-400" />
                      {barberQueue.length} en fila
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Section 03: Portfolio & Active Promotions */}
      <section id="portafolio" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-b border-stone-200">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-semibold font-editorial text-stone-900">
              03. Portafolio de Cortes y Promociones
            </h2>
            <p className="mt-2 text-sm text-stone-600">
              Trabajos recientes publicados por nuestros barberos y ofertas activas para clientes registrados.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 rounded-lg">
            {uniqueStyles.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStyleFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  styleFilter === st ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {filteredPortfolio.map((item) => (
            <div key={item.id} className="bg-white rounded-xl border border-stone-200 overflow-hidden">
              <div className="aspect-[3/4] bg-stone-900 overflow-hidden">
                <img
                  src={item.media_url}
                  alt={item.titulo}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4">
                <div className="flex items-center gap-2 text-xs text-stone-500">
                  <span>{item.estilo}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.barbero_nombre}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.tipo === 'REEL' ? 'Reel' : 'Foto'}</span>
                </div>
                <h3 className="mt-1.5 text-sm font-semibold text-stone-900">{item.titulo}</h3>
              </div>
            </div>
          ))}
        </div>

        {promotions.length > 0 && (
          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-5">
            {promotions.map((promo) => (
              <div key={promo.id} className="bg-white rounded-xl border border-stone-200 p-5 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-medium text-amber-800">
                    {promo.tipo === 'OFERTA_DIA'
                      ? 'Oferta del Día'
                      : promo.tipo === 'ASISTENCIA'
                      ? 'Programa de Asistencia'
                      : 'Beneficio de Referidos'}
                    {' · '}
                    {promo.barbero_nombre}
                  </p>
                  <h3 className="mt-2 text-base font-semibold text-stone-900">{promo.titulo}</h3>
                  <p className="mt-1.5 text-sm text-stone-600">{promo.descripcion}</p>
                </div>
                <div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between">
                  <span className="text-xs font-mono text-stone-500 tabular-nums">
                    Cupos: {promo.cupos_usados || 0} / {promo.cupos_max}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="text-xs font-medium text-amber-700 hover:text-amber-800"
                  >
                    Aceptar en la app →
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 04: Location, Policies & Reviews */}
      <section id="ubicacion" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-6 bg-white rounded-xl border border-stone-200 p-6">
            <h2 className="text-2xl font-semibold font-editorial text-stone-900">
              04. Ubicación y Horarios del Local
            </h2>
            <div className="mt-4 space-y-3 text-sm text-stone-700">
              <p className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  <strong>Dirección:</strong> {shop.direccion}
                  <br />
                  <span className="text-xs text-stone-500">Referencia: {shop.referencia}</span>
                </span>
              </p>

              <div className="pt-3 border-t border-stone-100 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-stone-500 block">Lunes a Viernes</span>
                  <span className="font-medium text-stone-900">{horarios.lunes_viernes}</span>
                </div>
                <div>
                  <span className="text-stone-500 block">Sábados</span>
                  <span className="font-medium text-stone-900">{horarios.sabado}</span>
                </div>
                <div>
                  <span className="text-stone-500 block">Domingos</span>
                  <span className="font-medium text-stone-900">{horarios.domingo}</span>
                </div>
              </div>

              {shop.politicas && (
                <p className="pt-3 border-t border-stone-100 text-xs text-stone-600">
                  <strong>Políticas:</strong> {shop.politicas}
                </p>
              )}

              <div className="pt-3 flex flex-wrap gap-3">
                <a
                  href={shop.url_mapa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#111215] text-white text-xs font-medium hover:bg-stone-800 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Abrir en Google Maps
                </a>
                <PWAInstallButton variant="light" />
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 bg-white rounded-xl border border-stone-200 p-6">
            <h3 className="text-xl font-semibold font-editorial text-stone-900">
              Reseñas de Clientes Atendidos
            </h3>
            {reviews.length === 0 ? (
              <div className="mt-4 p-6 rounded-lg bg-stone-50 border border-stone-200 text-center">
                <p className="text-sm text-stone-600">
                  Las reseñas verificadas aparecen aquí cuando un cliente completa su cita.
                </p>
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="mt-3 px-4 py-2 rounded-lg bg-stone-900 text-white text-xs font-medium hover:bg-stone-800"
                >
                  Agenda tu primera cita
                </button>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-stone-100">
                {reviews.map((rev) => (
                  <div key={rev.id} className="py-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-stone-900">{rev.cliente_nombre}</span>
                      <span className="inline-flex items-center gap-1 font-mono text-amber-700">
                        <Star className="w-3.5 h-3.5 fill-amber-600 text-amber-600" />
                        {rev.calificacion}/5
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-stone-600">{rev.comentario}</p>
                    <p className="mt-1 text-xs text-stone-400">Atendido por {rev.barbero_nombre}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <footer className="border-t border-stone-200 bg-white py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-500">
          <span className="inline-flex items-center gap-2.5">
            <img
              src="/assets/aistudio/IMG-20260110-WA0009_56fc4c60.jpg"
              alt={shop.nombre}
              className="w-7 h-7 rounded object-contain bg-white border border-stone-200 p-0.5"
            />
            <span>{shop.nombre} · RIF {shop.rif}</span>
          </span>
          <div className="flex items-center gap-5">
            <button type="button" onClick={() => setShareOpen(true)} className="hover:text-stone-900">
              Compartir enlace o QR
            </button>
            <button type="button" onClick={onOpenAuth} className="hover:text-stone-900">
              Acceso por rol
            </button>
          </div>
        </div>
      </footer>

      <ShareQRModal shopName={shop.nombre} open={shareOpen} onClose={() => setShareOpen(false)} />
    </div>
  );
};
