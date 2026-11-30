-- =====================================================================
-- CampoBodega · Migración 0005: schema_migrations (control de versiones)
-- =====================================================================

CREATE TABLE IF NOT EXISTS schema_migrations (
  version       TEXT PRIMARY KEY,
  aplicado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);