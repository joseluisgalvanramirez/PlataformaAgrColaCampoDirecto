import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../lib/http";
import { rolesDe } from "../lib/permissions";
import { unprocessable } from "../lib/errors";
import { validate } from "../lib/validate";
import { authenticate } from "../middleware/auth";
import { allowRoles } from "../middleware/roles";
import {
  actualizarUsuario,
  crearUsuario,
  desactivarUsuario,
  listarUsuarios,
  obtenerUsuario,
} from "../services/usuarios.service";
import { registrarAuditoria } from "../services/auditoria.service";

const router = Router();

const rolSchema = z.enum(["admin", "almacenista", "cajero", "vendedor", "agricultor", "cliente"]);

const usuarioSchema = z.object({
  nombre: z.string().min(2, "El nombre es obligatorio"),
  correo: z.string().email("El correo no es válido"),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres"),
  rol: rolSchema,
  proveedorId: z.string().uuid().optional(),
  clienteId: z.string().uuid().optional(),
  activo: z.boolean().optional(),
});

const actualizacionSchema = usuarioSchema.partial();

router.use(authenticate);
router.use(allowRoles(...rolesDe("usuarios")));

/** GET /usuarios → directorio de usuarios (admin). */
router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const usuarios = await listarUsuarios();
    res.json({ usuarios });
  }),
);

/** POST /usuarios → crea un usuario (admin). */
router.post(
  "/",
  validate({ body: usuarioSchema }),
  asyncHandler(async (req, res) => {
    const usuario = await crearUsuario(req.body as z.infer<typeof usuarioSchema>);
    res.status(201).json({ usuario });
  }),
);

/** GET /usuarios/:id → detalle de un usuario (admin). */
router.get(
  "/:id",
  validate({ params: z.object({ id: z.string().uuid("Identificador inválido") }) }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const usuario = await obtenerUsuario(id);
    res.json({ usuario });
  }),
);

/** PUT /usuarios/:id → edita un usuario (admin). */
router.put(
  "/:id",
  validate({
    params: z.object({ id: z.string().uuid("Identificador inválido") }),
    body: actualizacionSchema,
  }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const usuario = await actualizarUsuario(id, req.body as z.infer<typeof actualizacionSchema>);
    res.json({ usuario });
  }),
);

/** DELETE /usuarios/:id → desactiva (baja lógica) un usuario (admin). */
router.delete(
  "/:id",
  validate({ params: z.object({ id: z.string().uuid("Identificador inválido") }) }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const usuario = await desactivarUsuario(id, req.user!);
    res.json({ usuario });
  }),
);

/** PATCH /usuarios/:id/password → admin restablece la contraseña de un usuario. */
const resetPasswordSchema = z.object({
  passwordNueva: z
    .string()
    .min(8, "La contraseña debe tener al menos 8 caracteres")
    .refine((password) => !/[<>{}]/.test(password), "Caracteres no permitidos"),
});

router.patch(
  "/:id/password",
  validate({
    params: z.object({ id: z.string().uuid("Identificador inválido") }),
    body: resetPasswordSchema,
  }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const { passwordNueva } = req.body as z.infer<typeof resetPasswordSchema>;
    const usuarioActual = await obtenerUsuario(id);
    if (passwordNueva === usuarioActual.correo) {
      throw unprocessable("La contraseña no puede ser igual al correo electrónico");
    }
    await actualizarUsuario(id, { password: passwordNueva });
    await registrarAuditoria({
      usuarioId: req.user!.id,
      accion: "restablecer_password_usuario",
      entidad: "usuario",
      entidadId: id,
      despues: { correo: usuarioActual.correo },
    });
    res.json({ ok: true, mensaje: "Contraseña restablecida correctamente" });
  }),
);

export default router;
