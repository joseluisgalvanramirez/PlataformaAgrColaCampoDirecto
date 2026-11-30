# Modelo de Datos - CampoBodega

Este documento describe el esquema de la base de datos de CampoBodega.

## Tablas

### usuarios

Almacena la información de los usuarios del sistema.

| Columna              | Tipo        | Descripción                                                                 |
| -------------------- | ----------- | --------------------------------------------------------------------------- |
| id                   | UUID        | Identificador único                                                         |
| nombre               | TEXT        | Nombre completo                                                             |
| correo               | TEXT        | Correo electrónico (único)                                                  |
| password_hash        | TEXT        | Hash de la contraseña                                                       |
| rol                  | TEXT        | Rol del usuario (admin, almacenista, cajero, vendedor, agricultor, cliente) |
| activo               | BOOLEAN     | Indica si el usuario está activo                                            |
| proveedor_id         | UUID        | Referencia al proveedor (solo para agricultores)                            |
| cliente_id           | UUID        | Referencia al cliente (solo para clientes)                                  |
| creado_en            | TIMESTAMPTZ | Fecha de creación                                                           |
| actualizado_en       | TIMESTAMPTZ | Fecha de última actualización                                               |
| password_cambiado_en | TIMESTAMPTZ | Fecha de último cambio de contraseña                                        |
| intentos_fallidos    | INTEGER     | Contador de intentos fallidos de login                                      |
| bloqueado_hasta      | TIMESTAMPTZ | Fecha hasta la que está bloqueado                                           |

### proveedores

Almacena la información de los proveedores.

| Columna        | Tipo        | Descripción                                     |
| -------------- | ----------- | ----------------------------------------------- |
| id             | UUID        | Identificador único                             |
| codigo         | TEXT        | Código único                                    |
| nombre         | TEXT        | Nombre del proveedor                            |
| contacto       | TEXT        | Persona de contacto                             |
| telefono       | TEXT        | Teléfono                                        |
| ubicacion      | TEXT        | Ubicación                                       |
| rfc            | TEXT        | RFC fiscal                                      |
| tipo_pago      | TEXT        | Forma de pago (al_recibir, consignacion, plazo) |
| activo         | BOOLEAN     | Indica si está activo                           |
| creado_en      | TIMESTAMPTZ | Fecha de creación                               |
| actualizado_en | TIMESTAMPTZ | Fecha de última actualización                   |

### clientes

Almacena la información de los clientes.

| Columna            | Tipo        | Descripción                            |
| ------------------ | ----------- | -------------------------------------- |
| id                 | UUID        | Identificador único                    |
| codigo             | TEXT        | Código único                           |
| nombre             | TEXT        | Nombre del cliente                     |
| rfc                | TEXT        | RFC fiscal (único)                     |
| telefono           | TEXT        | Teléfono                               |
| correo             | TEXT        | Correo electrónico                     |
| tipo               | TEXT        | Tipo (mayorista, restaurante, publico) |
| limite_credito     | NUMERIC     | Límite de crédito                      |
| dias_credito       | INTEGER     | Días de crédito                        |
| credito_autorizado | BOOLEAN     | Indica si tiene crédito autorizado     |
| activo             | BOOLEAN     | Indica si está activo                  |
| creado_en          | TIMESTAMPTZ | Fecha de creación                      |
| actualizado_en     | TIMESTAMPTZ | Fecha de última actualización          |

### productos

Almacena la información de los productos.

| Columna        | Tipo        | Descripción                   |
| -------------- | ----------- | ----------------------------- |
| id             | UUID        | Identificador único           |
| codigo         | TEXT        | Código único                  |
| nombre         | TEXT        | Nombre del producto           |
| categoria      | TEXT        | Categoría                     |
| unidad         | TEXT        | Unidad de medida              |
| organico       | BOOLEAN     | Indica si es orgánico         |
| stock_minimo   | NUMERIC     | Stock mínimo                  |
| activo         | BOOLEAN     | Indica si está activo         |
| creado_en      | TIMESTAMPTZ | Fecha de creación             |
| actualizado_en | TIMESTAMPTZ | Fecha de última actualización |

### precios

Almacena los precios de los productos por calidad.

| Columna            | Tipo                 | Descripción                         |
| ------------------ | -------------------- | ----------------------------------- |
| id                 | UUID                 | Identificador único                 |
| producto_id        | UUID                 | Referencia al producto              |
| calidad            | TEXT                 | Calidad (primera, segunda, tercera) |
| precio_compra      | NUMERIC              | Precio de compra                    |
| precio_venta       | NUMERIC              | Precio de venta al público          |
| precio_mayoreo     | NUMERIC              | Precio de mayoreo                   |
| precio_restaurante | NUMERIC              | Precio para restaurantes            |
| UNIQUE             | producto_id, calidad | Evita duplicados                    |

