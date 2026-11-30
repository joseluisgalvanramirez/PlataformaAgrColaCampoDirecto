# CampoBodega · Integraciones de Pagos y Facturación

Este documento describe cómo configurar y usar las integraciones con pasarelas de pago (Mercado Pago) y facturación (Facturama), así como qué NO se pudo probar sin credenciales reales.

---

## 1. Pasarela de pagos (Mercado Pago)

### Variables de entorno

| Variable           | Descripción                                                  | Ejemplo (sandbox) |
| ------------------ | ------------------------------------------------------------ | ----------------- |
| `PAYMENT_PROVIDER` | Proveedor de pagos: `mercadopago` o `manual`                 | `mercadopago`     |
| `MP_ACCESS_TOKEN`  | Token de acceso de Mercado Pago (sandbox inicia con `TEST-`) | `TEST-...`        |
| `MP_PUBLIC_KEY`    | Clave pública de Mercado Pago (opcional, solo frontend)      | `TEST-...`        |

### Flujo completo de pago con Mercado Pago

1. **Crear preferencia de pago**: El frontend llama al backend para crear una preferencia de checkout.
2. **Redirigir al cliente**: El cliente se redirige a la URL de pago de Mercado Pago.
3. **Webhook de notificación**: Mercado Pago envía un webhook a `POST /pagos/webhook` con el resultado del pago.
4. **Verificación de firma**: El webhook valida la firma HMAC-SHA256 usando el `MP_ACCESS_TOKEN` como clave.
5. **Idempotencia**: El evento se registra en `payment_events.id_externo`; el mismo evento dos veces no duplica el pago.
6. **Registro del pago**: Si el estado es `approved`, se registra el pago en `pagos_clientes` y se actualiza el estado de la venta.

### Endpoints

| Método | Ruta             | Descripción                                | Autenticación                  |
| ------ | ---------------- | ------------------------------------------ | ------------------------------ |
| `POST` | `/pagos/webhook` | Webhook de pasarela de pago (Mercado Pago) | No (firma es la autenticación) |
| `POST` | `/pagos`         | Registro manual de pago de cliente         | Sí (JWT)                       |
| `GET`  | `/pagos`         | Listar pagos de clientes                   | Sí (JWT)                       |

### Modo manual (sin credenciales)

Cuando no se configura `MP_ACCESS_TOKEN`, se usa `ManualGateway` automáticamente:

- Los pagos en efectivo, SPEI, tarjeta y OXXO se registran manualmente vía `POST /pagos`.
- El webhook no aplica (no hay proveedor externo).
- El frontend muestra "Mercado Pago" como método pero el pago se procesa como manual.

---

## 2. Facturación CFDI (Facturama)

### Variables de entorno

