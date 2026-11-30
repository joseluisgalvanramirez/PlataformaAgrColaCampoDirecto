-- ======================================================================
-- CampoBodega · Migración 0007: password_reset_tokens (recuperación de cuenta)
-- ======================================================================

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  usuario_id  UUID NOT NULL REFERENCES usuarios (id) ON DELETE CASCADE,
  token       TEXT NOT NULL UNIQUE,
  expires_en  TIMESTAMPTZ NOT NULL,
  usado       BOOLEAN NOT NULL DEFAULT FALSE,
  creado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_usuario ON password_reset_tokens (usuario_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_token   ON password_reset_tokens (token);
