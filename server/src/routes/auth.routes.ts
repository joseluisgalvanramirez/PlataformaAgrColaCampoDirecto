import bcrypt from "bcrypt";
import { Router } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { config } from "../config";
import { query, withTransaction } from "../db/pool";
import { unauthorized, unprocessable, forbidden } from "../lib/errors";
import { asyncHandler } from "../lib/http";
import { rolesDe } from "../lib/permissions";
import { usuarioPublico } from "../lib/serialize";
import { validate } from "../lib/validate";
import { authenticate } from "../middleware/auth";
import { allowRoles } from "../middleware/roles";
import {
  createLoginRateLimit,
  registrarIntentoFallido,
  estaBloqueada,
  resetearIntentosFallidos,
} from "../middleware/rate-limit";

const router = Router();

const loginSchema = z.object({
  correo: z.string().email("El correo no es válido"),
  password: z.string().min(1, "La contraseña es obligatoria"),
});

/** POST /auth/login → devuelve un JWT con id y rol (expira en 8 h). */
router.post(
  "/login",
  createLoginRateLimit(),
  validate({ body: loginSchema }),
  asyncHandler(async (req, res) => {
    const { correo, password } = req.body as z.infer<typeof loginSchema>;
    const correoLower = correo.toLowerCase();

    // Verificar si la cuenta está bloqueada por intentos fallidos
    const bloqueada = await estaBloqueada(correoLower);
    if (bloqueada.bloqueada) {
      throw unprocessable(
        `Cuenta bloqueada por intentos fallidos. Inténtalo de nuevo en ${bloqueada.restanteSegundos} segundos.`,
      );
    }

    const result = await query(
      `SELECT id, nombre, correo, password_hash, rol, activo, proveedor_id, cliente_id, creado_en
         FROM usuarios
        WHERE lower(correo) = $1`,
      [correoLower],
    );
    const row = result.rows[0] as Record<string, unknown> | undefined;

    // Mismo mensaje para usuario inexistente y contraseña incorrecta.
    if (!row || !row.activo) {
      await registrarIntentoFallido(correoLower);
      throw unauthorized("Correo o contraseña incorrectos");
    }

    const passwordValida = await bcrypt.compare(password, String(row.password_hash));
    if (!passwordValida) {
      await registrarIntentoFallido(correoLower);
      throw unauthorized("Correo o contraseña incorrectos");
    }

    // Éxito: resetear intentos fallidos
    await resetearIntentosFallidos(correoLower);

    const token = jwt.sign({ sub: String(row.id), rol: row.rol }, config.jwtSecret, {
      expiresIn: config.jwtExpiresInSeconds,
    });

    res.json({
      token,
      tokenType: "Bearer",
      expiraEn: config.jwtExpiresInSeconds,
      expiraEnHoras: config.jwtExpiresInSeconds / 3600,
      usuario: usuarioPublico(row),
    });
  }),
);

/** GET /auth/me → usuario del token (nunca incluye el hash). */
router.get("/me", authenticate, (req, res) => {
  res.json({ usuario: req.user });
});

const cambiarPasswordSchema = z.object({
  passwordActual: z.string().min(1, "La contraseña actual es obligatoria"),
  passwordNueva: z
    .string()
    .min(8, "La contraseña nueva debe tener al menos 8 caracteres")
    .refine(
      (password) => !/[<>{}]/.test(password),
      "La contraseña no puede contener caracteres especiales peligrosos",
    ),
});

router.patch(
  "/password",
  authenticate,
  allowRoles(...rolesDe("perfilPropio")),
  validate({ body: cambiarPasswordSchema }),
  asyncHandler(async (req, res) => {
    const { passwordActual, passwordNueva } = req.body as z.infer<typeof cambiarPasswordSchema>;
    const userId = req.user!.id;

    await withTransaction(async (client) => {
      const resultado = await client.query(
        `SELECT password_hash, correo FROM usuarios WHERE id = $1 FOR UPDATE`,
        [userId],
      );
      const usuario = resultado.rows[0] as { password_hash: string; correo: string } | undefined;
      if (!usuario || !(await bcrypt.compare(passwordActual, usuario.password_hash))) {
        throw unauthorized("La contraseña actual es incorrecta");
      }
      if (passwordActual === passwordNueva) {
        throw unprocessable("La contraseña nueva debe ser diferente de la actual");
      }
      if (passwordNueva === usuario.correo) {
        throw unprocessable("La contraseña no puede ser igual al correo electrónico");
      }

      const passwordHash = await bcrypt.hash(passwordNueva, 10);
      await client.query(`UPDATE usuarios SET password_hash = $2 WHERE id = $1`, [
        userId,
        passwordHash,
      ]);
    });

    res.json({ ok: true, mensaje: "Contraseña actualizada correctamente" });
  }),
);

export default router;
