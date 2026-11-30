import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../lib/http";
import { rolesDe } from "../lib/permissions";
import { validate } from "../lib/validate";
import { authenticate } from "../middleware/auth";
import { allowRoles } from "../middleware/roles";
import { listarPagos, registrarPago } from "../services/pagos.service";
import {
  obtenerPasarelaPago,
  registrarPagoDesdeWebhook,
} from "../services/pagos-proveedor.service";

const router = Router();

const pagoSchema = z.object({
  ventaId: z.string().uuid("ventaId debe ser un UUID"),
  monto: z.coerce.number().positive("El monto debe ser mayor a cero"),
  metodo: z.enum(["efectivo", "spei", "tarjeta", "oxxo", "mercadopago"]),
  tipo: z.enum(["completo", "anticipo", "parcial"]).optional(),
  fecha: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

router.use(authenticate);

/** GET /pagos → pagos registrados paginados (filtro opcional por cliente). */
router.get(
  "/",
  allowRoles(...rolesDe("pagosClientesLectura")),
  validate({
    query: z.object({
      page: z.coerce.number().int().positive().optional(),
      pageSize: z.coerce.number().int().positive().optional(),
      q: z.string().optional(),
      clienteId: z.string().uuid().optional(),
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
    const pagos = await listarPagos(req.query as never);
    res.json(pagos);
  }),
);

/**
 * POST /pagos → pago de cliente (completo, anticipo o parcial).
 * No permite exceder el saldo pendiente y actualiza el estado de la venta.
 */
router.post(
  "/",
  allowRoles(...rolesDe("pagosClientesEscritura")),
  validate({ body: pagoSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof pagoSchema>;
    const resultado = await registrarPago(body, req.user!);
    res.status(201).json(resultado);
  }),
);

/** POST /pagos/webhook → webhook de pasarelas de pago (Mercado Pago, etc.).
 * Es idempotente (usa payment_events) y solo registra el pago cuando el estado
 * es "approved". No requiere autenticación porque lo llama el proveedor externo;
 * se valida mediante la firma digital del proveedor.
 */
router.post(
  "/webhook",
  validate({
    body: z.object({
      id: z.string().optional(),
      data: z
        .object({
          id: z.string().optional(),
          status: z.string().optional(),
          transaction_amount: z.coerce.number().optional(),
          currency_id: z.string().optional(),
          payment_method_id: z.string().optional(),
          external_reference: z.string().optional(),
        })
        .optional(),
      status: z.string().optional(),
      transaction_amount: z.coerce.number().optional(),
      currency_id: z.string().optional(),
      payment_method_id: z.string().optional(),
      external_reference: z.string().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const body = req.body as Record<string, unknown>;
    const signature = req.headers["x-signature"] as string | undefined;

    const gateway = obtenerPasarelaPago();
    const resultado = await gateway.procesarWebhook(body, signature);

    const registro = await registrarPagoDesdeWebhook(
      resultado.idExterno,
      "mercadopago",
      resultado.monto,
      resultado.moneda,
      resultado.estado,
      resultado.metodo,
      resultado.ventaId,
      resultado.payload,
    );

    res.json({
      recibido: true,
      idExterno: resultado.idExterno,
      estado: resultado.estado,
      registrado: registro.registrado,
      ventaId: registro.ventaId,
    });
  }),
);

export default router;
