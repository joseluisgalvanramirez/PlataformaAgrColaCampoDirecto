import rateLimit, { type Options } from "express-rate-limit";
import { config } from "../config";
import { pool } from "../db/pool";

const mensajeLimite = {
  error: {
    codigo: "TOO_MANY_REQUESTS",
    mensaje: "Demasiadas solicitudes. Inténtalo de nuevo más tarde.",
  },
};

export function createLoginRateLimit(overrides: Partial<Options> = {}) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.isTest ? 1000 : 50, // Aumentado de 10 a 50 para desarrollo
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      error: {
        codigo: "TOO_MANY_LOGIN_ATTEMPTS",
        mensaje: "Demasiados intentos de inicio de sesión. Inténtalo de nuevo en 15 minutos.",
      },
    },
    skip: () => config.isTest,
    ...overrides,
  });
}

export function createApiRateLimit() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.isTest ? 10000 : 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: mensajeLimite,
    skip: () => config.isTest,
  });
}

/** Registra un intento fallido de login por cuenta (correo). */
export async function registrarIntentoFallido(correo: string): Promise<void> {
  await pool.query(
    `INSERT INTO login_intentos_fallidos (correo, intentos, bloqueado_hasta)
       VALUES ($1, 1, now() + interval '${config.bloqueoMinutos} minutes')
       ON CONFLICT (correo)
       DO UPDATE SET
         intentos = login_intentos_fallidos.intentos + 1,
         bloqueado_hasta = now() + interval '${config.bloqueoMinutos} minutes'`,
    [correo.toLowerCase()],
  );
}

/** Verifica si una cuenta está bloqueada por intentos fallidos. */
export async function estaBloqueada(
  correo: string,
): Promise<{ bloqueada: boolean; restanteSegundos?: number }> {
  const result = await pool.query(
    `SELECT intentos, bloqueado_hasta
       FROM login_intentos_fallidos
      WHERE correo = $1`,
    [correo.toLowerCase()],
  );
  if (result.rows.length === 0) return { bloqueada: false };
  const row = result.rows[0];
  const intentos = Number(row.intentos);
  const bloqueadoHasta = row.bloqueado_hasta ? new Date(row.bloqueado_hasta) : null;
  if (intentos >= config.maxIntentosFallidos && bloqueadoHasta && bloqueadoHasta > new Date()) {
    return {
      bloqueada: true,
      restanteSegundos: Math.ceil((bloqueadoHasta.getTime() - Date.now()) / 1000),
    };
  }
  return { bloqueada: false };
}

/** Resetea los intentos fallidos de una cuenta (después de login exitoso). */
export async function resetearIntentosFallidos(correo: string): Promise<void> {
  await pool.query(`DELETE FROM login_intentos_fallidos WHERE correo = $1`, [correo.toLowerCase()]);
}
