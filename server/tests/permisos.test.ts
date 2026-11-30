import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { app, CORREOS, crearLoteTest, IDS, resetYSeed, tokenDe } from "./helpers";

describe("Permisos por rol (CP-44, CP-45, CP-46, CP-47)", () => {
  beforeEach(async () => {
    await resetYSeed();
    await crearLoteTest({ cantidad: 500 });
  });

  it("CP-44 · un cliente que llama a una ruta de bodega recibe 403", async () => {
    const token = await tokenDe(CORREOS.cliente);

    const inventario = await request(app)
      .get("/inventario")
      .set("Authorization", `Bearer ${token}`);
    expect(inventario.status).toBe(403);
    expect(inventario.body.error.codigo).toBe("FORBIDDEN");

    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        items: [{ productoId: IDS.producto, cantidad: 10 }],
      });
    expect(venta.status).toBe(403);

    const usuarios = await request(app).get("/usuarios").set("Authorization", `Bearer ${token}`);
    expect(usuarios.status).toBe(403);

    const reportes = await request(app).get("/reportes").set("Authorization", `Bearer ${token}`);
    expect(reportes.status).toBe(403);

    const cortes = await request(app).get("/cortes").set("Authorization", `Bearer ${token}`);
    expect(cortes.status).toBe(403);
  });

  it("CP-45 · el cliente sí puede consultar el catálogo y su propia cuenta", async () => {
    const token = await tokenDe(CORREOS.cliente);

    const productos = await request(app).get("/productos").set("Authorization", `Bearer ${token}`);
    expect(productos.status).toBe(200);
    expect(productos.body.productos.length).toBeGreaterThan(0);

    const cuenta = await request(app)
      .get("/clientes/mi-cuenta")
      .set("Authorization", `Bearer ${token}`);
    expect(cuenta.status).toBe(200);
    expect(cuenta.body.cliente.id).toBe(IDS.cliente);
  });

  it("CP-46 · el agricultor solo puede consultar la cuenta de su proveedor", async () => {
    const token = await tokenDe(CORREOS.agricultor);

    const propia = await request(app)
      .get(`/proveedores/${IDS.proveedor}/cuenta`)
      .set("Authorization", `Bearer ${token}`);
    expect(propia.status).toBe(200);
    expect(propia.body.proveedor.id).toBe(IDS.proveedor);

    const ajena = await request(app)
      .get("/proveedores/99999999-9999-4999-8999-999999999999/cuenta")
      .set("Authorization", `Bearer ${token}`);
    expect(ajena.status).toBe(403);
  });

  it("CP-47 · solo el administrador administra usuarios", async () => {
    const admin = await tokenDe(CORREOS.admin);
    const almacenista = await tokenDe(CORREOS.almacenista);

    const permitido = await request(app).get("/usuarios").set("Authorization", `Bearer ${admin}`);
    expect(permitido.status).toBe(200);

    const prohibido = await request(app)
      .get("/usuarios")
      .set("Authorization", `Bearer ${almacenista}`);
    expect(prohibido.status).toBe(403);
  });
});
