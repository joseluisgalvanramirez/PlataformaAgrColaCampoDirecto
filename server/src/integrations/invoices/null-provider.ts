/**
 * Proveedor de facturación: Null (no-op).
 *
 * Se usa cuando no hay proveedor de facturación configurado. No genera ningún
 * documento; simplemente devuelve un resultado vacío indicando que no está
 * configurado. La app debe mostrar "Facturación no configurada" al usuario.
 */

import type { FacturaInput, FacturaResultado, InvoiceProvider } from "./invoice-provider";

export class NullProvider implements InvoiceProvider {
  readonly nombre = "null";

  async generarFactura(): Promise<FacturaResultado> {
    throw new Error(
      "Facturación no configurada. Define INVOICE_PROVIDER=facturama y las credenciales de Facturama para generar CFDI",
    );
  }

  async cancelarFactura(): Promise<{ uuid: string; estado: string }> {
    throw new Error(
      "Facturación no configurada. Define INVOICE_PROVIDER=facturama y las credenciales de Facturama para cancelar CFDI",
    );
  }
}

export const nullProvider = new NullProvider();
