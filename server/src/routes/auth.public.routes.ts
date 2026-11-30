import bcrypt from "bcrypt";
import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { config } from "../config";
import { query } from "../db/pool";
import { conflict, notFound, unprocessable } from "../lib/errors";
import { asyncHandler } from "../lib/http";
import { validate } from "../lib/validate";
import nodemailer from "nodemailer";
import { logger } from "../lib/logger";

const router = Router();

/* ------------------------------------------------------------------ */
/* POST /auth/register → crea un nuevo usuario (público, sin auth)    */
/* ------------------------------------------------------------------ */
const registerSchema = z.object({
  nombre: z.string().min(2, "El nombre es obligatorio"),
  correo: z.string().email("El correo no es válido"),
  password: z
    .string()
    .min(8, "La contraseña debe tener al menos 8 caracteres")
    .max(128, "La contraseña es demasiado larga"),
  rol: z
    .enum(["admin", "almacenista", "cajero", "vendedor", "agricultor", "cliente"])
    .default("cliente"),
});

router.post(
  "/register",
  validate({ body: registerSchema }),
  asyncHandler(async (req, res) => {
    const { nombre, correo, password, rol } = req.body as z.infer<typeof registerSchema>;
    const correoLower = correo.toLowerCase().trim();

    const existente = await query(`SELECT id FROM usuarios WHERE lower(correo) = $1`, [
      correoLower,
    ]);
    if (existente.rows.length > 0) {
      throw conflict("Ya existe un usuario con ese correo electrónico");
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const result = await query(
      `INSERT INTO usuarios (nombre, correo, password_hash, rol, activo, creado_en, actualizado_en)
       VALUES ($1, $2, $3, $4, TRUE, now(), now())
       RETURNING id, nombre, correo, rol, activo, creado_en`,
      [nombre.trim(), correoLower, passwordHash, rol],
    );

    const usuario = result.rows[0];

    res.status(201).json({
      ok: true,
      mensaje: "Usuario creado correctamente",
      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        correo: usuario.correo,
        rol: usuario.rol,
        activo: usuario.activo,
      },
    });
  }),
);

/* ------------------------------------------------------------------ */
/* POST /auth/forgot-password → solicita restablecimiento de contraseña */
/* ------------------------------------------------------------------ */
const forgotPasswordSchema = z.object({
  correo: z.string().email("El correo no es válido"),
});

