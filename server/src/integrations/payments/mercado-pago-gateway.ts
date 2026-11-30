/**
 * Pasarela de pago: Mercado Pago (Checkout Pro, modo sandbox).
 *
 * Usa la API REST de Mercado Pago directamente para no depender del SDK oficial.
 * Las credenciales se leen de las variables de entorno:
 *   - MP_ACCESS_TOKEN: token de acceso (sandbox: TEST-...)
 *   - MP_PUBLIC_KEY: clave pública (opcional, solo para frontend)
 *
 * En sandbox, los pagos nunca se debitan de verdad; se simulan desde la consola
 * de Mercado Pago o enviando un webhook de prueba.
 */

import type {
  PaymentGateway,
  PaymentPreferenceInput,
  PaymentPreferenceResult,
  WebhookResult,
} from "./payment-gateway";
import type { PagoMetodo } from "./payment-gateway";
import { config } from "../../config";

function esSandbox(token: string | undefined): boolean {
  if (!token) return false;
  return token.startsWith("TEST-");
}

function obtenerAccessToken(): string | undefined {
  return config.mercadoPagoAccessToken;
}

function obtenerPublicKey(): string | undefined {
  return config.mercadoPagoPublicKey;
}

const API_BASE = "https://api.mercadopago.com";

function generarIdempotencyKey(ventaId: string): string {
  return `mp-${ventaId}-${Date.now()}`;
}

export class MercadoPagoGateway implements PaymentGateway {
  readonly nombre = "mercadopago";

  async crearPreferencia(input: PaymentPreferenceInput): Promise<PaymentPreferenceResult> {
    const accessToken = obtenerAccessToken();
    if (!accessToken || !esSandbox(accessToken)) {
      throw new Error(
        "Mercado Pago no está configurado. Define MP_ACCESS_TOKEN con un token sandbox (TEST-...)",
      );
    }

    const body = {
      external_reference: input.referenciaExterna || input.ventaId,
      title: input.descripcion,
      description: input.descripcion,
      quantity: 1,
      unit_price: input.monto,
      currency_id: input.moneda ?? "MXN",
      notification_url: `${config.publicBaseUrl}/pagos/webhook`,
      back_urls: {
        success: input.urlExito ?? `${config.publicBaseUrl}/pagos/exito`,
        failure: input.urlFalla ?? `${config.publicBaseUrl}/pagos/falla`,
        pending: input.urlPendiente ?? `${config.publicBaseUrl}/pagos/pendiente`,
      },
      payment_methods: {
        excluded_payment_types: [],
        excluded_payment_methods: [],
        installments: 12,
        default_payment_method_id: undefined,
      },
    };

    const respuesta = await fetch(`${API_BASE}/checkout/preferences`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": generarIdempotencyKey(input.ventaId),
      },
      body: JSON.stringify(body),
    });

    if (!respuesta.ok) {
      const texto = await respuesta.text();
      throw new Error(`Mercado Pago rechazó la preferencia (${respuesta.status}): ${texto}`);
    }

    const data = (await respuesta.json()) as {
      id: string;
      init_point: string;
      sandbox_init_point: string;
    };

    // En sandbox usamos sandbox_init_point si existe, si no init_point.
    const urlPago = data.sandbox_init_point || data.init_point;

    return {
      id: data.id,
      urlPago,
      metodo: "mercadopago",
      monto: input.monto,
      moneda: input.moneda ?? "MXN",
      estado: "pending",
      referenciaExterna: input.referenciaExterna,
    };
  }

  async procesarWebhook(payload: unknown, signature?: string): Promise<WebhookResult> {
    const accessToken = obtenerAccessToken();
    if (!accessToken) {
      throw new Error("Mercado Pago no configurado");
    }

    // Mercado Pago envía el id del recurso en los query params o en el body.
    // El webhook típico tiene: { id: <payment_id>, topic: "payment", ... }
    const payloadObj = payload as Record<string, unknown>;
    const dataObj = payloadObj.data as Record<string, unknown> | undefined;
    const idExterno = String(payloadObj.id ?? dataObj?.id ?? "");
    if (!idExterno) {
      throw new Error("Webhook de Mercado Pago sin id de recurso");
    }

    // Verificación de firma: Mercado Pago envía x-signature con el formato
    // "ts=...;v1=...". Validamos usando el access token como secreto (HMAC SHA256).
    if (signature) {
      await this.verificarFirma(signature, JSON.stringify(payload), accessToken);
    }

    // Consultamos el pago real a Mercado Pago para obtener el estado definitivo
    // (evitamos confiar ciegamente en el webhook).
    const pagoRespuesta = await fetch(`${API_BASE}/v1/payments/${idExterno}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!pagoRespuesta.ok) {
      // Si el pago aún no existe o no se puede consultar, usamos el estado del webhook.
      const estadoWebhook = payloadObj.status ?? dataObj?.status ?? "pending";
      return {
        idExterno,
        ventaId: undefined,
        monto: Number(payloadObj.transaction_amount ?? 0),
        moneda: (payloadObj.currency_id as string) ?? "MXN",
        estado: String(estadoWebhook),
        metodo: "mercadopago",
        payload,
      };
    }

    const pago = (await pagoRespuesta.json()) as Record<string, unknown>;
    const estado = String(pago.status ?? "pending");
    const monto = Number(pago.transaction_amount ?? 0);
    const moneda = (pago.currency_id as string) ?? "MXN";
    const metodo = (pago.payment_method_id as PagoMetodo) ?? "mercadopago";
    const ventaId = String(pago.external_reference ?? "");

    return {
      idExterno,
      ventaId: ventaId || undefined,
      monto,
      moneda,
      estado,
      metodo,
      payload,
    };
  }

  private async verificarFirma(
    signature: string,
    payload: string,
    accessToken: string,
  ): Promise<void> {
    // Mercado Pago envía el encabezado x-signature con formato:
    //   ts=1710000000;v1=<hmac-sha256 hex>
    // El HMAC se calcula sobre: `${ts}.${payload}` usando el access token como clave.
    try {
      const partes = signature.split(",").map((p) => p.trim());
      let ts = "";
      let v1 = "";
      for (const parte of partes) {
        const [k, v] = parte.split("=");
        if (k === "ts") ts = v;
        if (k === "v1") v1 = v;
      }
      if (!ts || !v1) {
        throw new Error("Firma de Mercado Pago malformada");
      }

      const mensaje = `${ts}.${payload}`;
      const esperado = await calcularHmacSha256(mensaje, accessToken);
      if (esperado !== v1) {
        throw new Error("Firma de Mercado Pago inválida");
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes("inválida")) {
        throw error;
      }
      throw new Error("No se pudo verificar la firma de Mercado Pago");
    }
  }
}

async function calcularHmacSha256(mensaje: string, clave: string): Promise<string> {
  const encoder = new TextEncoder();
  const datos = encoder.encode(mensaje);
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(clave),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const firma = await crypto.subtle.sign("HMAC", key, datos);
  const hex = Array.from(new Uint8Array(firma))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return hex;
}

export const mercadoPagoGateway = new MercadoPagoGateway();
