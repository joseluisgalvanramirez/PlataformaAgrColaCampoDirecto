# CampoBodega

Plataforma web para la gestión de productos agrícolas frescos: recepción de lotes, control de inventario, precios, ventas, cuentas por cobrar, corte de caja, reportes, entregas y pagos a productores.

La aplicación incluye tres experiencias principales:

- **Bodega:** operación, administración y reportes.
- **Agricultor:** seguimiento de entregas y pagos.
- **Cliente:** catálogo, carrito y pedidos.

El frontend React se conecta a la API REST de `server/` (Express + PostgreSQL + JWT), que es la autoridad del inventario, las ventas, los créditos y los permisos.

## Stack

| Capa             | Tecnología                                                        |
| ---------------- | ----------------------------------------------------------------- |
| Frontend         | React 19 + TypeScript, Vite, Tailwind CSS 4, Oxfmt                |
| Backend          | Node.js 22, Express 4 + TypeScript, PostgreSQL 16 (`pg`, sin ORM) |
| Autenticación    | JWT (`jsonwebtoken`) + bcrypt (costo 10)                          |
| Validación       | zod                                                               |
| Seguridad        | Helmet + `express-rate-limit`                                     |
| Pruebas backend  | Vitest + supertest                                                |
| Pruebas frontend | Vitest + Testing Library + jsdom                                  |
| Despliegue       | Docker Compose (PostgreSQL + API + Nginx)                         |

## Requisitos

- Node.js 22.12 o posterior (definido en `.mise.toml`).
- Corepack, incluido con las instalaciones recientes de Node.js. El proyecto fija pnpm `10.34.3`.
- PostgreSQL 16 (local o mediante Docker) para la API.
- Docker Desktop (opcional): solo necesario si no tienes PostgreSQL instalado.

## Instalación

Abre la carpeta en VS Code y ejecuta en la terminal integrada:

```bash
corepack pnpm install
```

Si quieres que el comando `pnpm` quede disponible globalmente y tienes permisos para modificar la instalación de Node:

```bash
corepack enable
```

En Windows también puedes usar `corepack pnpm ...` directamente si la directiva de ejecución de PowerShell bloquea los shims de npm/pnpm.

## Variables de entorno

Copia el archivo de ejemplo y ajusta los valores:

```bash
cp .env.example .env
```

| Variable            | Obligatoria     | Default                                                   | Descripción                                         |
| ------------------- | --------------- | --------------------------------------------------------- | --------------------------------------------------- |
| `DATABASE_URL`      | sí              | `postgres://postgres:postgres@localhost:5432/campobodega` | Conexión a PostgreSQL                               |
| `DATABASE_URL_TEST` | para pruebas    | `<DATABASE_URL>` con sufijo `_test`                       | Base usada por Vitest                               |
| `JWT_SECRET`        | sí (producción) | secreto de desarrollo                                     | En producción debe ser único y tener ≥32 caracteres |
| `PORT`              | no              | `3001`                                                    | Puerto de la API                                    |
| `CORS_ORIGIN`       | no              | `http://localhost:5173`                                   | Orígenes permitidos (separados por coma)            |
| `VITE_API_URL`      | no              | `/api`                                                    | URL base del frontend (proxy de Vite a la API)      |

## Levantar todo (con Docker)

```bash
# 1) Variables de entorno
cp .env.example .env

# 2) Levantar PostgreSQL 16 + API
docker compose up -d --build

# 3) Verificar la API
curl http://localhost:3001/health
```

## Desarrollo (sin Docker)

### 1) Backend (API)

```bash
cd server
corepack pnpm install
cp .env.example .env          # ajusta DATABASE_URL y DATABASE_URL_TEST

corepack pnpm db:migrate      # aplica el esquema (idempotente)
corepack pnpm db:seed         # carga datos de ejemplo para desarrollo
corepack pnpm dev             # http://localhost:3001
```

### 2) Frontend

```bash
corepack pnpm install         # desde la raíz
corepack pnpm dev             # http://localhost:5173 (proxy /api → http://localhost:3001)
```

O levanta ambos servicios con un solo comando:

```bash
corepack pnpm dev:all
```

El servidor de desarrollo queda disponible en:

```text
http://localhost:5173
```

Para cambiar el puerto del frontend:

```bash
$env:PORT=5174                       # Windows PowerShell
PORT=5174 corepack pnpm dev          # Linux/macOS
```

## Comandos principales

### Raíz del repositorio

