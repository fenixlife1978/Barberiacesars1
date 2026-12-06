export type UserRole = 'ADMIN' | 'BARBERO' | 'CLIENTE';

export interface AuthUser {
  id: number;
  barberia_id: number;
  rol: UserRole;
  nombre: string;
  email: string;
}

export interface ShopInfo {
  id: number;
  nombre: string;
  rif: string;
  slug: string;
  direccion: string;
  referencia: string;
  url_mapa: string;
  tasa_bcv: number;
  horarios_json: string;
  politicas: string;
  promo_general: string;
}

export interface PublicBarber {
  id: number;
  nombre: string;
  telefono: string;
  silla_numero: number;
  bio: string;
  especialidades: string;
  foto_url: string;
  horarios_propios: string;
  estado_vivo: 'DISPONIBLE' | 'EN_CORTE' | 'NO_DISPONIBLE';
}

export interface ServiceItem {
  id: number;
  barberia_id: number;
  barbero_id: number | null;
  nombre: string;
  precio_usd: number;
  duracion_min: number;
  activo: number;
}

export interface PortfolioItem {
  id: number;
  barberia_id: number;
  barbero_id: number;
  barbero_nombre?: string;
  tipo: 'FOTO' | 'REEL';
  media_url: string;
  titulo: string;
  estilo: string;
  created_at: string;
}

export interface PromotionItem {
  id: number;
  barberia_id: number;
  barbero_id: number;
  barbero_nombre?: string;
  tipo: 'OFERTA_DIA' | 'ASISTENCIA' | 'REFERIDO' | 'MASIVA';
  titulo: string;
  descripcion: string;
  reglas_json: string;
  cupos_max: number;
  cupos_usados?: number;
  vence_en: string | null;
  activa: number;
  created_at: string;
}

export interface QueueItem {
  id: number;
  barberia_id: number;
  barbero_id: number;
  barbero_nombre?: string;
  silla_numero?: number;
  cliente_nombre: string;
  servicio_nombre: string;
  estado: 'ESPERANDO' | 'ATENDIENDO' | 'COMPLETADO' | 'CANCELADO';
  created_at: string;
}

export interface ReviewItem {
  id: number;
  barbero_nombre: string;
  cliente_nombre: string;
  calificacion: number;
  comentario: string;
  created_at: string;
}

export interface BcvMeta {
  rate: number;
  eur: number | null;
  effectiveDate: string | null;
  sourceUpdatedAt: string | null;
  lastSyncedAt: string | null;
  source: string;
}

export interface PublicShopPayload {
  shop: ShopInfo;
  bcvMeta?: BcvMeta;
  adminClaimed: boolean;
  barbers: PublicBarber[];
  services: ServiceItem[];
  portfolio: PortfolioItem[];
  promotions: PromotionItem[];
  queue: QueueItem[];
  reviews: ReviewItem[];
}
