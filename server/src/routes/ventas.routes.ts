import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../lib/http";
import { rolesDe } from "../lib/permissions";
import { validate } from "../lib/validate";
import { authenticate } from "../middleware/auth";
import { allowRoles } from "../middleware/roles";
import { crearVenta, listarVentas, obtenerVenta, cancelarVenta } from "../services/ventas.service";
import { generarFacturaParaVenta, cancelarFacturaParaVenta } from "../services/factura.service";

const router = Router();

const ventaSchema = z.object({
  clienteId: z.string().uuid("clienteId debe ser un UUID"),
  items: z
    .array(
      z.object({
        productoId: z.string().uuid("productoId debe ser un UUID"),
        cantidad: z.coerce.number().positive("La cantidad debe ser mayor a cero"),
        precioUnitario: z.coerce.number().finite().optional(),
        loteId: z.string().uuid().optional(),
      }),
    )
    .min(1, "La venta debe tener al menos un producto"),
  condicion: z.enum(["contado", "credito"]),
  motivoPrecioManual: z.string().trim().optional(),
  tipoPago: z.enum(["completo", "anticipo", "parcial"]).optional(),
  metodo: z.enum(["efectivo", "spei", "tarjeta", "oxxo", "mercadopago"]).optional(),
  monto: z.coerce.number().positive().optional(),
  fechaLimite: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

router.use(authenticate);

/** GET /ventas → listado paginado de ventas. */
router.get(
  "/",
  allowRoles(...rolesDe("ventasLectura")),
  validate({
    query: z.object({
      page: z.coerce.number().int().positive().optional(),
      pageSize: z.coerce.number().int().positive().optional(),
      q: z.string().optional(),
      clienteId: z.string().uuid().optional(),
      estado: z.enum(["pendiente", "parcial", "pagado", "cancelado", "vencido"]).optional(),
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
    const resultado = await listarVentas(req.query as never);
    res.json(resultado);
  }),
);

/**
 * POST /ventas → registra la venta en UNA transacción:
 * asignación PEPS con bloqueo de filas (SELECT ... FOR UPDATE),
 * 409 si no hay stock y 422 si el crédito del cliente es insuficiente.
 */
router.post(
  "/",
  allowRoles(...rolesDe("ventasEscritura")),
  validate({ body: ventaSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof ventaSchema>;
    const venta = await crearVenta(body, req.user!);
    res.status(201).json({ venta });
  }),
);

/** GET /ventas/:id → detalle de la venta con su detalle y pagos. */
router.get(
  "/:id",
  allowRoles(...rolesDe("ventasLectura")),
  validate({ params: z.object({ id: z.string().uuid("Identificador inválido") }) }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const venta = await obtenerVenta(id);
    res.json({ venta });
  }),
);

/** POST /ventas/:id/factura → genera el CFDI de la venta.
 * Es idempotente: si ya existe una factura para la venta, la devuelve sin
 * generar otra. Solo admin puede facturar.
 */
router.post(
  "/:id/factura",
  allowRoles(...rolesDe("usuarios")),
  validate({ params: z.object({ id: z.string().uuid("Identificador inválido") }) }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const { factura, yaExistia } = await generarFacturaParaVenta(id);
    res.status(yaExistia ? 200 : 201).json({ factura, yaExistia });
  }),
);

/** DELETE /ventas/:id/factura → cancela el CFDI de la venta con motivo.
 * Requiere cuerpo JSON con { motivo }. Solo admin puede cancelar.
 */
router.delete(
  "/:id/factura",
  allowRoles(...rolesDe("usuarios")),
  validate({
    params: z.object({ id: z.string().uuid("Identificador inválido") }),
    body: z.object({ motivo: z.string().min(1, "El motivo es requerido") }),
  }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const { motivo } = req.body as { motivo: string };
    const { factura, yaExistia } = await cancelarFacturaParaVenta(id, motivo);
    res.status(yaExistia ? 200 : 200).json({ factura, yaExistia, cancelada: true });
  }),
);

/** PATCH /ventas/:id/cancelar → cancela una venta (restaura stock, revierte estado).
 * Requiere cuerpo JSON con { motivo }. Solo admin puede cancelar.
 */
router.patch(
  "/:id/cancelar",
  allowRoles(...rolesDe("usuarios")),
  validate({
    params: z.object({ id: z.string().uuid("Identificador inválido") }),
    body: z.object({ motivo: z.string().min(1, "El motivo es requerido") }),
  }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const { motivo } = req.body as { motivo: string };
    const venta = await cancelarVenta(id, motivo, req.user!.id);
    res.json({ venta });
  }),
);

export default router;
