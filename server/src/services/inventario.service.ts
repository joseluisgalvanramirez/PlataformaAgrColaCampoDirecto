import type { PoolClient } from "pg";
import { pool, query } from "../db/pool";
import { hoy as fechaHoy, diasEntre } from "../lib/reloj";
import { round2, toNum } from "../lib/serialize";
import type { EstadoLote, Row } from "../types";

export const DIAS_POR_VENCER = 7;

const estadoLote = (
  cantidadDisponible: number,
  fechaCaducidad: string | null,
  fechaHoy: string,
): EstadoLote => {
  if (cantidadDisponible <= 0) return "agotado";
  if (fechaCaducidad && fechaCaducidad < fechaHoy) return "vencido";
  if (fechaCaducidad && diasEntre(fechaHoy, fechaCaducidad) <= DIAS_POR_VENCER) {
    return "por_vencer";
  }
  return "disponible";
};

const SELECT_LOTES = `
  SELECT l.id, l.codigo, l.calidad, l.ubicacion,
         l.fecha_recepcion::text AS fecha_recepcion,
         l.fecha_cosecha::text   AS fecha_cosecha,
         l.fecha_caducidad::text AS fecha_caducidad,
         l.cantidad_recibida::float8   AS cantidad_recibida,
         l.cantidad_disponible::float8 AS cantidad_disponible,
         l.merma::float8 AS merma,
         l.precio_compra::float8 AS precio_compra,
         l.forma_pago_proveedor,
         l.producto_id, l.proveedor_id,
         p.codigo AS producto_codigo, p.nombre AS producto_nombre,
         p.categoria, p.unidad, p.organico,
         p.stock_minimo::float8 AS stock_minimo,
         pr.codigo AS proveedor_codigo, pr.nombre AS proveedor_nombre
    FROM lotes l
    JOIN productos p ON p.id = l.producto_id
    JOIN proveedores pr ON pr.id = l.proveedor_id
`;

export async function listarInventario(
  filtros: {
    page?: number;
    pageSize?: number;
    q?: string;
  } = {},
) {
  const fechaActual = fechaHoy();
  const params: unknown[] = [];
  const condiciones: string[] = [];
  if (filtros.q) {
    params.push(`%${filtros.q}%`);
    condiciones.push(
      `(l.codigo ILIKE $${params.length} OR p.codigo ILIKE $${params.length} OR p.nombre ILIKE $${params.length})`,
    );
  }
  const where = condiciones.length > 0 ? `WHERE ${condiciones.join(" AND ")}` : "";

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total
       FROM lotes l
       JOIN productos p ON p.id = l.producto_id
       JOIN proveedores pr ON pr.id = l.proveedor_id
      ${where}`,
    params as never[],
  );
  const total = Number(countResult.rows[0]?.total ?? 0);

  const page = Math.max(1, filtros.page ?? 1);
  let pageSize = Math.max(1, filtros.pageSize ?? 20);
  if (pageSize > 100) pageSize = 100;
  const offset = (page - 1) * pageSize;

  const result = await query(
    `${SELECT_LOTES}
      ${where}
      ORDER BY l.fecha_caducidad ASC NULLS LAST, l.fecha_recepcion ASC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, pageSize, offset] as never[],
  );

  const productos = new Map<string, Row>();
  const resumen = { kgDisponibles: 0, lotesActivos: 0, porVencer: 0, vencidos: 0, agotados: 0 };

  for (const row of result.rows) {
    const disponible = toNum(row.cantidad_disponible);
    const estado = estadoLote(
      disponible,
      (row.fecha_caducidad as string | null) ?? null,
      fechaActual,
    );

    const productoId = String(row.producto_id);
    if (!productos.has(productoId)) {
      productos.set(productoId, {
        id: productoId,
        codigo: row.producto_codigo,
        nombre: row.producto_nombre,
        categoria: row.categoria,
        unidad: row.unidad,
        organico: row.organico,
        stockMinimo: toNum(row.stock_minimo),
        totalDisponible: 0,
        stockBajo: false,
        lotes: [],
      });
    }
    const producto = productos.get(productoId)!;
    producto.totalDisponible = round2(toNum(producto.totalDisponible) + disponible);
    (producto.lotes as Row[]).push({
      id: row.id,
      codigo: row.codigo,
      calidad: row.calidad,
      ubicacion: row.ubicacion,
      proveedorId: row.proveedor_id,
      proveedorNombre: row.proveedor_nombre,
      fechaRecepcion: row.fecha_recepcion,
      fechaCosecha: row.fecha_cosecha,
      fechaCaducidad: row.fecha_caducidad,
      cantidadRecibida: toNum(row.cantidad_recibida),
      cantidadDisponible: disponible,
      merma: toNum(row.merma),
      precioCompra: toNum(row.precio_compra),
      formaPagoProveedor: row.forma_pago_proveedor,
      estado,
    });

    resumen.kgDisponibles = round2(resumen.kgDisponibles + disponible);
    if (disponible > 0) resumen.lotesActivos += 1;
    if (estado === "por_vencer") resumen.porVencer += 1;
    if (estado === "vencido") resumen.vencidos += 1;
    if (estado === "agotado") resumen.agotados += 1;
  }

  const lista = [...productos.values()].map((producto) => ({
    ...producto,
    stockBajo: toNum(producto.totalDisponible) < toNum(producto.stockMinimo),
  }));

  return {
    productos: lista,
    datos: lista,
    total,
    page,
    pageSize,
    fechaActual,
    resumen: {
      ...resumen,
      productosConStockBajo: lista.filter((producto) => producto.stockBajo).length,
    },
  };
}

/**
 * Sugerencia PEPS: el lote que expirará primero entre los que tienen stock
 * y no están vencidos (desempate por fecha de recepción más antigua).
 */
export async function sugerirLote(productoId: string) {
  const fecha = fechaHoy();
  const result = await query(
    `SELECT l.id, l.codigo, l.calidad,
            l.cantidad_disponible::float8 AS cantidad_disponible,
            l.fecha_recepcion::text AS fecha_recepcion,
            l.fecha_caducidad::text AS fecha_caducidad
       FROM lotes l
      WHERE l.producto_id = $1
        AND l.cantidad_disponible > 0
        AND (l.fecha_caducidad IS NULL OR l.fecha_caducidad >= $2::date)
      ORDER BY l.fecha_caducidad ASC NULLS LAST, l.fecha_recepcion ASC
      LIMIT 1`,
    [productoId, fecha],
  );
  const lote = result.rows[0] as Row | undefined;
  if (!lote) return { lote: null, sugiere: false, criterio: "Sin lotes con existencia" };
  return {
    lote: {
      id: lote.id,
      codigo: lote.codigo,
      calidad: lote.calidad,
      cantidadDisponible: toNum(lote.cantidad_disponible),
      fechaRecepcion: lote.fecha_recepcion,
      fechaCaducidad: lote.fecha_caducidad ?? null,
    },
    sugiere: true,
    criterio: "PEPS: lote más antiguo sin vencer con existencia",
  };
}
