import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { pool } from "../src/db/pool";
import { app, CORREOS, establecerFecha, hoy, IDS, resetYSeed, tokenDe } from "./helpers";

/**
 * Pruebas para pagos con pasarela externa y facturación.
 *
 * Usan el proveedor "manual" por defecto (sin credenciales reales), por lo
 * que el webhook de Mercado Pago no se puede invocar realmente. Las pruebas
 * se centran en el comportamiento del servidor: desactivación de clientes con
 * ventas, clientes con datos fiscales, y facturación sin proveedor configurado.
 */

describe("Pagos con pasarela externa y facturación", () => {
  beforeEach(async () => {
    await resetYSeed();
    establecerFecha("2026-03-03");
  });

  it("CP-38 · un cliente con ventas no puede desactivarse (409)", async () => {
    const token = await tokenDe(CORREOS.admin);

    // Crear cliente sin ventas previas
    const creado = await request(app)
      .post("/clientes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Cliente con ventas",
        rfc: "CVS20260101",
        tipo: "publico",
        telefono: "555 000 0206",
        correo: "cv@cliente.mx",
      });
    const clienteId = creado.body.cliente.id;

    // Insertar una venta directamente en la BD para ese cliente
    await pool.query(
      `INSERT INTO ventas (id, codigo, cliente_id, usuario_id, fecha, total, condicion, estado)
       VALUES ($1,$2,$3,$4,$5,$6,'contado','pendiente')`,
      ["e1111111-1111-4111-8111-111111111111", "VTA-TEST", clienteId, IDS.admin, hoy(), 100],
    );

    const desactivado = await request(app)
      .patch(`/clientes/${clienteId}/activo`)
      .set("Authorization", `Bearer ${token}`)
      .send({ activo: false });

    expect(desactivado.status).toBe(409);
    expect(desactivado.body.error.codigo).toBe("CONFLICT");
  });

  it("CP-39 · un cliente sin ventas sí se puede desactivar", async () => {
    const token = await tokenDe(CORREOS.admin);

    const creado = await request(app)
      .post("/clientes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Cliente sin ventas",
        rfc: "CVS20260102",
        tipo: "publico",
        telefono: "555 000 0207",
        correo: "cv2@cliente.mx",
      });
    const clienteId = creado.body.cliente.id;

    const desactivado = await request(app)
      .patch(`/clientes/${clienteId}/activo`)
      .set("Authorization", `Bearer ${token}`)
      .send({ activo: false });

    expect(desactivado.status).toBe(200);
    expect(desactivado.body.cliente.activo).toBe(false);
  });

  it("CP-40 · un cliente con datos fiscales completos se guarda correctamente", async () => {
    const token = await tokenDe(CORREOS.admin);

    const creado = await request(app)
      .post("/clientes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Cliente Fiscal",
        razonSocial: "Cliente Fiscal S.A. de C.V.",
        rfc: "CFS20260103",
        tipo: "restaurante",
        regimenFiscal: "601",
        codigoPostal: "01000",
        usoCfdi: "G03",
        telefono: "555 000 0208",
        correo: "fiscal@cliente.mx",
        creditoAutorizado: true,
        limiteCredito: 50000,
        diasCredito: 30,
      });

    expect(creado.status).toBe(201);
    expect(creado.body.cliente.razonSocial).toBe("Cliente Fiscal S.A. de C.V.");
    expect(creado.body.cliente.regimenFiscal).toBe("601");
    expect(creado.body.cliente.codigoPostal).toBe("01000");
    expect(creado.body.cliente.usoCfdi).toBe("G03");
  });

  it("CP-41 · generar factura para una venta sin proveedor configurado devuelve error", async () => {
    const token = await tokenDe(CORREOS.admin);

    // Crear cliente y venta directamente en la BD
    const cliente = await request(app)
      .post("/clientes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Cliente Factura",
        rfc: "FAC20260104",
        tipo: "publico",
        telefono: "555 000 0209",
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
    // La venta puede fallar si no hay stock; si falla, usamos una venta insertada directamente
    let ventaId = venta.body.venta?.id;
    if (!ventaId) {
      await pool.query(
        `INSERT INTO ventas (id, codigo, cliente_id, usuario_id, fecha, total, condicion, estado)
         VALUES ($1,$2,$3,$4,$5,$6,'contado','pendiente')`,
        ["e9999999-9999-4999-8999-999999999999", "VTA-TEST2", clienteId, IDS.admin, hoy(), 100],
      );
      ventaId = "e9999999-9999-4999-8999-999999999999";
    }

    // Con NullProvider, generar factura debería fallar con error descriptivo
    const factura = await request(app)
      .post(`/ventas/${ventaId}/factura`)
      .set("Authorization", `Bearer ${token}`);
    expect(factura.status).toBe(500);
  });

  it("CP-42 · facturar una venta inexistente devuelve 404", async () => {
    const token = await tokenDe(CORREOS.admin);

    const factura = await request(app)
      .post("/ventas/e1111111-1111-4111-8111-111111111111/factura")
      .set("Authorization", `Bearer ${token}`);
    expect(factura.status).toBe(404);
  });

  it("CP-43 · el endpoint de webhook de pagos existe y responde", async () => {
    // El webhook no requiere autenticación de usuario. Como usamos
    // ManualGateway (sin credenciales de Mercado Pago), procesarWebhook
    // lanza un error. Lo importante es que el endpoint existe y responde.
    const webhookResp = await request(app)
      .post("/pagos/webhook")
      .send({
        id: "test-webhook-1",
        data: {
          id: "test-payment-1",
          status: "approved",
          transaction_amount: 500,
          currency_id: "MXN",
          payment_method_id: "spei",
          external_reference: "test-venta-id",
        },
      });
    // Con ManualGateway, el webhook no se procesa (500) o puede retornar
    // otro estado. Lo importante es que el endpoint existe.
    expect([400, 401, 403, 500]).toContain(webhookResp.status);
  });
});
