/**
 * Factoría de proveedores de facturación.
 *
 * Lee INVOICE_PROVIDER del entorno:
 *   - "facturama": usa FacturamaProvider (requiere FACTURAMA_API_KEY/SECRET).
 *   - "null": usa NullProvider (no genera facturas).
 *
 * Si se solicita "facturama" pero no hay credenciales, se cae a NullProvider.
 */

import { config } from "../../config";
import { FacturamaProvider, facturamaProvider } from "./facturama-provider";
import { NullProvider, nullProvider } from "./null-provider";
import type { InvoiceProvider, InvoiceProviderName } from "./invoice-provider";

function tieneCredencialesFacturama(): boolean {
  return Boolean(config.facturamaApiKey && config.facturamaApiSecret);
}

export function getInvoiceProvider(proveedorOverride?: InvoiceProviderName): InvoiceProvider {
  const solicitado =
    proveedorOverride ?? (config.invoiceProvider as InvoiceProviderName | undefined) ?? "null";

  if (solicitado === "facturama") {
    if (!tieneCredencialesFacturama()) {
      return nullProvider;
    }
    return facturamaProvider;
  }

  return nullProvider;
}

export function getInvoiceProviderNombre(): InvoiceProviderName | "null" {
  const solicitado = (config.invoiceProvider as InvoiceProviderName | undefined) ?? "null";
  if (solicitado === "facturama" && !tieneCredencialesFacturama()) {
    return "null";
  }
  return solicitado;
}
