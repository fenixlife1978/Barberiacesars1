import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import jwt from 'jsonwebtoken';
import path from 'path';
import { createAutoJournalEntries, dataDir, db, initDatabase } from './db.ts';

dotenv.config();

initDatabase();

function resolveJwtSecret(): string {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16) {
    return process.env.JWT_SECRET.trim();
  }
  const secretFile = path.join(dataDir, '.jwt_secret');
  try {
    if (fs.existsSync(secretFile)) {
      const existing = fs.readFileSync(secretFile, 'utf8').trim();
      if (existing.length >= 32) {
        return existing;
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretFile, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

export const app = express();
const JWT_SECRET = resolveJwtSecret();
const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

app.use(express.json({ limit: '5mb' }));

interface AuthUser {
  id: number;
  barberia_id: number;
  rol: 'ADMIN' | 'BARBERO' | 'CLIENTE';
  nombre: string;
  email: string;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
}

function isSafeUrl(url: string): boolean {
  if (!url || !url.trim()) return true;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function signToken(user: AuthUser): string {
  return jwt.sign(user, JWT_SECRET, { expiresIn: '24h' });
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesión requerida. Inicia sesión para continuar.' });
    return;
  }
  const token = authHeader.slice(7);
  try {
    const payload = jwt.verify(token, JWT_SECRET) as AuthUser;
    const dbUser = db
      .prepare('SELECT id, barberia_id, rol, nombre, email, activo FROM usuarios WHERE id = ?')
      .get(payload.id) as (AuthUser & { activo: number }) | undefined;
    if (!dbUser || !dbUser.activo) {
      res.status(403).json({ error: 'Cuenta suspendida o inexistente.' });
      return;
    }
    req.user = {
      id: dbUser.id,
      barberia_id: dbUser.barberia_id,
      rol: dbUser.rol,
      nombre: dbUser.nombre,
      email: dbUser.email,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Token inválido o expirado.' });
  }
}

function requireRole(...roles: Array<'ADMIN' | 'BARBERO' | 'CLIENTE'>) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.rol)) {
      res.status(403).json({ error: 'Acceso restringido para este rol.' });
      return;
    }
    next();
  };
}

function getDefaultShopId(): number {
  const shop = db.prepare('SELECT id FROM barberias LIMIT 1').get() as { id: number };
  return shop.id;
}

export interface BcvSyncMeta {
  rate: number;
  eur: number | null;
  effectiveDate: string | null;
  sourceUpdatedAt: string | null;
  lastSyncedAt: string | null;
  source: string;
}

const BCV_RATE_URLS = ['https://bcv.today/api/v1/rate.json', 'https://bcv.today/api/rate.json'] as const;

let bcvMeta: BcvSyncMeta = {
  rate: (db.prepare('SELECT tasa_bcv FROM barberias LIMIT 1').get() as { tasa_bcv: number } | undefined)?.tasa_bcv || 54.85,
  eur: null,
  effectiveDate: null,
  sourceUpdatedAt: null,
  lastSyncedAt: null,
  source: 'https://bcv.today/api/v1/rate.json',
};

let lastSyncAttemptMs = 0;
let inFlightSync: Promise<BcvSyncMeta> | null = null;

export async function syncBcvRate(): Promise<BcvSyncMeta> {
  if (inFlightSync) {
    return inFlightSync;
  }

  lastSyncAttemptMs = Date.now();
  inFlightSync = (async () => {
    for (const url of BCV_RATE_URLS) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        const response = await fetch(url, {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        clearTimeout(timer);

        if (!response.ok) continue;
        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('json')) continue;

        const payload = (await response.json()) as {
          USD?: number;
          EUR?: number;
          updated_at?: string;
          effective_date?: string;
        };

        if (typeof payload.USD === 'number' && Number.isFinite(payload.USD) && payload.USD > 0) {
          const nextRate = Number(payload.USD.toFixed(4));
          db.prepare('UPDATE barberias SET tasa_bcv = ?').run(nextRate);
          bcvMeta = {
            rate: nextRate,
            eur: typeof payload.EUR === 'number' ? Number(payload.EUR.toFixed(4)) : null,
            effectiveDate: payload.effective_date || null,
            sourceUpdatedAt: payload.updated_at || null,
            lastSyncedAt: new Date().toISOString(),
            source: url,
          };
          return bcvMeta;
        }
      } catch {
        // Try next fallback URL or keep current DB rate
      }
    }
    return bcvMeta;
  })();

  try {
    return await inFlightSync;
  } finally {
    inFlightSync = null;
  }
}

async function ensureFreshBcvRate(): Promise<BcvSyncMeta> {
  if (!bcvMeta.lastSyncedAt || Date.now() - lastSyncAttemptMs >= 30_000) {
    return syncBcvRate();
  }
  return bcvMeta;
}

if (!isServerless) {
  void syncBcvRate();
  setInterval(() => {
    void syncBcvRate();
  }, 30_000);
}

// ==================== PUBLIC ROUTES ====================

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/public/bcv-rate', async (_req, res) => {
  await ensureFreshBcvRate();
  const shop = db.prepare('SELECT tasa_bcv FROM barberias LIMIT 1').get() as { tasa_bcv: number } | undefined;
  res.json({
    tasa_bcv: shop?.tasa_bcv ?? bcvMeta.rate,
    bcvMeta,
  });
});

app.get('/api/public/shop', async (_req, res) => {
  await ensureFreshBcvRate();
  const shop = db.prepare('SELECT * FROM barberias LIMIT 1').get() as Record<string, unknown>;
  const adminRow = db
    .prepare("SELECT COUNT(*) as count FROM usuarios WHERE barberia_id = ? AND rol = 'ADMIN'")
    .get(shop.id) as { count: number };

  const barbers = db
    .prepare(
      `SELECT u.id, u.nombre, u.telefono, bc.silla_numero, bc.bio, bc.especialidades, bc.foto_url, bc.horarios_propios, bc.estado_vivo
       FROM usuarios u
       JOIN barberos_config bc ON bc.usuario_id = u.id
       WHERE u.barberia_id = ? AND u.rol = 'BARBERO' AND u.activo = 1
       ORDER BY bc.silla_numero ASC`
    )
    .all(shop.id);

  const services = db
    .prepare('SELECT * FROM servicios WHERE barberia_id = ? AND activo = 1 ORDER BY id ASC')
    .all(shop.id);

  const portfolio = db
    .prepare(
      `SELECT p.*, u.nombre as barbero_nombre
       FROM portafolio_trabajos p
       JOIN usuarios u ON u.id = p.barbero_id
       WHERE p.barberia_id = ?
       ORDER BY p.created_at DESC`
    )
    .all(shop.id);

  const promotions = db
    .prepare(
      `SELECT pr.*, u.nombre as barbero_nombre,
       (SELECT COUNT(*) FROM cupones_promocion c WHERE c.promocion_id = pr.id) as cupos_usados
       FROM promociones pr
       JOIN usuarios u ON u.id = pr.barbero_id
       WHERE pr.barberia_id = ? AND pr.activa = 1 AND pr.tipo != 'MASIVA'
       ORDER BY pr.created_at DESC`
    )
    .all(shop.id);

  const queue = db
    .prepare(
      `SELECT fv.*, u.nombre as barbero_nombre, bc.silla_numero
       FROM fila_virtual fv
       JOIN usuarios u ON u.id = fv.barbero_id
       LEFT JOIN barberos_config bc ON bc.usuario_id = fv.barbero_id
       WHERE fv.barberia_id = ? AND fv.estado IN ('ESPERANDO', 'ATENDIENDO')
       ORDER BY fv.id ASC`
    )
    .all(shop.id);

  const reviews = db
    .prepare(
      `SELECT r.*, u.nombre as cliente_nombre, b.nombre as barbero_nombre
       FROM resenas r
       JOIN usuarios u ON u.id = r.cliente_id
       JOIN usuarios b ON b.id = r.barbero_id
       WHERE r.barberia_id = ?
       ORDER BY r.created_at DESC
       LIMIT 12`
    )
    .all(shop.id);

  res.json({
    shop,
    bcvMeta,
    adminClaimed: adminRow.count > 0 || Boolean(process.env.ADMIN_PASSCODE),
    barbers,
    services,
    portfolio,
    promotions,
    queue,
    reviews,
  });
});

