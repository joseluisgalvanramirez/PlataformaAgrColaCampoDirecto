import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { app, CORREOS, IDS, PASSWORD, resetYSeed, tokenDe } from "./helpers";

describe("Autenticación (CP-01, CP-02, CP-03)", () => {
  beforeEach(async () => {
    await resetYSeed();
  });

  it("CP-01 · login correcto devuelve un JWT con id y rol", async () => {
    const respuesta = await request(app)
      .post("/auth/login")
      .send({ correo: CORREOS.admin, password: PASSWORD });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.token).toBeTruthy();
    expect(typeof respuesta.body.token).toBe("string");
    expect(respuesta.body.usuario.id).toBe(IDS.admin);
    expect(respuesta.body.usuario.rol).toBe("admin");
    expect(respuesta.body.expiraEnHoras).toBe(8);

    // El hash de contraseña nunca se devuelve.
    expect(JSON.stringify(respuesta.body)).not.toContain("password_hash");
    expect(JSON.stringify(respuesta.body)).not.toContain("$2b$");

    // El token da acceso a los endpoints protegidos.
    const perfil = await request(app)
      .get("/auth/me")
      .set("Authorization", `Bearer ${respuesta.body.token}`);
    expect(perfil.status).toBe(200);
    expect(perfil.body.usuario.correo).toBe(CORREOS.admin);
    expect(JSON.stringify(perfil.body)).not.toContain("password_hash");
    expect(JSON.stringify(perfil.body)).not.toContain("$2b$");

    const usuarios = await request(app)
      .get("/usuarios")
      .set("Authorization", `Bearer ${respuesta.body.token}`);
    expect(usuarios.status).toBe(200);
    expect(JSON.stringify(usuarios.body)).not.toContain("password_hash");
    expect(JSON.stringify(usuarios.body)).not.toContain("$2b$");
  });

  it("CP-02 · login incorrecto es rechazado con 401", async () => {
    const incorrecta = await request(app)
      .post("/auth/login")
      .send({ correo: CORREOS.admin, password: "incorrecta" });
    expect(incorrecta.status).toBe(401);
    expect(incorrecta.body.error.codigo).toBe("UNAUTHORIZED");
    expect(incorrecta.body.token).toBeUndefined();

    const inexistente = await request(app)
      .post("/auth/login")
      .send({ correo: "nadie@test.mx", password: PASSWORD });
    expect(inexistente.status).toBe(401);

    const sinToken = await request(app).get("/inventario");
    expect(sinToken.status).toBe(401);
  });

  it("CP-03 · un token manipulado o de otro formato es rechazado", async () => {
    const token = (
      await request(app).post("/auth/login").send({ correo: CORREOS.admin, password: PASSWORD })
    ).body.token as string;

    const manipulado = await request(app)
      .get("/inventario")
      .set("Authorization", `Bearer ${token.slice(0, -3)}abc`);
    expect(manipulado.status).toBe(401);
  });

  it("permite cambiar la contraseña y rechaza una contraseña actual incorrecta", async () => {
    const token = await tokenDe(CORREOS.admin);
    const incorrecta = await request(app)
      .patch("/auth/password")
      .set("Authorization", `Bearer ${token}`)
      .send({ passwordActual: "no-es-la-actual", passwordNueva: "nueva-clave-segura" });
    expect(incorrecta.status).toBe(401);

    const cambio = await request(app)
      .patch("/auth/password")
      .set("Authorization", `Bearer ${token}`)
      .send({ passwordActual: PASSWORD, passwordNueva: "nueva-clave-segura" });
    expect(cambio.status).toBe(200);
    expect(cambio.body.mensaje).toContain("actualizada");

    const loginAnterior = await request(app)
      .post("/auth/login")
      .send({ correo: CORREOS.admin, password: PASSWORD });
    const loginNuevo = await request(app)
      .post("/auth/login")
      .send({ correo: CORREOS.admin, password: "nueva-clave-segura" });
    expect(loginAnterior.status).toBe(401);
    expect(loginNuevo.status).toBe(200);
  });

  it("rechaza reutilizar la contraseña actual", async () => {
    const token = await tokenDe(CORREOS.admin);
    await request(app)
      .patch("/auth/password")
      .set("Authorization", `Bearer ${token}`)
      .send({ passwordActual: PASSWORD, passwordNueva: "nueva-clave-segura" });
    const respuesta = await request(app)
      .patch("/auth/password")
      .set("Authorization", `Bearer ${token}`)
      .send({
        passwordActual: "nueva-clave-segura",
        passwordNueva: "nueva-clave-segura",
      });
    expect(respuesta.status).toBe(422);
  });
});
