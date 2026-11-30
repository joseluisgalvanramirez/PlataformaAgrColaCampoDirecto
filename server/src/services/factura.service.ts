/**
 * Servicios para facturación (CFDI).
 *
 * Incluye:
 *  - generarFacturaParaVenta: genera el CFDI de una venta usando el proveedor
 *    configurado (Facturama o Null), guarda el UUID/XML/PDF y evita duplicados.
 */

import { pool } from "../db/pool";
import { conflict, notFound } from "../lib/errors";
import { hoy } from "../lib/reloj";
import { toNum } from "../lib/serialize";
import { randomUUID } from "node:crypto";
import { getInvoiceProvider } from "../integrations/invoices/invoice-factory";
import type { FacturaResultado, InvoiceProvider } from "../integrations/invoices/invoice-provider";
import type { Row } from "../types";

/**
 * Genera (o recupera si ya existe) la factura CFDI de una venta.
 * Es idempotente: si ya existe una factura para la venta, la devuelve sin
 * generar otra.
 */
export async function generarFacturaParaVenta(
  ventaId: string,
): Promise<{ factura: FacturaResultado; yaExistia: boolean }> {
  // 1. Verificar si ya existe una factura para esta venta.
  const existente = await pool.query(
    `SELECT uuid, serie, folio, fecha, xml, pdf_url, estado
       FROM facturas
      WHERE venta_id = $1`,
    [ventaId],
  );
  if (existente.rows.length > 0) {
    const row = existente.rows[0] as Row;
    return {
      factura: {
        uuid: String(row.uuid),
        serie: row.serie ? String(row.serie) : undefined,
        folio: row.folio ? String(row.folio) : undefined,
        fecha: String(row.fecha),
        xml: String(row.xml ?? ""),
        pdfUrl: row.pdf_url ? String(row.pdf_url) : undefined,
        estado: String(row.estado),
        proveedor: "facturama",
      },
      yaExistia: true,
    };
  }

  // 2. Obtener la venta y el cliente con datos fiscales.
  const ventaResult = await pool.query(
    `SELECT v.id, v.codigo, v.total::float8 AS total, v.cliente_id,
            c.nombre AS cliente_nombre, c.rfc, c.razon_social, c.regimen_fiscal,
            c.codigo_postal, c.uso_cfdi
       FROM ventas v
       JOIN clientes c ON c.id = v.cliente_id
      WHERE v.id = $1`,
    [ventaId],
  );
  const venta = ventaResult.rows[0] as Row | undefined;
  if (!venta) throw notFound("La venta no existe");

  const total = toNum(venta.total);

  // 3. Generar la factura vía proveedor.
  const proveedor = getInvoiceProvider();
  const resultado = await proveedor.generarFactura({
    ventaId,
    clienteId: String(venta.cliente_id),
    clienteNombre: String(venta.cliente_nombre),
    clienteRfc: String(venta.rfc),
    clienteRegimenFiscal: venta.regimen_fiscal ? String(venta.regimen_fiscal) : undefined,
    clienteCodigoPostal: venta.codigo_postal ? String(venta.codigo_postal) : undefined,
    clienteUsoCfdi: venta.uso_cfdi ? String(venta.uso_cfdi) : undefined,
    monto: total,
    moneda: "MXN",
    referenciaExterna: String(venta.codigo),
  });

  // 4. Guardar en la base de datos.
  await pool.query(
    `INSERT INTO facturas (id, venta_id, uuid, serie, folio, fecha, xml, pdf_url, estado, creado_en)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      randomUUID(),
      ventaId,
      resultado.uuid,
      resultado.serie ?? null,
      resultado.folio ?? null,
      resultado.fecha,
      resultado.xml,
      resultado.pdfUrl ?? null,
      resultado.estado,
      hoy(),
    ],
  );

  return {
    factura: {
      uuid: resultado.uuid,
      serie: resultado.serie ?? undefined,
      folio: resultado.folio ?? undefined,
      fecha: resultado.fecha,
      xml: resultado.xml,
      pdfUrl: resultado.pdfUrl ?? undefined,
      estado: resultado.estado,
      proveedor: resultado.proveedor,
    },
    yaExistia: false,
  };
}

/**
 * Cancela una factura CFDI por motivo.
 * Es idempotente: si ya está cancelada, devuelve el estado actual.
 */
export async function cancelarFacturaParaVenta(
  ventaId: string,
  motivo: string,
): Promise<{ factura: FacturaResultado; yaExistia: boolean }> {
  // 1. Verificar si ya existe una factura para esta venta.
  const existente = await pool.query(
    `SELECT uuid, serie, folio, fecha, xml, pdf_url, estado
       FROM facturas
      WHERE venta_id = $1`,
    [ventaId],
  );
  if (existente.rows.length === 0) {
    throw notFound("La venta no tiene factura asociada");
  }

  const row = existente.rows[0] as Row;
  const uuid = String(row.uuid);
  const estadoActual = String(row.estado);
  if (estadoActual === "cancelado") {
    return {
      factura: {
        uuid,
        serie: row.serie ? String(row.serie) : undefined,
        folio: row.folio ? String(row.folio) : undefined,
        fecha: String(row.fecha),
        xml: String(row.xml ?? ""),
        pdfUrl: row.pdf_url ? String(row.pdf_url) : undefined,
        estado: estadoActual,
        proveedor: "facturama",
      },
      yaExistia: true,
    };
  }

  // 2. Cancelar vía proveedor.
  const proveedor = getInvoiceProvider();
  if (!proveedor.cancelarFactura) {
    throw new Error("El proveedor de facturación no soporta cancelación");
  }
  const resultado = await proveedor.cancelarFactura(uuid, motivo);

  // 3. Actualizar estado en la base de datos.
  await pool.query(`UPDATE facturas SET estado = $1 WHERE venta_id = $2`, [
    resultado.estado,
    ventaId,
  ]);

  return {
    factura: {
      uuid: resultado.uuid,
      serie: row.serie ? String(row.serie) : undefined,
      folio: row.folio ? String(row.folio) : undefined,
      fecha: String(row.fecha),
      xml: String(row.xml ?? ""),
      pdfUrl: row.pdf_url ? String(row.pdf_url) : undefined,
      estado: resultado.estado,
      proveedor: "facturama",
    },
    yaExistia: false,
  };
}
