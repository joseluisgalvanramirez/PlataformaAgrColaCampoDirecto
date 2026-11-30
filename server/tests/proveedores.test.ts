import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { app, CORREOS, IDS, resetYSeed, tokenDe } from "./helpers";

describe("Proveedores (alta, edición, desactivación)", () => {
  beforeEach(async () => {
    await resetYSeed();
  });

  it("GET /proveedores devuelve la colección con la clave proveedores", async () => {
    const token = await tokenDe(CORREOS.admin);

    const respuesta = await request(app)
      .get("/proveedores?pageSize=1000")
      .set("Authorization", `Bearer ${token}`);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.proveedores).toHaveLength(1);
    expect(respuesta.body.datos).toBeUndefined();
  });

  it("CP-15 · admin da de alta un proveedor correctamente", async () => {
    const token = await tokenDe(CORREOS.admin);

    const respuesta = await request(app)
      .post("/proveedores")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Finca La Aurora",
        contacto: "Carlos Méndez",
        telefono: "555 000 0100",
        ubicacion: "Veracruz",
        tipoPago: "plazo",
        rfc: "AUR200501AB1",
      });

    expect(respuesta.status).toBe(201);
    expect(respuesta.body.proveedor.codigo).toMatch(/^PROV-/);
    expect(respuesta.body.proveedor.nombre).toBe("Finca La Aurora");
    expect(respuesta.body.proveedor.activo).toBe(true);
  });

  it("CP-16 · proveedor duplicado por nombre se rechaza con 409", async () => {
    const token = await tokenDe(CORREOS.admin);

    await request(app).post("/proveedores").set("Authorization", `Bearer ${token}`).send({
      nombre: "Finca Duplicada",
      contacto: "Juan",
      telefono: "555 000 0101",
      tipoPago: "consignacion",
    });

    const repetido = await request(app)
      .post("/proveedores")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Finca Duplicada",
        contacto: "Juana",
        telefono: "555 000 0102",
        tipoPago: "al_recibir",
      });

    expect(repetido.status).toBe(409);
    expect(repetido.body.error.codigo).toBe("CONFLICT");
  });

  it("CP-17 · almacenista puede crear proveedor", async () => {
    const token = await tokenDe(CORREOS.almacenista);

    const respuesta = await request(app)
      .post("/proveedores")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Huerta Las Flores",
        contacto: "Elena",
        telefono: "555 000 0103",
        tipoPago: "consignacion",
      });

    expect(respuesta.status).toBe(201);
  });

  it("CP-18 · cliente no puede crear proveedor (403)", async () => {
    const token = await tokenDe(CORREOS.cliente);

    const respuesta = await request(app)
      .post("/proveedores")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Finca X",
        contacto: "Juan",
        telefono: "555 000 0104",
        tipoPago: "consignacion",
      });

    expect(respuesta.status).toBe(403);
    expect(respuesta.body.error.codigo).toBe("FORBIDDEN");
  });

  it("CP-19 · admin desactiva un proveedor y puede reactivarlo", async () => {
    const token = await tokenDe(CORREOS.admin);

    const creado = await request(app)
      .post("/proveedores")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Proveedor Temporal",
        contacto: "Ana",
        telefono: "555 000 0105",
        tipoPago: "plazo",
      });

    const proveedorId = creado.body.proveedor.id;

    const desactivado = await request(app)
      .patch(`/proveedores/${proveedorId}/activo`)
      .set("Authorization", `Bearer ${token}`)
      .send({ activo: false });

    expect(desactivado.status).toBe(200);
    expect(desactivado.body.proveedor.activo).toBe(false);

    const reactivado = await request(app)
      .patch(`/proveedores/${proveedorId}/activo`)
      .set("Authorization", `Bearer ${token}`)
      .send({ activo: true });

    expect(reactivado.status).toBe(200);
    expect(reactivado.body.proveedor.activo).toBe(true);
  });
});
