import { query } from "../db/pool";
import { notFound } from "../lib/errors";
import { round2, toNum } from "../lib/serialize";
import type { Row } from "../types";

/**
 * Cuenta corriente del proveedor: entregas, vendido, saldo y pagos.
 * `vendido = recibido - disponible - merma`.
 */
export async function cuentaProveedor(proveedorId: string) {
  const proveedorResult = await query(
    `SELECT id, codigo, nombre, contacto, telefono, tipo_pago
       FROM proveedores
      WHERE id = $1`,
    [proveedorId],
  );
  const proveedor = proveedorResult.rows[0] as Row | undefined;
  if (!proveedor) throw notFound("El proveedor no existe");

  const entregas = await query(
    `SELECT l.id, l.codigo,
            l.fecha_recepcion::text AS fecha_recepcion,
            l.fecha_caducidad::text AS fecha_caducidad,
            l.cantidad_recibida::float8   AS cantidad_recibida,
            l.cantidad_disponible::float8 AS cantidad_disponible,
            l.merma::float8 AS merma,
            l.precio_compra::float8 AS precio_compra,
            p.codigo AS producto_codigo, p.nombre AS producto_nombre
       FROM lotes l
       JOIN productos p ON p.id = l.producto_id
      WHERE l.proveedor_id = $1
      ORDER BY l.fecha_recepcion DESC, l.codigo`,
    [proveedorId],
  );

  const pagos = await query(
    `SELECT id, codigo, lote_id, concepto,
            monto::float8 AS monto, pagado::float8 AS pagado,
            fecha_pago::text AS fecha_pago, estado
       FROM pagos_proveedores
      WHERE proveedor_id = $1
      ORDER BY fecha_pago DESC, codigo`,
    [proveedorId],
  );

  let entregado = 0;
  let vendido = 0;
  let merma = 0;
  const lotes = entregas.rows.map((row) => {
    const recibido = toNum(row.cantidad_recibida);
    const disponible = toNum(row.cantidad_disponible);
    const mermaLote = toNum(row.merma);
    const vendidoLote = round2(recibido - disponible - mermaLote);
    entregado = round2(entregado + recibido);
    vendido = round2(vendido + vendidoLote);
    merma = round2(merma + mermaLote);
    return {
      id: row.id,
      codigo: row.codigo,
      productoCodigo: row.producto_codigo,
      productoNombre: row.producto_nombre,
      fechaRecepcion: row.fecha_recepcion,
      fechaCaducidad: row.fecha_caducidad,
      cantidadRecibida: recibido,
      cantidadDisponible: disponible,
      merma: mermaLote,
      vendido: vendidoLote,
      precioCompra: toNum(row.precio_compra),
    };
  });

  const saldo = pagos.rows.reduce((sum, row) => sum + (toNum(row.monto) - toNum(row.pagado)), 0);

  return {
    proveedor: {
      id: proveedor.id,
      codigo: proveedor.codigo,
      nombre: proveedor.nombre,
      contacto: proveedor.contacto,
      telefono: proveedor.telefono,
      tipoPago: proveedor.tipo_pago,
    },
    resumen: {
      entregado,
      vendido,
      merma,
      disponible: round2(entregado - vendido - merma),
      saldo: round2(saldo),
      pagosPendientes: pagos.rows.filter((row) => row.estado !== "pagado").length,
    },
    lotes,
    pagos: pagos.rows.map((row) => ({
      id: row.id,
      codigo: row.codigo,
      loteId: row.lote_id,
      concepto: row.concepto,
      monto: toNum(row.monto),
      pagado: toNum(row.pagado),
      saldo: round2(toNum(row.monto) - toNum(row.pagado)),
      fechaPago: row.fecha_pago,
      estado: row.estado,
    })),
  };
}