app.post('/api/admin/bcv/sync', requireAuth, requireRole('ADMIN'), async (_req, res) => {
  const updated = await syncBcvRate();
  res.json(updated);
});

// ==================== AUTH ROUTES ====================

app.post('/api/auth/claim-admin', async (req, res) => {
  const shopId = getDefaultShopId();
  const existingAdmin = db
    .prepare("SELECT id FROM usuarios WHERE barberia_id = ? AND rol = 'ADMIN'")
    .get(shopId) as { id: number } | undefined;

  if (existingAdmin || process.env.ADMIN_PASSCODE) {
    res.status(409).json({ error: 'La cuenta de administrador ya fue configurada.' });
    return;
  }

  const { nombre, telefono, email, password } = req.body as {
    nombre?: string;
    telefono?: string;
    email?: string;
    password?: string;
  };

  if (!nombre?.trim() || !email?.trim() || !password || password.length < 6) {
    res.status(400).json({ error: 'Completa nombre, correo y contraseña (mínimo 6 caracteres).' });
    return;
  }

  const hash = await bcrypt.hash(password, 10);
  const cleanEmail = email.trim().toLowerCase();

  try {
    const info = db
      .prepare(
        `INSERT INTO usuarios (barberia_id, rol, nombre, telefono, email, password_hash, activo)
         VALUES (?, 'ADMIN', ?, ?, ?, ?, 1)`
      )
      .run(shopId, nombre.trim(), telefono?.trim() || '+58 412-0000000', cleanEmail, hash);

    const user: AuthUser = {
      id: Number(info.lastInsertRowid),
      barberia_id: shopId,
      rol: 'ADMIN',
      nombre: nombre.trim(),
      email: cleanEmail,
    };
    res.json({ token: signToken(user), user });
  } catch {
    res.status(400).json({ error: 'Ese correo ya se encuentra registrado.' });
  }
});