| Comando                      | Descripción                                                  |
| ---------------------------- | ------------------------------------------------------------ |
| `corepack pnpm dev`          | Inicia el servidor de desarrollo del frontend (Vite).        |
| `corepack pnpm dev:all`      | Inicia backend + frontend conjuntamente.                     |
| `corepack pnpm typecheck`    | Valida tipos TypeScript del frontend sin emitir archivos.    |
| `corepack pnpm test`         | Ejecuta las pruebas del frontend (Vitest + Testing Library). |
| `corepack pnpm format`       | Formatea el proyecto con Oxfmt.                              |
| `corepack pnpm format:check` | Comprueba el formato sin modificar archivos.                 |
| `corepack pnpm lint`         | Ejecuta el linter (ESLint con jsx-a11y).                     |
| `corepack pnpm check`        | Valida tipos y formato del frontend.                         |
| `corepack pnpm build`        | Valida TypeScript y genera `dist/`.                          |
| `corepack pnpm preview`      | Sirve localmente la compilación de `dist/`.                  |

### Backend (`server/`)

| Comando                          | Descripción                                           |
| -------------------------------- | ----------------------------------------------------- |
| `corepack pnpm server:dev`       | Inicia la API en `http://localhost:3001` (tsx watch). |
| `corepack pnpm server:typecheck` | Type-check de `src/` y `tests/`.                      |
| `corepack pnpm server:test`      | Suite completa de pruebas (Vitest + supertest).       |
| `corepack pnpm server:build`     | Compila TypeScript a `dist/`.                         |
| `corepack pnpm server:start`     | Ejecuta la API compilada.                             |
| `corepack pnpm db:migrate`       | Aplica las migraciones de base de datos.              |
| `corepack pnpm db:seed`          | Carga datos de ejemplo para desarrollo.               |
| `corepack pnpm db:reset`         | Borra el esquema y recarga esquema + seed.            |
| `corepack pnpm db:bootstrap`     | Crea el administrador inicial (producción).           |

### Validación completa

```bash
corepack pnpm check:all
```

Ejecuta en orden: typecheck frontend → typecheck servidor → pruebas del servidor → pruebas del frontend → format:check → lint.

## Cuentas de usuario

Para acceder al sistema necesitas credenciales válidas. En desarrollo, el seed crea usuarios de prueba con contraseña `TestPass123!`. En producción, el administrador inicial se crea con `ADMIN_EMAIL` y `ADMIN_PASSWORD` definidas en `.env`.

| Rol           | Correo                | Vínculo                     |
| ------------- | --------------------- | --------------------------- |
| Administrador | `admin@campo.mx`      | —                           |
| Almacenista   | `almacen@campo.mx`    | —                           |
| Cajero        | `caja@campo.mx`       | —                           |
| Vendedor      | `ventas@campo.mx`     | —                           |
| Agricultor    | `agricultor@campo.mx` | `PROV-001` Finca El Encino  |
| Cliente       | `cliente@campo.mx`    | `CLI-001` Restaurante Ocaso |

## Módulos por rol

| Rol           | Pantallas disponibles                                                  |
| ------------- | ---------------------------------------------------------------------- |
| Administrador | Todas, incluida **Usuarios y permisos**                                |
| Almacenista   | Recepción, inventario, precios, conteo, reportes, etiquetas            |
| Cajero        | Venta, cuentas, corte de caja, pedidos                                 |
| Vendedor      | Venta, cuentas, reportes, pedidos                                      |
| Agricultor    | Mi panel, mis entregas, mi cuenta y pagos (solo datos de su proveedor) |
| Cliente       | Catálogo, detalle con QR, carrito y mis pedidos                        |

El acceso se controla en `src/lib/permissions.ts` (frontend) y `server/src/lib/permissions.ts` (backend); cualquier ruta no autorizada responde **403**.

## Pruebas

### Backend

```bash
corepack pnpm server:test
```

Resultado: **74 pruebas pasan** en 14 archivos, cubriendo flujos críticos, seguridad, permisos, concurrencia y más.

