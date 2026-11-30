import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { pool } from "../src/db/pool";
import { app, CORREOS, establecerFecha, hoy, IDS, resetYSeed, tokenDe } from "./helpers";
import { addDays } from "../src/lib/serialize";

describe("Recepción de producto (CP-12, CP-13, CP-14)", () => {
  beforeEach(async () => {
    await resetYSeed();
    establecerFecha("2026-03-03");
  });

  it("CP-12 · una entrada de 500 kg crea el lote con 500 kg disponibles", async () => {
    const token = await tokenDe(CORREOS.almacenista);

    const respuesta = await request(app)
      .post("/lotes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        productoId: IDS.producto,
        proveedorId: IDS.proveedor,
        calidad: "primera",
        ubicacion: "A-01",
        fechaCosecha: addDays(hoy(), -2),
        fechaCaducidad: addDays(hoy(), 17),
        cantidad: 500,
        precioCompra: 20,
        formaPagoProveedor: "plazo",
      });

    expect(respuesta.status).toBe(201);
    expect(respuesta.body.lote.cantidadRecibida).toBe(500);
    expect(respuesta.body.lote.cantidadDisponible).toBe(500);
    expect(respuesta.body.lote.merma).toBe(0);
    expect(respuesta.body.lote.codigo).toMatch(/^LT-\d{6}-[A-Z0-9]{3}$/);

    const loteId = respuesta.body.lote.id as string;

    const movimientos = await pool.query(
      `SELECT tipo, cantidad::float8 AS cantidad FROM movimientos WHERE lote_id = $1 ORDER BY tipo`,
      [loteId],
    );
    expect(movimientos.rows).toHaveLength(1);
    expect(movimientos.rows[0].tipo).toBe("entrada");
    expect(Number(movimientos.rows[0].cantidad)).toBe(500);

    // Forma de pago "plazo": se genera un pago pendiente al proveedor.
    expect(respuesta.body.lote.pagoProveedor).not.toBeNull();
    expect(respuesta.body.lote.pagoProveedor.monto).toBe(10000);
    expect(respuesta.body.lote.pagoProveedor.estado).toBe("pendiente");
  });

  it("CP-13 · en consignación no se genera pago al proveedor", async () => {
    const token = await tokenDe(CORREOS.almacenista);

    const respuesta = await request(app)
      .post("/lotes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        productoId: IDS.producto,
        proveedorId: IDS.proveedor,
        calidad: "primera",
        cantidad: 500,
        precioCompra: 20,
        formaPagoProveedor: "consignacion",
      });

    expect(respuesta.status).toBe(201);
    expect(respuesta.body.lote.cantidadDisponible).toBe(500);
    expect(respuesta.body.lote.pagoProveedor).toBeNull();

    const pagos = await pool.query(
      `SELECT COUNT(*)::int AS total FROM pagos_proveedores WHERE lote_id = $1`,
      [respuesta.body.lote.id],
    );
    expect(Number(pagos.rows[0].total)).toBe(0);
  });

  it("CP-14 · la calidad y la cantidad se validan con zod", async () => {
    const token = await tokenDe(CORREOS.almacenista);

    const invalida = await request(app)
      .post("/lotes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        productoId: IDS.producto,
        proveedorId: IDS.proveedor,
        calidad: "cuarta",
        cantidad: 500,
        precioCompra: 20,
        formaPagoProveedor: "plazo",
      });

    expect(invalida.status).toBe(400);
    expect(invalida.body.error.codigo).toBe("BAD_REQUEST");
  });
});