app.post('/api/auth/register', async (req, res) => {
  const shopId = getDefaultShopId();
  const { nombre, telefono, email, password, barberoId, codigoReferido } = req.body as {
    nombre?: string;
    telefono?: string;
    email?: string;
    password?: string;
    barberoId?: number;
    codigoReferido?: string;
  };

  if (!nombre?.trim() || !telefono?.trim() || !email?.trim() || !password || password.length < 6) {
    res.status(400).json({ error: 'Todos los campos son obligatorios (contraseña mín. 6 caracteres).' });
    return;
  }

  const cleanEmail = email.trim().toLowerCase();
  const existing = db
    .prepare('SELECT id FROM usuarios WHERE barberia_id = ? AND email = ?')
    .get(shopId, cleanEmail);
  if (existing) {
    res.status(409).json({ error: 'Este correo ya está registrado.' });
    return;
  }

  const hash = await bcrypt.hash(password, 10);
  const firstBarber = db
    .prepare("SELECT id FROM usuarios WHERE barberia_id = ? AND rol = 'BARBERO' AND activo = 1 ORDER BY id ASC LIMIT 1")
    .get(shopId) as { id: number } | undefined;

  const chosenBarberId = barberoId || firstBarber?.id;

  const tx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO usuarios (barberia_id, rol, nombre, telefono, email, password_hash, activo)
         VALUES (?, 'CLIENTE', ?, ?, ?, ?, 1)`
      )
      .run(shopId, nombre.trim(), telefono.trim(), cleanEmail, hash);

    const clientId = Number(info.lastInsertRowid);
    if (chosenBarberId) {
      const refCode = `REF-${nombre.trim().slice(0, 3).toUpperCase().replace(/[^A-Z]/g, 'M')}${clientId}${Math.floor(10 + Math.random() * 89)}`;
      db.prepare(
        `INSERT INTO cliente_barbero_preferencia (barberia_id, cliente_id, barbero_id, codigo_referido, referido_por)
         VALUES (?, ?, ?, ?, ?)`
      ).run(shopId, clientId, chosenBarberId, refCode, codigoReferido?.trim() || null);
    }
    return clientId;
  });

  const clientId = tx();
  const user: AuthUser = {
    id: clientId,
    barberia_id: shopId,
    rol: 'CLIENTE',
    nombre: nombre.trim(),
    email: cleanEmail,
  };
  res.json({ token: signToken(user), user });
});

app.post('/api/auth/login', async (req, res) => {
  const shopId = getDefaultShopId();
  const { email, password } = req.body as { email?: string; password?: string };

  if (!email?.trim() || !password) {
    res.status(400).json({ error: 'Ingresa tu correo y contraseña.' });
    return;
  }

  const cleanEmail = email.trim().toLowerCase();

  // Support optional process.env.ADMIN_PASSCODE override if configured
  if (process.env.ADMIN_PASSCODE && password === process.env.ADMIN_PASSCODE) {
    let adminUser = db
      .prepare("SELECT id, barberia_id, rol, nombre, email, activo FROM usuarios WHERE barberia_id = ? AND rol = 'ADMIN' LIMIT 1")
      .get(shopId) as (AuthUser & { activo: number }) | undefined;
    if (!adminUser) {
      const info = db
        .prepare(
          `INSERT INTO usuarios (barberia_id, rol, nombre, telefono, email, password_hash, activo)
           VALUES (?, 'ADMIN', 'Administrador', '+58 412-0000000', ?, '', 1)`
        )
        .run(shopId, cleanEmail);
      adminUser = {
        id: Number(info.lastInsertRowid),
        barberia_id: shopId,
        rol: 'ADMIN',
        nombre: 'Administrador',
        email: cleanEmail,
        activo: 1,
      };
    }
    res.json({
      token: signToken({
        id: adminUser.id,
        barberia_id: adminUser.barberia_id,
        rol: 'ADMIN',
        nombre: adminUser.nombre,
        email: adminUser.email,
      }),
      user: {
        id: adminUser.id,
        barberia_id: adminUser.barberia_id,
        rol: 'ADMIN',
        nombre: adminUser.nombre,
        email: adminUser.email,
      },
    });
    return;
  }

  const row = db
    .prepare('SELECT id, barberia_id, rol, nombre, email, password_hash, activo FROM usuarios WHERE barberia_id = ? AND email = ?')
    .get(shopId, cleanEmail) as (AuthUser & { password_hash: string; activo: number }) | undefined;

  if (!row || !row.password_hash) {
    res.status(401).json({ error: 'Credenciales inválidas o cuenta pendiente de activación.' });
    return;
  }
  if (!row.activo) {
    res.status(403).json({ error: 'Tu cuenta está suspendida. Contacta al administrador.' });
    return;
  }

  const valid = await bcrypt.compare(password, row.password_hash);
  if (!valid) {
    res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    return;
  }

  const user: AuthUser = {
    id: row.id,
    barberia_id: row.barberia_id,
    rol: row.rol,
    nombre: row.nombre,
    email: row.email,
  };
  res.json({ token: signToken(user), user });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

// ==================== ADMIN ROUTES (STRICTLY EXCLUDES BARBER PERSONAL FINANCES) ====================

app.get('/api/admin/overview', requireAuth, requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const shopId = req.user!.barberia_id;

  const shop = db.prepare('SELECT * FROM barberias WHERE id = ?').get(shopId);

  // NOTE: Never query finanzas_personales_barbero in Admin endpoints!
  const barbers = db
    .prepare(
      `SELECT u.id, u.nombre, u.telefono, u.email, u.activo,
              (CASE WHEN u.password_hash != '' THEN 1 ELSE 0 END) as has_password,
              bc.silla_numero, bc.canon_alquiler, bc.periodo_alquiler, bc.porcentaje_comision, bc.estado_vivo, bc.foto_url,
              COALESCE((SELECT COUNT(*) FROM registros_trabajo_barbero r WHERE r.barbero_id = u.id), 0) as total_servicios,
              COALESCE((SELECT SUM(r.monto_usd) FROM registros_trabajo_barbero r WHERE r.barbero_id = u.id), 0) as produccion_usd,
              COALESCE((SELECT SUM(r.monto_bs) FROM registros_trabajo_barbero r WHERE r.barbero_id = u.id), 0) as produccion_bs,
              COALESCE((SELECT SUM(p.monto_usd) FROM pagos_silla_admin p WHERE p.barbero_id = u.id AND p.estado = 'PAGADO'), 0) as alquiler_pagado_usd
       FROM usuarios u
       JOIN barberos_config bc ON bc.usuario_id = u.id
       WHERE u.barberia_id = ? AND u.rol = 'BARBERO'
       ORDER BY bc.silla_numero ASC`
    )
    .all(shopId);

  const chairPayments = db
    .prepare(
      `SELECT p.*, u.nombre as barbero_nombre, bc.silla_numero
       FROM pagos_silla_admin p
       JOIN usuarios u ON u.id = p.barbero_id
       LEFT JOIN barberos_config bc ON bc.usuario_id = p.barbero_id
       WHERE p.barberia_id = ?
       ORDER BY p.fecha DESC, p.id DESC`
    )
    .all(shopId);

  const expenses = db
    .prepare('SELECT * FROM gastos_admin_local WHERE barberia_id = ? ORDER BY fecha DESC, id DESC')
    .all(shopId);

  const journalEntries = db
    .prepare('SELECT * FROM contabilidad_asientos WHERE barberia_id = ? ORDER BY id DESC LIMIT 200')
    .all(shopId);

  const workLogsByBarber = db
    .prepare(
      `SELECT r.id, r.barbero_id, u.nombre as barbero_nombre, r.concepto, r.metodo_pago, r.monto_usd, r.monto_bs, r.tasa_cambio, r.fecha
       FROM registros_trabajo_barbero r
       JOIN usuarios u ON u.id = r.barbero_id
       WHERE r.barberia_id = ?
       ORDER BY r.fecha DESC, r.id DESC
       LIMIT 100`
    )
    .all(shopId);

  const seniatDeclarations = db
    .prepare('SELECT * FROM fiscalizacion_seniat_admin WHERE barberia_id = ? ORDER BY periodo_anio DESC, periodo_mes DESC')
    .all(shopId);

  const services = db
    .prepare('SELECT * FROM servicios WHERE barberia_id = ? ORDER BY id ASC')
    .all(shopId);

  res.json({
    shop,
    barbers,
    chairPayments,
    expenses,
    journalEntries,
    workLogsByBarber,
    seniatDeclarations,
    services,
  });
});

app.put('/api/admin/shop', requireAuth, requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const shopId = req.user!.barberia_id;
  const { nombre, rif, direccion, referencia, url_mapa, tasa_bcv, horarios_json, politicas, promo_general } = req.body;

  if (!nombre?.trim() || !rif?.trim() || !direccion?.trim() || !tasa_bcv || Number(tasa_bcv) <= 0) {
    res.status(400).json({ error: 'Nombre, RIF, dirección y tasa BCV válida son requeridos.' });
    return;
  }
  if (url_mapa && !isSafeUrl(url_mapa)) {
    res.status(400).json({ error: 'Enlace de mapa inválido.' });
    return;
  }

  db.prepare(
    `UPDATE barberias SET nombre = ?, rif = ?, direccion = ?, referencia = ?, url_mapa = ?, tasa_bcv = ?, horarios_json = ?, politicas = ?, promo_general = ?
     WHERE id = ?`
  ).run(
    nombre.trim(),
    rif.trim(),
    direccion.trim(),
    referencia?.trim() || '',
    url_mapa?.trim() || '',
    Number(tasa_bcv),
    typeof horarios_json === 'string' ? horarios_json : JSON.stringify(horarios_json || {}),
    politicas?.trim() || '',
    promo_general?.trim() || '',
    shopId
  );

  res.json({ ok: true });
});

app.post('/api/admin/services', requireAuth, requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const shopId = req.user!.barberia_id;
  const { nombre, precio_usd, duracion_min } = req.body;
  if (!nombre?.trim() || !precio_usd || Number(precio_usd) <= 0) {
    res.status(400).json({ error: 'Nombre y precio válido requeridos.' });
    return;
  }
  const info = db
    .prepare('INSERT INTO servicios (barberia_id, nombre, precio_usd, duracion_min, activo) VALUES (?, ?, ?, ?, 1)')
    .run(shopId, nombre.trim(), Number(precio_usd), Number(duracion_min || 30));
  res.json({ id: Number(info.lastInsertRowid) });
});

app.post('/api/admin/barbers', requireAuth, requireRole('ADMIN'), async (req: AuthedRequest, res) => {
  const shopId = req.user!.barberia_id;
  const { nombre, telefono, email, password, silla_numero, canon_alquiler, periodo_alquiler, porcentaje_comision, especialidades } =
    req.body;

  if (!nombre?.trim() || !email?.trim() || !password || password.length < 6 || !silla_numero) {
    res.status(400).json({ error: 'Nombre, correo, contraseña (mín. 6) y número de silla son requeridos.' });
    return;
  }

  const hash = await bcrypt.hash(password, 10);
  const cleanEmail = email.trim().toLowerCase();

  try {
    const tx = db.transaction(() => {
      const info = db
        .prepare(
          `INSERT INTO usuarios (barberia_id, rol, nombre, telefono, email, password_hash, activo)
           VALUES (?, 'BARBERO', ?, ?, ?, ?, 1)`
        )
        .run(shopId, nombre.trim(), telefono?.trim() || '', cleanEmail, hash);

      const userId = Number(info.lastInsertRowid);
      db.prepare(
        `INSERT INTO barberos_config (usuario_id, barberia_id, silla_numero, canon_alquiler, periodo_alquiler, porcentaje_comision, bio, especialidades, foto_url, estado_vivo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', 'DISPONIBLE')`
      ).run(
        userId,
        shopId,
        Number(silla_numero),
        Number(canon_alquiler || 40),
        periodo_alquiler === 'MENSUAL' ? 'MENSUAL' : 'SEMANAL',
        Number(porcentaje_comision || 0),
        'Barbero activo en nuestro equipo profesional.',
        especialidades?.trim() || 'Corte Clásico, Fade, Barba'
      );
      return userId;
    });

    const id = tx();
    res.json({ id });
  } catch {
    res.status(409).json({ error: 'El correo ya existe en esta barbería.' });
  }
});