| Caso  | Descripción                                                                | Archivo                                |
| ----- | -------------------------------------------------------------------------- | -------------------------------------- |
| CP-01 | Cliente no puede consultar `/usuarios` ni `/cortes` (403)                  | `server/tests/flujo-completo.test.ts`  |
| CP-02 | Almacenista recibe 500 kg de aguacate (lote + movimiento entrada)          | `server/tests/flujo-completo.test.ts`  |
| CP-03 | Vendedor vende 100 kg a crédito a Restaurante Ocaso: quedan 400 kg y saldo | `server/tests/flujo-completo.test.ts`  |
| CP-04 | Venta mayor al stock se rechaza con 409 sin tocar el stock                 | `server/tests/flujo-completo.test.ts`  |
| CP-05 | Venta que excede el límite de crédito se rechaza con 422                   | `server/tests/flujo-completo.test.ts`  |
| CP-06 | Pago parcial: venta en estado "parcial" y saldo correcto                   | `server/tests/flujo-completo.test.ts`  |
| CP-07 | Cajero cierra caja; segundo cierre mismo día se rechaza con 409            | `server/tests/flujo-completo.test.ts`  |
| CP-08 | Dos ventas simultáneas del mismo lote nunca dejan stock negativo           | `server/tests/flujo-completo.test.ts`  |
| CP-09 | Admin da de alta un proveedor correctamente                                | `server/tests/proveedores.test.ts`     |
| CP-10 | Proveedor duplicado por nombre se rechaza con 409                          | `server/tests/proveedores.test.ts`     |
| CP-11 | Almacenista puede crear proveedor                                          | `server/tests/proveedores.test.ts`     |
| CP-12 | Cliente no puede crear proveedor (403)                                     | `server/tests/proveedores.test.ts`     |
| CP-13 | Admin desactiva un proveedor y puede reactivarlo                           | `server/tests/proveedores.test.ts`     |
| CP-14 | Admin da de alta un cliente con crédito                                    | `server/tests/clientes.test.ts`        |
| CP-15 | Cliente duplicado por RFC se rechaza con 409                               | `server/tests/clientes.test.ts`        |
| CP-15 | Almacenista no puede autorizar crédito (403)                               | `server/tests/clientes.test.ts`        |
| CP-16 | Solo admin cambia el crédito de un cliente existente (403 para otros)      | `server/tests/clientes.test.ts`        |
| CP-17 | Cliente con ventas no se desactiva (409)                                   | `server/tests/clientes.test.ts`        |
| CP-18 | Admin desactiva y reactiva un cliente sin ventas                           | `server/tests/clientes.test.ts`        |
| CP-19 | Admin da de alta un producto con precios                                   | `server/tests/productos.test.ts`       |
| CP-20 | Producto duplicado por código se rechaza con 409                           | `server/tests/productos.test.ts`       |
| CP-21 | Producto duplicado por nombre+categoría se rechaza con 409                 | `server/tests/productos.test.ts`       |
| CP-22 | Validación 400: nombre faltante                                            | `server/tests/productos.test.ts`       |
| CP-23 | Admin desactiva un producto                                                | `server/tests/productos.test.ts`       |
| CP-24 | Vendedor no puede crear producto (403)                                     | `server/tests/productos.test.ts`       |
| CP-25 | Vender 100 kg deja 400 kg disponibles en el lote                           | `server/tests/ventas.test.ts`          |
| CP-26 | Vender más de lo disponible se rechaza con 409 y no altera el stock        | `server/tests/ventas.test.ts`          |
| CP-27 | PEPS sugiere el lote más antiguo y la venta lo consume primero             | `server/tests/ventas.test.ts`          |
| CP-28 | Un pago parcial deja saldo pendiente en la venta                           | `server/tests/pagos.test.ts`           |
| CP-29 | El pago final liquida la venta y no admite sobrepagos                      | `server/tests/pagos.test.ts`           |
| CP-30 | Una venta de contado se liquida al momento                                 | `server/tests/pagos.test.ts`           |
| CP-31 | Cliente con ventas no se puede desactivar (409)                            | `server/tests/pagos-proveedor.test.ts` |
| CP-32 | Cliente sin ventas sí se puede desactivar                                  | `server/tests/pagos-proveedor.test.ts` |
| CP-33 | Cliente con datos fiscales completos se guarda correctamente               | `server/tests/pagos-proveedor.test.ts` |
| CP-34 | Generar factura para una venta sin proveedor configurado devuelve error    | `server/tests/pagos-proveedor.test.ts` |
| CP-35 | Facturar una venta inexistente devuelve 404                                | `server/tests/pagos-proveedor.test.ts` |
| CP-36 | Endpoint de webhook de pagos existe y responde                             | `server/tests/pagos-proveedor.test.ts` |
| CP-37 | No se puede vender un lote vencido (409)                                   | `server/tests/operacion.test.ts`       |
| CP-38 | Venta a crédito con fecha límite pasada pasa a "vencido"                   | `server/tests/operacion.test.ts`       |
| CP-39 | Corte de caja no se puede cerrar dos veces el mismo día (409)              | `server/tests/operacion.test.ts`       |
| CP-40 | `hoy()` devuelve la fecha fija configurada                                 | `server/tests/reloj.test.ts`           |
| CP-41 | `ahora()` devuelve la fecha fija con hora UTC                              | `server/tests/reloj.test.ts`           |
| CP-42 | `esHoy()` devuelve true para la fecha fija                                 | `server/tests/reloj.test.ts`           |
| CP-43 | `esHoy()` devuelve false para otra fecha                                   | `server/tests/reloj.test.ts`           |
| CP-44 | `esPasada()` devuelve true para fecha anterior                             | `server/tests/reloj.test.ts`           |
| CP-45 | `esPasada()` devuelve false para hoy y fechas futuras                      | `server/tests/reloj.test.ts`           |
| CP-46 | `diasEntre()` calcula días entre dos fechas                                | `server/tests/reloj.test.ts`           |
| CP-47 | `limpiarFechaFija()` restaura el comportamiento basado en el reloj real    | `server/tests/reloj.test.ts`           |

