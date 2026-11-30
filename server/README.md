# CampoBodega · Backend (Segundo Avance)

API REST del proyecto CampoBodega. Sustituye al store en `localStorage` del
prototipo frontend: misma lógica de negocio (PEPS, crédito con fecha límite,
mermas, pedidos, roles) pero con PostgreSQL, transacciones y JWT.

> Este directorio es **independiente**: no modifica `src/`. El frontend sigue
> funcionando con su store en `localStorage` hasta que se conecte la API.

---

## 1. Stack

| Pieza         | Tecnología                                                          |
| ------------- | ------------------------------------------------------------------- |
| Runtime       | Node.js ≥ 22.12 (probado en Node 24)                                |
| Servidor      | Express 4 + TypeScript (CommonJS, salida en `dist/`)                |
| Base de datos | PostgreSQL 16 (Docker) · consultas parametrizadas con `pg`, sin ORM |
| Autenticación | JWT (`jsonwebtoken`) + bcrypt (hash con costo 10)                   |
| Validación    | zod (body, params y query)                                          |
| Seguridad     | Helmet + límites de solicitudes con `express-rate-limit`            |
| Varios        | `cors`, `dotenv`                                                    |
| Pruebas       | Vitest + supertest                                                  |

## 2. Requisitos

- Node.js 22.12 o posterior.
- pnpm 10.34.3 mediante Corepack (`corepack pnpm <comando>`).
- Docker Desktop (opcional): solo hace falta si no tienes PostgreSQL instalado.

## 3. Levantar todo (con Docker)

```bash
# 1) Variables de entorno
cp .env.example .env          # en la raíz del repositorio

# 2) Levantar PostgreSQL 16 + API
docker compose up -d --build

# 3) Verificar
curl http://localhost:3001/health
```

El `docker-compose.yml` de la raíz define:

- **postgres**: PostgreSQL 16 con volumen persistente. En el primer arranque
  ejecuta `server/db/schema.sql` y `server/db/seed.sql` automáticamente.
- **api**: la API compilada desde `server/Dockerfile`, expuesta en `http://localhost:3001`.

Para recrear la base desde cero (destruye los datos):

```bash
docker compose down -v && docker compose up -d --build
```

## 4. Levantar con PostgreSQL local (sin Docker)

```bash
cd server
corepack pnpm install
cp .env.example .env          # ajusta DATABASE_URL y DATABASE_URL_TEST

corepack pnpm db:migrate      # aplica server/db/schema.sql (idempotente)
corepack pnpm db:seed         # carga los datos de demostración

corepack pnpm dev             # http://localhost:3001
```

## 5. Variables de entorno

| Variable            | Obligatoria     | Default                                                   | Descripción                                         |
| ------------------- | --------------- | --------------------------------------------------------- | --------------------------------------------------- |
| `DATABASE_URL`      | sí              | `postgres://postgres:postgres@localhost:5432/campobodega` | Conexión a PostgreSQL                               |
| `DATABASE_URL_TEST` | para pruebas    | `<DATABASE_URL>` con sufijo `_test`                       | Base usada por Vitest                               |
| `JWT_SECRET`        | sí (producción) | secreto de desarrollo                                     | En producción debe ser único y tener ≥32 caracteres |
| `PORT`              | no              | `3001`                                                    | Puerto de la API                                    |
| `CORS_ORIGIN`       | no              | `http://localhost:5173`                                   | Orígenes permitidos (separados por coma)            |

## 6. Scripts (`server/package.json`)

| Script            | Descripción                                      |
| ----------------- | ------------------------------------------------ |
| `pnpm dev`        | Servidor de desarrollo con recarga (`tsx watch`) |
| `pnpm build`      | Compila TypeScript a `dist/`                     |
| `pnpm start`      | Ejecuta la API compilada                         |
| `pnpm test`       | Suite completa de pruebas (Vitest)               |
| `pnpm typecheck`  | Type-check de `src/` y `tests/`                  |
| `pnpm db:migrate` | Aplica `server/db/schema.sql`                    |
| `pnpm db:seed`    | Carga `server/db/seed.sql`                       |
| `pnpm db:reset`   | Borra el esquema y recarga esquema + seed        |

