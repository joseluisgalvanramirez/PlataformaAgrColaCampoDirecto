/**
 * Integración de facturación (CFDI).
 *
 * Cada proveedor implementa la misma interfaz. Se elige según
 * la variable de entorno INVOICE_PROVIDER ("facturama" o "null").
 *
 * Si no hay credenciales configuradas, se usa NullProvider: la app funciona
 * normalmente y muestra "Facturación no configurada" en lugar de generar
 * documentos sin proveedor configurado.
 */

export interface FacturaInput {
  ventaId: string;
  clienteId: string;
  clienteNombre: string;
  clienteRfc: string;
  clienteRegimenFiscal?: string;
  clienteCodigoPostal?: string;
  clienteUsoCfdi?: string;
  monto: number;
  moneda?: string;
  referenciaExterna?: string;
}

export interface FacturaResultado {
  uuid: string; // UUID del CFDI (folio fiscal)
  serie?: string;
  folio?: string;
  fecha: string; // ISO
  xml: string; // XML del CFDI
  pdfUrl?: string; // URL del PDF descargable
  estado: string; // "generado", "cancelado", ...
  proveedor: string; // "facturama" | "null"
}

export interface InvoiceProvider {
  generarFactura: (input: FacturaInput) => Promise<FacturaResultado>;
  cancelarFactura?: (uuid: string, motivo: string) => Promise<{ uuid: string; estado: string }>;
  nombre: string;
}

export const INVOICE_PROVIDERS = ["facturama", "null"] as const;
export type InvoiceProviderName = (typeof INVOICE_PROVIDERS)[number];

export function esProveedorValido(proveedor: string): proveedor is InvoiceProviderName {
  return INVOICE_PROVIDERS.includes(proveedor as InvoiceProviderName);
}
