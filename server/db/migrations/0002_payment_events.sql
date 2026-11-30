-- =====================================================================
-- CampoBodega · Migración 0002: payment_events (auditoría de pagos)
-- =====================================================================

CREATE TABLE IF NOT EXISTS payment_events (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_externo    TEXT NOT NULL UNIQUE,
  proveedor     TEXT NOT NULL CHECK (proveedor IN ('mercadopago', 'manual')),
  tipo_evento   TEXT NOT NULL,
  estado        TEXT NOT NULL,
  monto         NUMERIC(12, 2),
  moneda        TEXT NOT NULL DEFAULT 'MXN',
  venta_id      UUID REFERENCES ventas (id) ON DELETE SET NULL,
  payload       JSONB NOT NULL DEFAULT '{}'::jsonb,
  recibido_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payment_events_id_externo ON payment_events (id_externo);
CREATE INDEX IF NOT EXISTS idx_payment_events_venta_id   ON payment_events (venta_id);