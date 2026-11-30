import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../lib/http";
import { rolesDe } from "../lib/permissions";
import { validate } from "../lib/validate";
import { authenticate } from "../middleware/auth";
import { allowRoles } from "../middleware/roles";
import { listarAuditoria } from "../services/auditoria.service";

const router = Router();

router.use(authenticate);

/** GET /auditoria → log de auditoría con paginación y filtros (solo admin). */
router.get(
  "/",
  allowRoles(...rolesDe("usuarios")),
  validate({
    query: z.object({
      page: z.coerce.number().int().positive().optional(),
      pageSize: z.coerce.number().int().positive().optional(),
      usuarioId: z.string().uuid().optional(),
      accion: z.string().optional(),
      entidad: z.string().optional(),
      desde: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      hasta: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const auditoria = await listarAuditoria(req.query as never);
    res.json(auditoria);
  }),
);

export default router;
