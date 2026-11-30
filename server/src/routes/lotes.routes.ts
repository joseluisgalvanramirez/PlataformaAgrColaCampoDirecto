import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool";
import { notFound } from "../lib/errors";
import { asyncHandler } from "../lib/http";
import { rolesDe } from "../lib/permissions";
import { toNum } from "../lib/serialize";
import { validate } from "../lib/validate";
import { authenticate } from "../middleware/auth";
import { allowRoles } from "../middleware/roles";
import { crearLote, listarLotes, registrarMerma } from "../services/lotes.service";

const router = Router();

const loteSchema = z.object({
  productoId: z.string().uuid("productoId debe ser un UUID"),
  proveedorId: z.string().uuid("proveedorId debe ser un UUID"),
  calidad: z.enum(["primera", "segunda", "tercera"]),
  ubicacion: z.string().min(1).optional(),
  fechaCosecha: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  fechaCaducidad: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  cantidad: z.coerce.number().positive("La cantidad debe ser mayor a cero"),
  precioCompra: z.coerce.number().nonnegative("El precio de compra no puede ser negativo"),
  formaPagoProveedor: z.enum(["al_recibir", "consignacion", "plazo"]),
  fechaPagoProveedor: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  mermaInicial: z.coerce.number().nonnegative().default(0),
});

const mermaSchema = z.object({
  cantidad: z.coerce.number().positive("La cantidad debe ser mayor a cero"),
  nota: z.string().min(1).optional(),
});

router.use(authenticate);

/** GET /lotes → lotes registrados paginados (filtros opcionales por producto/proveedor). */
router.get(
  "/",
  allowRoles(...rolesDe("inventario")),
  validate({
    query: z.object({
      page: z.coerce.number().int().positive().optional(),
      pageSize: z.coerce.number().int().positive().optional(),
      q: z.string().optional(),
      productoId: z.string().uuid().optional(),
      proveedorId: z.string().uuid().optional(),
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
    const filtros = req.query as never;
    const lotes = await listarLotes(filtros);
    res.json(lotes);
  }),
);

/**
 * POST /lotes → registra una entrada:
 * crea el lote (LT-DDMMAA-XXX), el movimiento "entrada" y el pago al proveedor
 * según la forma de pago (plazo -> pendiente, al_recibir -> liquidado,
 * consignación -> sin pago).
 */
router.post(
  "/",
  allowRoles(...rolesDe("recepcion")),
  validate({ body: loteSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof loteSchema>;
    const lote = await crearLote(body, req.user!);
    res.status(201).json({ lote });
  }),
);

/** GET /lotes/:id → detalle del lote con su historial de movimientos. */
router.get(
  "/:id",
  allowRoles(...rolesDe("inventario")),
  validate({ params: z.object({ id: z.string().uuid("Identificador inválido") }) }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const result = await query(
      `SELECT l.*, p.nombre AS producto_nombre, pr.nombre AS proveedor_nombre
         FROM lotes l
         JOIN productos p ON p.id = l.producto_id
         JOIN proveedores pr ON pr.id = l.proveedor_id
        WHERE l.id = $1`,
      [id],
    );
    const lote = result.rows[0] as Record<string, unknown> | undefined;
    if (!lote) throw notFound("El lote no existe");

    const movimientos = await query(
      `SELECT id, tipo, cantidad::float8 AS cantidad, fecha, nota
         FROM movimientos
        WHERE lote_id = $1
        ORDER BY fecha, creado_en`,
      [id],
    );

    res.json({
      lote: {
        id: lote.id,
        codigo: lote.codigo,
        productoId: lote.producto_id,
        productoNombre: lote.producto_nombre,
        proveedorId: lote.proveedor_id,
        proveedorNombre: lote.proveedor_nombre,
        calidad: lote.calidad,
        ubicacion: lote.ubicacion,
        fechaRecepcion: lote.fecha_recepcion,
        fechaCosecha: lote.fecha_cosecha,
        fechaCaducidad: lote.fecha_caducidad,
        cantidadRecibida: toNum(lote.cantidad_recibida),
        cantidadDisponible: toNum(lote.cantidad_disponible),
        merma: toNum(lote.merma),
        precioCompra: toNum(lote.precio_compra),
        formaPagoProveedor: lote.forma_pago_proveedor,
      },
      movimientos: movimientos.rows,
    });
  }),
);

/** POST /lotes/:id/merma → registra merma sobre el lote. */
router.post(
  "/:id/merma",
  allowRoles(...rolesDe("conteoFisico")),
  validate({
    params: z.object({ id: z.string().uuid("Identificador inválido") }),
    body: mermaSchema,
  }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const body = req.body as z.infer<typeof mermaSchema>;
    const resultado = await registrarMerma({ loteId: id, ...body }, req.user!);
    res.status(201).json(resultado);
  }),
);

export default router;
