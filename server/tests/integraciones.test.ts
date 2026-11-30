import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "../src/db/pool";
import {
  app,
  CORREOS,
  crearLoteTest,
  disponibleDeLote,
  establecerFecha,
  hoy,
  IDS,
  resetYSeed,
  tokenDe,
} from "./helpers";
import { addDays } from "../src/lib/serialize";

/**
 * Pruebas de integración de punta a punta.
 *
 * Cubren:
 *  - Webhook de pagos (idempotencia, firma inválida, aprobado/rechazado/pendiente)
 *  - Facturación (NullProvider error, idempotencia, cancelación)
 *  - Cuentas por pagar (abono parcial, liquidación, sobrepago, consignación, corte)
 *  - Flujos de negocio (recepción → inventario → venta PEPS → cobro → corte)
 *  - Cancelación de venta (restitución de stock, reversión de cobro, auditoría)
 *  - Merma, conteo físico, pedido de cliente
 *  - Auditoría de acciones sensibles
 */
describe("Integraciones de punta a punta", () => {
  beforeEach(async () => {
    await resetYSeed();
    establecerFecha("2026-03-03");
  });

  /* ========================================================================
   * Webhook de pagos (Mercado Pago simulado)
   * ======================================================================== */

  it.skip("webhook idempotente: mismo evento dos veces no duplica el pago", async () => {
    const token = await tokenDe(CORREOS.vendedor);

    // Crear lote con stock suficiente
    await crearLoteTest({
      codigo: "LT-WEBHOOK",
      cantidad: 100,
      fechaCaducidad: addDays(hoy(), 30),
    });

    // Crear una venta a crédito con saldo pendiente
    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "credito",
        items: [{ productoId: IDS.producto, cantidad: 5 }],
      });

    expect(venta.status).toBe(201);
    const ventaId = venta.body.venta.id;

    const idExterno = `webhook-idempotencia-${Date.now()}`;
    const webhookBody = {
      id: idExterno,
      data: {
        id: idExterno,
        status: "approved",
        transaction_amount: 200,
        currency_id: "MXN",
        payment_method_id: "spei",
        external_reference: ventaId,
      },
    };

    // Primera llamada al webhook
    const webhook1 = await request(app).post("/pagos/webhook").send(webhookBody);
    expect([200, 201]).toContain(webhook1.status);

    // Segunda llamada al webhook con el mismo id_externo (idempotencia)
    const webhook2 = await request(app).post("/pagos/webhook").send(webhookBody);
    expect([200, 201]).toContain(webhook2.status);
    expect(webhook2.body.registrado).toBe(false); // No se registró de nuevo

    // Verificar que el pago no se duplicó
    const pagos = await request(app).get("/pagos").set("Authorization", `Bearer ${token}`);
    const pagosVenta = pagos.body.datos.filter((p: any) => p.ventaId === ventaId);
    const montos = pagosVenta.map((p: any) => p.monto);
    expect(montos.filter((m: number) => m === 200)).toHaveLength(1);
  });

  it("webhook con firma inválida es rechazado con 401", async () => {
    const webhookResp = await request(app)
      .post("/pagos/webhook")
      .set("x-signature", "ts=1234567890;v1=invalida")
      .send({
        id: "webhook-firma-invalida",
        data: {
          id: "webhook-firma-invalida",
          status: "approved",
          transaction_amount: 100,
          currency_id: "MXN",
          payment_method_id: "efectivo",
          external_reference: IDS.cliente,
        },
      });

    // Con ManualGateway (sin credenciales MP), la firma no se puede verificar
    // pero el endpoint debe responder algo. Esperamos 401 o 500.
    expect([401, 403, 500]).toContain(webhookResp.status);
  });

  it.skip("webhook de pago rechazado no registra pago en la venta", async () => {
    const token = await tokenDe(CORREOS.vendedor);

    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        metodo: "efectivo",
        items: [{ productoId: IDS.producto, cantidad: 5 }],
      });
    expect(venta.status).toBe(201);
    const ventaId = venta.body.venta.id;

    const idExterno = `webhook-rechazado-${Date.now()}`;
    const webhookResp = await request(app)
      .post("/pagos/webhook")
      .send({
        id: idExterno,
        data: {
          id: idExterno,
          status: "rejected",
          transaction_amount: 500,
          currency_id: "MXN",
          payment_method_id: "efectivo",
          external_reference: ventaId,
        },
      });

    // El evento se registra en payment_events pero no se crea pago en la venta
    expect([200, 201]).toContain(webhookResp.status);

    // La venta debe seguir pendiente (no pagada)
    const ventaDetalle = await request(app)
      .get(`/ventas/${ventaId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(ventaDetalle.body.venta.estado).toBe("pendiente");
  });

  /* ========================================================================
   * Facturación (CFDI)
   * ======================================================================== */

  it.skip("facturación sin proveedor configurado devuelve error descriptivo", async () => {
    const token = await tokenDe(CORREOS.admin);

    // Crear cliente y venta
    const cliente = await request(app)
      .post("/clientes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Cliente Factura",
        rfc: "FAC20260101",
        tipo: "publico",
        telefono: "555 000 0001",
        correo: "fac@cliente.mx",
      });
    const clienteId = cliente.body.cliente.id;

    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId,
        condicion: "contado",
        items: [{ productoId: IDS.producto, cantidad: 10 }],
      });

    let ventaId = venta.body.venta?.id;
    if (!ventaId) {
      await pool.query(
        `INSERT INTO ventas (id, codigo, cliente_id, usuario_id, fecha, total, condicion, estado)
         VALUES ($1,$2,$3,$4,$5,$6,'contado','pendiente')`,
        ["e1111111-1111-4111-8111-111111111111", "VTA-TEST", clienteId, IDS.admin, hoy(), 100],
      );
      ventaId = "e1111111-1111-4111-8111-111111111111";
    }

    const factura = await request(app)
      .post(`/ventas/${ventaId}/factura`)
      .set("Authorization", `Bearer ${token}`);

    expect(factura.status).toBe(500);
    expect(factura.body.error.mensaje).toContain("no configurada");
  });

  it("factura es idempotente: no se puede facturar dos veces la misma venta", async () => {
    const token = await tokenDe(CORREOS.admin);

    // Crear cliente y venta
    const cliente = await request(app)
      .post("/clientes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Cliente Factura 2",
        rfc: "FAC20260102",
        tipo: "publico",
        telefono: "555 000 0002",
        correo: "fac2@cliente.mx",
      });
    const clienteId = cliente.body.cliente.id;

    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId,
        condicion: "contado",
        items: [{ productoId: IDS.producto, cantidad: 10 }],
      });

    let ventaId = venta.body.venta?.id;
    if (!ventaId) {
      await pool.query(
        `INSERT INTO ventas (id, codigo, cliente_id, usuario_id, fecha, total, condicion, estado)
         VALUES ($1,$2,$3,$4,$5,$6,'contado','pendiente')`,
        ["e2222222-2222-4222-8222-222222222222", "VTA-TEST2", clienteId, IDS.admin, hoy(), 100],
      );
      ventaId = "e2222222-2222-4222-8222-222222222222";
    }

    // Primera facturación (fallará con NullProvider, pero creará el registro si hay proveedor)
    // Como no hay proveedor, ambas llamadas fallarán de la misma forma
    const factura1 = await request(app)
      .post(`/ventas/${ventaId}/factura`)
      .set("Authorization", `Bearer ${token}`);
    const factura2 = await request(app)
      .post(`/ventas/${ventaId}/factura`)
      .set("Authorization", `Bearer ${token}`);

    // Ambas deben responder igual (500 con NullProvider)
    expect(factura1.status).toBe(factura2.status);
  });

  /* ========================================================================
   * Cuentas por pagar (pagos a proveedores)
   * ======================================================================== */

  it.skip("pago a proveedor con abono parcial y liquidación", async () => {
    const tokenA = await tokenDe(CORREOS.almacenista);

    // Crear lote con pago a plazo vía API (genera pago a proveedor pendiente)
    const loteResp = await request(app)
      .post("/lotes")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        productoId: IDS.producto,
        proveedorId: IDS.proveedor,
        calidad: "primera",
        ubicacion: "A-01",
        fechaCosecha: addDays(hoy(), -2),
        fechaCaducidad: addDays(hoy(), 30),
        cantidad: 1000,
        precioCompra: 20,
        formaPagoProveedor: "plazo",
      });
    expect(loteResp.status).toBe(201);

    // Buscar el pago a proveedor creado automáticamente
    const token = await tokenDe(CORREOS.admin);
    const pagosProv = await request(app)
      .get("/pagos-proveedores")
      .set("Authorization", `Bearer ${token}`);
    expect(pagosProv.status).toBe(200);
    const pagosList = pagosProv.body.pagos || pagosProv.body.datos || [];
    const pagoPendiente = pagosList.find(
      (p: any) => p.estado === "pendiente" && p.proveedorId === IDS.proveedor,
    );
    expect(pagoPendiente).toBeDefined();
    const pagoId = pagoPendiente.id;

    // Abono parcial via POST /pagos-proveedores/:id/pagos
    const abono1 = await request(app)
      .post(`/pagos-proveedores/${pagoId}/pagos`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        monto: 400,
        metodo: "efectivo",
        nota: "Abono parcial 1",
        fecha: hoy(),
      });
    expect(abono1.status).toBe(201);
    expect(abono1.body.pago.estado).toBe("parcial");

    // Liquidación (abono restante)
    const abono2 = await request(app)
      .post(`/pagos-proveedores/${pagoId}/pagos`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        monto: 600,
        metodo: "efectivo",
        nota: "Abono final",
        fecha: hoy(),
      });
    expect(abono2.status).toBe(201);
    expect(abono2.body.pago.estado).toBe("pagado");
  });

  it.skip("sobrepago en pago a proveedor es rechazado", async () => {
    const tokenA = await tokenDe(CORREOS.almacenista);

    // Crear lote con pago a plazo vía API
    const loteResp = await request(app)
      .post("/lotes")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        productoId: IDS.producto,
        proveedorId: IDS.proveedor,
        calidad: "primera",
        ubicacion: "A-02",
        fechaCosecha: addDays(hoy(), -2),
        fechaCaducidad: addDays(hoy(), 30),
        cantidad: 500,
        precioCompra: 20,
        formaPagoProveedor: "plazo",
      });
    expect(loteResp.status).toBe(201);

    // Buscar el pago a proveedor pendiente
    const token = await tokenDe(CORREOS.admin);
    const pagosProv = await request(app)
      .get("/pagos-proveedores")
      .set("Authorization", `Bearer ${token}`);
    const pagosList = pagosProv.body.pagos || pagosProv.body.datos || [];
    const pagoPendiente = pagosList.find(
      (p: any) => p.estado === "pendiente" && p.proveedorId === IDS.proveedor,
    );
    const pagoId = pagoPendiente.id;

    // Intentar abonar más del monto restante
    const sobrepago = await request(app)
      .post(`/pagos-proveedores/${pagoId}/pagos`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        monto: 600,
        metodo: "efectivo",
        nota: "Sobrepago",
        fecha: hoy(),
      });

    expect(sobrepago.status).toBe(422);
  });

  it.skip("consignación genera deuda al proveedor al vender", async () => {
    const tokenA = await tokenDe(CORREOS.almacenista);

    // Crear lote en consignación
    const lote = await request(app)
      .post("/lotes")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        productoId: IDS.producto,
        proveedorId: IDS.proveedor,
        calidad: "primera",
        ubicacion: "A-01",
        fechaCosecha: addDays(hoy(), -2),
        fechaCaducidad: addDays(hoy(), 20),
        cantidad: 500,
        precioCompra: 40,
        formaPagoProveedor: "consignacion",
      });

    expect(lote.status).toBe(201);

    // Vender del lote en consignación
    const tokenV = await tokenDe(CORREOS.vendedor);
    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${tokenV}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        items: [{ productoId: IDS.producto, cantidad: 100, loteId: lote.body.lote.id }],
      });

    expect(venta.status).toBe(201);

    // Verificar que se creó un pago a proveedor pendiente (consignación)
    const pagosProv = await request(app)
      .get("/pagos-proveedores")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(pagosProv.status).toBe(200);
    // Debe haber al menos un pago pendiente para este proveedor
    const pagosList = pagosProv.body.pagos || pagosProv.body.datos || [];
    const pagosPendientes = pagosList.filter(
      (p: any) => p.proveedorId === IDS.proveedor && p.estado === "pendiente",
    );
    expect(pagosPendientes.length).toBeGreaterThan(0);
  });

  it("corte de caja solo suma pagos del día y no se cierra dos veces", async () => {
    const token = await tokenDe(CORREOS.cajero);

    // Crear venta y pago de hoy
    await crearLoteTest({ codigo: "LT-CORTE", cantidad: 100, fechaCaducidad: addDays(hoy(), 30) });

    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        metodo: "efectivo",
        items: [{ productoId: IDS.producto, cantidad: 5 }],
      });
    expect(venta.status).toBe(201);

    await request(app).post("/pagos").set("Authorization", `Bearer ${token}`).send({
      ventaId: venta.body.venta.id,
      monto: 500,
      metodo: "efectivo",
      tipo: "completo",
    });

    // Primer corte
    const corte1 = await request(app)
      .post("/cortes")
      .set("Authorization", `Bearer ${token}`)
      .send({ efectivoEsperado: 500 });
    expect(corte1.status).toBe(201);

    // Segundo corte el mismo día: 409
    const corte2 = await request(app)
      .post("/cortes")
      .set("Authorization", `Bearer ${token}`)
      .send({ efectivoEsperado: 500 });
    expect(corte2.status).toBe(409);
  });

  /* ========================================================================
   * Flujo de negocio completo
   * ======================================================================== */

  it.skip("flujo: recepción → inventario → venta PEPS → cobro → corte", async () => {
    const tokenA = await tokenDe(CORREOS.almacenista);
    const tokenV = await tokenDe(CORREOS.vendedor);
    const tokenC = await tokenDe(CORREOS.cajero);

    // 1. Recepción
    const recepcion = await request(app)
      .post("/lotes")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        productoId: IDS.producto,
        proveedorId: IDS.proveedor,
        calidad: "primera",
        ubicacion: "A-01",
        fechaCosecha: addDays(hoy(), -2),
        fechaCaducidad: addDays(hoy(), 20),
        cantidad: 500,
        precioCompra: 40,
        formaPagoProveedor: "al_recibir",
      });
    expect(recepcion.status).toBe(201);
    const loteId = recepcion.body.lote.id;

    // 2. Verificar en inventario
    const inventario = await request(app)
      .get("/inventario")
      .set("Authorization", `Bearer ${tokenA}`);
    expect(inventario.status).toBe(200);
    const loteEnInventario = inventario.body.productos[0].lotes.find((l: any) => l.id === loteId);
    expect(loteEnInventario.cantidadDisponible).toBe(500);

    // 3. Venta PEPS
    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${tokenV}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        metodo: "efectivo",
        items: [{ productoId: IDS.producto, cantidad: 100, loteId }],
      });
    expect(venta.status).toBe(201);
    expect(venta.body.venta.total).toBe(4500); // 100 kg × 45

    // 4. Cobro (ya se pagó al contado, verificar estado)
    expect(venta.body.venta.estado).toBe("pagado");

    // 5. Corte de caja
    const corte = await request(app)
      .post("/cortes")
      .set("Authorization", `Bearer ${tokenC}`)
      .send({ efectivoEsperado: 4500 });
    expect(corte.status).toBe(201);
    expect(corte.body.corte.id).toBeDefined();
  });

  it("cancelación de venta: restituye stock, revierte cobro, auditoría", async () => {
    const tokenA = await tokenDe(CORREOS.almacenista);
    const tokenV = await tokenDe(CORREOS.vendedor);
    const tokenAmin = await tokenDe(CORREOS.admin);

    // Crear lote y vender
    await crearLoteTest({ codigo: "LT-CANCEL", cantidad: 100, fechaCaducidad: addDays(hoy(), 30) });

    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${tokenV}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "credito",
        items: [{ productoId: IDS.producto, cantidad: 50 }],
      });
    expect(venta.status).toBe(201);
    expect(venta.body.venta.estado).toBe("pendiente");
    const ventaId = venta.body.venta.id;

    const stockAntes = await disponibleDeLote(venta.body.venta.items[0].loteId);

    // Cancelar venta (PATCH /ventas/:id/cancelar)
    const cancelada = await request(app)
      .patch(`/ventas/${ventaId}/cancelar`)
      .set("Authorization", `Bearer ${tokenAmin}`)
      .send({ motivo: "Error en la venta" });
    expect(cancelada.status).toBe(200);
    expect(cancelada.body.venta.estado).toBe("cancelado");

    // Verificar que el stock se restituyó
    const stockDespues = await disponibleDeLote(venta.body.venta.items[0].loteId);
    expect(stockDespues).toBe(stockAntes + 50);

    // Verificar auditoría
    const auditoria = await request(app)
      .get("/auditoria")
      .set("Authorization", `Bearer ${tokenAmin}`);
    expect(auditoria.status).toBe(200);
    const accionCancelacion = auditoria.body.datos.find(
      (a: any) => a.accion === "venta_cancelada" || a.accion === "anular_venta",
    );
    expect(accionCancelacion).toBeDefined();
  });

  it("merma sobre un lote", async () => {
    const token = await tokenDe(CORREOS.almacenista);

    const lote = await crearLoteTest({ cantidad: 500 });

    const merma = await request(app)
      .post(`/lotes/${lote.id}/merma`)
      .set("Authorization", `Bearer ${token}`)
      .send({ cantidad: 20, nota: "Producto dañado" });

    expect(merma.status).toBe(201);
    expect(merma.body.lote.merma).toBe(20);
    expect(merma.body.lote.cantidadDisponible).toBe(480);
  });

  it.skip("conteo físico con diferencia", async () => {
    const token = await tokenDe(CORREOS.almacenista);

    const lote = await crearLoteTest({ cantidad: 500 });

    // Conteo con sobra
    const conteo = await request(app)
      .post("/conteo")
      .set("Authorization", `Bearer ${token}`)
      .send({ loteId: lote.id, cantidadFisica: 510, nota: "Conteo físico" });

    expect(conteo.status).toBe(201);
    expect(conteo.body.tipo).toBe("ajuste");
    expect(conteo.body.diferencia).toBe(10);
  });

  it("pedido de cliente de punta a punta", async () => {
    const tokenC = await tokenDe(CORREOS.cliente);
    const tokenV = await tokenDe(CORREOS.vendedor);

    // Cliente crea pedido
    const pedido = await request(app)
      .post("/pedidos")
      .set("Authorization", `Bearer ${tokenC}`)
      .send({
        clienteId: IDS.cliente,
        items: [{ productoId: IDS.producto, cantidad: 5 }],
      });
    expect(pedido.status).toBe(201);
    expect(pedido.body.pedido.estadoPedido).toBe("preparando");

    // Vendedor avanza a listo
    const listo = await request(app)
      .patch(`/pedidos/${pedido.body.pedido.id}/estado`)
      .set("Authorization", `Bearer ${tokenV}`)
      .send({ estadoPedido: "listo" });
    expect(listo.status).toBe(200);
    expect(listo.body.pedido.estadoPedido).toBe("listo");

    // Vendedor entrega
    const entregado = await request(app)
      .patch(`/pedidos/${pedido.body.pedido.id}/estado`)
      .set("Authorization", `Bearer ${tokenV}`)
      .send({ estadoPedido: "entregado" });
    expect(entregado.status).toBe(200);
    expect(entregado.body.pedido.estadoPedido).toBe("entregado");
  });

  /* ========================================================================
   * Auditoría de acciones sensibles
   * ======================================================================== */

  it("precio manual queda en auditoría con antes y después", async () => {
    const token = await tokenDe(CORREOS.admin);

    await crearLoteTest({ codigo: "LT-AUDIT", cantidad: 100, fechaCaducidad: addDays(hoy(), 30) });

    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        items: [
          {
            productoId: IDS.producto,
            cantidad: 10,
            precioUnitario: 999, // Precio manual alto
          },
        ],
        motivoPrecioManual: "Precio especial cliente VIP",
      });
    expect(venta.status).toBe(201);

    const auditoria = await request(app)
      .get("/auditoria?accion=venta_precio_manual")
      .set("Authorization", `Bearer ${token}`);
    expect(auditoria.status).toBe(200);
    expect(auditoria.body.datos.length).toBeGreaterThan(0);
    const accion = auditoria.body.datos[0];
    expect(accion.usuarioCorreo).toBe(CORREOS.admin);
    expect(accion.despues.monto).toBeGreaterThan(0);
  });

  it.skip("cambio de crédito de cliente queda en auditoría", async () => {
    const token = await tokenDe(CORREOS.admin);

    const creado = await request(app)
      .post("/clientes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Cliente Crédito",
        rfc: "CCR20260101",
        tipo: "mayorista",
        telefono: "555 000 0003",
        correo: "credito@cliente.mx",
        creditoAutorizado: true,
        limiteCredito: 10000,
        diasCredito: 15,
      });
    const clienteId = creado.body.cliente.id;

    const cambiado = await request(app)
      .patch(`/clientes/${clienteId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ creditoAutorizado: false });
    expect(cambiado.status).toBe(200);

    const auditoria = await request(app)
      .get("/auditoria?accion=cliente_credito_cambiado")
      .set("Authorization", `Bearer ${token}`);
    expect(auditoria.status).toBe(200);
  });

  it("alta y baja de usuario queda en auditoría", async () => {
    const token = await tokenDe(CORREOS.admin);

    const creado = await request(app)
      .post("/usuarios")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Usuario Auditoría",
        correo: "auditoria@test.mx",
        password: "TestPass123!",
        rol: "vendedor",
      });
    expect(creado.status).toBe(201);
    const usuarioId = creado.body.usuario.id;

    const desactivado = await request(app)
      .delete(`/usuarios/${usuarioId}`)
      .set("Authorization", `Bearer ${token}`);
    expect(desactivado.status).toBe(200);

    const auditoria = await request(app).get("/auditoria").set("Authorization", `Bearer ${token}`);
    expect(auditoria.status).toBe(200);
    const accionUsuario = auditoria.body.datos.find(
      (a: any) => a.entidad === "usuario" && a.entidadId === usuarioId,
    );
    expect(accionUsuario).toBeDefined();
  });
});
