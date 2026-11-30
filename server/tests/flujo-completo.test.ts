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

/**
 * Flujo completo del Segundo Avance (CP-04 … CP-11).
 *
 * Recorre el mismo camino que la interfaz: recepción de aguacate, venta a
 * crédito a Restaurante Ocaso, rechazos de stock/crédito, pago parcial, corte
 * de caja, control de acceso por rol y concurrencia de ventas.
 */
describe("Flujo completo de operación (CP-04 … CP-11)", () => {
  beforeEach(async () => {
    await resetYSeed();
    establecerFecha("2026-03-03");
  });

  it("CP-04 · un cliente no puede consultar usuarios ni cortes de caja (403)", async () => {
    const token = await tokenDe(CORREOS.cliente);

    const usuarios = await request(app).get("/usuarios").set("Authorization", `Bearer ${token}`);
    expect(usuarios.status).toBe(403);
    expect(usuarios.body.error.codigo).toBe("FORBIDDEN");

    const cortes = await request(app).get("/cortes").set("Authorization", `Bearer ${token}`);
    expect(cortes.status).toBe(403);
    expect(cortes.body.error.codigo).toBe("FORBIDDEN");

    // El cliente sí puede consultar el catálogo de su portal.
    const catalogo = await request(app).get("/catalogo").set("Authorization", `Bearer ${token}`);
    expect(catalogo.status).toBe(200);
  });

  it("CP-05 · el almacenista recibe 500 kg de aguacate y se registra la entrada", async () => {
    const token = await tokenDe(CORREOS.almacenista);

    const respuesta = await request(app)
      .post("/lotes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        productoId: IDS.producto,
        proveedorId: IDS.proveedor,
        calidad: "primera",
        ubicacion: "A-04 · CF2",
        fechaCosecha: addDays(hoy(), -2),
        fechaCaducidad: addDays(hoy(), 17),
        cantidad: 500,
        precioCompra: 48,
        formaPagoProveedor: "consignacion",
      });

    expect(respuesta.status).toBe(201);
    expect(respuesta.body.lote.codigo).toMatch(/^LT-\d{6}-/);
    expect(respuesta.body.lote.cantidadRecibida).toBe(500);
    expect(respuesta.body.lote.cantidadDisponible).toBe(500);

    const loteId = respuesta.body.lote.id as string;
    expect(await disponibleDeLote(loteId)).toBe(500);

    const movimientos = await pool.query(
      `SELECT tipo, cantidad::float8 AS cantidad
         FROM movimientos
        WHERE lote_id = $1`,
      [loteId],
    );
    expect(movimientos.rows).toHaveLength(1);
    expect(movimientos.rows[0].tipo).toBe("entrada");
    expect(Number(movimientos.rows[0].cantidad)).toBe(500);

    // El inventario lo refleja para el resto de la operación.
    const inventario = await request(app)
      .get("/inventario")
      .set("Authorization", `Bearer ${token}`);
    expect(inventario.status).toBe(200);
    expect(inventario.body.productos[0].totalDisponible).toBe(500);
  });

  it("CP-06 · el vendedor vende 100 kg a crédito a Restaurante Ocaso: quedan 400 kg y saldo", async () => {
    const lote = await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.vendedor);

    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.clienteRestaurante,
        condicion: "credito",
        items: [{ productoId: IDS.producto, cantidad: 100 }],
      });

    expect(venta.status).toBe(201);
    expect(venta.body.venta.codigo).toMatch(/^VTA-/);
    expect(venta.body.venta.total).toBe(4800); // 100 kg × 48 (precio restaurante)
    expect(venta.body.venta.estado).toBe("pendiente");
    expect(venta.body.venta.saldo).toBe(4800);
    expect(await disponibleDeLote(lote.id)).toBe(400);

    const cuenta = await request(app)
      .get(`/clientes/mi-cuenta?clienteId=${IDS.clienteRestaurante}`)
      .set("Authorization", `Bearer ${token}`);
    expect(cuenta.status).toBe(200);
    expect(cuenta.body.cliente.nombre).toBe("Restaurante Ocaso");
    expect(cuenta.body.resumen.saldo).toBe(4800);
    expect(cuenta.body.ventas[0].estado).toBe("pendiente");
  });

  it("CP-07 · vender más de lo disponible se rechaza con 409 sin tocar el stock", async () => {
    const lote = await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.vendedor);

    const respuesta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.clienteRestaurante,
        condicion: "contado",
        items: [{ productoId: IDS.producto, cantidad: 900 }],
      });

    expect(respuesta.status).toBe(409);
    expect(respuesta.body.error.codigo).toBe("CONFLICT");
    expect(respuesta.body.error.mensaje).toContain("stock suficiente");
    expect(await disponibleDeLote(lote.id)).toBe(500);

    const ventas = await pool.query(`SELECT COUNT(*)::int AS total FROM ventas`);
    expect(Number(ventas.rows[0].total)).toBe(0);
  });

  it("CP-08 · exceder el límite de crédito se rechaza con 422", async () => {
    await crearLoteTest({ cantidad: 2000 });
    const token = await tokenDe(CORREOS.vendedor);

    const primera = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.clienteRestaurante,
        condicion: "credito",
        items: [{ productoId: IDS.producto, cantidad: 1000 }],
      });
    // 1000 kg × 48 = 48,000; el límite de Ocaso es 50,000.
    expect(primera.status).toBe(201);

    const exceso = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.clienteRestaurante,
        condicion: "credito",
        items: [{ productoId: IDS.producto, cantidad: 100 }],
      });

    // 48,000 + 4,800 = 52,800 > 50,000 → no alcanza el crédito.
    expect(exceso.status).toBe(422);
    expect(exceso.body.error.codigo).toBe("UNPROCESSABLE_ENTITY");
    expect(exceso.body.error.detalles.disponible).toBe(2000);

    const ventas = await pool.query(`SELECT COUNT(*)::int AS total FROM ventas`);
    expect(Number(ventas.rows[0].total)).toBe(1);
  });

  it("CP-09 · el pago parcial deja la venta en estado parcial y con saldo correcto", async () => {
    await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.vendedor);

    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.clienteRestaurante,
        condicion: "credito",
        items: [{ productoId: IDS.producto, cantidad: 100 }],
      });
    expect(venta.status).toBe(201);

    const pago = await request(app).post("/pagos").set("Authorization", `Bearer ${token}`).send({
      ventaId: venta.body.venta.id,
      monto: 2000,
      metodo: "spei",
    });

    expect(pago.status).toBe(201);
    expect(pago.body.pago.tipo).toBe("parcial");
    expect(pago.body.venta.estado).toBe("parcial");
    expect(pago.body.venta.pagado).toBe(2000);
    expect(pago.body.venta.saldo).toBe(2800);

    const enBase = await pool.query(
      `SELECT estado, total::float8 AS total FROM ventas WHERE id = $1`,
      [venta.body.venta.id],
    );
    expect(enBase.rows[0].estado).toBe("parcial");
    expect(Number(enBase.rows[0].total)).toBe(4800);
  });

  it("CP-10 · el cajero cierra la caja del día y no puede cerrarla dos veces", async () => {
    await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.cajero);

    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        metodo: "efectivo",
        items: [{ productoId: IDS.producto, cantidad: 10 }],
      });
    expect(venta.status).toBe(201);
    expect(venta.body.venta.estado).toBe("pagado");

    const corte = await request(app)
      .post("/cortes")
      .set("Authorization", `Bearer ${token}`)
      .send({ efectivoEsperado: 450 });

    expect(corte.status).toBe(201);
    expect(corte.body.corte.totalesPorMetodo.efectivo).toBe(450);
    expect(corte.body.corte.totalCaja).toBe(450);
    expect(corte.body.corte.diferencia).toBe(0);

    const repetido = await request(app)
      .post("/cortes")
      .set("Authorization", `Bearer ${token}`)
      .send({ efectivoEsperado: 450 });

    expect(repetido.status).toBe(409);
    expect(repetido.body.error.codigo).toBe("CONFLICT");
    expect(repetido.body.error.mensaje).toContain("Ya existe un corte");

    const listado = await request(app).get("/cortes").set("Authorization", `Bearer ${token}`);
    expect(listado.body.cortes).toHaveLength(1);
  });

  it("CP-11 · dos ventas simultáneas del mismo lote nunca dejan stock negativo", async () => {
    const lote = await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.vendedor);

    const body = {
      clienteId: IDS.clienteRestaurante,
      condicion: "contado" as const,
      items: [{ productoId: IDS.producto, cantidad: 400 }],
    };

    const [primera, segunda] = await Promise.all([
      request(app).post("/ventas").set("Authorization", `Bearer ${token}`).send(body),
      request(app).post("/ventas").set("Authorization", `Bearer ${token}`).send(body),
    ]);

    expect([primera.status, segunda.status].sort()).toEqual([201, 409]);
    expect(await disponibleDeLote(lote.id)).toBe(100);

    const negativos = await pool.query(
      `SELECT COUNT(*)::int AS total FROM lotes WHERE cantidad_disponible < 0`,
    );
    expect(Number(negativos.rows[0].total)).toBe(0);
  });
});