En la raíz del repositorio hay alias equivalentes: `pnpm server:dev`,
`pnpm server:test`, `pnpm server:build`, `pnpm db:migrate`, `pnpm db:seed`,
`pnpm db:reset` y `pnpm test` (ejecuta la suite del backend).

## 7. Estructura

```
server/
├── db/
│   ├── schema.sql          # esquema (idempotente)
│   └── seed.sql            # datos de demostración
├── src/
│   ├── app.ts              # composición de Express + manejador de errores
│   ├── index.ts            # arranque del servidor
│   ├── config.ts           # variables de entorno validadas con zod
│   ├── db/                 # pool, transacciones, migrate, seed, reset
│   ├── lib/                # errores HTTP, permisos, fechas, validaciones
│   ├── middleware/         # authenticate (JWT), allowRoles, validate
│   ├── routes/             # un router por recurso
│   └── services/           # lógica de negocio (transacciones)
└── tests/                  # Vitest + supertest
```

## 8. Endpoints

| Método   | Ruta                               | Roles                                                   | Descripción                                                             |
| -------- | ---------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------- |
| POST     | `/auth/login`                      | público                                                 | Devuelve JWT (id + rol), expira en **8 h**                              |
| GET      | `/auth/me`                         | todos                                                   | Usuario del token (sin hash)                                            |
| PATCH    | `/auth/password`                   | todos                                                   | Cambia la contraseña autenticada (actual + nueva de 8+ caracteres)      |
| GET      | `/productos`                       | todos                                                   | Catálogo con precios e inventario                                       |
| POST     | `/productos`                       | admin, almacenista                                      | Alta de producto (+ precios)                                            |
| PUT      | `/productos/:id`                   | admin, almacenista                                      | Edita producto                                                          |
| POST     | `/productos/:id/precios`           | admin, almacenista                                      | Alta/edición de precios                                                 |
| GET      | `/lotes`                           | admin, almacenista, cajero, vendedor                    | Lotes (filtro por producto/proveedor)                                   |
| POST     | `/lotes`                           | admin, almacenista                                      | **Entrada de producto** (LT-DDMMAA-XXX + movimiento + pago a proveedor) |
| GET      | `/lotes/:id`                       | admin, almacenista, cajero, vendedor                    | Detalle e historial del lote                                            |
| POST     | `/lotes/:id/merma`                 | admin, almacenista                                      | Registra merma                                                          |
| GET      | `/inventario`                      | admin, almacenista, cajero, vendedor                    | Inventario por producto y lote con estado                               |
| GET      | `/inventario/sugerido/:productoId` | admin, almacenista, cajero, vendedor                    | Lote sugerido por PEPS                                                  |
| GET      | `/ventas`                          | admin, cajero, vendedor                                 | Listado de ventas                                                       |
| POST     | `/ventas`                          | admin, cajero, vendedor                                 | **Venta en una transacción** (PEPS + `FOR UPDATE`)                      |
| GET      | `/ventas/:id`                      | admin, cajero, vendedor                                 | Detalle de venta, detalle y pagos                                       |
| GET      | `/pagos`                           | admin, cajero, vendedor                                 | Pagos de cliente                                                        |
| POST     | `/pagos`                           | admin, cajero, vendedor                                 | **Pago de cliente** (completo, anticipo o parcial)                      |
| GET      | `/proveedores/:id/cuenta`          | admin, almacenista, agricultor (propio)                 | Entregas, vendido, saldo y pagos                                        |
| GET      | `/clientes`                        | admin, cajero, vendedor                                 | Catálogo de clientes                                                    |
| GET      | `/clientes/mi-cuenta`              | cliente (propia), admin, cajero, vendedor               | Cuenta corriente del cliente                                            |
| POST     | `/conteo`                          | admin, almacenista                                      | **Conteo físico** (ajuste con movimiento)                               |
| GET/POST | `/cortes`                          | admin, cajero                                           | Cortes de caja                                                          |
| GET      | `/reportes`                        | admin, almacenista, vendedor                            | Ventas por mes, merma, rentabilidad, rankings                           |
| GET/POST | `/usuarios`                        | **admin**                                               | CRUD de usuarios                                                        |
| PUT      | `/usuarios/:id`                    | **admin**                                               | Edita usuario                                                           |
| DELETE   | `/usuarios/:id`                    | **admin**                                               | Desactiva (baja lógica)                                                 |
| GET/POST | `/pedidos`                         | admin, almacenista, cajero, vendedor, cliente (propios) | Pedidos                                                                 |
| PATCH    | `/pedidos/:id/estado`              | admin, almacenista, cajero, vendedor                    | preparando → listo → entregado                                          |
| GET      | `/health`                          | público                                                 | Estado del servicio                                                     |

