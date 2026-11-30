#!/bin/bash
# =====================================================================
# CampoBodega · Script de respaldo y restauración de base de datos
# =====================================================================
# Uso:
#   ./backup.sh backup    # Crea un respaldo de campobodega
#   ./backup.sh restore <archivo>  # Restaura desde un archivo de respaldo
# =====================================================================

set -euo pipefail

DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-55432}"
DB_USER="${DB_USER:-postgres}"
DB_NAME="${DB_NAME:-campobodega}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

mkdir -p "$BACKUP_DIR"

case "${1:-}" in
  backup)
    ARCHIVO="$BACKUP_DIR/campobodega_$TIMESTAMP.sql"
    echo "📦 Creando respaldo de $DB_NAME en $ARCHIVO..."
    PGPASSWORD="${DB_PASSWORD:-}" pg_dump \
      -h "$DB_HOST" \
      -p "$DB_PORT" \
      -U "$DB_USER" \
      -d "$DB_NAME" \
      --verbose \
      --no-owner \
      --no-privileges \
      > "$ARCHIVO"
    echo "✓ Respaldo creado: $ARCHIVO"
    ;;

  restore)
    ARCHIVO="${2:-}"
    if [[ -z "$ARCHIVO" ]]; then
      echo "❌ Uso: $0 restore <archivo.sql>"
      exit 1
    fi
    if [[ ! -f "$ARCHIVO" ]]; then
      echo "❌ Archivo no encontrado: $ARCHIVO"
      exit 1
    fi
    echo "🔄 Restaurando $DB_NAME desde $ARCHIVO..."
    # Reconectar y recrear la base de datos
    PGPASSWORD="${DB_PASSWORD:-}" psql \
      -h "$DB_HOST" \
      -p "$DB_PORT" \
      -U "$DB_USER" \
      -d postgres \
      -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DB_NAME' AND pid <> pg_backend_pid();" \
      > /dev/null 2>&1 || true
    PGPASSWORD="${DB_PASSWORD:-}" psql \
      -h "$DB_HOST" \
      -p "$DB_PORT" \
      -U "$DB_USER" \
      -d postgres \
      -c "DROP DATABASE IF EXISTS $DB_NAME;" \
      > /dev/null
    PGPASSWORD="${DB_PASSWORD:-}" psql \
      -h "$DB_HOST" \
      -p "$DB_PORT" \
      -U "$DB_USER" \
      -d postgres \
      -c "CREATE DATABASE $DB_NAME;" \
      > /dev/null
    PGPASSWORD="${DB_PASSWORD:-}" psql \
      -h "$DB_HOST" \
      -p "$DB_PORT" \
      -U "$DB_USER" \
      -d "$DB_NAME" \
      < "$ARCHIVO"
    echo "✓ Restauración completada desde: $ARCHIVO"
    ;;

  *)
    echo "Uso: $0 {backup|restore <archivo>}"
    echo ""
    echo "Variables de entorno opcionales:"
    echo "  DB_HOST     Host de PostgreSQL (default: 127.0.0.1)"
    echo "  DB_PORT     Puerto de PostgreSQL (default: 55432)"
    echo "  DB_USER     Usuario de PostgreSQL (default: postgres)"
    echo "  DB_NAME     Nombre de la base (default: campobodega)"
    echo "  DB_PASSWORD   Contraseña de PostgreSQL"
    echo "  BACKUP_DIR  Directorio de respaldos (default: ./backups)"
    exit 1
    ;;
esac
