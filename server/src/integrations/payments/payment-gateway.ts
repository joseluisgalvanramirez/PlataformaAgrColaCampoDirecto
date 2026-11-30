/**
 * Integración de pasarelas de pago.
 *
 * Cada proveedor implementa la misma interfaz para que el servidor pueda
 * cambiar de proveedor sin tocar el resto de la aplicación. Se elige según
 * la variable de entorno PAYMENTS_PROVIDER ("mercadopago" o "manual").
 *
 * Si no hay credenciales configuradas, se usa ManualGateway automáticamente.
 */

export type PagoMetodo = "efectivo" | "spei" | "tarjeta" | "oxxo" | "mercadopago";

export interface PaymentPreferenceInput {
  ventaId: string;
  monto: number;
  moneda?: string;
  descripcion: string;
  urlExito?: string;
  urlFalla?: string;
  urlPendiente?: string;
  referenciaExterna?: string;
}

export interface PaymentPreferenceResult {
  id: string; // ID de preferencia/pago en el proveedor
  urlPago: string; // URL para redirigir al cliente (checkout)
  metodo: PagoMetodo;
  monto: number;
  moneda: string;
  estado: string; // "pending", "approved", "rejected", etc.
  referenciaExterna?: string;
}

export interface WebhookResult {
  idExterno: string; // ID del evento en el proveedor (idempotencia)
  ventaId?: string;
  monto: number;
  moneda: string;
  estado: string; // "approved", "pending", "rejected", ...
  metodo?: PagoMetodo;
  payload: unknown; // payload crudo recibido
}

export interface PaymentGateway {
  crearPreferencia: (input: PaymentPreferenceInput) => Promise<PaymentPreferenceResult>;
  procesarWebhook: (payload: unknown, signature?: string) => Promise<WebhookResult>;
  nombre: string;
}

export const PAYMENT_PROVIDERS = ["mercadopago", "manual"] as const;
export type PaymentProvider = (typeof PAYMENT_PROVIDERS)[number];

export function esProveedorValido(proveedor: string): proveedor is PaymentProvider {
  return PAYMENT_PROVIDERS.includes(proveedor as PaymentProvider);
}