router.post(
  "/forgot-password",
  validate({ body: forgotPasswordSchema }),
  asyncHandler(async (req, res) => {
    const { correo } = req.body as z.infer<typeof forgotPasswordSchema>;
    const correoLower = correo.toLowerCase().trim();

    const result = await query(
      `SELECT id FROM usuarios WHERE lower(correo) = $1 AND activo = TRUE`,
      [correoLower],
    );
    const usuario = result.rows[0] as { id: string } | undefined;

    // Siempre respondemos éxito para no revelar si el correo existe o no
    if (!usuario) {
      res.json({
        ok: true,
        mensaje: "Si el correo existe, recibirás instrucciones para restablecer tu contraseña.",
      });
      return;
    }

    // Invalidar tokens previos no usados de este usuario
    await query(
      `UPDATE password_reset_tokens SET usado = TRUE WHERE usuario_id = $1 AND usado = FALSE`,
      [usuario.id],
    );

    // Crear token de restablecimiento (válido 1 hora)
    const token = crypto.randomBytes(32).toString("hex");
    const expiresEn = new Date(Date.now() + 60 * 60 * 1000); // 1 hora

    await query(
      `INSERT INTO password_reset_tokens (usuario_id, token, expires_en, usado)
       VALUES ($1, $2, $3, FALSE)`,
      [usuario.id, token, expiresEn],
    );

    // Intentar enviar el correo por SMTP si está configurado
    let correoEnviado = false;
    let correoError = "";
    if (config.smtpHost && config.smtpUser && config.smtpPassword && config.smtpFrom) {
      try {
        const transporter = nodemailer.createTransport({
          host: config.smtpHost,
          port: config.smtpPort || 587,
          secure: config.smtpPort === 465,
          auth: {
            user: config.smtpUser,
            pass: config.smtpPassword,
          },
        });

        const resetUrl = `${config.publicBaseUrl}/reset-password?token=${token}`;
        await transporter.sendMail({
          from: config.smtpFrom,
          to: correo,
          subject: "Restablecimiento de contraseña - CampoBodega",
          text: `Hola,\n\nHas solicitado restablecer tu contraseña en CampoBodega.\n\nHaz clic en el siguiente enlace o copíalo en tu navegador:\n${resetUrl}\n\nEl enlace expirará en 1 hora.\n\nSi no solicitaste este cambio, ignora este mensaje.\n\nSaludos,\nEl equipo de CampoBodega`,
          html: `<p>Hola,</p><p>Has solicitado restablecer tu contraseña en CampoBodega.</p><p>Haz clic en el siguiente enlace o copíalo en tu navegador:</p><p><a href="${resetUrl}">${resetUrl}</a></p><p>El enlace expirará en 1 hora.</p><p>Si no solicitaste este cambio, ignora este mensaje.</p><p>Saludos,<br/>El equipo de CampoBodega</p>`,
        });
        correoEnviado = true;
      } catch (error) {
        correoError = error instanceof Error ? error.message : String(error);
        logger.error({ error, correo }, "Error al enviar correo de restablecimiento");
      }
    }

    // En desarrollo/test, mostramos el token para pruebas
    const tokenParaRespuesta =
      config.nodeEnv === "development" || config.nodeEnv === "test" ? token : undefined;

    // Si hay SMTP configurado pero falló el envío, reportamos error
    if (
      config.smtpHost &&
      config.smtpUser &&
      config.smtpPassword &&
      config.smtpFrom &&
      !correoEnviado
    ) {
      res.status(500).json({
        ok: false,
        error: {
          codigo: "EMAIL_ERROR",
          mensaje: `No se pudo enviar el correo de restablecimiento: ${correoError}`,
        },
      });
      return;
    }

    // Si no hay SMTP configurado, reportar que no está disponible
    if (!config.smtpHost || !config.smtpUser || !config.smtpPassword || !config.smtpFrom) {
      res.status(500).json({
        ok: false,
        error: {
          codigo: "EMAIL_NOT_CONFIGURED",
          mensaje:
            "El restablecimiento de contraseña no está disponible. SMTP no está configurado. Contacta al administrador.",
        },
      });
      return;
    }

    res.json({
      ok: true,
      mensaje: "Si el correo existe, recibirás instrucciones para restablecer tu contraseña.",
      ...(tokenParaRespuesta ? { token } : {}),
      ...(correoEnviado ? { correoEnviado: true } : {}),
    });
  }),
);

/* ------------------------------------------------------------------ */
/* POST /auth/reset-password → restablece contraseña con token válido  */
/* ------------------------------------------------------------------ */
const resetPasswordSchema = z.object({
  token: z.string().min(1, "El token es obligatorio"),
  passwordNueva: z
    .string()
    .min(8, "La contraseña debe tener al menos 8 caracteres")
    .max(128, "La contraseña es demasiado larga"),
});

router.post(
  "/reset-password",
  validate({ body: resetPasswordSchema }),
  asyncHandler(async (req, res) => {
    const { token, passwordNueva } = req.body as z.infer<typeof resetPasswordSchema>;

    const resultado = await query(
      `SELECT prt.id, prt.usuario_id, prt.expires_en, prt.usado, u.correo, u.activo
         FROM password_reset_tokens prt
         JOIN usuarios u ON u.id = prt.usuario_id
        WHERE prt.token = $1`,
      [token],
    );

    const registro = resultado.rows[0] as
      | {
          id: string;
          usuario_id: string;
          expires_en: Date;
          usado: boolean;
          correo: string;
          activo: boolean;
        }
      | undefined;

    if (!registro) {
      throw unprocessable("El token es inválido o ha expirado");
    }

    if (registro.usado) {
      throw unprocessable("Este token ya fue utilizado");
    }

    if (!registro.activo) {
      throw unprocessable("La cuenta de usuario está desactivada");
    }

    if (new Date(registro.expires_en) < new Date()) {
      throw unprocessable("El token ha expirado. Solicita uno nuevo.");
    }

    // Marcar token como usado
    await query(`UPDATE password_reset_tokens SET usado = TRUE WHERE id = $1`, [registro.id]);

    // Actualizar contraseña
    const passwordHash = await bcrypt.hash(passwordNueva, 10);
    await query(`UPDATE usuarios SET password_hash = $1, actualizado_en = now() WHERE id = $2`, [
      passwordHash,
      registro.usuario_id,
    ]);

    res.json({
      ok: true,
      mensaje: "Contraseña restablecida correctamente. Ya puedes iniciar sesión.",
    });
  }),
);

export default router;