### lotes

Almacena los lotes de producto recibidos.

| Columna              | Tipo        | Descripción                                     |
| -------------------- | ----------- | ----------------------------------------------- |
| id                   | UUID        | Identificador único                             |
| codigo               | TEXT        | Código del lote                                 |
| producto_id          | UUID        | Referencia al producto                          |
| proveedor_id         | UUID        | Referencia al proveedor                         |
| calidad              | TEXT        | Calidad (primera, segunda, tercera)             |
| ubicacion            | TEXT        | Ubicación en bodega                             |
| fecha_recepcion      | DATE        | Fecha de recepción                              |
| fecha_cosecha        | DATE        | Fecha de cosecha                                |
| fecha_caducidad      | DATE        | Fecha de caducidad                              |
| cantidad_recibida    | NUMERIC     | Cantidad recibida                               |
| cantidad_disponible  | NUMERIC     | Cantidad disponible                             |
| merma                | NUMERIC     | Cantidad de merma                               |
| precio_compra        | NUMERIC     | Precio de compra                                |
| forma_pago_proveedor | TEXT        | Forma de pago (al_recibir, consignacion, plazo) |
| creado_en            | TIMESTAMPTZ | Fecha de creación                               |

### ventas

Almacena las ventas realizadas.

| Columna      | Tipo        | Descripción                                             |
| ------------ | ----------- | ------------------------------------------------------- |
| id           | UUID        | Identificador único                                     |
| codigo       | TEXT        | Código único                                            |
| cliente_id   | UUID        | Referencia al cliente                                   |
| usuario_id   | UUID        | Referencia al usuario que registró la venta             |
| fecha        | DATE        | Fecha de la venta                                       |
| total        | NUMERIC     | Total de la venta                                       |
| condicion    | TEXT        | Condición (contado, credito)                            |
| fecha_limite | DATE        | Fecha límite de pago (para ventas a crédito)            |
| estado       | TEXT        | Estado (pendiente, parcial, pagado, cancelado, vencido) |
| creado_en    | TIMESTAMPTZ | Fecha de creación                                       |

### pagos_clientes

Almacena los pagos de los clientes.

| Columna    | Tipo        | Descripción                                                 |
| ---------- | ----------- | ----------------------------------------------------------- |
| id         | UUID        | Identificador único                                         |
| codigo     | TEXT        | Código único                                                |
| venta_id   | UUID        | Referencia a la venta                                       |
| cliente_id | UUID        | Referencia al cliente                                       |
| usuario_id | UUID        | Referencia al usuario que registró el pago                  |
| metodo     | TEXT        | Método de pago (efectivo, spei, tarjeta, oxxo, mercadopago) |
| tipo       | TEXT        | Tipo (completo, anticipo, parcial)                          |
| monto      | NUMERIC     | Monto del pago                                              |
| fecha      | DATE        | Fecha del pago                                              |
| creado_en  | TIMESTAMPTZ | Fecha de creación                                           |

### pagos_proveedores

Almacena los pagos a proveedores.

| Columna        | Tipo        | Descripción                         |
| -------------- | ----------- | ----------------------------------- |
| id             | UUID        | Identificador único                 |
| codigo         | TEXT        | Código único                        |
| proveedor_id   | UUID        | Referencia al proveedor             |
| lote_id        | UUID        | Referencia al lote (opcional)       |
| concepto       | TEXT        | Concepto del pago                   |
| referencia     | TEXT        | Referencia del pago                 |
| metodo         | TEXT        | Método de pago                      |
| monto          | NUMERIC     | Monto del pago                      |
| pagado         | NUMERIC     | Monto pagado                        |
| fecha_pago     | DATE        | Fecha del pago                      |
| estado         | TEXT        | Estado (pendiente, parcial, pagado) |
| creado_en      | TIMESTAMPTZ | Fecha de creación                   |
| actualizado_en | TIMESTAMPTZ | Fecha de última actualización       |

### movimientos

Almacena los movimientos de inventario.