app.patch('/api/admin/barbers/:id', requireAuth, requireRole('ADMIN'), async (req: AuthedRequest, res) => {
  const shopId = req.user!.barberia_id;
  const barberId = Number(req.params.id);
  const { activo, canon_alquiler, periodo_alquiler, silla_numero, new_password } = req.body;

  const target = db
    .prepare("SELECT id FROM usuarios WHERE id = ? AND barberia_id = ? AND rol = 'BARBERO'")
    .get(barberId, shopId);
  if (!target) {
    res.status(404).json({ error: 'Barbero no encontrado.' });
    return;
  }

  if (typeof activo === 'boolean' || typeof activo === 'number') {
    db.prepare('UPDATE usuarios SET activo = ? WHERE id = ?').run(activo ? 1 : 0, barberId);
  }
  if (new_password && String(new_password).length >= 6) {
    const hash = await bcrypt.hash(String(new_password), 10);
    db.prepare('UPDATE usuarios SET password_hash = ? WHERE id = ?').run(hash, barberId);
  }
  if (canon_alquiler !== undefined || periodo_alquiler || silla_numero !== undefined) {
    const current = db.prepare('SELECT * FROM barberos_config WHERE usuario_id = ?').get(barberId) as Record<string, unknown>;
    db.prepare(
      'UPDATE barberos_config SET silla_numero = ?, canon_alquiler = ?, periodo_alquiler = ? WHERE usuario_id = ?'
    ).run(
      silla_numero !== undefined ? Number(silla_numero) : current.silla_numero,
      canon_alquiler !== undefined ? Number(canon_alquiler) : current.canon_alquiler,
      periodo_alquiler || current.periodo_alquiler,
      barberId
    );
  }
  res.json({ ok: true });
});

app.post('/api/admin/chair-payments', requireAuth, requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const shopId = req.user!.barberia_id;
  const {
    barbero_id,
    semana_correspondiente,
    cuenta_destino,
    metodo_pago,
    referencia_bancaria,
    monto_usd,
    tasa_cambio,
    estado,
    comprobante_ref,
  } = req.body;

  if (!barbero_id || !semana_correspondiente?.trim() || !monto_usd || Number(monto_usd) <= 0) {
    res.status(400).json({ error: 'Barbero, semana y monto válido son requeridos.' });
    return;
  }

  const barber = db
    .prepare("SELECT nombre FROM usuarios WHERE id = ? AND barberia_id = ? AND rol = 'BARBERO'")
    .get(Number(barbero_id), shopId) as { nombre: string } | undefined;
  if (!barber) {
    res.status(404).json({ error: 'Barbero no válido.' });
    return;
  }

  const shop = db.prepare('SELECT tasa_bcv FROM barberias WHERE id = ?').get(shopId) as { tasa_bcv: number };
  const rate = Number(tasa_cambio) > 0 ? Number(tasa_cambio) : shop.tasa_bcv;
  const usd = Number(monto_usd);
  const bs = Number((usd * rate).toFixed(2));
  const dest = cuenta_destino === 'EMPRESARIAL' ? 'EMPRESARIAL' : 'PERSONAL';
  const fecha = new Date().toISOString();

  const tx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO pagos_silla_admin
         (barberia_id, barbero_id, semana_correspondiente, cuenta_destino, metodo_pago, referencia_bancaria, monto_usd, monto_bs, tasa_cambio, estado, comprobante_ref, fecha)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        shopId,
        Number(barbero_id),
        semana_correspondiente.trim(),
        dest,
        metodo_pago || 'PAGO_MOVIL',
        referencia_bancaria?.trim() || '',
        usd,
        bs,
        rate,
        estado || 'PAGADO',
        comprobante_ref?.trim() || '',
        fecha
      );

    const paymentId = Number(info.lastInsertRowid);
    if ((estado || 'PAGADO') !== 'PENDIENTE') {
      createAutoJournalEntries({
        barberiaId: shopId,
        origenTipo: 'PAGO_SILLA',
        origenId: paymentId,
        fecha,
        descripcion: `Alquiler silla ${semana_correspondiente.trim()} - ${barber.nombre}`,
        cuentaOrigenODestino: dest,
        baseBs: bs,
        ivaBs: 0,
        totalBs: bs,
        totalUsd: usd,
      });
    }
    return paymentId;
  });

  const id = tx();
  res.json({ id });
});

app.post('/api/admin/expenses', requireAuth, requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const shopId = req.user!.barberia_id;
  const {
    categoria,
    descripcion,
    proveedor,
    rif_proveedor,
    numero_factura,
    base_imponible_bs,
    aplica_iva,
    tasa_cambio,
    cuenta_origen,
    soporte_url,
  } = req.body;

  if (!descripcion?.trim() || !proveedor?.trim() || !base_imponible_bs || Number(base_imponible_bs) <= 0) {
    res.status(400).json({ error: 'Descripción, proveedor y base imponible válidos requeridos.' });
    return;
  }
  if (soporte_url && !isSafeUrl(soporte_url)) {
    res.status(400).json({ error: 'URL de soporte inválida.' });
    return;
  }

  const shop = db.prepare('SELECT tasa_bcv FROM barberias WHERE id = ?').get(shopId) as { tasa_bcv: number };
  const rate = Number(tasa_cambio) > 0 ? Number(tasa_cambio) : shop.tasa_bcv;
  const baseBs = Number(base_imponible_bs);
  const ivaBs = aplica_iva ? Number((baseBs * 0.16).toFixed(2)) : 0;
  const totalBs = Number((baseBs + ivaBs).toFixed(2));
  const totalUsd = Number((totalBs / rate).toFixed(2));
  const origen = cuenta_origen === 'EMPRESARIAL' ? 'EMPRESARIAL' : 'PERSONAL';
  const fecha = new Date().toISOString();

  const tx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO gastos_admin_local
         (barberia_id, categoria, descripcion, proveedor, rif_proveedor, numero_factura, base_imponible_bs, monto_iva_bs, total_bs, total_usd, tasa_cambio, cuenta_origen, soporte_url, fecha)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        shopId,
        categoria || 'OTROS',
        descripcion.trim(),
        proveedor.trim(),
        rif_proveedor?.trim() || '',
        numero_factura?.trim() || '',
        baseBs,
        ivaBs,
        totalBs,
        totalUsd,
        rate,
        origen,
        soporte_url?.trim() || '',
        fecha
      );

    const gastoId = Number(info.lastInsertRowid);
    createAutoJournalEntries({
      barberiaId: shopId,
      origenTipo: 'GASTO_LOCAL',
      origenId: gastoId,
      fecha,
      descripcion: `${categoria || 'GASTO'}: ${descripcion.trim()} (${proveedor.trim()})`,
      cuentaOrigenODestino: origen,
      baseBs,
      ivaBs,
      totalBs,
      totalUsd,
    });
    return gastoId;
  });

  const id = tx();
  res.json({ id });
});