### Matriz de roles

Definida en `src/lib/permissions.ts` y aplicada con el middleware `allowRoles`:

| Recurso               | admin | almacenista | cajero | vendedor | agricultor  |   cliente    |
| --------------------- | :---: | :---------: | :----: | :------: | :---------: | :----------: |
| Productos (lectura)   |  ✅   |     ✅      |   ✅   |    ✅    |     ✅      |      ✅      |
| Productos (escritura) |  ✅   |     ✅      |   ❌   |    ❌    |     ❌      |      ❌      |
| Recepción / lotes     |  ✅   |     ✅      |   ❌   |    ❌    |     ❌      |      ❌      |
| Inventario            |  ✅   |     ✅      |   ✅   |    ✅    |     ❌      |      ❌      |
| Ventas y pagos        |  ✅   |     ❌      |   ✅   |    ✅    |     ❌      |      ❌      |
| Cuenta de proveedor   |  ✅   |     ✅      |   ❌   |    ❌    | ✅ (propia) |      ❌      |
| Conteo físico         |  ✅   |     ✅      |   ❌   |    ❌    |     ❌      |      ❌      |
| Cortes de caja        |  ✅   |     ❌      |   ✅   |    ❌    |     ❌      |      ❌      |
| Reportes              |  ✅   |     ✅      |   ❌   |    ✅    |     ❌      |      ❌      |
| Usuarios              |  ✅   |     ❌      |   ❌   |    ❌    |     ❌      |      ❌      |
| Pedidos               |  ✅   |     ✅      |   ✅   |    ✅    |      —      | ✅ (propios) |

Un cliente que llama a una ruta de bodega recibe **403** con el detalle de los
roles autorizados. El token además se valida contra la base en cada petición:
una cuenta desactivada deja de poder autenticarse.

## 9. Reglas de negocio

- **Identificadores**: UUID con `gen_random_uuid()`. Los lotes usan el formato
  `LT-DDMMAA-XXX` (p. ej. `LT-030326-AGU`).
- **Contraseñas**: solo se guarda el hash bcrypt. Ninguna respuesta incluye
  `password_hash`.
- **Lotes**: `calidad` con `CHECK IN ('primera','segunda','tercera')`,
  `cantidad_disponible` con `CHECK (>= 0)` y
  `CHECK (cantidad_disponible <= cantidad_recibida)`. Índices por
  `producto_id` y `fecha_recepcion`.
- **Usuarios**: `rol` con `CHECK` de los seis roles; el `CHECK` de vínculo exige
  `proveedor_id` para agricultores y `cliente_id` para clientes.
