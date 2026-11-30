-- =====================================================================
-- CampoBodega · Migración 0006: login_intentos_fallidos (seguridad de cuentas)
-- =====================================================================

CREATE TABLE IF NOT EXISTS login_intentos_fallidos (
  correo           TEXT PRIMARY KEY,
  intentos         INTEGER NOT NULL DEFAULT 0,
  bloqueado_hasta  TIMESTAMPTZ,
  ultimo_intento   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_login_intentos_fallidos_bloqueado ON login_intentos_fallidos (bloqueado_hasta);