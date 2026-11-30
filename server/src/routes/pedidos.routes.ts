import { Router } from "express";
import { z } from "zod";
import { forbidden } from "../lib/errors";
import { asyncHandler } from "../lib/http";
import { rolesDe } from "../lib/permissions";
import { validate } from "../lib/validate";
import { authenticate } from "../middleware/auth";
import { allowRoles } from "../middleware/roles";
import { cambiarEstadoPedido, crearPedido, listarPedidos } from "../services/pedidos.service";
import { crearVenta } from "../services/ventas.service";

const router = Router();

const pedidoSchema = z.object({
  clienteId: z.string().uuid("clienteId debe ser un UUID"),
  items: z
    .array(
      z.object({
        productoId: z.string().uuid("productoId debe ser un UUID"),
        cantidad: z.coerce.number().positive("La cantidad debe ser mayor a cero"),
      }),
    )
    .min(1, "El pedido debe tener al menos un producto"),
  fecha: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

const estadoSchema = z.object({
  estadoPedido: z.enum(["preparando", "listo", "entregado"]),
});

const checkoutSchema = z.object({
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
    .min(1, "El pedido debe tener al menos un producto"),
  condicion: z.enum(["contado", "credito"]).default("contado"),
  motivoPrecioManual: z.string().trim().optional(),
  tipoPago: z.enum(["completo", "anticipo", "parcial"]).optional(),
  metodo: z.enum(["efectivo", "spei", "tarjeta", "oxxo", "mercadopago"]).optional(),
  monto: z.coerce.number().positive().optional(),
  montoEnvio: z.coerce.number().nonnegative().optional(),
  fechaLimite: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

router.use(authenticate);

/** GET /pedidos → pedidos paginados de la bodega (el cliente solo ve los suyos). */
router.get(
  "/",
  allowRoles(...rolesDe("pedidosBodega"), "cliente"),
  validate({
    query: z.object({
      page: z.coerce.number().int().positive().optional(),
      pageSize: z.coerce.number().int().positive().optional(),
      q: z.string().optional(),
      clienteId: z.string().uuid().optional(),
      estado: z.enum(["preparando", "listo", "entregado"]).optional(),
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
    const usuario = req.user!;
    const query = req.query as {
      page?: number;
      pageSize?: number;
      q?: string;
      clienteId?: string;
      estado?: "preparando" | "listo" | "entregado";
      desde?: string;
      hasta?: string;
    };
    const clienteId =
      usuario.rol === "cliente" ? (usuario.clienteId ?? undefined) : query.clienteId;
    const pedidos = await listarPedidos({
      clienteId,
      estado: query.estado,
      page: query.page,
      pageSize: query.pageSize,
      q: query.q,
      desde: query.desde,
      hasta: query.hasta,
    });
    res.json(pedidos);
  }),
);

/** POST /pedidos → registra un pedido (el cliente solo puede crear para sí). */
router.post(
  "/",
  allowRoles(...rolesDe("pedidosCliente")),
  validate({ body: pedidoSchema }),
  asyncHandler(async (req, res) => {
    const usuario = req.user!;
    const body = req.body as z.infer<typeof pedidoSchema>;
    if (usuario.rol === "cliente" && usuario.clienteId !== body.clienteId) {
      res.status(403).json({
        error: {
          codigo: "FORBIDDEN",
          mensaje: "El cliente solo puede crear pedidos a su nombre",
        },
      });
      return;
    }
    const pedido = await crearPedido(body, usuario);
    res.status(201).json({ pedido });
  }),
);

/**
 * POST /pedidos/checkout → confirma el carrito del cliente.
 * Genera la venta (PEPS + validación de crédito) y el pedido en una sola
 * transacción: 409 si no hay stock y 422 si el crédito es insuficiente.
 */
router.post(
  "/checkout",
  allowRoles(...rolesDe("checkoutCarrito")),
  validate({ body: checkoutSchema }),
  asyncHandler(async (req, res) => {
    const usuario = req.user!;
    const body = req.body as z.infer<typeof checkoutSchema>;
    if (usuario.rol === "cliente" && usuario.clienteId !== body.clienteId) {
      throw forbidden("El cliente solo puede confirmar pedidos a su nombre");
    }
    const venta = await crearVenta({ ...body, generarPedido: true }, usuario);
    res.status(201).json({ venta, pedido: venta.pedido });
  }),
);

/** PATCH /pedidos/:id/estado → preparando -> listo -> entregado. */
router.patch(
  "/:id/estado",
  allowRoles(...rolesDe("pedidosBodega")),
  validate({
    params: z.object({ id: z.string().uuid("Identificador inválido") }),
    body: estadoSchema,
  }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const { estadoPedido } = req.body as z.infer<typeof estadoSchema>;
    const pedido = await cambiarEstadoPedido(id, estadoPedido);
    res.json({ pedido });
  }),
);

export default router;