app.post('/api/admin/seniat/calculate', requireAuth, requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const shopId = req.user!.barberia_id;
  const { mes, anio, debito_fiscal_iva_bs } = req.body;
  const periodoMes = Number(mes) || new Date().getMonth() + 1;
  const periodoAnio = Number(anio) || new Date().getFullYear();

  const empRow = db
    .prepare(
      `SELECT COALESCE(SUM(monto_bs), 0) as total
       FROM pagos_silla_admin
       WHERE barberia_id = ? AND cuenta_destino = 'EMPRESARIAL' AND estado != 'PENDIENTE'`
    )
    .get(shopId) as { total: number };

  const perRow = db
    .prepare(
      `SELECT COALESCE(SUM(monto_bs), 0) as total
       FROM pagos_silla_admin
       WHERE barberia_id = ? AND cuenta_destino = 'PERSONAL' AND estado != 'PENDIENTE'`
    )
    .get(shopId) as { total: number };

  const credRow = db
    .prepare('SELECT COALESCE(SUM(monto_iva_bs), 0) as total FROM gastos_admin_local WHERE barberia_id = ?')
    .get(shopId) as { total: number };

  const debito = Number(debito_fiscal_iva_bs) || 0;
  const credito = Number(credRow.total.toFixed(2));
  const cuota = Number((debito - credito).toFixed(2));

  const info = db
    .prepare(
      `INSERT INTO fiscalizacion_seniat_admin
       (barberia_id, periodo_mes, periodo_anio, total_ingresos_empresarial_bs, total_ingresos_personal_bs, debito_fiscal_iva_bs, credito_fiscal_iva_bs, cuota_iva_bs, estado_declaracion)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'BORRADOR')`
    )
    .run(shopId, periodoMes, periodoAnio, empRow.total, perRow.total, debito, credito, cuota);

  res.json({
    id: Number(info.lastInsertRowid),
    periodo_mes: periodoMes,
    periodo_anio: periodoAnio,
    total_ingresos_empresarial_bs: empRow.total,
    total_ingresos_personal_bs: perRow.total,
    debito_fiscal_iva_bs: debito,
    credito_fiscal_iva_bs: credito,
    cuota_iva_bs: cuota,
  });
});

app.get('/api/admin/seniat/export-txt', requireAuth, requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const shopId = req.user!.barberia_id;
  const shop = db.prepare('SELECT nombre, rif FROM barberias WHERE id = ?').get(shopId) as {
    nombre: string;
    rif: string;
  };
  const expenses = db
    .prepare('SELECT * FROM gastos_admin_local WHERE barberia_id = ? ORDER BY fecha ASC')
    .all(shopId) as Array<Record<string, unknown>>;
  const payments = db
    .prepare(
      `SELECT p.*, u.nombre as barbero_nombre
       FROM pagos_silla_admin p
       JOIN usuarios u ON u.id = p.barbero_id
       WHERE p.barberia_id = ?
       ORDER BY p.fecha ASC`
    )
    .all(shopId) as Array<Record<string, unknown>>;

  const now = new Date();
  const periodo = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const cleanRif = shop.rif.replace(/[^A-Z0-9]/gi, '').toUpperCase();

  // Standard SENIAT TXT tab-delimited format for Purchases/Retentions + SUDEBAN-SENIAT Reconciliation Annex
  const lines: string[] = [];
  lines.push(`# ARCHIVO FISCAL SENIAT / RESPALDO SUDEBAN - ${shop.nombre} (${shop.rif}) - PERIODO ${periodo}`);
  lines.push('# SECCION 1: LIBRO DE COMPRAS Y SOPORTES FISCALES (FORMATO TABULADO)');
  for (const exp of expenses) {
    const rifProv = String(exp.rif_proveedor || 'J000000000').replace(/[^A-Z0-9]/gi, '').toUpperCase();
    const fecha = String(exp.fecha).slice(0, 10);
    const fac = String(exp.numero_factura || `FAC-${exp.id}`);
    const base = Number(exp.base_imponible_bs).toFixed(2);
    const iva = Number(exp.monto_iva_bs).toFixed(2);
    const total = Number(exp.total_bs).toFixed(2);
    lines.push(`${cleanRif}\t${periodo}\t${fecha}\tC\t01\t${rifProv}\t${fac}\t0\t${total}\t${base}\t${iva}\t0.00\t${exp.cuenta_origen}`);
  }
  lines.push('');
  lines.push('# SECCION 2: CONCILIACION DE INGRESOS POR CUENTA (RESPALDO SUDEBAN - SENIAT)');
  for (const pay of payments) {
    const fecha = String(pay.fecha).slice(0, 10);
    lines.push(
      `${cleanRif}\t${periodo}\t${fecha}\t${pay.cuenta_destino}\t${pay.metodo_pago}\t${pay.referencia_bancaria || 'N/A'}\t${Number(pay.monto_bs).toFixed(2)}\t${Number(pay.monto_usd).toFixed(2)}\t${pay.barbero_nombre}\t${pay.semana_correspondiente}`
    );
  }

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="SENIAT_${cleanRif}_${periodo}.txt"`);
  res.send(lines.join('\n'));
});

// ==================== BARBER ROUTES (WITH PRIVATE PERSONAL FINANCES) ====================

app.get('/api/barber/dashboard', requireAuth, requireRole('BARBERO'), (req: AuthedRequest, res) => {
  const barberId = req.user!.id;
  const shopId = req.user!.barberia_id;

  const shop = db.prepare('SELECT id, nombre, tasa_bcv, direccion FROM barberias WHERE id = ?').get(shopId);
  const profile = db
    .prepare(
      `SELECT u.id, u.nombre, u.telefono, u.email, bc.*
       FROM usuarios u
       JOIN barberos_config bc ON bc.usuario_id = u.id
       WHERE u.id = ?`
    )
    .get(barberId);

  const appointments = db
    .prepare(
      `SELECT c.*, u.nombre as cliente_nombre, u.telefono as cliente_telefono, s.nombre as servicio_nombre, s.precio_usd
       FROM citas c
       JOIN usuarios u ON u.id = c.cliente_id
       JOIN servicios s ON s.id = c.servicio_id
       WHERE c.barbero_id = ?
       ORDER BY c.fecha_hora DESC`
    )
    .all(barberId);

  const queue = db
    .prepare(
      `SELECT * FROM fila_virtual
       WHERE barbero_id = ? AND estado IN ('ESPERANDO', 'ATENDIENDO')
       ORDER BY id ASC`
    )
    .all(barberId);

  const workLogs = db
    .prepare('SELECT * FROM registros_trabajo_barbero WHERE barbero_id = ? ORDER BY fecha DESC, id DESC')
    .all(barberId);

  // PRIVATE: Only the barber himself can read his personal finances & bank reconciliation
  const personalFinances = db
    .prepare('SELECT * FROM finanzas_personales_barbero WHERE barbero_id = ? ORDER BY fecha DESC, id DESC')
    .all(barberId);

  const portfolio = db
    .prepare('SELECT * FROM portafolio_trabajos WHERE barbero_id = ? ORDER BY created_at DESC')
    .all(barberId);

  const promotions = db
    .prepare(
      `SELECT pr.*, (SELECT COUNT(*) FROM cupones_promocion c WHERE c.promocion_id = pr.id) as cupos_usados
       FROM promociones pr WHERE pr.barbero_id = ? ORDER BY pr.created_at DESC`
    )
    .all(barberId);

  const coupons = db
    .prepare(
      `SELECT c.*, pr.titulo as promo_titulo, u.nombre as cliente_nombre
       FROM cupones_promocion c
       JOIN promociones pr ON pr.id = c.promocion_id
       JOIN usuarios u ON u.id = c.cliente_id
       WHERE c.barbero_id = ?
       ORDER BY c.accepted_at DESC`
    )
    .all(barberId);

  const clients = db
    .prepare(
      `SELECT u.id, u.nombre, u.telefono, u.email, pref.notas_corte, pref.frecuencia_dias, pref.codigo_referido,
              (SELECT COUNT(*) FROM citas c WHERE c.cliente_id = u.id AND c.barbero_id = ? AND c.estado = 'COMPLETADA') as visitas_completadas,
              (SELECT MAX(c.fecha_hora) FROM citas c WHERE c.cliente_id = u.id AND c.barbero_id = ? AND c.estado = 'COMPLETADA') as ultima_visita
       FROM cliente_barbero_preferencia pref
       JOIN usuarios u ON u.id = pref.cliente_id
       WHERE pref.barbero_id = ?
       ORDER BY u.nombre ASC`
    )
    .all(barberId, barberId, barberId);

  const chairPayments = db
    .prepare('SELECT * FROM pagos_silla_admin WHERE barbero_id = ? ORDER BY fecha DESC')
    .all(barberId);

  res.json({
    shop,
    profile,
    appointments,
    queue,
    workLogs,
    personalFinances,
    portfolio,
    promotions,
    coupons,
    clients,
    chairPayments,
  });
});

app.put('/api/barber/profile', requireAuth, requireRole('BARBERO'), (req: AuthedRequest, res) => {
  const barberId = req.user!.id;
  const { bio, especialidades, horarios_propios, estado_vivo, foto_url } = req.body;
  if (foto_url && !isSafeUrl(foto_url)) {
    res.status(400).json({ error: 'URL de foto inválida.' });
    return;
  }

  db.prepare(
    `UPDATE barberos_config
     SET bio = COALESCE(?, bio),
         especialidades = COALESCE(?, especialidades),
         horarios_propios = COALESCE(?, horarios_propios),
         estado_vivo = COALESCE(?, estado_vivo),
         foto_url = COALESCE(?, foto_url)
     WHERE usuario_id = ?`
  ).run(bio ?? null, especialidades ?? null, horarios_propios ?? null, estado_vivo ?? null, foto_url ?? null, barberId);

  res.json({ ok: true });
});

app.post('/api/barber/portfolio', requireAuth, requireRole('BARBERO'), (req: AuthedRequest, res) => {
  const barberId = req.user!.id;
  const shopId = req.user!.barberia_id;
  const { tipo, media_url, titulo, estilo } = req.body;
  if (!titulo?.trim() || !media_url?.trim() || !isSafeUrl(media_url)) {
    res.status(400).json({ error: 'Título y URL multimedia válida son requeridos.' });
    return;
  }
  const info = db
    .prepare(
      `INSERT INTO portafolio_trabajos (barberia_id, barbero_id, tipo, media_url, titulo, estilo)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(shopId, barberId, tipo === 'REEL' ? 'REEL' : 'FOTO', media_url.trim(), titulo.trim(), estilo?.trim() || 'Fade');
  res.json({ id: Number(info.lastInsertRowid) });
});

