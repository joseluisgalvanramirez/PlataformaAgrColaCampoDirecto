# CampoBodega · Guía de Despliegue en Producción

Esta guía describe cómo desplegar CampoBodega en un entorno de producción usando Docker Compose.

## 1. Arquitectura

La aplicación consta de tres servicios:

| Servicio           | Puerto | Descripción                    |
| ------------------ | ------ | ------------------------------ |
| **PostgreSQL**     | 5432   | Base de datos principal        |
| **API (Backend)**  | 3001   | API REST Express + TypeScript  |
| **Web (Frontend)** | 80     | React + Vite servido con Nginx |

## 2. Requisitos

- Docker y Docker Compose instalados
- Al menos 2 GB de RAM disponible
- Al menos 10 GB de espacio en disco
- Un dominio configurado con DNS apuntando al servidor (opcional pero recomendado)

## 3. Variables de Entorno

Copia `.env.example` a `.env` y edita los valores:

```bash
cp .env.example .env
```

### Variables obligatorias en producción

| Variable            | Descripción                                                  | Ejemplo                      |
| ------------------- | ------------------------------------------------------------ | ---------------------------- |
| `POSTGRES_PASSWORD` | Contraseña de PostgreSQL                                     | `cambia_esta_contraseña`     |
| `JWT_SECRET`        | Secreto para JWT (mínimo 32 caracteres, generar con openssl) | `openssl rand -base64 48`    |
| `CORS_ORIGIN`       | Dominio del frontend (NO usar `*`)                           | `https://tu-dominio.com`     |
| `ADMIN_EMAIL`       | Correo del administrador inicial                             | `admin@tu-dominio.com`       |
| `ADMIN_PASSWORD`    | Contraseña del administrador inicial                         | `Cambiar123#Seguro`          |
| `PUBLIC_BASE_URL`   | URL pública de la API                                        | `https://tu-dominio.com`     |
| `VITE_API_URL`      | URL de la API para el frontend                               | `https://tu-dominio.com/api` |

### Variables opcionales

| Variable               | Descripción                                              | Ejemplo                   |
| ---------------------- | -------------------------------------------------------- | ------------------------- |
| `PAYMENT_PROVIDER`     | Proveedor de pagos: `mercadopago` o `manual`             | `manual`                  |
| `MP_ACCESS_TOKEN`      | Token de acceso de Mercado Pago (sandbox)                | `TEST-...`                |
| `INVOICE_PROVIDER`     | Proveedor de facturación: `facturama` o `null`           | `null`                    |
| `FACTURAMA_API_KEY`    | Clave de API de Facturama                                |                           |
| `FACTURAMA_API_SECRET` | Secreto de API de Facturama                              |                           |
| `SMTP_HOST`            | Servidor SMTP para restablecimiento de contraseña        | `smtp.tu-dominio.com`     |
| `SMTP_PORT`            | Puerto SMTP                                              | `587`                     |
| `SMTP_USER`            | Usuario SMTP                                             | `no-reply@tu-dominio.com` |
| `SMTP_PASSWORD`        | Contraseña SMTP                                          |                           |
| `SMTP_FROM`            | Correo remitente                                         | `no-reply@tu-dominio.com` |
| `LOG_LEVEL`            | Nivel de logs: `fatal`, `error`, `warn`, `info`, `debug` | `info`                    |
| `TIMEZONE`             | Zona horaria del servidor                                | `America/Mexico_City`     |
| `BACKUP_DIR`           | Directorio de respaldos                                  | `./backups`               |
| `RETENTION_DAYS`       | Días de retención de respaldos                           | `7`                       |

> **Importante:** Cambia todas las contraseñas y secretos antes de desplegar en producción. Nunca uses los valores por defecto en un entorno real.

## 3. Despliegue con Docker Compose

```bash
# 1. Clonar el repositorio
git clone <url-del-repositorio>
cd PlataformaAgrColaCampoDirecto-main

# 2. Crear archivo de variables de entorno
cp .env.example .env
# Editar .env con tus valores reales (especialmente JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD)

# 3. Desplegar
docker-compose -f docker-compose.prod.yml up -d

# 4. Verificar que los servicios están corriendo
docker-compose -f docker-compose.prod.yml ps

# 5. Verificar la API
curl http://localhost:3001/health

# 6. Verificar el frontend
curl http://localhost/

# 7. Verificar que el administrador se creó
curl http://localhost:3001/auth/login -X POST -H "Content-Type: application/json" -d '{"correo":"admin@tu-dominio.com","password":"Cambiar123#Seguro"}'
```

## 4. Primera vez: Crear administrador

El administrador inicial se crea automáticamente usando `ADMIN_EMAIL` y `ADMIN_PASSWORD` definidas en el archivo `.env`. Estas variables son obligatorias en el primer arranque de producción.

El administrador debe cambiar su contraseña en el primer inicio de sesión.

## 5. Respaldos y Restauración

CampoBodega incluye un script de respaldo y restauración en `server/backup.sh`.

### Variables de entorno para respaldos

