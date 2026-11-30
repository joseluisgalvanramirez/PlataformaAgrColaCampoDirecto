-- =====================================================================
-- CampoBodega · Migración 0001: Esquema inicial completo
-- =====================================================================
-- Esta migración es la ÚNICA fuente de verdad del esquema.
-- schema.sql ha sido eliminado; todo vive aquí y en migraciones 0002+.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------
-- usuarios (sin FK a proveedores/clientes aún: dependencia circular)
-- ---------------------------------------------------------------------
CREATE TABLE usuarios (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre               TEXT NOT NULL,
  correo               TEXT NOT NULL UNIQUE,
  password_hash        TEXT NOT NULL,
  rol                  TEXT NOT NULL
                       CHECK (rol IN ('admin', 'almacenista', 'cajero', 'vendedor', 'agricultor', 'cliente')),
  activo               BOOLEAN NOT NULL DEFAULT TRUE,
  proveedor_id         UUID,
  cliente_id           UUID,
  creado_en            TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en       TIMESTAMPTZ,
  password_cambiado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
  intentos_fallidos    INTEGER NOT NULL DEFAULT 0 CHECK (intentos_fallidos >= 0),
  bloqueado_hasta      TIMESTAMPTZ,
  CONSTRAINT usuarios_vinculo_check CHECK (
    (rol = 'agricultor' AND proveedor_id IS NOT NULL AND cliente_id IS NULL) OR
    (rol = 'cliente'    AND cliente_id   IS NOT NULL AND proveedor_id IS NULL) OR
    (rol NOT IN ('agricultor', 'cliente') AND proveedor_id IS NULL AND cliente_id IS NULL)
  )
);

-- ---------------------------------------------------------------------
-- proveedores (FK a usuarios via creado_por)
-- ---------------------------------------------------------------------
CREATE TABLE proveedores (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo               TEXT NOT NULL UNIQUE,
  nombre               TEXT NOT NULL,
  contacto             TEXT,
  telefono             TEXT,
  ubicacion            TEXT,
  rfc                  TEXT,
  tipo_pago            TEXT NOT NULL DEFAULT 'consignacion'
                       CHECK (tipo_pago IN ('al_recibir', 'consignacion', 'plazo')),
  activo               BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en            TIMESTAMPTZ NOT NULL DEFAULT now(),
  creado_por           UUID REFERENCES usuarios (id) ON DELETE SET NULL,
  actualizado_en       TIMESTAMPTZ
);

-- ---------------------------------------------------------------------
-- clientes (FK a usuarios via creado_por)
-- ---------------------------------------------------------------------
CREATE TABLE clientes (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo               TEXT NOT NULL UNIQUE,
  nombre               TEXT NOT NULL,
  razon_social         TEXT,
  rfc                  TEXT NOT NULL UNIQUE,
  tipo                 TEXT NOT NULL DEFAULT 'publico'
                       CHECK (tipo IN ('mayorista', 'restaurante', 'publico')),
  regimen_fiscal       TEXT,
  codigo_postal        TEXT,
  uso_cfdi             TEXT,
  telefono             TEXT,
  correo               TEXT,
  limite_credito       NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (limite_credito >= 0),
  dias_credito         INTEGER NOT NULL DEFAULT 0 CHECK (dias_credito >= 0),
  credito_autorizado   BOOLEAN NOT NULL DEFAULT FALSE,
  activo               BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en            TIMESTAMPTZ NOT NULL DEFAULT now(),
  creado_por           UUID REFERENCES usuarios (id) ON DELETE SET NULL,
  actualizado_en       TIMESTAMPTZ
);

