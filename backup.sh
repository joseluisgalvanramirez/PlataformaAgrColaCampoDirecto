#!/bin/bash
# ----------------------------------------------------------------------
# CampoBodega · Script de respaldo de base de datos
# Ejecuta pg_dump y comprime el resultado.
# ----------------------------------------------------------------------

set -euo pipefail

# Configuración
BACKUP_DIR="${BACKUP_DIR:-./backups}"
PG_HOST="${PG_HOST:-localhost}"
PG_PORT="${PG_PORT:-5432}"
PG_USER="${PG_USER:-postgres}"
PG_PASSWORD="${PG_PASSWORD:-postgres}"
PG_DB="${PG_DB:-campobodega}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="campobodega_${TIMESTAMP}.sql.gz"
BACKUP_PATH="${BACKUP_DIR}/${BACKUP_FILE}"

mkdir -p "${BACKUP_DIR}"

echo "[$(date)] Iniciando respaldo de base de datos '${PG_DB}'..."

export PGPASSWORD="${PG_PASSWORD}"

pg_dump \
  -h "${PG_HOST}" \
  -p "${PG_PORT}" \
  -U "${PG_USER}" \
  -d "${PG_DB}" \
  --no-owner \
  --no-privileges \
  --no-comments \
| gzip > "${BACKUP_PATH}"

echo "[$(date)] Respaldo creado: ${BACKUP_PATH}"

# Eliminar respaldos antiguos
find "${BACKUP_DIR}" -name "campobodega_*.sql.gz" -mtime +"${RETENTION_DAYS}" -delete 2>/dev/null || true

echo "[$(date)] Respaldo completado exitosamente."
