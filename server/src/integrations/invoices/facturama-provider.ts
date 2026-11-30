/**
 * Proveedor de facturación: Facturama (modo sandbox).
 *
 * Usa la API REST de Facturama para generar CFDI. Las credenciales se leen de
 * las variables de entorno:
 *   - FACTURAMA_API_KEY: usuario/API key
 *   - FACTURAMA_API_SECRET: contraseña/secret
 *
 * En sandbox las facturas no tienen valor fiscal real; sirven para probar el
 * flujo de generación.
 */

import type { FacturaInput, FacturaResultado, InvoiceProvider } from "./invoice-provider";
import { config } from "../../config";

const API_BASE = "https://apisandbox.facturama.mx";

function authHeader(): string {
  const user = config.facturamaApiKey;
  const secret = config.facturamaApiSecret;
  if (!user || !secret) {
    throw new Error(
      "Facturama no está configurado. Define FACTURAMA_API_KEY y FACTURAMA_API_SECRET",
    );
  }
  const token = Buffer.from(`${user}:${secret}`).toString("base64");
  return `Basic ${token}`;
}

export class FacturamaProvider implements InvoiceProvider {
  readonly nombre = "facturama";

  async generarFactura(input: FacturaInput): Promise<FacturaResultado> {
    if (!config.facturamaApiKey || !config.facturamaApiSecret) {
      throw new Error(
        "Facturama no está configurado. Define FACTURAMA_API_KEY y FACTURAMA_API_SECRET",
      );
    }

    // Facturama espera los datos del cliente y los conceptos (ítems).
    const body = {
      Serie: input.referenciaExterna ?? undefined,
      Folio: undefined,
      Moneda: input.moneda ?? "MXN",
      TipoDeComprobante: "I",
      LugarExpedicion: input.clienteCodigoPostal || undefined,
      Emisor: {
        Rfc: config.facturamaApiKey, // El emisor es quien emite (la bodega)
        Nombre: "CampoBodega",
        RegimenFiscal: "601",
        UsoCfdi: "G03",
        Domicilio: {
          CodigoPostal: input.clienteCodigoPostal || "00000",
        },
      },
      Receptor: {
        Rfc: input.clienteRfc,
        Nombre: input.clienteNombre,
        RegimenFiscal: input.clienteRegimenFiscal || "601",
        UsoCfdi: input.clienteUsoCfdi || "G03",
        Domicilio: {
          CodigoPostal: input.clienteCodigoPostal || "00000",
        },
      },
      Conceptos: [
        {
          ClaveProdServ: "01010101",
          NoIdentificacion: input.ventaId,
          Descripcion: `Venta ${input.ventaId} - CampoBodega`,
          Cantidad: 1,
          ValorUnitario: input.monto,
          Importe: input.monto,
          Descuento: 0,
        },
      ],
    };

    const respuesta = await fetch(`${API_BASE}/api/v1/cfdi`, {
      method: "POST",
      headers: {
        Authorization: authHeader(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!respuesta.ok) {
      const texto = await respuesta.text();
      throw new Error(`Facturama rechazó la factura (${respuesta.status}): ${texto}`);
    }

    const data = (await respuesta.json()) as Record<string, unknown>;
    const uuid = String(
      (data.Uuid as string | undefined) ?? (data.uuid as string | undefined) ?? "",
    );
    const serie = String(
      (data.Serie as string | undefined) ?? (data.serie as string | undefined) ?? "",
    );
    const folio = String(
      (data.Folio as string | undefined) ?? (data.folio as string | undefined) ?? "",
    );
    const fecha = String(
      (data.Fecha as string | undefined) ?? data.fecha ?? new Date().toISOString(),
    );

    return {
      uuid,
      serie,
      folio,
      fecha,
      xml: String((data.Xml as string | undefined) ?? (data.xml as string | undefined) ?? ""),
      pdfUrl:
        (data.PdfUrl as string | undefined) ?? (data.pdfUrl as string | undefined) ?? undefined,
      estado: "generado",
      proveedor: "facturama",
    };
  }

  async cancelarFactura(uuid: string, motivo: string): Promise<{ uuid: string; estado: string }> {
    if (!config.facturamaApiKey || !config.facturamaApiSecret) {
      throw new Error(
        "Facturama no está configurado. Define FACTURAMA_API_KEY y FACTURAMA_API_SECRET",
      );
    }

    // Facturama cancellation endpoint
    const respuesta = await fetch(`${API_BASE}/api/v1/cfdi/cancel/${uuid}`, {
      method: "POST",
      headers: {
        Authorization: authHeader(),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ motivo }),
    });

    if (!respuesta.ok) {
      const texto = await respuesta.text();
      throw new Error(`Facturama rechazó la cancelación (${respuesta.status}): ${texto}`);
    }

    const data = (await respuesta.json()) as Record<string, unknown>;
    const estado = String(
      (data.Estado as string | undefined) ?? (data.estado as string | undefined) ?? "cancelado",
    );

    return { uuid, estado };
  }
}

export const facturamaProvider = new FacturamaProvider();
