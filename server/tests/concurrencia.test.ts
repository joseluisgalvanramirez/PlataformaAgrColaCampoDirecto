import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { pool } from "../src/db/pool";
import { app, CORREOS, crearLoteTest, disponibleDeLote, IDS, resetYSeed, tokenDe } from "./helpers";

describe("Concurrencia de ventas", () => {
  beforeEach(async () => {
    await resetYSeed();
  });

  it("dos ventas simultáneas del mismo lote nunca dejan stock negativo", async () => {
    const lote = await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.cajero);

    const body = {
      clienteId: IDS.cliente,
      condicion: "contado" as const,
      items: [{ productoId: IDS.producto, cantidad: 400 }],
    };

    // Las dos ventas compiten por las mismas filas (SELECT ... FOR UPDATE).
    const [primera, segunda] = await Promise.all([
      request(app).post("/ventas").set("Authorization", `Bearer ${token}`).send(body),
      request(app).post("/ventas").set("Authorization", `Bearer ${token}`).send(body),
    ]);

    const estados = [primera.status, segunda.status].sort();
    expect(estados).toEqual([201, 409]);

    const disponible = await disponibleDeLote(lote.id);
    expect(disponible).toBe(100);
    expect(disponible).toBeGreaterThanOrEqual(0);

    // La base nunca queda con inventario negativo.
    const negativos = await pool.query(
      `SELECT COUNT(*)::int AS total FROM lotes WHERE cantidad_disponible < 0`,
    );
    expect(Number(negativos.rows[0].total)).toBe(0);

    // Solo queda registrada la venta que fue aceptada.
    const ventas = await pool.query(
      `SELECT COUNT(*)::int AS total FROM ventas WHERE estado <> 'cancelado'`,
    );
    expect(Number(ventas.rows[0].total)).toBe(1);

    const detalle = await pool.query(
      `SELECT COALESCE(SUM(cantidad), 0)::float8 AS total FROM detalle_venta`,
    );
    expect(Number(detalle.rows[0].total)).toBe(400);
  });

  it("dos ventas simultáneas del mismo lote con stock suficiente se completan", async () => {
    const lote = await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.cajero);

    const body = {
      clienteId: IDS.cliente,
      condicion: "contado" as const,
      items: [{ productoId: IDS.producto, cantidad: 200 }],
    };

    const respuestas = await Promise.all([
      request(app).post("/ventas").set("Authorization", `Bearer ${token}`).send(body),
      request(app).post("/ventas").set("Authorization", `Bearer ${token}`).send(body),
    ]);

    expect(respuestas.every((respuesta) => respuesta.status === 201)).toBe(true);
    expect(await disponibleDeLote(lote.id)).toBe(100);
  });
});