app.patch('/api/barber/appointments/:id', requireAuth, requireRole('BARBERO'), (req: AuthedRequest, res) => {
  const barberId = req.user!.id;
  const shopId = req.user!.barberia_id;
  const citaId = Number(req.params.id);
  const { estado, fecha_hora, metodo_pago, banco, referencia_pago, propina_usd } = req.body;

  const cita = db
    .prepare(
      `SELECT c.*, s.nombre as servicio_nombre, s.precio_usd, u.nombre as cliente_nombre
       FROM citas c
       JOIN servicios s ON s.id = c.servicio_id
       JOIN usuarios u ON u.id = c.cliente_id
       WHERE c.id = ? AND c.barbero_id = ?`
    )
    .get(citaId, barberId) as Record<string, unknown> | undefined;

  if (!cita) {
    res.status(404).json({ error: 'Cita no encontrada.' });
    return;
  }

  const tx = db.transaction(() => {
    if (fecha_hora) {
      db.prepare('UPDATE citas SET fecha_hora = ?, estado = ? WHERE id = ?').run(fecha_hora, estado || 'CONFIRMADA', citaId);
    } else if (estado) {
      db.prepare('UPDATE citas SET estado = ? WHERE id = ?').run(estado, citaId);
    }

    if (estado === 'COMPLETADA' && cita.estado !== 'COMPLETADA') {
      const shop = db.prepare('SELECT tasa_bcv FROM barberias WHERE id = ?').get(shopId) as { tasa_bcv: number };
      const usd = Number(cita.precio_usd);
      const bs = Number((usd * shop.tasa_bcv).toFixed(2));
      db.prepare(
        `INSERT INTO registros_trabajo_barbero
         (barberia_id, barbero_id, cita_id, cliente_nombre, concepto, metodo_pago, banco, referencia_pago, monto_usd, monto_bs, propina_usd, tasa_cambio)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        shopId,
        barberId,
        citaId,
        cita.cliente_nombre,
        cita.servicio_nombre,
        metodo_pago || 'EFECTIVO_USD',
        banco || '',
        referencia_pago || '',
        usd,
        bs,
        Number(propina_usd || 0),
        shop.tasa_bcv
      );
    }
  });

  tx();
  res.json({ ok: true });
});

app.patch('/api/barber/queue/:id', requireAuth, requireRole('BARBERO'), (req: AuthedRequest, res) => {
  const barberId = req.user!.id;
  const id = Number(req.params.id);
  const { estado } = req.body;
  db.prepare('UPDATE fila_virtual SET estado = ? WHERE id = ? AND barbero_id = ?').run(estado, id, barberId);
  res.json({ ok: true });
});

app.post('/api/barber/work-logs', requireAuth, requireRole('BARBERO'), (req: AuthedRequest, res) => {
  const barberId = req.user!.id;
  const shopId = req.user!.barberia_id;
  const { cliente_nombre, concepto, metodo_pago, banco, referencia_pago, monto_usd, propina_usd, tasa_cambio } = req.body;

  if (!concepto?.trim() || !monto_usd || Number(monto_usd) <= 0) {
    res.status(400).json({ error: 'Concepto y monto USD válido requeridos.' });
    return;
  }

  const shop = db.prepare('SELECT tasa_bcv FROM barberias WHERE id = ?').get(shopId) as { tasa_bcv: number };
  const rate = Number(tasa_cambio) > 0 ? Number(tasa_cambio) : shop.tasa_bcv;
  const usd = Number(monto_usd);
  const propina = Number(propina_usd || 0);
  const bs = Number(((usd + propina) * rate).toFixed(2));
  const method = ['EFECTIVO_USD', 'EFECTIVO_BS', 'PAGO_MOVIL'].includes(metodo_pago) ? metodo_pago : 'EFECTIVO_USD';

  const tx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO registros_trabajo_barbero
         (barberia_id, barbero_id, cliente_nombre, concepto, metodo_pago, banco, referencia_pago, monto_usd, monto_bs, propina_usd, tasa_cambio)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        shopId,
        barberId,
        cliente_nombre?.trim() || 'Cliente directo',
        concepto.trim(),
        method,
        banco?.trim() || '',
        referencia_pago?.trim() || '',
        usd,
        bs,
        propina,
        rate
      );

    // If Pago Móvil, automatically mirror as reconciled/pending inflow in the barber's personal bank log!
    if (method === 'PAGO_MOVIL') {
      db.prepare(
        `INSERT INTO finanzas_personales_barbero
         (barberia_id, barbero_id, tipo, ambito, categoria, descripcion, banco, referencia_bancaria, monto_usd, monto_bs, tasa_cambio, conciliado)
         VALUES (?, ?, 'INGRESO', 'CUENTA_PERSONAL', 'Cobro Pago Móvil', ?, ?, ?, ?, ?, ?, 1)`
      ).run(
        shopId,
        barberId,
        `${concepto.trim()} (${cliente_nombre?.trim() || 'Cliente'})`,
        banco?.trim() || 'Pago Móvil',
        referencia_pago?.trim() || '',
        usd + propina,
        bs,
        rate
      );
    }

    return Number(info.lastInsertRowid);
  });

  const id = tx();
  res.json({ id });
});

// STRICTLY PRIVATE TO BARBER: Personal Finances & SUDEBAN-SENIAT Reconciliation
app.post('/api/barber/personal-finances', requireAuth, requireRole('BARBERO'), (req: AuthedRequest, res) => {
  const barberId = req.user!.id;
  const shopId = req.user!.barberia_id;
  const { tipo, ambito, categoria, descripcion, banco, referencia_bancaria, monto_usd, monto_bs, tasa_cambio, soporte_url } =
    req.body;

  if (!categoria?.trim() || !descripcion?.trim() || (!monto_usd && !monto_bs)) {
    res.status(400).json({ error: 'Categoría, descripción y monto son requeridos.' });
    return;
  }
  if (soporte_url && !isSafeUrl(soporte_url)) {
    res.status(400).json({ error: 'URL de soporte inválida.' });
    return;
  }

  const shop = db.prepare('SELECT tasa_bcv FROM barberias WHERE id = ?').get(shopId) as { tasa_bcv: number };
  const rate = Number(tasa_cambio) > 0 ? Number(tasa_cambio) : shop.tasa_bcv;
  const usd = monto_usd ? Number(monto_usd) : Number((Number(monto_bs) / rate).toFixed(2));
  const bs = monto_bs ? Number(monto_bs) : Number((usd * rate).toFixed(2));

  const info = db
    .prepare(
      `INSERT INTO finanzas_personales_barbero
       (barberia_id, barbero_id, tipo, ambito, categoria, descripcion, banco, referencia_bancaria, monto_usd, monto_bs, tasa_cambio, soporte_url, conciliado)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
    )
    .run(
      shopId,
      barberId,
      tipo === 'INGRESO' ? 'INGRESO' : 'EGRESO',
      ambito === 'SILLA_INSUMOS' ? 'SILLA_INSUMOS' : 'CUENTA_PERSONAL',
      categoria.trim(),
      descripcion.trim(),
      banco?.trim() || '',
      referencia_bancaria?.trim() || '',
      usd,
      bs,
      rate,
      soporte_url?.trim() || ''
    );

  res.json({ id: Number(info.lastInsertRowid) });
});

app.patch('/api/barber/personal-finances/:id/reconcile', requireAuth, requireRole('BARBERO'), (req: AuthedRequest, res) => {
  const barberId = req.user!.id;
  const id = Number(req.params.id);
  const { conciliado } = req.body;
  db.prepare('UPDATE finanzas_personales_barbero SET conciliado = ? WHERE id = ? AND barbero_id = ?').run(
    conciliado ? 1 : 0,
    id,
    barberId
  );
  res.json({ ok: true });
});

app.patch('/api/barber/clients/:clientId/notes', requireAuth, requireRole('BARBERO'), (req: AuthedRequest, res) => {
  const barberId = req.user!.id;
  const clientId = Number(req.params.clientId);
  const { notas_corte, frecuencia_dias } = req.body;
  db.prepare(
    `UPDATE cliente_barbero_preferencia
     SET notas_corte = ?, frecuencia_dias = COALESCE(?, frecuencia_dias), updated_at = datetime('now')
     WHERE cliente_id = ? AND barbero_id = ?`
  ).run(notas_corte || '', frecuencia_dias ? Number(frecuencia_dias) : null, clientId, barberId);
  res.json({ ok: true });
});

app.post('/api/barber/promotions', requireAuth, requireRole('BARBERO'), (req: AuthedRequest, res) => {
  const barberId = req.user!.id;
  const shopId = req.user!.barberia_id;
  const { tipo, titulo, descripcion, reglas_json, cupos_max, vence_en } = req.body;

  if (!titulo?.trim() || !descripcion?.trim()) {
    res.status(400).json({ error: 'Título y descripción requeridos.' });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO promociones (barberia_id, barbero_id, tipo, titulo, descripcion, reglas_json, cupos_max, vence_en, activa)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
    )
    .run(
      shopId,
      barberId,
      ['OFERTA_DIA', 'ASISTENCIA', 'REFERIDO', 'MASIVA'].includes(tipo) ? tipo : 'OFERTA_DIA',
      titulo.trim(),
      descripcion.trim(),
      typeof reglas_json === 'string' ? reglas_json : JSON.stringify(reglas_json || {}),
      Number(cupos_max || 20),
      vence_en || null
    );

  res.json({ id: Number(info.lastInsertRowid) });
});

app.patch('/api/barber/coupons/:id/redeem', requireAuth, requireRole('BARBERO'), (req: AuthedRequest, res) => {
  const barberId = req.user!.id;
  const id = Number(req.params.id);
  db.prepare(
    `UPDATE cupones_promocion
     SET estado = 'CANJEADA', redeemed_at = datetime('now')
     WHERE id = ? AND barbero_id = ? AND estado = 'ACEPTADA'`
  ).run(id, barberId);
  res.json({ ok: true });
});

// ==================== CLIENT ROUTES ====================

app.get('/api/client/dashboard', requireAuth, requireRole('CLIENTE'), (req: AuthedRequest, res) => {
  const clientId = req.user!.id;
  const shopId = req.user!.barberia_id;

  const preference = db
    .prepare(
      `SELECT pref.*, u.nombre as barbero_nombre, bc.silla_numero, bc.estado_vivo, bc.foto_url, bc.especialidades
       FROM cliente_barbero_preferencia pref
       JOIN usuarios u ON u.id = pref.barbero_id
       JOIN barberos_config bc ON bc.usuario_id = pref.barbero_id
       WHERE pref.cliente_id = ?`
    )
    .get(clientId);

  const appointments = db
    .prepare(
      `SELECT c.*, u.nombre as barbero_nombre, s.nombre as servicio_nombre, s.precio_usd,
              (SELECT COUNT(*) FROM resenas r WHERE r.cita_id = c.id) as tiene_resena
       FROM citas c
       JOIN usuarios u ON u.id = c.barbero_id
       JOIN servicios s ON s.id = c.servicio_id
       WHERE c.cliente_id = ?
       ORDER BY c.fecha_hora DESC`
    )
    .all(clientId);

  const coupons = db
    .prepare(
      `SELECT cp.*, pr.titulo as promo_titulo, pr.descripcion as promo_descripcion, u.nombre as barbero_nombre
       FROM cupones_promocion cp
       JOIN promociones pr ON pr.id = cp.promocion_id
       JOIN usuarios u ON u.id = cp.barbero_id
       WHERE cp.cliente_id = ?
       ORDER BY cp.accepted_at DESC`
    )
    .all(clientId);

  const completedCount = db
    .prepare("SELECT COUNT(*) as total FROM citas WHERE cliente_id = ? AND estado = 'COMPLETADA'")
    .get(clientId) as { total: number };

  const broadcasts = db
    .prepare(
      `SELECT pr.*, u.nombre as barbero_nombre
       FROM promociones pr
       JOIN usuarios u ON u.id = pr.barbero_id
       WHERE pr.barberia_id = ? AND pr.tipo = 'MASIVA' AND pr.activa = 1
       ORDER BY pr.created_at DESC
       LIMIT 5`
    )
    .all(shopId);

  res.json({
    preference,
    appointments,
    coupons,
    completedCount: completedCount.total,
    broadcasts,
  });
});

app.put('/api/client/preferred-barber', requireAuth, requireRole('CLIENTE'), (req: AuthedRequest, res) => {
  const clientId = req.user!.id;
  const shopId = req.user!.barberia_id;
  const { barbero_id } = req.body;

  const barber = db
    .prepare("SELECT id FROM usuarios WHERE id = ? AND barberia_id = ? AND rol = 'BARBERO' AND activo = 1")
    .get(Number(barbero_id), shopId);
  if (!barber) {
    res.status(404).json({ error: 'Barbero no disponible.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM cliente_barbero_preferencia WHERE cliente_id = ?').get(clientId);
  if (existing) {
    db.prepare("UPDATE cliente_barbero_preferencia SET barbero_id = ?, updated_at = datetime('now') WHERE cliente_id = ?").run(
      Number(barbero_id),
      clientId
    );
  } else {
    const refCode = `REF-${req.user!.nombre.slice(0, 3).toUpperCase()}${clientId}`;
    db.prepare(
      'INSERT INTO cliente_barbero_preferencia (barberia_id, cliente_id, barbero_id, codigo_referido) VALUES (?, ?, ?, ?)'
    ).run(shopId, clientId, Number(barbero_id), refCode);
  }
  res.json({ ok: true });
});

app.post('/api/client/appointments', requireAuth, requireRole('CLIENTE'), (req: AuthedRequest, res) => {
  const clientId = req.user!.id;
  const shopId = req.user!.barberia_id;
  const { barbero_id, servicio_id, fecha_hora, notas } = req.body;

  if (!barbero_id || !servicio_id || !fecha_hora) {
    res.status(400).json({ error: 'Selecciona barbero, servicio y fecha/hora.' });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO citas (barberia_id, barbero_id, cliente_id, servicio_id, fecha_hora, estado, notas)
       VALUES (?, ?, ?, ?, ?, 'PENDIENTE', ?)`
    )
    .run(shopId, Number(barbero_id), clientId, Number(servicio_id), fecha_hora, notas?.trim() || '');

  res.json({ id: Number(info.lastInsertRowid) });
});

app.post('/api/client/queue', requireAuth, requireRole('CLIENTE'), (req: AuthedRequest, res) => {
  const clientId = req.user!.id;
  const shopId = req.user!.barberia_id;
  const { barbero_id, servicio_nombre } = req.body;

  if (!barbero_id || !servicio_nombre?.trim()) {
    res.status(400).json({ error: 'Selecciona barbero y servicio.' });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO fila_virtual (barberia_id, barbero_id, cliente_id, cliente_nombre, servicio_nombre, estado)
       VALUES (?, ?, ?, ?, ?, 'ESPERANDO')`
    )
    .run(shopId, Number(barbero_id), clientId, req.user!.nombre, servicio_nombre.trim());
  res.json({ id: Number(info.lastInsertRowid) });
});

app.post('/api/client/promotions/:id/accept', requireAuth, requireRole('CLIENTE'), (req: AuthedRequest, res) => {
  const clientId = req.user!.id;
  const promoId = Number(req.params.id);

  const promo = db.prepare('SELECT * FROM promociones WHERE id = ? AND activa = 1').get(promoId) as
    | { id: number; barbero_id: number; cupos_max: number }
    | undefined;
  if (!promo) {
    res.status(404).json({ error: 'Promoción no encontrada o inactiva.' });
    return;
  }

  const existing = db
    .prepare('SELECT * FROM cupones_promocion WHERE promocion_id = ? AND cliente_id = ?')
    .get(promoId, clientId);
  if (existing) {
    res.status(409).json({ error: 'Ya aceptaste esta promoción. Revisa tus cupones.' });
    return;
  }

  const used = db
    .prepare('SELECT COUNT(*) as total FROM cupones_promocion WHERE promocion_id = ?')
    .get(promoId) as { total: number };
  if (used.total >= promo.cupos_max) {
    res.status(409).json({ error: 'Se agotaron los cupos de esta oferta.' });
    return;
  }

  const code = `ATELIER-${promoId}${clientId}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const info = db
    .prepare(
      `INSERT INTO cupones_promocion (promocion_id, cliente_id, barbero_id, codigo, estado)
       VALUES (?, ?, ?, ?, 'ACEPTADA')`
    )
    .run(promoId, clientId, promo.barbero_id, code);

  res.json({ id: Number(info.lastInsertRowid), codigo: code });
});

app.post('/api/client/reviews', requireAuth, requireRole('CLIENTE'), (req: AuthedRequest, res) => {
  const clientId = req.user!.id;
  const shopId = req.user!.barberia_id;
  const { cita_id, calificacion, comentario } = req.body;

  const cita = db
    .prepare("SELECT * FROM citas WHERE id = ? AND cliente_id = ? AND estado = 'COMPLETADA'")
    .get(Number(cita_id), clientId) as { id: number; barbero_id: number } | undefined;

  if (!cita) {
    res.status(400).json({ error: 'Solo puedes reseñar citas completadas.' });
    return;
  }

  const rating = Math.min(5, Math.max(1, Number(calificacion) || 5));
  try {
    db.prepare(
      `INSERT INTO resenas (barberia_id, barbero_id, cliente_id, cita_id, calificacion, comentario)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(shopId, cita.barbero_id, clientId, cita.id, rating, comentario?.trim() || '');
    res.json({ ok: true });
  } catch {
    res.status(409).json({ error: 'Ya dejaste una reseña para esta cita.' });
  }
});

// Ensure API errors always return JSON
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Ruta API no encontrada.' });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = err instanceof Error ? err.message : 'Error interno del servidor.';
  res.status(500).json({ error: message });
});