| Columna    | Tipo        | Descripción                           |
| ---------- | ----------- | ------------------------------------- |
| id         | UUID        | Identificador único                   |
| tipo       | TEXT        | Tipo (entrada, salida, merma, ajuste) |
| lote_id    | UUID        | Referencia al lote                    |
| cantidad   | NUMERIC     | Cantidad                              |
| fecha      | DATE        | Fecha del movimiento                  |
| nota       | TEXT        | Nota                                  |
| usuario_id | UUID        | Referencia al usuario                 |
| creado_en  | TIMESTAMPTZ | Fecha de creación                     |

### cortes_caja

Almacena los cortes de caja.

| Columna           | Tipo        | Descripción                     |
| ----------------- | ----------- | ------------------------------- |
| id                | UUID        | Identificador único             |
| fecha             | DATE        | Fecha del corte (único por día) |
| total_efectivo    | NUMERIC     | Total en efectivo               |
| total_spei        | NUMERIC     | Total en SPEI                   |
| total_tarjeta     | NUMERIC     | Total en tarjeta                |
| total_oxxo        | NUMERIC     | Total en OXXO                   |
| total_mercadopago | NUMERIC     | Total en Mercado Pago           |
| entradas          | INTEGER     | Número de entradas              |
| salidas           | INTEGER     | Número de salidas               |
| total_caja        | NUMERIC     | Total en caja                   |
| diferencia        | NUMERIC     | Diferencia                      |
| usuario_id        | UUID        | Referencia al usuario           |
| creado_en         | TIMESTAMPTZ | Fecha de creación               |

### pedidos

Almacena los pedidos de clientes.

| Columna       | Tipo        | Descripción                           |
| ------------- | ----------- | ------------------------------------- |
| id            | UUID        | Identificador único                   |
| codigo        | TEXT        | Código único                          |
| cliente_id    | UUID        | Referencia al cliente                 |
| venta_id      | UUID        | Referencia a la venta (opcional)      |
| fecha         | DATE        | Fecha del pedido                      |
| items         | JSONB       | Items del pedido                      |
| total         | NUMERIC     | Total del pedido                      |
| estado_pedido | TEXT        | Estado (preparando, listo, entregado) |
| creado_en     | TIMESTAMPTZ | Fecha de creación                     |

### facturas

Almacena los CFDI generados.

| Columna   | Tipo        | Descripción                  |
| --------- | ----------- | ---------------------------- |
| id        | UUID        | Identificador único          |
| venta_id  | UUID        | Referencia a la venta        |
| uuid      | TEXT        | UUID del CFDI (único)        |
| serie     | TEXT        | Serie del CFDI               |
| folio     | TEXT        | Folio del CFDI               |
| fecha     | TIMESTAMPTZ | Fecha de generación          |
| xml       | TEXT        | XML del CFDI                 |
| pdf_url   | TEXT        | URL del PDF                  |
| estado    | TEXT        | Estado (generado, cancelado) |
| creado_en | TIMESTAMPTZ | Fecha de creación            |

### payment_events

Almacena los eventos de pago para auditoría e idempotencia.

| Columna     | Tipo        | Descripción                   |
| ----------- | ----------- | ----------------------------- |
| id          | UUID        | Identificador único           |
| id_externo  | TEXT        | ID externo del evento (único) |
| proveedor   | TEXT        | Proveedor de pago             |
| tipo_evento | TEXT        | Tipo de evento                |
| estado      | TEXT        | Estado del pago               |
| monto       | NUMERIC     | Monto                         |
| moneda      | TEXT        | Moneda (MXN por defecto)      |
| venta_id    | UUID        | Referencia a la venta         |
| payload     | JSONB       | Payload del webhook           |
| recibido_en | TIMESTAMPTZ | Fecha de recepción            |

### audit_log

Almacena el log de auditoría de acciones.

| Columna    | Tipo        | Descripción               |
| ---------- | ----------- | ------------------------- |
| id         | UUID        | Identificador único       |
| usuario_id | UUID        | Referencia al usuario     |
| accion     | TEXT        | Acción realizada          |
| entidad    | TEXT        | Entidad afectada          |
| entidad_id | UUID        | ID de la entidad afectada |
| antes      | JSONB       | Estado antes del cambio   |
| despues    | JSONB       | Estado después del cambio |
| ip         | TEXT        | IP del usuario            |
| creado_en  | TIMESTAMPTZ | Fecha de creación         |

### schema_migrations

Control de versiones de migraciones de base de datos.

| Columna     | Tipo        | Descripción                     |
| ----------- | ----------- | ------------------------------- |
| version     | TEXT        | Nombre del archivo de migración |
| aplicado_en | TIMESTAMPTZ | Fecha de aplicación             |