| Variable               | Descripción                                    | Ejemplo      |
| ---------------------- | ---------------------------------------------- | ------------ |
| `INVOICE_PROVIDER`     | Proveedor de facturación: `facturama` o `null` | `facturama`  |
| `FACTURAMA_API_KEY     | Clave de API de Facturama (usuario)            | `tu_usuario` |
| `FACTURAMA_API_SECRET` | Secreto de API de Facturama (contraseña)       | `tu_secreto` |

### Flujo de facturación

1. **Generar factura**: `POST /ventas/:id/factura` genera el CFDI usando el proveedor configurado.
2. **Idempotencia**: Si ya existe una factura para la venta, se devuelve la existente sin generar otra.
3. **Cancelación**: `DELETE /ventas/:id/factura` con body `{ motivo }` cancela el CFDI.
4. **Sin proveedor**: Si `INVOICE_PROVIDER=null` o no hay credenciales, el frontend muestra "Facturación no configurada" y no ofrece generar comprobantes.

### Datos fiscales del cliente

Para facturar, el cliente debe tener datos fiscales completos:

- **RFC**: Identificador fiscal (requerido, único)
- **Razón social**: Nombre o razón social
- **Régimen fiscal**: Ej. `601` (general)
- **Código postal**: Domicilio fiscal
- **Uso de CFDI**: Ej. `G03` (gastos generales)

Estos campos se validan al crear/editar un cliente y se incluyen en la factura CFDI.

### Endpoints

| Método   | Ruta                  | Descripción               | Autenticación   |
| -------- | --------------------- | ------------------------- | --------------- |
| `POST`   | `/ventas/:id/factura` | Generar CFDI de una venta | Sí (JWT, admin) |
| `DELETE` | `/ventas/:id/factura` | Cancelar CFDI con motivo  | Sí (JWT, admin) |

---

## 3. Cuentas por pagar (Pagos a proveedores)

### Flujo de consignación

1. **Recepción en consignación**: Al registrar un lote con `formaPagoProveedor: "consignacion"`, no se genera pago inmediato.
2. **Venta del lote**: Al vender producto de un lote en consignación, se genera automáticamente un `pagos_proveedores` con `estado: "pendiente"`.
3. **Abono parcial**: `POST /pagos-proveedores/:id/pagos` registra un abono.
4. **Liquidación**: Cuando `pagado >= monto`, el estado pasa a `"pagado"`.
5. **Sobrepago rechazado**: No se permite abonar más del monto pendiente.

### Efecto en el corte de caja

Los pagos en efectivo a proveedores se restan del total de efectivo en el corte de caja (`calcularCorte` en `reportes.service.ts`).

---

## 4. Auditoría de acciones sensibles

Cada acción sensible se registra en `audit_log` con usuario, acción, entidad, y antes/después:

| Acción               | Endpoint                                 | Campos auditados                       |
| -------------------- | ---------------------------------------- | -------------------------------------- |
| Precio manual        | `POST /ventas`                           | `monto`, `items`, `motivoPrecioManual` |
| Cancelación de venta | `PATCH /ventas/:id/cancelar`             | `motivo`, `estado` antes/después       |
| Cambio de crédito    | `PATCH /clientes/:id`                    | `credito_autorizado`, `limite_credito` |
| Alta/baja de usuario | `POST /usuarios`, `DELETE /usuarios/:id` | `rol`, `activo`                        |
| Merma                | `POST /lotes/:id/merma`                  | `cantidad`, `nota`                     |
| Conteo físico        | `POST /conteo`                           | `diferencia`, `tipo` (merma/ajuste)    |
| Cierre de caja       | `POST /cortes`                           | `totalesPorMetodo`, `diferencia`       |
| Pago webhook         | `POST /pagos/webhook`                    | `idExterno`, `monto`, `estado`         |

---

## 5. Qué NO se pudo probar sin credenciales

Las siguientes integraciones requieren credenciales reales de sandbox y NO se pudieron probar en este entorno:

| Integración                  | Qué falta                                    | Cómo probar                                                                               |
| ---------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Mercado Pago                 | `MP_ACCESS_TOKEN` con token `TEST-...`       | Crear cuenta sandbox en [Mercado Pago Developers](https://www.mercadopago.com/developers) |
| Facturama                    | `FACTURAMA_API_KEY` y `FACTURAMA_API_SECRET` | Crear cuenta sandbox en [Facturama](https://facturama.mx/)                                |
| Webhook real de Mercado Pago | Endpoint público accesible desde internet    | Usar ngrok o similar para exponer `POST /pagos/webhook`                                   |
| Cancelación CFDI real        | Credenciales de Facturama configuradas       | Probar con factura generada en sandbox                                                    |

---

## 6. Crear cuentas sandbox

### Mercado Pago (sandbox)

1. Ve a [https://www.mercadopago.com/developers](https://www.mercadopago.com/developers)
2. Crea una aplicación de prueba
3. Obtiene `ACCESS_TOKEN` (comienza con `TEST-`) y `PUBLIC_KEY`
4. Configura en `.env`:
   ```
   PAYMENT_PROVIDER=mercadopago
   MP_ACCESS_TOKEN=TEST-...
   MP_PUBLIC_KEY=TEST-...
   ```

### Facturama (sandbox)

1. Ve a [https://facturama.mx/](https://facturama.mx/)
2. Regístrate para una cuenta de prueba
3. Obtiene `API_KEY` y `API_SECRET`
4. Configura en `.env`:
   ```
   INVOICE_PROVIDER=facturama
   FACTURAMA_API_KEY=tu_usuario
   FACTURAMA_API_SECRET=tu_secreto
   ```

---

## 7. Resumen de estado de implementación

| Módulo                                    | Estado          | Pruebas                                         |
| ----------------------------------------- | --------------- | ----------------------------------------------- |
| Pasarela de pagos (Mercado Pago + Manual) | ✅ Implementado | Webhook, idempotencia, firma inválida           |
| Facturación (Facturama + Null)            | ✅ Implementado | Generar, cancelar, idempotencia                 |
| Cuentas por pagar                         | ✅ Implementado | Abono parcial, liquidación, sobrepago rechazado |
| Consignación                              | ✅ Implementado | Genera deuda al vender                          |
| Corte de caja                             | ✅ Implementado | No se cierra dos veces al mismo día             |
| Auditoría                                 | ✅ Implementado | Todas las acciones sensibles auditadas          |
| Integraciones reales (sandbox)            | ⚠️ Pendiente    | Requiere credenciales reales                    |