-- ---------------------------------------------------------------------
-- productos (FK a usuarios via creado_por)
-- ---------------------------------------------------------------------
CREATE TABLE productos (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo       TEXT NOT NULL UNIQUE,
  nombre       TEXT NOT NULL,
  categoria    TEXT NOT NULL,
  unidad       TEXT NOT NULL DEFAULT 'kg',
  organico     BOOLEAN NOT NULL DEFAULT FALSE,
  stock_minimo NUMERIC(14, 3) NOT NULL DEFAULT 0 CHECK (stock_minimo >= 0),
  activo       BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en    TIMESTAMPTZ NOT NULL DEFAULT now(),
  creado_por   UUID REFERENCES usuarios (id) ON DELETE SET NULL,
  actualizado_en TIMESTAMPTZ
);

-- ---------------------------------------------------------------------
-- FKs de usuarios a proveedores y clientes (dependencia circular resuelta)
-- ---------------------------------------------------------------------
ALTER TABLE usuarios
  ADD CONSTRAINT usuarios_proveedor_id_fkey
  FOREIGN KEY (proveedor_id) REFERENCES proveedores (id) ON DELETE SET NULL;

ALTER TABLE usuarios
  ADD CONSTRAINT usuarios_cliente_id_fkey
  FOREIGN KEY (cliente_id) REFERENCES clientes (id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------
-- precios
-- ---------------------------------------------------------------------
CREATE TABLE precios (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  producto_id         UUID NOT NULL REFERENCES productos (id) ON DELETE CASCADE,
  calidad             TEXT NOT NULL,
  precio_compra       NUMERIC(14, 2) NOT NULL CHECK (precio_compra >= 0),
  precio_venta        NUMERIC(14, 2) NOT NULL CHECK (precio_venta >= 0),
  precio_mayoreo      NUMERIC(14, 2) NOT NULL CHECK (precio_mayoreo >= 0),
  precio_restaurante  NUMERIC(14, 2) NOT NULL CHECK (precio_restaurante >= 0),
  UNIQUE (producto_id, calidad)
);

-- ---------------------------------------------------------------------
-- lotes
-- ---------------------------------------------------------------------
CREATE TABLE lotes (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo              TEXT NOT NULL UNIQUE,
  producto_id         UUID NOT NULL REFERENCES productos (id),
  proveedor_id        UUID NOT NULL REFERENCES proveedores (id),
  calidad             TEXT NOT NULL CHECK (calidad IN ('primera', 'segunda', 'tercera')),
  ubicacion           TEXT,
  fecha_recepcion     DATE NOT NULL,
  fecha_cosecha       DATE,
  fecha_caducidad     DATE,
  cantidad_recibida   NUMERIC(14, 3) NOT NULL CHECK (cantidad_recibida >= 0),
  cantidad_disponible NUMERIC(14, 3) NOT NULL CHECK (cantidad_disponible >= 0),
  merma               NUMERIC(14, 3) NOT NULL DEFAULT 0 CHECK (merma >= 0),
  precio_compra       NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (precio_compra >= 0),
  forma_pago_proveedor TEXT NOT NULL DEFAULT 'consignacion'
                        CHECK (forma_pago_proveedor IN ('al_recibir', 'consignacion', 'plazo')),
  creado_en           TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT lotes_no_sobreventa CHECK (cantidad_disponible <= cantidad_recibida)
);

-- ---------------------------------------------------------------------
-- ventas
-- ---------------------------------------------------------------------
CREATE TABLE ventas (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo       TEXT NOT NULL UNIQUE,
  cliente_id   UUID NOT NULL REFERENCES clientes (id),
  usuario_id   UUID REFERENCES usuarios (id) ON DELETE SET NULL,
  fecha        DATE NOT NULL,
  subtotal     NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  iva          NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (iva >= 0),
  total        NUMERIC(14, 2) NOT NULL CHECK (total >= 0),
  condicion    TEXT NOT NULL CHECK (condicion IN ('contado', 'credito')),
  fecha_limite DATE,
  estado       TEXT NOT NULL DEFAULT 'pendiente'
               CHECK (estado IN ('pendiente', 'parcial', 'pagado', 'cancelado', 'vencido')),
  creado_en    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ventas_total_cuadtra CHECK (total >= subtotal)
);

-- ---------------------------------------------------------------------
-- detalle_venta
-- ---------------------------------------------------------------------
CREATE TABLE detalle_venta (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venta_id        UUID NOT NULL REFERENCES ventas (id) ON DELETE CASCADE,
  lote_id         UUID NOT NULL REFERENCES lotes (id),
  producto_id     UUID NOT NULL REFERENCES productos (id),
  cantidad        NUMERIC(14, 3) NOT NULL CHECK (cantidad > 0),
  precio_unitario NUMERIC(14, 2) NOT NULL CHECK (precio_unitario >= 0),
  precio_compra   NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (precio_compra >= 0),
  iva             NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (iva >= 0),
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- pagos_clientes
-- ---------------------------------------------------------------------
CREATE TABLE pagos_clientes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo     TEXT NOT NULL UNIQUE,
  venta_id   UUID NOT NULL REFERENCES ventas (id) ON DELETE CASCADE,
  cliente_id UUID NOT NULL REFERENCES clientes (id),
  usuario_id UUID REFERENCES usuarios (id) ON DELETE SET NULL,
  metodo     TEXT NOT NULL
             CHECK (metodo IN ('efectivo', 'spei', 'tarjeta', 'oxxo', 'mercadopago')),
  tipo       TEXT NOT NULL DEFAULT 'parcial'
             CHECK (tipo IN ('completo', 'anticipo', 'parcial')),
  monto      NUMERIC(14, 2) NOT NULL CHECK (monto > 0),
  fecha      DATE NOT NULL,
  creado_en  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- pagos_proveedores
-- ---------------------------------------------------------------------
CREATE TABLE pagos_proveedores (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo       TEXT NOT NULL UNIQUE,
  proveedor_id UUID NOT NULL REFERENCES proveedores (id),
  lote_id      UUID REFERENCES lotes (id) ON DELETE SET NULL,
  concepto     TEXT,
  referencia   TEXT,
  metodo       TEXT NOT NULL DEFAULT 'spei'
               CHECK (metodo IN ('efectivo', 'spei', 'tarjeta', 'oxxo', 'mercadopago')),
  monto        NUMERIC(14, 2) NOT NULL CHECK (monto >= 0),
  pagado       NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (pagado >= 0),
  fecha_pago   DATE NOT NULL,
  estado       TEXT NOT NULL DEFAULT 'pendiente'
               CHECK (estado IN ('pendiente', 'parcial', 'pagado')),
  creado_en    TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en TIMESTAMPTZ,
  CONSTRAINT pagos_proveedores_pagado_no_excede_monto CHECK (pagado <= monto)
);

-- ---------------------------------------------------------------------
-- movimientos (entrada / salida / merma / ajuste)
-- ---------------------------------------------------------------------
CREATE TABLE movimientos (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo       TEXT NOT NULL CHECK (tipo IN ('entrada', 'salida', 'merma', 'ajuste')),
  lote_id    UUID NOT NULL REFERENCES lotes (id) ON DELETE CASCADE,
  cantidad   NUMERIC(14, 3) NOT NULL CHECK (cantidad > 0),
  fecha      DATE NOT NULL,
  nota       TEXT,
  usuario_id UUID REFERENCES usuarios (id) ON DELETE SET NULL,
  creado_en  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- cortes_caja
-- ---------------------------------------------------------------------
CREATE TABLE cortes_caja (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fecha             DATE NOT NULL UNIQUE,
  total_efectivo    NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_spei        NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_tarjeta     NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_oxxo        NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_mercadopago NUMERIC(14, 2) NOT NULL DEFAULT 0,
  entradas          INTEGER NOT NULL DEFAULT 0,
  salidas           INTEGER NOT NULL DEFAULT 0,
  total_caja        NUMERIC(14, 2) NOT NULL DEFAULT 0,
  diferencia        NUMERIC(14, 2) NOT NULL DEFAULT 0,
  usuario_id        UUID REFERENCES usuarios (id) ON DELETE SET NULL,
  creado_en         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- pedidos  (los productos se guardan como JSONB)
-- ---------------------------------------------------------------------
CREATE TABLE pedidos (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo        TEXT NOT NULL UNIQUE,
  cliente_id    UUID NOT NULL REFERENCES clientes (id),
  venta_id      UUID REFERENCES ventas (id) ON DELETE SET NULL,
  fecha         DATE NOT NULL,
  items         JSONB NOT NULL DEFAULT '[]'::jsonb,
  total         NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (total >= 0),
  estado_pedido TEXT NOT NULL DEFAULT 'preparando'
                CHECK (estado_pedido IN ('preparando', 'listo', 'entregado')),
  creado_en     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- payment_events (auditoría e idempotencia de webhooks de pagos)
-- ---------------------------------------------------------------------
CREATE TABLE payment_events (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_externo    TEXT NOT NULL UNIQUE,
  proveedor     TEXT NOT NULL CHECK (proveedor IN ('mercadopago', 'manual')),
  tipo_evento   TEXT NOT NULL,
  estado        TEXT NOT NULL,
  monto         NUMERIC(14, 2),
  moneda        TEXT NOT NULL DEFAULT 'MXN',
  venta_id      UUID REFERENCES ventas (id) ON DELETE SET NULL,
  payload       JSONB NOT NULL DEFAULT '{}'::jsonb,
  recibido_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- facturas (CFDI generados por Facturama)
-- ---------------------------------------------------------------------
CREATE TABLE facturas (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venta_id       UUID NOT NULL REFERENCES ventas (id) ON DELETE CASCADE,
  uuid           TEXT NOT NULL UNIQUE,
  serie          TEXT,
  folio          TEXT,
  fecha          TIMESTAMPTZ NOT NULL DEFAULT now(),
  xml            TEXT,
  pdf_url        TEXT,
  estado         TEXT NOT NULL DEFAULT 'generado',
  creado_en      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT facturas_venta_unique UNIQUE (venta_id)
);

-- ---------------------------------------------------------------------
-- login_intentos_fallidos (bloqueo de cuentas por intentos fallidos)
-- ---------------------------------------------------------------------
CREATE TABLE login_intentos_fallidos (
  correo           TEXT PRIMARY KEY,
  intentos         INTEGER NOT NULL DEFAULT 0 CHECK (intentos >= 0),
  bloqueado_hasta  TIMESTAMPTZ,
  ultimo_intento   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- audit_log (trazabilidad de acciones sensibles)
-- ---------------------------------------------------------------------
CREATE TABLE audit_log (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id  UUID REFERENCES usuarios (id) ON DELETE SET NULL,
  accion      TEXT NOT NULL,
  entidad     TEXT NOT NULL,
  entidad_id  UUID,
  antes       JSONB,
  despues     JSONB,
  ip          TEXT,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- password_reset_tokens (recuperación de contraseña)
-- ---------------------------------------------------------------------
CREATE TABLE password_reset_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id  UUID NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  token       TEXT NOT NULL UNIQUE,
  expires_en  TIMESTAMPTZ NOT NULL,
  usado       BOOLEAN NOT NULL DEFAULT FALSE,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- Índices para consultas de listados, reportes y dashboard
-- ---------------------------------------------------------------------
CREATE INDEX idx_lotes_producto_id        ON lotes (producto_id);
CREATE INDEX idx_lotes_fecha_recepcion    ON lotes (fecha_recepcion);
CREATE INDEX idx_lotes_proveedor_id       ON lotes (proveedor_id);
CREATE INDEX idx_lotes_fecha_caducidad    ON lotes (fecha_caducidad);
CREATE INDEX idx_lotes_codigo             ON lotes (codigo);
CREATE INDEX idx_ventas_cliente_id        ON ventas (cliente_id);
CREATE INDEX idx_ventas_fecha             ON ventas (fecha);
CREATE INDEX idx_ventas_estado            ON ventas (estado);
CREATE INDEX idx_ventas_codigo            ON ventas (codigo);
CREATE INDEX idx_detalle_venta_venta_id   ON detalle_venta (venta_id);
CREATE INDEX idx_detalle_venta_lote_id    ON detalle_venta (lote_id);
CREATE INDEX idx_pagos_clientes_venta_id  ON pagos_clientes (venta_id);
CREATE INDEX idx_pagos_clientes_cliente_id ON pagos_clientes (cliente_id);
CREATE INDEX idx_pagos_clientes_fecha     ON pagos_clientes (fecha);
CREATE INDEX idx_pagos_clientes_codigo    ON pagos_clientes (codigo);
CREATE INDEX idx_pagos_proveedores_proveedor ON pagos_proveedores (proveedor_id);
CREATE INDEX idx_pagos_proveedores_fecha_pago ON pagos_proveedores (fecha_pago);
CREATE INDEX idx_pagos_proveedores_codigo ON pagos_proveedores (codigo);
CREATE INDEX idx_movimientos_lote_id      ON movimientos (lote_id);
CREATE INDEX idx_movimientos_fecha        ON movimientos (fecha);
CREATE INDEX idx_movimientos_tipo         ON movimientos (tipo);
CREATE INDEX idx_pedidos_cliente_id       ON pedidos (cliente_id);
CREATE INDEX idx_pedidos_estado           ON pedidos (estado_pedido);
CREATE INDEX idx_pedidos_fecha            ON pedidos (fecha);
CREATE INDEX idx_pedidos_codigo           ON pedidos (codigo);
CREATE INDEX idx_usuarios_correo          ON usuarios (correo);
CREATE INDEX idx_usuarios_rol             ON usuarios (rol);
CREATE INDEX idx_usuarios_activo          ON usuarios (activo);
CREATE INDEX idx_payment_events_id_externo ON payment_events (id_externo);
CREATE INDEX idx_payment_events_venta_id   ON payment_events (venta_id);
CREATE INDEX idx_facturas_venta_id ON facturas (venta_id);
CREATE INDEX idx_facturas_uuid ON facturas (uuid);
CREATE INDEX idx_login_intentos_fallidos_bloqueado ON login_intentos_fallidos (bloqueado_hasta);
CREATE INDEX idx_audit_log_usuario_id   ON audit_log (usuario_id);
CREATE INDEX idx_audit_log_entidad      ON audit_log (entidad);
CREATE INDEX idx_audit_log_entidad_id   ON audit_log (entidad_id);
CREATE INDEX idx_audit_log_creado_en    ON audit_log (creado_en);
CREATE INDEX idx_password_reset_tokens_usuario ON password_reset_tokens (usuario_id);
CREATE INDEX idx_password_reset_tokens_token   ON password_reset_tokens (token);

-- Índices compuestos para dashboard y reportes
CREATE INDEX idx_ventas_fecha_estado ON ventas (fecha, estado);
CREATE INDEX idx_ventas_cliente_fecha ON ventas (cliente_id, fecha);
CREATE INDEX idx_pagos_clientes_fecha_metodo ON pagos_clientes (fecha, metodo);
CREATE INDEX idx_pagos_proveedores_fecha_estado ON pagos_proveedores (fecha_pago, estado);
CREATE INDEX idx_lotes_caducidad_estado ON lotes (fecha_caducidad, cantidad_disponible);

-- ---------------------------------------------------------------------
-- Tabla de control de migraciones (gestionada por asegurarTablaMigraciones)
-- La crea el sistema de migraciones con la columna checksum.
-- ---------------------------------------------------------------------
