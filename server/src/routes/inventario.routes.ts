import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../lib/http";
import { rolesDe } from "../lib/permissions";
import { validate } from "../lib/validate";
import { authenticate } from "../middleware/auth";
import { allowRoles } from "../middleware/roles";
import { listarInventario, sugerirLote } from "../services/inventario.service";

const router = Router();

router.use(authenticate);

/** GET /inventario → inventario paginado por producto y lote con el estado calculado. */
router.get(
  "/",
  allowRoles(...rolesDe("inventario")),
  validate({
    query: z.object({
      page: z.coerce.number().int().positive().optional(),
      pageSize: z.coerce.number().int().positive().optional(),
      q: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const inventario = await listarInventario(req.query as never);
    res.json(inventario);
  }),
);

/**
 * GET /inventario/sugerido/:productoId → lote sugerido por PEPS.
 * Disponible para la bodega (ventas) y para el cliente (carrito).
 */
router.get(
  "/sugerido/:productoId",
  allowRoles(...rolesDe("sugerenciaLote")),
  validate({ params: z.object({ productoId: z.string().uuid("Identificador inválido") }) }),
  asyncHandler(async (req, res) => {
    const { productoId } = req.params as { productoId: string };
    const sugerencia = await sugerirLote(productoId);
    res.json(sugerencia);
  }),
);

export default router;