```bash
PG_HOST=postgres          # Host de PostgreSQL
PG_PORT=5432              # Puerto de PostgreSQL
PG_USER=postgres          # Usuario de PostgreSQL
PG_DB=campobodega         # Nombre de la base de datos
PG_PASSWORD=tu_contraseña # Contraseña
BACKUP_DIR=./backups      # Directorio donde guardar respaldos
RETENTION_DAYS=7          # Días de retención
```

### Crear un respaldo

```bash
# Desde el directorio del proyecto
cd server
./backup.sh backup
# ➜ Crea ./backups/campobodega_YYYYMMDD_HHMMSS.sql.gz
```

### Automatizar respaldos diarios (cron)

```bash
# Ejecutar diario a las 2:00 AM
0 2 * * * /ruta/al/proyecto/server/backup.sh backup
```

### Restaurar desde un respaldo

```bash
# 1. Detener la API (para evitar escrituras durante la restauración)
docker-compose -f ../docker-compose.prod.yml stop api

# 2. Restaurar la base de datos
./backup.sh restore backups/campobodega_YYYYMMDD_HHMMSS.sql.gz

# 3. Reiniciar la API
docker-compose -f ../docker-compose.prod.yml start api
```

El script de restauración:

1. Detiene conexiones activas a la base de datos
2. Elimina y recrea la base de datos `campobodega`
3. Importa el archivo de respaldo SQL

### Retención de respaldos

Configura un script de limpieza para eliminar respaldos antiguos:

```bash
# Mantener solo los últimos 7 días
find ./backups -name "campobodega_*.sql.gz" -mtime +7 -delete
```

## 6. Seguridad

- **HTTPS:** Se recomienda usar un proxy inverso (Nginx, Traefik, Caddy) con certificado SSL (Let's Encrypt) frente a la aplicación. El `nginx.conf` incluido configura HSTS y cabeceras de seguridad.
- **JWT_SECRET:** Cambia este valor en producción. Es crítico para la seguridad de las sesiones. Mínimo 32 caracteres.
- **Contraseñas:** Todas las contraseñas se almacenan como hash bcrypt con costo 10.
- **CORS:** Configura `CORS_ORIGIN` con el dominio exacto de tu frontend (no usar `*`).
- **Bloqueo de cuentas:** Después de 5 intentos fallidos, la cuenta se bloquea por 30 minutos.
- **Rate limiting:** Endpoints de login y API tienen límites de velocidad por IP.
- **Headers de seguridad:** Helmet y Nginx aplican X-Content-Type-Options, X-Frame-Options, X-XSS-Protection, Referrer-Policy y HSTS.

## 7. Checklist de Salida a Producción

- [ ] Docker y Docker Compose instalados
- [ ] `.env` configurado con valores de producción (copiar de `.env.example`)
- [ ] `JWT_SECRET` cambiado (mínimo 32 caracteres, generar con `openssl rand -base64 48`)
- [ ] `ADMIN_EMAIL` y `ADMIN_PASSWORD` configurados
- [ ] `CORS_ORIGIN` configurado con el dominio del frontend (no `*`)
- [ ] `VITE_API_URL` configurado con la URL de la API
- [ ] `PUBLIC_BASE_URL` configurado con la URL pública
- [ ] Pruebas de conectividad entre frontend y API
- [ ] Pruebas de login con el administrador
- [ ] Cambio de contraseña en el primer inicio
- [ ] Respaldos configurados y probados
- [ ] `pnpm check:all` pasa completamente
- [ ] Pruebas E2E pasan

## 8. Solución de Problemas

| Problema                                | Solución                                                                       |
| --------------------------------------- | ------------------------------------------------------------------------------ |
| No se puede conectar a la base de datos | Verifica `DATABASE_URL` y que PostgreSQL esté corriendo                        |
| No se puede iniciar sesión              | Verifica que `ADMIN_EMAIL` y `ADMIN_PASSWORD` estén configurados correctamente |
| El frontend no puede conectar a la API  | Verifica `VITE_API_URL` y `CORS_ORIGIN`                                        |
| Los respaldos fallan                    | Verifica `PG_PASSWORD` y que PostgreSQL acepte conexiones                      |
| El servidor no arranca en producción    | Verifica que `JWT_SECRET` tenga al menos 32 caracteres y no sea el por defecto |

## 9. Actualización

```bash
# 1. Detener servicios
docker-compose -f docker-compose.prod.yml down

# 2. Descargar nueva versión
git pull

# 3. Reconstruir e iniciar
docker-compose -f docker-compose.prod.yml up -d --build

# 4. Verificar
curl http://localhost:3001/health
curl http://localhost/
```

## 10. Migraciones y reversión

Las migraciones se aplican automáticamente al arrancar la API mediante `pnpm db:migrate`.

- **Migración:** Se ejecuta automáticamente en el arranque del contenedor API.
- **Reversión:** Las migraciones usan `ON CONFLICT DO NOTHING` para ser idempotentes. Para revertir una migración específica, se debe editar el esquema manualmente y registrar el cambio en `schema_migrations`.
