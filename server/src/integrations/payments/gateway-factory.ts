/**
 * Factoría de pasarelas de pago.
 *
 * Lee PAYMENTS_PROVIDER del entorno:
 *   - "mercadopago": usa MercadoPagoGateway (requiere MP_ACCESS_TOKEN).
 *   - "manual": usa ManualGateway (efectivo/transferencia, sin proveedor externo).
 *
 * Si se solicita "mercadopago" pero no hay MP_ACCESS_TOKEN configurado, se
 * cae automáticamente a ManualGateway y la app sigue funcionando (sin pagos
 * con tarjeta hasta que se configuren las credenciales).
 */

import { config } from "../../config";
import { ManualGateway, manualGateway } from "./manual-gateway";
import { MercadoPagoGateway, mercadoPagoGateway } from "./mercado-pago-gateway";
import type { PaymentGateway, PaymentProvider } from "./payment-gateway";

function tieneCredencialesMercadoPago(): boolean {
  return Boolean(config.mercadoPagoAccessToken);
}

export function getPaymentGateway(proveedorOverride?: PaymentProvider): PaymentGateway {
  const solicitado =
    proveedorOverride ?? (config.paymentProvider as PaymentProvider | undefined) ?? "manual";

  if (solicitado === "mercadopago") {
    if (!tieneCredencialesMercadoPago()) {
      // No hay credenciales: caemos a manual para no romper la app.
      return manualGateway;
    }
    return mercadoPagoGateway;
  }

  return manualGateway;
}

export function getPaymentProviderNombre(): PaymentProvider | "manual" {
  const solicitado = (config.paymentProvider as PaymentProvider | undefined) ?? "manual";
  if (solicitado === "mercadopago" && !tieneCredencialesMercadoPago()) {
    return "manual";
  }
  return solicitado;
}
