import Database from 'better-sqlite3';
import fs from 'fs';
import os from 'os';
import path from 'path';

const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
export const dataDir = isServerless
  ? path.join(os.tmpdir(), 'barberiacesars_data')
  : path.resolve(process.cwd(), 'data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'atelier_barberia.db');
export const db = new Database(dbPath);

try {
  db.pragma('journal_mode = WAL');
} catch {
  // Ignore WAL failure on constrained filesystems
}
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS barberias (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      rif TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      direccion TEXT NOT NULL,
      referencia TEXT NOT NULL,
      url_mapa TEXT NOT NULL,
      tasa_bcv REAL NOT NULL DEFAULT 54.50,
      horarios_json TEXT NOT NULL,
      politicas TEXT DEFAULT '',
      promo_general TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barberia_id INTEGER NOT NULL,
      rol TEXT NOT NULL CHECK (rol IN ('ADMIN', 'BARBERO', 'CLIENTE')),
      nombre TEXT NOT NULL,
      telefono TEXT NOT NULL,
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL DEFAULT '',
      activo INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(barberia_id, email),
      FOREIGN KEY (barberia_id) REFERENCES barberias(id)
    );

    CREATE TABLE IF NOT EXISTS barberos_config (
      usuario_id INTEGER PRIMARY KEY,
      barberia_id INTEGER NOT NULL,
      silla_numero INTEGER NOT NULL,
      canon_alquiler REAL NOT NULL DEFAULT 35.0,
      periodo_alquiler TEXT NOT NULL DEFAULT 'SEMANAL' CHECK (periodo_alquiler IN ('SEMANAL', 'MENSUAL')),
      porcentaje_comision REAL NOT NULL DEFAULT 0,
      bio TEXT NOT NULL DEFAULT '',
      especialidades TEXT NOT NULL DEFAULT '',
      foto_url TEXT NOT NULL DEFAULT '',
      horarios_propios TEXT NOT NULL DEFAULT 'Lun-Sáb 9:00 AM - 7:00 PM',
      estado_vivo TEXT NOT NULL DEFAULT 'DISPONIBLE' CHECK (estado_vivo IN ('DISPONIBLE', 'EN_CORTE', 'NO_DISPONIBLE')),
      FOREIGN KEY (usuario_id) REFERENCES usuarios(id),
      FOREIGN KEY (barberia_id) REFERENCES barberias(id)
    );

    CREATE TABLE IF NOT EXISTS cliente_barbero_preferencia (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barberia_id INTEGER NOT NULL,
      cliente_id INTEGER NOT NULL UNIQUE,
      barbero_id INTEGER NOT NULL,
      notas_corte TEXT NOT NULL DEFAULT '',
      frecuencia_dias INTEGER NOT NULL DEFAULT 15,
      codigo_referido TEXT NOT NULL,
      referido_por TEXT DEFAULT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (barberia_id) REFERENCES barberias(id),
      FOREIGN KEY (cliente_id) REFERENCES usuarios(id),
      FOREIGN KEY (barbero_id) REFERENCES usuarios(id)
    );

    CREATE TABLE IF NOT EXISTS servicios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barberia_id INTEGER NOT NULL,
      barbero_id INTEGER DEFAULT NULL,
      nombre TEXT NOT NULL,
      precio_usd REAL NOT NULL,
      duracion_min INTEGER NOT NULL DEFAULT 30,
      activo INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (barberia_id) REFERENCES barberias(id)
    );

    CREATE TABLE IF NOT EXISTS citas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barberia_id INTEGER NOT NULL,
      barbero_id INTEGER NOT NULL,
      cliente_id INTEGER NOT NULL,
      servicio_id INTEGER NOT NULL,
      fecha_hora TEXT NOT NULL,
      estado TEXT NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'CONFIRMADA', 'COMPLETADA', 'CANCELADA')),
      notas TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (barberia_id) REFERENCES barberias(id),
      FOREIGN KEY (barbero_id) REFERENCES usuarios(id),
      FOREIGN KEY (cliente_id) REFERENCES usuarios(id),
      FOREIGN KEY (servicio_id) REFERENCES servicios(id)
    );

    CREATE TABLE IF NOT EXISTS fila_virtual (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barberia_id INTEGER NOT NULL,
      barbero_id INTEGER NOT NULL,
      cliente_id INTEGER DEFAULT NULL,
      cliente_nombre TEXT NOT NULL,
      servicio_nombre TEXT NOT NULL,
      estado TEXT NOT NULL DEFAULT 'ESPERANDO' CHECK (estado IN ('ESPERANDO', 'ATENDIENDO', 'COMPLETADO', 'CANCELADO')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (barberia_id) REFERENCES barberias(id),
      FOREIGN KEY (barbero_id) REFERENCES usuarios(id)
    );

    CREATE TABLE IF NOT EXISTS resenas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barberia_id INTEGER NOT NULL,
      barbero_id INTEGER NOT NULL,
      cliente_id INTEGER NOT NULL,
      cita_id INTEGER NOT NULL UNIQUE,
      calificacion INTEGER NOT NULL CHECK (calificacion BETWEEN 1 AND 5),
      comentario TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (barberia_id) REFERENCES barberias(id),
      FOREIGN KEY (barbero_id) REFERENCES usuarios(id),
      FOREIGN KEY (cliente_id) REFERENCES usuarios(id),
      FOREIGN KEY (cita_id) REFERENCES citas(id)
    );

    CREATE TABLE IF NOT EXISTS portafolio_trabajos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barberia_id INTEGER NOT NULL,
      barbero_id INTEGER NOT NULL,
      tipo TEXT NOT NULL CHECK (tipo IN ('FOTO', 'REEL')),
      media_url TEXT NOT NULL,
      titulo TEXT NOT NULL,
      estilo TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (barberia_id) REFERENCES barberias(id),
      FOREIGN KEY (barbero_id) REFERENCES usuarios(id)
    );

    CREATE TABLE IF NOT EXISTS promociones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barberia_id INTEGER NOT NULL,
      barbero_id INTEGER NOT NULL,
      tipo TEXT NOT NULL CHECK (tipo IN ('OFERTA_DIA', 'ASISTENCIA', 'REFERIDO', 'MASIVA')),
      titulo TEXT NOT NULL,
      descripcion TEXT NOT NULL,
      reglas_json TEXT NOT NULL DEFAULT '{}',
      cupos_max INTEGER NOT NULL DEFAULT 20,
      vence_en TEXT DEFAULT NULL,
      activa INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (barberia_id) REFERENCES barberias(id),
      FOREIGN KEY (barbero_id) REFERENCES usuarios(id)
    );

    CREATE TABLE IF NOT EXISTS cupones_promocion (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      promocion_id INTEGER NOT NULL,
      cliente_id INTEGER NOT NULL,
      barbero_id INTEGER NOT NULL,
      codigo TEXT NOT NULL UNIQUE,
      estado TEXT NOT NULL DEFAULT 'ACEPTADA' CHECK (estado IN ('ACEPTADA', 'CANJEADA', 'VENCIDA')),
      accepted_at TEXT NOT NULL DEFAULT (datetime('now')),
      redeemed_at TEXT DEFAULT NULL,
      FOREIGN KEY (promocion_id) REFERENCES promociones(id),
      FOREIGN KEY (cliente_id) REFERENCES usuarios(id),
      FOREIGN KEY (barbero_id) REFERENCES usuarios(id)
    );

    CREATE TABLE IF NOT EXISTS registros_trabajo_barbero (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barberia_id INTEGER NOT NULL,
      barbero_id INTEGER NOT NULL,
      cita_id INTEGER DEFAULT NULL,
      cliente_nombre TEXT NOT NULL DEFAULT 'Cliente directo',
      concepto TEXT NOT NULL,
      metodo_pago TEXT NOT NULL CHECK (metodo_pago IN ('EFECTIVO_USD', 'EFECTIVO_BS', 'PAGO_MOVIL')),
      banco TEXT NOT NULL DEFAULT '',
      referencia_pago TEXT NOT NULL DEFAULT '',
      monto_usd REAL NOT NULL,
      monto_bs REAL NOT NULL,
      propina_usd REAL NOT NULL DEFAULT 0,
      tasa_cambio REAL NOT NULL,
      fecha TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (barberia_id) REFERENCES barberias(id),
      FOREIGN KEY (barbero_id) REFERENCES usuarios(id)
    );

    CREATE TABLE IF NOT EXISTS finanzas_personales_barbero (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barberia_id INTEGER NOT NULL,
      barbero_id INTEGER NOT NULL,
      tipo TEXT NOT NULL CHECK (tipo IN ('INGRESO', 'EGRESO')),
      ambito TEXT NOT NULL CHECK (ambito IN ('SILLA_INSUMOS', 'CUENTA_PERSONAL')),
      categoria TEXT NOT NULL,
      descripcion TEXT NOT NULL,
      banco TEXT NOT NULL DEFAULT '',
      referencia_bancaria TEXT NOT NULL DEFAULT '',
      monto_usd REAL NOT NULL,
      monto_bs REAL NOT NULL,
      tasa_cambio REAL NOT NULL,
      soporte_url TEXT NOT NULL DEFAULT '',
      conciliado INTEGER NOT NULL DEFAULT 0,
      fecha TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (barberia_id) REFERENCES barberias(id),
      FOREIGN KEY (barbero_id) REFERENCES usuarios(id)
    );

    CREATE TABLE IF NOT EXISTS pagos_silla_admin (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barberia_id INTEGER NOT NULL,
      barbero_id INTEGER NOT NULL,
      semana_correspondiente TEXT NOT NULL,
      cuenta_destino TEXT NOT NULL CHECK (cuenta_destino IN ('PERSONAL', 'EMPRESARIAL')),
      metodo_pago TEXT NOT NULL CHECK (metodo_pago IN ('EFECTIVO_USD', 'EFECTIVO_BS', 'PAGO_MOVIL', 'TRANSFERENCIA')),
      referencia_bancaria TEXT NOT NULL DEFAULT '',
      monto_usd REAL NOT NULL,
      monto_bs REAL NOT NULL,
      tasa_cambio REAL NOT NULL,
      estado TEXT NOT NULL CHECK (estado IN ('PAGADO', 'PARCIAL', 'PENDIENTE')),
      comprobante_ref TEXT NOT NULL DEFAULT '',
      fecha TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (barberia_id) REFERENCES barberias(id),
      FOREIGN KEY (barbero_id) REFERENCES usuarios(id)
    );

    CREATE TABLE IF NOT EXISTS gastos_admin_local (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barberia_id INTEGER NOT NULL,
      categoria TEXT NOT NULL CHECK (categoria IN ('MEJORAS', 'MANTENIMIENTO', 'LIMPIEZA', 'IMPUESTOS_MUNICIPALES', 'SERVICIOS', 'OTROS')),
      descripcion TEXT NOT NULL,
      proveedor TEXT NOT NULL,
      rif_proveedor TEXT NOT NULL DEFAULT '',
      numero_factura TEXT NOT NULL DEFAULT '',
      base_imponible_bs REAL NOT NULL,
      monto_iva_bs REAL NOT NULL DEFAULT 0,
      total_bs REAL NOT NULL,
      total_usd REAL NOT NULL,
      tasa_cambio REAL NOT NULL,
      cuenta_origen TEXT NOT NULL CHECK (cuenta_origen IN ('PERSONAL', 'EMPRESARIAL')),
      soporte_url TEXT NOT NULL DEFAULT '',
      fecha TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (barberia_id) REFERENCES barberias(id)
    );

    CREATE TABLE IF NOT EXISTS contabilidad_asientos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barberia_id INTEGER NOT NULL,
      origen_tipo TEXT NOT NULL CHECK (origen_tipo IN ('PAGO_SILLA', 'GASTO_LOCAL', 'INGRESO_LOCAL')),
      origen_id INTEGER NOT NULL,
      numero_asiento TEXT NOT NULL,
      fecha TEXT NOT NULL DEFAULT (datetime('now')),
      descripcion TEXT NOT NULL,
      cuenta_codigo TEXT NOT NULL,
      cuenta_nombre TEXT NOT NULL,
      debe_bs REAL NOT NULL DEFAULT 0,
      haber_bs REAL NOT NULL DEFAULT 0,
      debe_usd REAL NOT NULL DEFAULT 0,
      haber_usd REAL NOT NULL DEFAULT 0,
      automatico INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY (barberia_id) REFERENCES barberias(id)
    );

    CREATE TABLE IF NOT EXISTS fiscalizacion_seniat_admin (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      barberia_id INTEGER NOT NULL,
      periodo_mes INTEGER NOT NULL,
      periodo_anio INTEGER NOT NULL,
      total_ingresos_empresarial_bs REAL NOT NULL,
      total_ingresos_personal_bs REAL NOT NULL,
      debito_fiscal_iva_bs REAL NOT NULL,
      credito_fiscal_iva_bs REAL NOT NULL,
      cuota_iva_bs REAL NOT NULL,
      estado_declaracion TEXT NOT NULL DEFAULT 'BORRADOR' CHECK (estado_declaracion IN ('BORRADOR', 'DECLARADO', 'PAGADO')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (barberia_id) REFERENCES barberias(id)
    );
  `);

  seedInitialPublicCatalog();
}

function seedInitialPublicCatalog() {
  const existing = db.prepare('SELECT id, nombre FROM barberias LIMIT 1').get() as
    | { id: number; nombre: string }
    | undefined;
  if (existing) {
    if (existing.nombre === 'Barbería El Maestro') {
      db.prepare("UPDATE barberias SET nombre = ?, slug = ? WHERE id = ?").run(
        "Barbería Cesar's",
        'barberia-cesars',
        existing.id
      );
    }
    return;
  }

  const horarios = JSON.stringify({
    lunes_viernes: '9:00 AM – 7:30 PM',
    sabado: '8:30 AM – 8:00 PM',
    domingo: '10:00 AM – 3:00 PM',
  });

  const shopInfo = db
    .prepare(
      `INSERT INTO barberias (nombre, rif, slug, direccion, referencia, url_mapa, tasa_bcv, horarios_json, politicas, promo_general)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      "Barbería Cesar's",
      'J-41298540-2',
      'barberia-cesars',
      'Av. Principal de Las Mercedes, Edif. Galería Ávila, Local 4, Caracas',
      'Frente a la Plaza Alfredo Sadel, diagonal al Centro Tolón',
      'https://maps.google.com/?q=Las+Mercedes+Caracas',
      54.85,
      horarios,
      'Tolerancia máxima de 15 minutos en citas confirmadas. Pago móvil al cambio oficial BCV del día.',
      'Combo Corte + Barba + Toalla Caliente con 15% de descuento los martes.'
    );

  const shopId = Number(shopInfo.lastInsertRowid);

  // Create two active barbers (password_hash left empty until Admin sets or updates their access credentials)
  const insertBarberUser = db.prepare(
    `INSERT INTO usuarios (barberia_id, rol, nombre, telefono, email, password_hash, activo)
     VALUES (?, 'BARBERO', ?, ?, ?, '', 1)`
  );
  const b1 = insertBarberUser.run(shopId, 'Carlos Mendoza', '+58 412-5550101', 'carlos@barberiacesars.ve');
  const b2 = insertBarberUser.run(shopId, 'Mateo Rojas', '+58 414-5550202', 'mateo@barberiacesars.ve');

  const b1Id = Number(b1.lastInsertRowid);
  const b2Id = Number(b2.lastInsertRowid);

  const insertBarberCfg = db.prepare(
    `INSERT INTO barberos_config (usuario_id, barberia_id, silla_numero, canon_alquiler, periodo_alquiler, porcentaje_comision, bio, especialidades, foto_url, horarios_propios, estado_vivo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertBarberCfg.run(
    b1Id,
    shopId,
    1,
    40.0,
    'SEMANAL',
    0,
    'Maestro barbero con 11 años de oficio en tijera clásica, navaja tradicional y perfilado de barba con toalla caliente.',
    'Tijera Clásica, Barba Ritual, Pompadour, Ejecutivos',
    '/src/assets/images/barber_portrait_carlos_1796427945845.jpg',
    'Lun-Sáb 9:00 AM – 7:00 PM',
    'DISPONIBLE'
  );

  insertBarberCfg.run(
    b2Id,
    shopId,
    2,
    40.0,
    'SEMANAL',
    0,
    'Especialista en degradados de alta precisión, skin fades, taper y diseño de contornos con navaja.',
    'Skin Fade, Taper Fade, Texturizado, Diseño de Barba',
    '/src/assets/images/barber_portrait_mateo_1796427946605.jpg',
    'Mar-Dom 10:00 AM – 7:30 PM',
    'EN_CORTE'
  );

  // Services
  const insertSvc = db.prepare(
    `INSERT INTO servicios (barberia_id, barbero_id, nombre, precio_usd, duracion_min, activo)
     VALUES (?, ?, ?, ?, ?, 1)`
  );
  insertSvc.run(shopId, null, 'Corte Clásico a Tijera y Máquina', 12, 35);
  insertSvc.run(shopId, null, 'Skin Fade & Perfilado', 14, 40);
  insertSvc.run(shopId, null, 'Ritual de Barba con Toalla Caliente', 10, 30);
  insertSvc.run(shopId, null, 'Combo Maestro (Corte + Barba + Cejas)', 20, 60);
  insertSvc.run(shopId, null, 'Corte Infantil / Escolar', 10, 30);

  // Portfolio photos
  const insertPort = db.prepare(
    `INSERT INTO portafolio_trabajos (barberia_id, barbero_id, tipo, media_url, titulo, estilo)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  insertPort.run(
    shopId,
    b2Id,
    'FOTO',
    '/src/assets/images/portfolio_skin_fade_1796427945929.jpg',
    'Low Skin Fade con Barba Definida',
    'Skin Fade'
  );
  insertPort.run(
    shopId,
    b1Id,
    'FOTO',
    '/src/assets/images/portfolio_classic_pompadour_1796427946287.jpg',
    'Corte Texturizado a Tijera & Barba Natural',
    'Clásico'
  );
  insertPort.run(
    shopId,
    b1Id,
    'FOTO',
    '/src/assets/images/barber_tools_flatlay_1796427948114.jpg',
    'Acero Japonés y Precisión en Silla #1',
    'Herramientas'
  );

  // Active Promotions
  const insertPromo = db.prepare(
    `INSERT INTO promociones (barberia_id, barbero_id, tipo, titulo, descripcion, reglas_json, cupos_max, vence_en, activa)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
  );
  insertPromo.run(
    shopId,
    b2Id,
    'OFERTA_DIA',
    'Oferta Relámpago: Skin Fade + Cejas $12',
    'Válida hoy en Silla #2 con Mateo Rojas. Incluye perfilado a navaja y tónico refrescante.',
    JSON.stringify({ descuento_usd: 2, horario: 'Hasta las 5:00 PM' }),
    8,
    new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  );
  insertPromo.run(
    shopId,
    b1Id,
    'ASISTENCIA',
    'Club de Asistencia: 5to Corte al 50%',
    'Acumula 4 servicios completados con Carlos Mendoza y obtén 50% de descuento en tu 5ta visita.',
    JSON.stringify({ visitas_requeridas: 5, beneficio: '50% descuento' }),
    100,
    null
  );
  insertPromo.run(
    shopId,
    b1Id,
    'REFERIDO',
    'Programa Trae un Amigo ($4 c/u)',
    'Comparte tu código de referido; cuando tu amigo complete su primer corte, ambos reciben $4 de crédito.',
    JSON.stringify({ credito_usd: 4 }),
    100,
    null
  );
}

export function createAutoJournalEntries(params: {
  barberiaId: number;
  origenTipo: 'PAGO_SILLA' | 'GASTO_LOCAL' | 'INGRESO_LOCAL';
  origenId: number;
  fecha: string;
  descripcion: string;
  cuentaOrigenODestino: 'PERSONAL' | 'EMPRESARIAL';
  baseBs: number;
  ivaBs: number;
  totalBs: number;
  totalUsd: number;
}) {
  const countRow = db
    .prepare('SELECT COUNT(*) as total FROM contabilidad_asientos WHERE barberia_id = ?')
    .get(params.barberiaId) as { total: number };
  const seq = Math.floor(countRow.total / 2) + 1;
  const numAsiento = `AS-${String(seq).padStart(4, '0')}`;

  const insertEntry = db.prepare(`
    INSERT INTO contabilidad_asientos
    (barberia_id, origen_tipo, origen_id, numero_asiento, fecha, descripcion, cuenta_codigo, cuenta_nombre, debe_bs, haber_bs, debe_usd, haber_usd, automatico)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const bancoCodigo = params.cuentaOrigenODestino === 'EMPRESARIAL' ? '1102' : '1101';
  const bancoNombre =
    params.cuentaOrigenODestino === 'EMPRESARIAL'
      ? 'Banco Cuenta Empresarial Jurídica'
      : 'Cuenta Personal Titular (Respaldo)';

  const tasa = params.totalUsd > 0 ? params.totalBs / params.totalUsd : 1;

  if (params.origenTipo === 'PAGO_SILLA' || params.origenTipo === 'INGRESO_LOCAL') {
    // Debe: Banco/Caja
    insertEntry.run(
      params.barberiaId,
      params.origenTipo,
      params.origenId,
      numAsiento,
      params.fecha,
      params.descripcion,
      bancoCodigo,
      bancoNombre,
      params.totalBs,
      0,
      params.totalUsd,
      0
    );
    // Haber: Ingresos
    insertEntry.run(
      params.barberiaId,
      params.origenTipo,
      params.origenId,
      numAsiento,
      params.fecha,
      params.descripcion,
      '4101',
      params.origenTipo === 'PAGO_SILLA' ? 'Ingresos por Alquiler de Sillas' : 'Ingresos Operativos del Local',
      0,
      params.totalBs,
      0,
      params.totalUsd
    );
  } else if (params.origenTipo === 'GASTO_LOCAL') {
    const baseUsd = tasa > 0 ? Number((params.baseBs / tasa).toFixed(2)) : params.totalUsd;
    const ivaUsd = tasa > 0 ? Number((params.ivaBs / tasa).toFixed(2)) : 0;

    // Debe: Gasto operativo/fiscal (base imponible)
    insertEntry.run(
      params.barberiaId,
      params.origenTipo,
      params.origenId,
      numAsiento,
      params.fecha,
      params.descripcion,
      '5101',
      'Gastos Operativos y Fiscales del Local',
      params.baseBs,
      0,
      baseUsd,
      0
    );

    if (params.ivaBs > 0) {
      insertEntry.run(
        params.barberiaId,
        params.origenTipo,
        params.origenId,
        numAsiento,
        params.fecha,
        `IVA Crédito Fiscal - ${params.descripcion}`,
        '1105',
        'IVA Crédito Fiscal Deducible',
        params.ivaBs,
        0,
        ivaUsd,
        0
      );
    }

    // Haber: Banco / Cuenta origen
    insertEntry.run(
      params.barberiaId,
      params.origenTipo,
      params.origenId,
      numAsiento,
      params.fecha,
      params.descripcion,
      bancoCodigo,
      bancoNombre,
      0,
      params.totalBs,
      0,
      params.totalUsd
    );
  }

  return numAsiento;
}
