-- =====================================================================
-- CampoBodega · Migración 0004: audit_log (auditoría de acciones)
-- =====================================================================

CREATE TABLE IF NOT EXISTS audit_log (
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
CREATE INDEX IF NOT EXISTS idx_audit_log_usuario_id   ON audit_log (usuario_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_entidad      ON audit_log (entidad);
CREATE INDEX IF NOT EXISTS idx_audit_log_entidad_id   ON audit_log (entidad_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_creado_en    ON audit_log (creado_en);