- **Entrada de producto** (`POST /lotes`): crea el lote, el movimiento
  `entrada` (y `merma` si hubo merma inicial) y el pago al proveedor según la
  forma de pago: `plazo` → pago pendiente, `al_recibir` → pago liquidado,
  `consignacion` → **sin** pago.
- **Venta** (`POST /ventas`): una sola transacción que
  1. bloquea al cliente (`FOR UPDATE`) y valida el crédito →
     **422** si el total excede el límite o el cliente no tiene crédito autorizado;
  2. bloquea los lotes candidatos (`SELECT ... FOR UPDATE`) y asigna por PEPS →
     **409** si no hay stock suficiente;
  3. descuenta inventario, inserta `detalle_venta`, movimientos `salida` y el
     pago opcional; 4. actualiza el estado de la venta (`pagado` / `parcial` / `pendiente`).
- **PEPS**: primero el lote que **expira antes** (más antiguo), sin vencer y con
  existencias; desempate por fecha de recepción más antigua.
- **Pago** (`POST /pagos`): no puede exceder el saldo pendiente (**422**) y
  actualiza el estado de la venta a `parcial` o `pagado`. Si la venta ya está
  liquidada responde **409**.
- **Merma y conteo**: la merma descuenta `cantidad_disponible` y acumula en
  `merma`; el conteo físico compara contra la existencia disponible y genera
  movimiento `merma` (falta) o `ajuste` (sobra).
- **Fecha operativa**: el backend usa como "hoy" la fecha más reciente
  registrada en la base (ventas, recepciones, movimientos o pagos). Así la demo
  de 2026 se mantiene coherente sin depender del reloj del servidor.

## 10. Seed

`server/db/seed.sql` replica los datos de `src/data/seed.ts`: 4 proveedores,
3 clientes, 7 productos con sus precios, 5 lotes, ventas, pagos, pagos a
proveedores, movimientos y 2 pedidos. Las cuentas demo (contraseña `1234`) solo
existen en desarrollo; `pnpm db:seed` se niega a ejecutarse con `NODE_ENV=production`:

| Correo                | Rol         | Vínculo                     |
| --------------------- | ----------- | --------------------------- |
| `admin@campo.mx`      | admin       | —                           |
| `almacen@campo.mx`    | almacenista | —                           |
| `caja@campo.mx`       | cajero      | —                           |
| `ventas@campo.mx`     | vendedor    | —                           |
| `agricultor@campo.mx` | agricultor  | `PROV-001` Finca El Encino  |
| `cliente@campo.mx`    | cliente     | `CLI-001` Restaurante Ocaso |

**Ajustes de cuadre respecto al seed del frontend** (para que la base sea
internamente consistente, ya que la API es la autoridad del inventario):

- `cantidad_disponible` de cada lote cumple
  `recibido − merma − vendido` (p. ej. `LT-030326-AGU`: 480 − 2 − 288 = **190**).
- Se agregan dos ventas históricas que el frontend solo insinuaba
  (`VTA-20750` mango y `VTA-20740` maíz), para que los lotes `LT-220226-MAN` y
  `LT-080226-MAI` estén agotados con su salida trazable.
- Se agregan los movimientos `salida` correspondientes a cada venta (el
  frontend solo traía `entrada` y `merma`).
- `VTA-20812` queda como `pendiente`: su fecha límite (2026-03-04) todavía no
  ha vencido en la fecha operativa del seed (2026-03-03).

## 11. Pruebas

```bash
cd server
corepack pnpm test
```

Resultado: **47 pruebas pasan** en 10 archivos.

### Casos de prueba CP-01 a CP-08

Todos los casos del plan de pruebas del Segundo Avance están en
`tests/flujo-completo.test.ts`:

