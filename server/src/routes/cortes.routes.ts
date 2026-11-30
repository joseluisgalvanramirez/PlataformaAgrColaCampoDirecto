import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../lib/http";
import { rolesDe } from "../lib/permissions";
import { validate } from "../lib/validate";
import { authenticate } from "../middleware/auth";
import { allowRoles } from "../middleware/roles";
import { listarCortes, registrarCorte } from "../services/cortes.service";

const router = Router();

const corteSchema = z.object({
  fecha: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  efectivoEsperado: z.coerce.number().nonnegative().optional(),
});

router.use(authenticate);

/** GET /cortes → cortes de caja registrados. */
router.get(
  "/",
  allowRoles(...rolesDe("cortesCaja")),
  asyncHandler(async (_req, res) => {
    const cortes = await listarCortes();
    res.json({ cortes });
  }),
);

/** POST /cortes → genera el corte de caja del día. */
router.post(
  "/",
  allowRoles(...rolesDe("cortesCaja")),
  validate({ body: corteSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof corteSchema>;
    const corte = await registrarCorte(body, req.user!);
    res.status(201).json({ corte });
  }),
);

export default router;
