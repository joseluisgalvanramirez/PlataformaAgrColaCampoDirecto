import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { app, CORREOS, IDS, resetYSeed, tokenDe } from "./helpers";

describe("Productos (alta, edición, desactivación, duplicados)", () => {
  beforeEach(async () => {
    await resetYSeed();
  });

  it("CP-26 · admin da de alta un producto con precios", async () => {
    const token = await tokenDe(CORREOS.admin);

    const respuesta = await request(app)
      .post("/productos")
      .set("Authorization", `Bearer ${token}`)
      .send({
        codigo: "PAP-0501",
        nombre: "Papas blancas",
        categoria: "Verduras",
        unidad: "kg",
        organico: false,
        stockMinimo: 30,
        precios: [
          {
            calidad: "primera",
            precioCompra: 15,
            precioVenta: 25,
            precioMayoreo: 22,
            precioRestaurante: 24,
          },
        ],
      });

    expect(respuesta.status).toBe(201);
    expect(respuesta.body.producto.codigo).toBe("PAP-0501");
    expect(respuesta.body.producto.nombre).toBe("Papas blancas");
    expect(respuesta.body.producto.activo).toBe(true);
  });

  it("CP-27 · producto duplicado por código se rechaza con 409", async () => {
    const token = await tokenDe(CORREOS.admin);

    await request(app).post("/productos").set("Authorization", `Bearer ${token}`).send({
      codigo: "DUP-0001",
      nombre: "Producto Duplicado",
      categoria: "Frutas",
      unidad: "kg",
    });

    const repetido = await request(app)
      .post("/productos")
      .set("Authorization", `Bearer ${token}`)
      .send({
        codigo: "DUP-0001",
        nombre: "Otro nombre",
        categoria: "Verduras",
      });

    expect(repetido.status).toBe(409);
    expect(repetido.body.error.codigo).toBe("CONFLICT");
  });

  it("CP-28 · producto duplicado por nombre+categoría se rechaza con 409", async () => {
    const token = await tokenDe(CORREOS.almacenista);

    await request(app).post("/productos").set("Authorization", `Bearer ${token}`).send({
      codigo: "DUP-0002",
      nombre: "Tomate rojo",
      categoria: "Verduras",
      unidad: "kg",
    });

    const repetido = await request(app)
      .post("/productos")
      .set("Authorization", `Bearer ${token}`)
      .send({
        codigo: "DUP-0003",
        nombre: "Tomate rojo",
        categoria: "Verduras",
        unidad: "kg",
      });

    expect(repetido.status).toBe(409);
    expect(repetido.body.error.codigo).toBe("CONFLICT");
  });

  it("CP-29 · validación 400: nombre faltante", async () => {
    const token = await tokenDe(CORREOS.admin);

    const respuesta = await request(app)
      .post("/productos")
      .set("Authorization", `Bearer ${token}`)
      .send({
        codigo: "VAL-0001",
        categoria: "Frutas",
      });

    expect(respuesta.status).toBe(400);
    expect(respuesta.body.error.codigo).toBe("BAD_REQUEST");
  });

  it("CP-30 · admin desactiva un producto", async () => {
    const token = await tokenDe(CORREOS.admin);

    const creado = await request(app)
      .post("/productos")
      .set("Authorization", `Bearer ${token}`)
      .send({
        codigo: "DES-0001",
        nombre: "Producto Desactivable",
        categoria: "Frutas",
        unidad: "kg",
      });

    const productoId = creado.body.producto.id;

    const desactivado = await request(app)
      .patch(`/productos/${productoId}/activo`)
      .set("Authorization", `Bearer ${token}`)
      .send({ activo: false });

    expect(desactivado.status).toBe(200);
    expect(desactivado.body.producto.activo).toBe(false);
  });

  it("CP-31 · vendedor no puede crear producto (403)", async () => {
    const token = await tokenDe(CORREOS.vendedor);

    const respuesta = await request(app)
      .post("/productos")
      .set("Authorization", `Bearer ${token}`)
      .send({
        codigo: "VEN-0001",
        nombre: "Producto Vendedor",
        categoria: "Frutas",
        unidad: "kg",
      });

    expect(respuesta.status).toBe(403);
    expect(respuesta.body.error.codigo).toBe("FORBIDDEN");
  });
});
