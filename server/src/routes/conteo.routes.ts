import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../lib/http";
import { rolesDe } from "../lib/permissions";
import { validate } from "../lib/validate";
import { authenticate } from "../middleware/auth";
import { allowRoles } from "../middleware/roles";
import { registrarConteo } from "../services/conteo.service";

const router = Router();

const conteoSchema = z.object({
  loteId: z.string().uuid("loteId debe ser un UUID"),
  cantidadFisica: z.coerce.number().nonnegative("La cantidad no puede ser negativa"),
  nota: z.string().min(1).optional(),
});

router.use(authenticate);

/**
 * POST /conteo → conteo físico del lote.
 * La diferencia se registra como movimiento (merma o ajuste).
 */
router.post(
  "/",
  allowRoles(...rolesDe("conteoFisico")),
  validate({ body: conteoSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof conteoSchema>;
    const resultado = await registrarConteo(body, req.user!);
    res.status(201).json(resultado);
  }),
);

export default router;
