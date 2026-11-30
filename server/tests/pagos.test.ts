import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { pool } from "../src/db/pool";
import { app, CORREOS, crearLoteTest, IDS, resetYSeed, tokenDe } from "./helpers";

describe("Pagos de cliente (CP-35, CP-36, CP-37)", () => {
  beforeEach(async () => {
    await resetYSeed();
    await crearLoteTest({ cantidad: 500 });
  });

  it("CP-35 · un pago parcial deja saldo pendiente en la venta", async () => {
    const token = await tokenDe(CORREOS.cajero);

    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "credito",
        items: [{ productoId: IDS.producto, cantidad: 100 }],
      });

    expect(venta.status).toBe(201);
    expect(venta.body.venta.total).toBe(4500);
    expect(venta.body.venta.estado).toBe("pendiente");
    expect(venta.body.venta.saldo).toBe(4500);

    const pago = await request(app)
      .post("/pagos")
      .set("Authorization", `Bearer ${token}`)
      .send({ ventaId: venta.body.venta.id, monto: 2000, metodo: "spei" });

    expect(pago.status).toBe(201);
    expect(pago.body.pago.monto).toBe(2000);
    expect(pago.body.pago.tipo).toBe("parcial");
    expect(pago.body.venta.estado).toBe("parcial");
    expect(pago.body.venta.pagado).toBe(2000);
    expect(pago.body.venta.saldo).toBe(2500);

    const enBase = await pool.query(
      `SELECT estado, total::float8 AS total FROM ventas WHERE id = $1`,
      [venta.body.venta.id],
    );
    expect(enBase.rows[0].estado).toBe("parcial");

    // El saldo sigue disponible en la cuenta del cliente.
    const cuenta = await request(app)
      .get(`/clientes/mi-cuenta?clienteId=${IDS.cliente}`)
      .set("Authorization", `Bearer ${token}`);
    expect(cuenta.body.resumen.saldo).toBe(2500);
  });

  it("CP-36 · el pago final liquida la venta y no admite sobrepagos", async () => {
    const token = await tokenDe(CORREOS.cajero);

    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "credito",
        items: [{ productoId: IDS.producto, cantidad: 100 }],
      });

    await request(app)
      .post("/pagos")
      .set("Authorization", `Bearer ${token}`)
      .send({ ventaId: venta.body.venta.id, monto: 2000, metodo: "spei" });

    const sobrepago = await request(app)
      .post("/pagos")
      .set("Authorization", `Bearer ${token}`)
      .send({ ventaId: venta.body.venta.id, monto: 3000, metodo: "efectivo" });
    expect(sobrepago.status).toBe(422);
    expect(sobrepago.body.error.codigo).toBe("UNPROCESSABLE_ENTITY");

    const final = await request(app)
      .post("/pagos")
      .set("Authorization", `Bearer ${token}`)
      .send({ ventaId: venta.body.venta.id, monto: 2500, metodo: "efectivo" });
    expect(final.status).toBe(201);
    expect(final.body.venta.estado).toBe("pagado");
    expect(final.body.venta.saldo).toBe(0);

    const repetido = await request(app)
      .post("/pagos")
      .set("Authorization", `Bearer ${token}`)
      .send({ ventaId: venta.body.venta.id, monto: 100, metodo: "efectivo" });
    expect(repetido.status).toBe(409);
  });

  it("CP-37 · una venta de contado se liquida al momento", async () => {
    const token = await tokenDe(CORREOS.cajero);

    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        metodo: "efectivo",
        items: [{ productoId: IDS.producto, cantidad: 50 }],
      });

    expect(venta.status).toBe(201);
    expect(venta.body.venta.estado).toBe("pagado");
    expect(venta.body.venta.saldo).toBe(0);
    expect(venta.body.venta.pago.monto).toBe(2250);
  });
});