### Frontend

```bash
corepack pnpm test
```

Resultado: **18 pruebas pasan** en 8 archivos (Login, Users, Reception, BodegaDashboard, MyAccount, Shell, Cart, Sale).

## Estructura del proyecto

```
src/                         # Frontend React + Vite
├── components/              Componentes reutilizables y estructura general
├── lib/                     Permisos por rol y utilidades de dominio
├── screens/                 Pantallas por módulo y rol
├── store/                   Estado global, sesión y acciones de API
├── App.tsx                  Enrutado por estado entre pantallas
├── index.css                Estilos globales y Tailwind CSS v4
├── main.tsx                 Punto de entrada de React
├── vite.config.ts           Configuración de Vite y proxy /api
└── vitest.config.ts         Configuración de Vitest (jsdom)

server/                      API REST (Express + PostgreSQL + JWT)
├── db/                      Migraciones, schema, seed, bootstrap
├── src/                     app, rutas, servicios, middleware, utilidades
└── tests/                   Vitest + supertest

docs/                        Documentación del proyecto
├── API.md                   Endpoints reales de la API
├── modelo-datos.md          Esquema entidad-relación (Mermaid) y tablas
├── guia-usuario.md          Recorrido por rol
├── despliegue.md            Guía de despliegue en producción
└── limitaciones-conocidas.md Limitaciones conocidas del sistema
```

## Reglas de negocio resumidas

- **Identificadores**: UUID con `gen_random_uuid()`. Los lotes usan el formato `LT-DDMMAA-XXX`.
- **Contraseñas**: solo se guarda el hash bcrypt. Ninguna respuesta incluye `password_hash`.
- **Lotes**: `calidad` con `CHECK IN ('primera','segunda','tercera')`, `cantidad_disponible` con `CHECK (>= 0)` y `CHECK (cantidad_disponible <= cantidad_recibida)`.
- **Entrada de producto** (`POST /lotes`): crea el lote, el movimiento `entrada` y el pago al proveedor según la forma de pago (`plazo` → pendiente, `al_recibir` → liquidado, `consignacion` → sin pago).
- **Venta** (`POST /ventas`): transacción única con bloqueo de filas (`FOR UPDATE`), asignación PEPS, **409** si no hay stock y **422** si el crédito es insuficiente.
- **Pago** (`POST /pagos`): no puede exceder el saldo pendiente (**422**) y actualiza el estado de la venta (`parcial` / `pagado`).
- **Corte de caja** (`POST /cortes`): un mismo día solo puede cerrarse una vez; el segundo intento responde **409**.
- **Fecha operativa**: el backend usa como "hoy" la fecha más reciente registrada en la base, de modo que los datos de ejemplo se mantengan coherentes sin depender del reloj del servidor.

## Documentación adicional

- [`docs/API.md`](docs/API.md) — todos los endpoints reales de la API con roles, cuerpos de ejemplo y códigos de error.
- [`docs/modelo-datos.md`](docs/modelo-datos.md) — diagrama entidad-relación en Mermaid y tabla por entidad.
- [`docs/guia-usuario.md`](docs/guia-usuario.md) — recorrido paso a paso por rol.
- [`docs/despliegue.md`](docs/despliegue.md) — guía de despliegue en producción.
- [`docs/limitaciones-conocidas.md`](docs/limitaciones-conocidas.md) — limitaciones conocidas del sistema.
- [`server/README.md`](server/README.md) — detalles del backend, matriz de permisos y tabla de casos de prueba.
