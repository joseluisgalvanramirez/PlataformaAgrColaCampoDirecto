import { Router } from "express";
import { asyncHandler } from "../lib/http";
import { rolesDe } from "../lib/permissions";
import { authenticate } from "../middleware/auth";
import { allowRoles } from "../middleware/roles";
import { obtenerDashboard } from "../services/dashboard.service";

const router = Router();

router.use(authenticate);

/** GET /dashboard → resumen de métricas del día calculado en SQL. */
router.get(
  "/",
  allowRoles(...rolesDe("reportes"), ...rolesDe("inventario"), ...rolesDe("ventasLectura")),
  asyncHandler(async (_req, res) => {
    const dashboard = await obtenerDashboard();
    res.json(dashboard);
  }),
);

export default router;
