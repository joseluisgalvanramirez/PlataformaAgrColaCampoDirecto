import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../lib/http";
import { rolesDe } from "../lib/permissions";
import { validate } from "../lib/validate";
import { authenticate } from "../middleware/auth";
import { allowRoles } from "../middleware/roles";
import { exportarReporteCSV, generarReporte } from "../services/reportes.service";

const router = Router();

const rangoSchema = z.object({
  desde: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  hasta: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

router.use(authenticate);

/** GET /reportes → ventas por mes, merma, rentabilidad, proveedores y clientes. */
router.get(
  "/",
  allowRoles(...rolesDe("reportes")),
  validate({ query: rangoSchema }),
  asyncHandler(async (req, res) => {
    const rango = req.query as { desde?: string; hasta?: string };
    const reporte = await generarReporte(rango);
    res.json(reporte);
  }),
);

/** GET /reportes/export → descarga el reporte como CSV con BOM UTF-8 (Excel). */
router.get(
  "/export",
  allowRoles(...rolesDe("reportes")),
  validate({ query: rangoSchema }),
  asyncHandler(async (req, res) => {
    const rango = req.query as { desde?: string; hasta?: string };
    const csv = await exportarReporteCSV(rango);
    const desde = rango.desde ?? "inicio";
    const hasta = rango.hasta ?? "hoy";
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="reporte-campobodega-${desde}-${hasta}.csv"`,
    );
    res.send(csv);
  }),
);

export default router;
