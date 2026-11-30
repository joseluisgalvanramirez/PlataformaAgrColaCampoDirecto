/**
 * Servicios para pagos con proveedores externos (Mercado Pago, manual).
 *
 * Incluye:
 *  - registrarPagoDesdeWebhook: registra un pago proveniente de un webhook de
 *    forma idempotente (usa payment_events para no duplicar).
 *  - obtenerGateway: devuelve la pasarela de pago activa.
 */

import { pool } from "../db/pool";
import { conflict, notFound } from "../lib/errors";
import { hoy } from "../lib/reloj";
import { round2, toNum } from "../lib/serialize";
import { getPaymentGateway } from "../integrations/payments/gateway-factory";
import { registrarAuditoria } from "../services/auditoria.service";
import type { Row } from "../types";

/**
 * Registra (o ignora si ya existe) un pago proveniente de un webhook.
 * Es idempotente: si el id_externo ya fue procesado, no hace nada.
 * Solo registra el pago cuando el estado es "approved".
 */
export async function registrarPagoDesdeWebhook(
  idExterno: string,
  proveedor: "mercadopago" | "manual",
  monto: number,
  moneda: string,
  estado: string,
  metodo: string | undefined,
  ventaId: string | undefined,
  payload: unknown,
): Promise<{ registrado: boolean; ventaId?: string; monto?: number }> {
  // 1. Idempotencia: si ya procesamos este evento, no hacemos nada.
  const existente = await pool.query(`SELECT id FROM payment_events WHERE id_externo = $1`, [
    idExterno,
  ]);
  if (existente.rows.length > 0) {
    return { registrado: false };
  }

  // 2. Solo procesamos si el estado es "approved" (pago aceptado).
  const seAplica = estado.toLowerCase() === "approved";
  let ventaActualizada = false;

  await pool.query("BEGIN");
  try {
    // Insertamos el evento de pago (siempre, para auditoría e idempotencia).
    await pool.query(
      `INSERT INTO payment_events (id_externo, proveedor, tipo_evento, estado, monto, moneda, venta_id, payload)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        idExterno,
        proveedor,
        "payment",
        estado,
        monto,
        moneda,
        ventaId ?? null,
        JSON.stringify(payload ?? {}),
      ],
    );

    if (!seAplica || !ventaId) {
      await pool.query("COMMIT");
      return { registrado: true, ventaId: undefined };
    }

    // 3. Bloqueamos la venta para evitar pagos duplicados concurrentes.
    const ventaResult = await pool.query(
      `SELECT id, total::float8 AS total, estado
         FROM ventas
        WHERE id = $1
        FOR UPDATE`,
      [ventaId],
    );
    const venta = ventaResult.rows[0] as Row | undefined;
    if (!venta) {
      await pool.query("COMMIT");
      return { registrado: true, ventaId: undefined };
    }

    const total = toNum(venta.total);
    const estadoActual = String(venta.estado);
    if (estadoActual === "cancelado") {
      await pool.query("COMMIT");
      return { registrado: true, ventaId };
    }

    // Calculamos lo ya pagado.
    const pagadoResult = await pool.query(
      `SELECT COALESCE(SUM(monto), 0)::float8 AS pagado
         FROM pagos_clientes
        WHERE venta_id = $1`,
      [ventaId],
    );
    const pagado = toNum(pagadoResult.rows[0]?.pagado);
    const saldo = round2(total - pagado);

    if (saldo <= 0) {
      // Ya está liquidada.
      await pool.query("COMMIT");
      return { registrado: true, ventaId };
    }

    const montoAAplicar = Math.min(monto, saldo);
    if (montoAAplicar <= 0) {
      await pool.query("COMMIT");
      return { registrado: true, ventaId };
    }

    const nuevoPagado = round2(pagado + montoAAplicar);
    const nuevoEstado = nuevoPagado >= total - 0.001 ? "pagado" : "parcial";

    const codigoPago = `PAG-${require("node:crypto").randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
    const hoyFecha = hoy();

    await pool.query(
      `INSERT INTO pagos_clientes (codigo, venta_id, cliente_id, usuario_id, metodo, tipo, monto, fecha)
       SELECT $1, $2, cliente_id, $3, $4, $5, $6, $7
         FROM ventas WHERE id = $2`,
      [
        codigoPago,
        ventaId,
        undefined, // usuario_id: webhook no tiene usuario autenticado
        metodo ?? "mercadopago",
        montoAAplicar >= saldo - 0.001 ? "completo" : "parcial",
        montoAAplicar,
        hoyFecha,
      ],
    );

    await pool.query(`UPDATE ventas SET estado = $2 WHERE id = $1`, [ventaId, nuevoEstado]);

    ventaActualizada = true;
    await pool.query("COMMIT");

    await registrarAuditoria({
      usuarioId: "sistema",
      accion: "pago_webhook",
      entidad: "pago_cliente",
      entidadId: ventaId,
      despues: {
        idExterno,
        proveedor,
        metodo: metodo ?? "mercadopago",
        monto: montoAAplicar,
        estado: nuevoEstado,
        ventaId,
      },
    });

    return {
      registrado: true,
      ventaId,
      monto: montoAAplicar,
    };
  } catch (error) {
    await pool.query("ROLLBACK");
    throw error;
  }
}

/**
 * Devuelve la pasarela de pago configurada actualmente.
 */
export function obtenerPasarelaPago() {
  return getPaymentGateway();
}
