/**
 * Pasarela de pago: Manual.
 *
 * Se usa para pagos en efectivo y transferencia (SPEI, OXXO, etc.) que se
 * registran de forma manual por el cajero. No hay proveedor externo, por lo
 * que el "checkout" devuelve una URL ficticia que el frontend debe tratar como
 * "pago registrado manualmente" y el webhook no aplica (el servidor lo crea
 * directamente vía POST /pagos).
 */

import type {
  PaymentGateway,
  PaymentPreferenceInput,
  PaymentPreferenceResult,
  WebhookResult,
} from "./payment-gateway";

export class ManualGateway implements PaymentGateway {
  readonly nombre = "manual";

  async crearPreferencia(input: PaymentPreferenceInput): Promise<PaymentPreferenceResult> {
    // No hay proveedor externo: el pago se registra directamente en el servidor.
    // Devolvemos una URL ficticia para que el frontend sepa que es manual.
    const idExterno = `manual-${input.ventaId}-${Date.now()}`;
    return {
      id: idExterno,
      urlPago: `/pagos/manual/${input.ventaId}`,
      metodo: "efectivo",
      monto: input.monto,
      moneda: input.moneda ?? "MXN",
      estado: "pending",
      referenciaExterna: input.referenciaExterna,
    };
  }

  async procesarWebhook(): Promise<WebhookResult> {
    // Los pagos manuales no llegan por webhook; se crean directamente.
    throw new Error("Los pagos manuales no admiten webhook");
  }
}

export const manualGateway = new ManualGateway();
