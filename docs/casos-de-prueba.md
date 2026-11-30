# CampoBodega · Casos de Prueba (CP-XX)

Este documento lista todos los casos de prueba del sistema con su identificador único, descripción y archivo que los cubre.

## Convención de numeración

Cada caso de prueba tiene un identificador único `CP-XX` en todo el proyecto. No hay duplicados.

## Lista de casos de prueba

| ID    | Descripción                                                             | Archivo de prueba                      |
| ----- | ----------------------------------------------------------------------- | -------------------------------------- |
| CP-01 | Login correcto devuelve un JWT con id y rol                             | `server/tests/auth.test.ts`            |
| CP-02 | Login incorrecto es rechazado con 401                                   | `server/tests/auth.test.ts`            |
| CP-03 | Token manipulado o de otro formato es rechazado                         | `server/tests/auth.test.ts`            |
| CP-04 | Cliente no puede consultar usuarios ni cortes de caja (403)             | `server/tests/flujo-completo.test.ts`  |
| CP-05 | Almacenista recibe 500 kg y se registra la entrada                      | `server/tests/flujo-completo.test.ts`  |
| CP-06 | Vendedor vende 100 kg a crédito a Restaurante Ocaso                     | `server/tests/flujo-completo.test.ts`  |
| CP-07 | Vender más de lo disponible se rechaza con 409 sin tocar el stock       | `server/tests/flujo-completo.test.ts`  |
| CP-08 | Exceder el límite de crédito se rechaza con 422                         | `server/tests/flujo-completo.test.ts`  |
| CP-09 | Pago parcial deja la venta en estado parcial y con saldo correcto       | `server/tests/flujo-completo.test.ts`  |
| CP-10 | Cajero cierra la caja del día y no puede cerrarla dos veces             | `server/tests/flujo-completo.test.ts`  |
| CP-11 | Dos ventas simultáneas del mismo lote nunca dejan stock negativo        | `server/tests/flujo-completo.test.ts`  |
| CP-12 | Entrada de 500 kg crea el lote con 500 kg disponibles                   | `server/tests/lotes.test.ts`           |
| CP-13 | En consignación no se genera pago al proveedor                          | `server/tests/lotes.test.ts`           |
| CP-14 | Calidad y cantidad se validan con Zod                                   | `server/tests/lotes.test.ts`           |
| CP-15 | Admin da de alta un proveedor correctamente                             | `server/tests/proveedores.test.ts`     |
| CP-16 | Proveedor duplicado por nombre se rechaza con 409                       | `server/tests/proveedores.test.ts`     |
| CP-17 | Almacenista puede crear proveedor                                       | `server/tests/proveedores.test.ts`     |
| CP-18 | Cliente no puede crear proveedor (403)                                  | `server/tests/proveedores.test.ts`     |
| CP-19 | Admin desactiva un proveedor y puede reactivarlo                        | `server/tests/proveedores.test.ts`     |
| CP-20 | Admin da de alta un cliente con crédito                                 | `server/tests/clientes.test.ts`        |
| CP-21 | Cliente duplicado por RFC se rechaza con 409                            | `server/tests/clientes.test.ts`        |
| CP-22 | Almacenista no puede autorizar crédito (403)                            | `server/tests/clientes.test.ts`        |
| CP-23 | Solo admin cambia el crédito de un cliente existente (403 para otros)   | `server/tests/clientes.test.ts`        |
| CP-24 | Cliente con ventas no se desactiva (409)                                | `server/tests/clientes.test.ts`        |
| CP-25 | Admin desactiva y reactiva un cliente sin ventas                        | `server/tests/clientes.test.ts`        |
| CP-26 | Admin da de alta un producto con precios                                | `server/tests/productos.test.ts`       |
| CP-27 | Producto duplicado por código se rechaza con 409                        | `server/tests/productos.test.ts`       |
| CP-28 | Producto duplicado por nombre+categoría se rechaza con 409              | `server/tests/productos.test.ts`       |
| CP-29 | Validación 400: nombre faltante                                         | `server/tests/productos.test.ts`       |
| CP-30 | Admin desactiva un producto                                             | `server/tests/productos.test.ts`       |
| CP-31 | Vendedor no puede crear producto (403)                                  | `server/tests/productos.test.ts`       |
| CP-32 | Vender 100 kg deja 400 kg disponibles en el lote                        | `server/tests/ventas.test.ts`          |
| CP-33 | Vender más de lo disponible se rechaza con 409 y no altera el stock     | `server/tests/ventas.test.ts`          |
| CP-34 | PEPS sugiere el lote más antiguo y la venta lo consume primero          | `server/tests/ventas.test.ts`          |
| CP-35 | Un pago parcial deja saldo pendiente en la venta                        | `server/tests/pagos.test.ts`           |
| CP-36 | El pago final liquida la venta y no admite sobrepagos                   | `server/tests/pagos.test.ts`           |
| CP-37 | Una venta de contado se liquida al momento                              | `server/tests/pagos.test.ts`           |
| CP-38 | Cliente con ventas no se puede desactivar (409)                         | `server/tests/pagos-proveedor.test.ts` |
| CP-39 | Cliente sin ventas sí se puede desactivar                               | `server/tests/pagos-proveedor.test.ts` |
| CP-40 | Cliente con datos fiscales completos se guarda correctamente            | `server/tests/pagos-proveedor.test.ts` |
| CP-41 | Generar factura para una venta sin proveedor configurado devuelve error | `server/tests/pagos-proveedor.test.ts` |
| CP-42 | Facturar una venta inexistente devuelve 404                             | `server/tests/pagos-proveedor.test.ts` |
| CP-43 | Endpoint de webhook de pagos existe y responde                          | `server/tests/pagos-proveedor.test.ts` |
| CP-44 | Cliente que llama a una ruta de bodega recibe 403                       | `server/tests/permisos.test.ts`        |
| CP-45 | Cliente solo puede consultar el catálogo y su propia cuenta             | `server/tests/permisos.test.ts`        |
| CP-46 | Agricultor solo puede consultar la cuenta de su proveedor               | `server/tests/permisos.test.ts`        |
| CP-47 | Solo el administrador administra usuarios                               | `server/tests/permisos.test.ts`        |
| CP-48 | No se puede vender un lote vencido (409)                                | `server/tests/operacion.test.ts`       |
| CP-49 | Venta a crédito con fecha límite pasada pasa a "vencido"                | `server/tests/operacion.test.ts`       |
| CP-50 | Corte de caja no se puede cerrar dos veces el mismo día (409)           | `server/tests/operacion.test.ts`       |
| CP-51 | `hoy()` devuelve la fecha fija configurada                              | `server/tests/reloj.test.ts`           |
| CP-52 | `ahora()` devuelve la fecha fija con hora UTC                           | `server/tests/reloj.test.ts`           |
| CP-53 | `esHoy()` devuelve true para la fecha fija                              | `server/tests/reloj.test.ts`           |
| CP-54 | `esHoy()` devuelve false para otra fecha                                | `server/tests/reloj.test.ts`           |
| CP-55 | `esPasada()` devuelve true para fecha anterior                          | `server/tests/reloj.test.ts`           |
| CP-56 | `esPasada()` devuelve false para hoy y fechas futuras                   | `server/tests/reloj.test.ts`           |
| CP-57 | `diasEntre()` calcula días entre dos fechas                             | `server/tests/reloj.test.ts`           |
| CP-58 | `limpiarFechaFija()` restaura el comportamiento basado en el reloj real | `server/tests/reloj.test.ts`           |

## Resumen

- **Total de casos de prueba:** 58
- **Archivos de prueba:** 15
- **Dominios cubiertos:** Autenticación, Flujo completo, Lotes, Proveedores, Clientes, Productos, Ventas, Pagos, Pagos-proveedor, Permisos, Operación, Reloj
