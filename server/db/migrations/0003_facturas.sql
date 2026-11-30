-- =====================================================================
-- CampoBodega · Migración 0003: facturas (CFDI)
-- =====================================================================

CREATE TABLE IF NOT EXISTS facturas (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venta_id       UUID NOT NULL REFERENCES ventas (id) ON DELETE CASCADE,
  uuid           TEXT NOT NULL UNIQUE,
  serie          TEXT,
  folio          TEXT,
  fecha          TIMESTAMPTZ NOT NULL DEFAULT now(),
  xml            TEXT,
  pdf_url        TEXT,
  estado         TEXT NOT NULL DEFAULT 'generado',
  creado_en      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_facturas_venta_id ON facturas (venta_id);
CREATE INDEX IF NOT EXISTS idx_facturas_uuid ON facturas (uuid);