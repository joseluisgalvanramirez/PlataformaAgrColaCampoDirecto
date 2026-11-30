import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { app, CORREOS, IDS, establecerFecha, hoy, resetYSeed, tokenDe } from "./helpers";

describe("Clientes (alta, edición, crédito, desactivación)", () => {
  beforeEach(async () => {
    await resetYSeed();
    establecerFecha("2026-03-03");
  });

  it("GET /clientes devuelve la colección con la clave clientes", async () => {
    const token = await tokenDe(CORREOS.admin);

    const respuesta = await request(app)
      .get("/clientes?pageSize=1000")
      .set("Authorization", `Bearer ${token}`);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.clientes).toHaveLength(3);
    expect(respuesta.body.datos).toBeUndefined();
  });

  it("CP-20 · admin da de alta un cliente con crédito", async () => {
    const token = await tokenDe(CORREOS.admin);

    const respuesta = await request(app)
      .post("/clientes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Nuevo Cliente",
        rfc: "NCL200501AB1",
        tipo: "mayorista",
        telefono: "555 000 0200",
        correo: "nuevo@cliente.mx",
        creditoAutorizado: true,
        limiteCredito: 50000,
        diasCredito: 30,
      });

    expect(respuesta.status).toBe(201);
    expect(respuesta.body.cliente.codigo).toMatch(/^CLI-/);
    expect(respuesta.body.cliente.creditoAutorizado).toBe(true);
    expect(respuesta.body.cliente.limiteCredito).toBe(50000);
  });

  it("CP-21 · cliente duplicado por RFC se rechaza con 409", async () => {
    const token = await tokenDe(CORREOS.admin);

    await request(app).post("/clientes").set("Authorization", `Bearer ${token}`).send({
      nombre: "Cliente Duplicado",
      rfc: "DUP200501AB1",
      tipo: "publico",
      telefono: "555 000 0201",
      correo: "dup@cliente.mx",
    });

    const repetido = await request(app)
      .post("/clientes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Otro Nombre",
        rfc: "DUP200501AB1",
        tipo: "publico",
        telefono: "555 000 0202",
        correo: "dup2@cliente.mx",
      });

    expect(repetido.status).toBe(409);
    expect(repetido.body.error.codigo).toBe("CONFLICT");
  });

  it("CP-22 · almacenista no puede autorizar crédito (403)", async () => {
    const token = await tokenDe(CORREOS.almacenista);

    const respuesta = await request(app)
      .post("/clientes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Cliente Crédito",
        rfc: "CRD200501AB1",
        tipo: "mayorista",
        telefono: "555 000 0203",
        correo: "credito@cliente.mx",
        creditoAutorizado: true,
        limiteCredito: 10000,
      });

    expect(respuesta.status).toBe(403);
    expect(respuesta.body.error.codigo).toBe("FORBIDDEN");
  });

  it("CP-23 · solo admin cambia el crédito de un cliente existente (403 para otros)", async () => {
    const tokenAdmin = await tokenDe(CORREOS.admin);
    const tokenVendedor = await tokenDe(CORREOS.vendedor);

    // Crear cliente como admin
    const creado = await request(app)
      .post("/clientes")
      .set("Authorization", `Bearer ${tokenAdmin}`)
      .send({
        nombre: "Cliente Editable",
        rfc: "EDT200501AB1",
        tipo: "publico",
        telefono: "555 000 0204",
        correo: "editable@cliente.mx",
      });

    const clienteId = creado.body.cliente.id;

    // Vendedor intenta cambiar crédito
    const intento = await request(app)
      .put(`/clientes/${clienteId}`)
      .set("Authorization", `Bearer ${tokenVendedor}`)
      .send({ creditoAutorizado: true, limiteCredito: 5000 });

    expect(intento.status).toBe(403);
    expect(intento.body.error.codigo).toBe("FORBIDDEN");

    // Admin puede cambiarlo
    const exitoso = await request(app)
      .put(`/clientes/${clienteId}`)
      .set("Authorization", `Bearer ${tokenAdmin}`)
      .send({ creditoAutorizado: true, limiteCredito: 5000 });

    expect(exitoso.status).toBe(200);
    expect(exitoso.body.cliente.creditoAutorizado).toBe(true);
  });

  it("CP-24 · cliente con ventas no se desactiva (409)", async () => {
    const token = await tokenDe(CORREOS.admin);
    const { pool } = await import("../src/db/pool");

    // Crear cliente sin ventas previas
    const creado = await request(app)
      .post("/clientes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Cliente con ventas",
        rfc: "CVS200501AB1",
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

  it("CP-25 · admin desactiva y reactiva un cliente sin ventas", async () => {
    const token = await tokenDe(CORREOS.admin);

    const creado = await request(app)
      .post("/clientes")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Cliente Temporal",
        rfc: "TMP200501AB1",
        tipo: "publico",
        telefono: "555 000 0205",
        correo: "temporal@cliente.mx",
      });

    const clienteId = creado.body.cliente.id;

    const desactivado = await request(app)
      .patch(`/clientes/${clienteId}/activo`)
      .set("Authorization", `Bearer ${token}`)
      .send({ activo: false });

    expect(desactivado.status).toBe(200);
    expect(desactivado.body.cliente.activo).toBe(false);

    const reactivado = await request(app)
      .patch(`/clientes/${clienteId}/activo`)
      .set("Authorization", `Bearer ${token}`)
      .send({ activo: true });

    expect(reactivado.status).toBe(200);
    expect(reactivado.body.cliente.activo).toBe(true);
  });
});