| Caso  | Descripción                                                                             | Archivo                        |
| ----- | --------------------------------------------------------------------------------------- | ------------------------------ |
| CP-01 | Cliente no puede consultar `/usuarios` ni `/cortes` (403)                               | `tests/flujo-completo.test.ts` |
| CP-02 | Almacenista recibe 500 kg de aguacate: lote con 500 disponibles + movimiento de entrada | `tests/flujo-completo.test.ts` |
| CP-03 | Vendedor vende 100 kg a crédito a Restaurante Ocaso: quedan 400 kg y saldo              | `tests/flujo-completo.test.ts` |
| CP-04 | Venta mayor al stock se rechaza con 409 sin tocar el stock                              | `tests/flujo-completo.test.ts` |
| CP-05 | Venta que excede el límite de crédito se rechaza con 422                                | `tests/flujo-completo.test.ts` |
| CP-06 | Pago parcial: venta queda en estado "parcial" con saldo correcto                        | `tests/flujo-completo.test.ts` |
| CP-07 | Cajero cierra caja del día; segundo cierre mismo día se rechaza con 409                 | `tests/flujo-completo.test.ts` |
| CP-08 | Dos ventas simultáneas del mismo lote nunca dejan stock negativo                        | `tests/flujo-completo.test.ts` |

### Otros archivos de prueba

| Archivo                            | Qué cubre                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------ |
| `tests/auth.test.ts`               | Login correcto (JWT), login incorrecto (401), token manipulado, cambio de contraseña |
| `tests/ventas.test.ts`             | PEPS, control de stock (409), crédito (422), precio manual                           |
| `tests/lotes.test.ts`              | Recepción de producto, movimiento de entrada, validación de calidad                  |
| `tests/pagos.test.ts`              | Pago parcial, pago final, sobrepago rechazado, venta de contado                      |
| `tests/permisos.test.ts`           | Cliente en rutas de bodega recibe 403; agricultor solo ve su propia cuenta           |
| `tests/concurrencia.test.ts`       | Dos ventas simultáneas del mismo lote: stock nunca negativo                          |
| `tests/operacion.test.ts`          | Merma, conteo físico, corte de caja, reportes, CRUD de usuarios, pedidos             |
| `tests/security.test.ts`           | Headers Helmet, límite de login, /dev/reslet 404 en producción                       |
| `tests/permissions-matrix.test.ts` | Matriz de permisos de pantallas                                                      |

Las pruebas usan la base `DATABASE_URL_TEST`, aplican el esquema automáticamente
y limpian las tablas entre casos. La prueba de concurrencia lanza dos
`POST /ventas` al mismo tiempo sobre un lote de 500 kg: una venta se acepta
(201) y la otra se rechaza (409); el inventario final es 100 kg y nunca queda
negativo.

El login limita a 10 intentos por IP cada 15 minutos y el resto de la API a 300
solicitudes por IP en el mismo intervalo. Los límites se omiten en pruebas.
En producción, el servidor no arranca con el `JWT_SECRET` predeterminado o de
menos de 32 caracteres, ni con el `DATABASE_URL` predeterminado. `/dev/reset`
responde 404 en producción.

## 12. Ejemplos

```bash
# Login
curl -s http://localhost:3001/auth/login \
  -H "Content-Type: application/json" \
  -d '{"correo":"admin@campo.mx","password":"1234"}'

# Inventario (requiere el token)
curl -s http://localhost:3001/inventario -H "Authorization: Bearer <TOKEN>"

# Entrada de 500 kg
curl -s http://localhost:3001/lotes \
  -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" \
  -d '{"productoId":"<UUID>","proveedorId":"<UUID>","calidad":"primera",
       "cantidad":500,"precioCompra":48,"formaPagoProveedor":"plazo"}'
```

## 13. Limitaciones conocidas

- Sin paginación en los listados (el volumen del prototipo lo permite).
- El QR y las etiquetas siguen siendo responsabilidad del frontend.
- No hay CFDI ni facturación electrónica: el botón del frontend sigue deshabilitado.
- La venta no admite reservas ni preventas; el stock se descuenta al vender.
