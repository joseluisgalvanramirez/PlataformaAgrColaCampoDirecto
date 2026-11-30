import { spawnSync } from "node:child_process";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "./helpers";
import { createLoginRateLimit } from "../src/middleware/rate-limit";

describe("Seguridad HTTP", () => {
  it("aplica headers de Helmet", async () => {
    const respuesta = await request(app).get("/health");
    expect(respuesta.status).toBe(200);
    expect(respuesta.headers["x-content-type-options"]).toBe("nosniff");
    expect(respuesta.headers["x-frame-options"]).toBe("SAMEORIGIN");
  });

  it("limita los intentos de login y responde con mensaje en español", async () => {
    const rateLimitedApp = express();
    rateLimitedApp.post(
      "/auth/login",
      createLoginRateLimit({ limit: 2, windowMs: 60_000, skip: () => false }),
      (_req, res) => res.status(200).json({ ok: true }),
    );

    await request(rateLimitedApp).post("/auth/login").send({});
    await request(rateLimitedApp).post("/auth/login").send({});
    const respuesta = await request(rateLimitedApp).post("/auth/login").send({});

    expect(respuesta.status).toBe(429);
    expect(respuesta.body.error.mensaje).toContain("Demasiados intentos");
  });

  it("rechaza el arranque de producción con secreto débil y URL predeterminada", () => {
    const resultado = spawnSync(
      process.execPath,
      ["--import", "tsx", "--input-type=module", "-e", "await import('./src/config.ts')"],
      {
        cwd: process.cwd(),
        encoding: "utf8",
        env: {
          ...process.env,
          NODE_ENV: "production",
          JWT_SECRET: "secreto-debil",
          DATABASE_URL: "postgres://postgres:postgres@localhost:5432/campobodega",
        },
      },
    );
    const salida = `${resultado.stdout}${resultado.stderr}`;

    expect(resultado.status).not.toBe(0);
    expect(salida).toContain(
      "JWT_SECRET debe ser distinto del valor por defecto y tener al menos 32 caracteres",
    );
    expect(salida).toContain("DATABASE_URL debe apuntar a la base de datos de producción");
  });
});
