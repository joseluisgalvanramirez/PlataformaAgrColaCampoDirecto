import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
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

describe("Ventas, PEPS y control de stock (CP-32, CP-33, CP-34)", () => {
  beforeEach(async () => {
    await resetYSeed();
    establecerFecha("2026-03-03");
  });

  it("CP-32 · vender 100 kg deja 400 kg disponibles en el lote", async () => {
    const lote = await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.cajero);

    const respuesta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        items: [{ productoId: IDS.producto, cantidad: 100 }],
      });

    expect(respuesta.status).toBe(201);
    expect(respuesta.body.venta.total).toBe(4500); // 100 kg × 45 (precio mayoreo)
    expect(respuesta.body.venta.items[0].cantidad).toBe(100);
    expect(respuesta.body.venta.items[0].loteId).toBe(lote.id);

    expect(await disponibleDeLote(lote.id)).toBe(400);

    const movimientos = await pool.query(
      `SELECT tipo, cantidad::float8 AS cantidad FROM movimientos WHERE lote_id = $1 AND tipo = 'salida'`,
      [lote.id],
    );
    expect(movimientos.rows).toHaveLength(1);
    expect(Number(movimientos.rows[0].cantidad)).toBe(100);
  });

  it("CP-33 · vender más de lo disponible se rechaza con 409 y no altera el stock", async () => {
    const lote = await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.cajero);

    const respuesta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        items: [{ productoId: IDS.producto, cantidad: 900 }],
      });

    expect(respuesta.status).toBe(409);
    expect(respuesta.body.error.codigo).toBe("CONFLICT");
    expect(respuesta.body.error.mensaje).toContain("stock suficiente");

    // La transacción se revierte: el inventario no cambia.
    expect(await disponibleDeLote(lote.id)).toBe(500);

    const ventas = await pool.query(`SELECT COUNT(*)::int AS total FROM ventas`);
    expect(Number(ventas.rows[0].total)).toBe(0);
  });

  it("CP-34 · PEPS sugiere el lote más antiguo y la venta lo consume primero", async () => {
    const loteReciente = await crearLoteTest({
      codigo: "LT-010326-AAA",
      cantidad: 300,
      fechaCaducidad: addDays(hoy(), 48),
      fechaRecepcion: addDays(hoy(), -1),
    });
    const loteAntiguo = await crearLoteTest({
      codigo: "LT-020326-BBB",
      cantidad: 200,
      fechaCaducidad: addDays(hoy(), 2),
      fechaRecepcion: addDays(hoy(), -2),
    });

    const token = await tokenDe(CORREOS.cajero);

    const sugerencia = await request(app)
      .get(`/inventario/sugerido/${IDS.producto}`)
      .set("Authorization", `Bearer ${token}`);

    expect(sugerencia.status).toBe(200);
    expect(sugerencia.body.sugiere).toBe(true);
    expect(sugerencia.body.lote.id).toBe(loteAntiguo.id);
    expect(sugerencia.body.lote.codigo).toBe("LT-020326-BBB");

    // La venta toma primero el lote que expira antes (PEPS).
    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        items: [{ productoId: IDS.producto, cantidad: 100 }],
      });

    expect(venta.status).toBe(201);
    expect(venta.body.venta.items[0].loteId).toBe(loteAntiguo.id);
    expect(await disponibleDeLote(loteAntiguo.id)).toBe(100);
    expect(await disponibleDeLote(loteReciente.id)).toBe(300);
  });

  it("rechaza el precio unitario manual enviado por un vendedor", async () => {
    await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.vendedor);

    const respuesta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        items: [{ productoId: IDS.producto, cantidad: 10, precioUnitario: 30 }],
      });

    expect(respuesta.status).toBe(403);
    expect(respuesta.body.error.codigo).toBe("FORBIDDEN");
  });

  it("requiere un motivo para el precio manual del administrador", async () => {
    await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.admin);

    const respuesta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        items: [{ productoId: IDS.producto, cantidad: 10, precioUnitario: 30 }],
      });

    expect(respuesta.status).toBe(422);
    expect(respuesta.body.error.codigo).toBe("UNPROCESSABLE_ENTITY");
    expect(respuesta.body.error.mensaje).toContain("motivo");
  });

  it("registra el precio manual, al administrador y el motivo en el movimiento", async () => {
    const lote = await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.admin);

    const respuesta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        items: [{ productoId: IDS.producto, cantidad: 10, precioUnitario: 30 }],
        motivoPrecioManual: "Ajuste autorizado por promoción",
      });

    expect(respuesta.status).toBe(201);
    expect(respuesta.body.venta.total).toBe(300);

    const movimiento = await pool.query(
      `SELECT nota, usuario_id FROM movimientos WHERE lote_id = $1 AND tipo = 'salida'`,
      [lote.id],
    );
    expect(movimiento.rows).toHaveLength(1);
    expect(movimiento.rows[0].usuario_id).toBe(IDS.admin);
    expect(movimiento.rows[0].nota).toContain("30.00 por unidad");
    expect(movimiento.rows[0].nota).toContain("Admin Test");
    expect(movimiento.rows[0].nota).toContain("Ajuste autorizado por promoción");
  });

  it("rechaza un precio manual inferior al costo del lote", async () => {
    await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.admin);

    const respuesta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        items: [{ productoId: IDS.producto, cantidad: 10, precioUnitario: 19.99 }],
        motivoPrecioManual: "Ajuste autorizado",
      });

    expect(respuesta.status).toBe(422);
    expect(respuesta.body.error.codigo).toBe("UNPROCESSABLE_ENTITY");
    expect(respuesta.body.error.mensaje).toContain("precio de compra");
  });

  it("el crédito del cliente superior al límite se rechaza con 422", async () => {
    await crearLoteTest({ cantidad: 3000 });
    const token = await tokenDe(CORREOS.cajero);

    const primera = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "credito",
        items: [{ productoId: IDS.producto, cantidad: 1000 }],
      });

    // 1000 kg × 45 = 45,000; el límite del cliente es 100,000 → aún cabe.
    expect(primera.status).toBe(201);

    const exceso = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "credito",
        items: [{ productoId: IDS.producto, cantidad: 1500 }],
      });

    // 45,000 + 67,500 = 112,500 > 100,000 → el crédito no alcanza.
    expect(exceso.status).toBe(422);
    expect(exceso.body.error.codigo).toBe("UNPROCESSABLE_ENTITY");
    expect(exceso.body.error.detalles.disponible).toBe(55000);
  });

  it("un cliente sin crédito autorizado no puede comprar a crédito", async () => {
    await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.cajero);

    const respuesta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.clienteSinCredito,
        condicion: "credito",
        items: [{ productoId: IDS.producto, cantidad: 10 }],
      });

    expect(respuesta.status).toBe(422);
    expect(respuesta.body.error.codigo).toBe("UNPROCESSABLE_ENTITY");
  });
});
