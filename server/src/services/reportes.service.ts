import { query } from "../db/pool";
import { round2, toNum } from "../lib/serialize";
import type { Row } from "../types";

export interface RangoFechas {
  desde?: string;
  hasta?: string;
}

const filtro = (columna: string, rango: RangoFechas, params: unknown[]): string => {
  const condiciones: string[] = [];
  if (rango.desde) {
    params.push(rango.desde);
    condiciones.push(`${columna} >= $${params.length}::date`);
  }
  if (rango.hasta) {
    params.push(rango.hasta);
    condiciones.push(`${columna} <= $${params.length}::date`);
  }
  return condiciones.length > 0 ? ` AND ${condiciones.join(" AND ")}` : "";
};

/** Reporte operativo: ventas por mes, merma, rentabilidad, proveedores y clientes. */
export async function generarReporte(rango: RangoFechas) {
  const paramsVentas: unknown[] = [];
  const whereVentas = filtro("v.fecha", rango, paramsVentas);

  const ventasPorMes = await query(
    `SELECT to_char(v.fecha, 'YYYY-MM') AS mes,
            COUNT(*)::int AS ventas,
            COALESCE(SUM(v.total), 0)::float8 AS total
       FROM ventas v
      WHERE v.estado <> 'cancelado'${whereVentas}
      GROUP BY 1
      ORDER BY 1`,
    paramsVentas as never[],
  );

  const paramsMerma: unknown[] = [];
  const whereMerma = filtro("m.fecha", rango, paramsMerma);
  const mermaPorProducto = await query(
    `SELECT p.id AS producto_id, p.codigo AS producto_codigo, p.nombre AS producto_nombre,
            COALESCE(SUM(m.cantidad), 0)::float8 AS merma
       FROM movimientos m
       JOIN lotes l ON l.id = m.lote_id
       JOIN productos p ON p.id = l.producto_id
      WHERE m.tipo = 'merma'${whereMerma}
      GROUP BY p.id, p.codigo, p.nombre
      ORDER BY merma DESC, p.nombre`,
    paramsMerma as never[],
  );

  const paramsDetalle: unknown[] = [];
  const whereDetalle = filtro("v.fecha", rango, paramsDetalle);
  const rentabilidad = await query(
    `SELECT p.id AS producto_id, p.codigo AS producto_codigo, p.nombre AS producto_nombre,
            COALESCE(SUM(d.cantidad * d.precio_unitario), 0)::float8 AS ingresos,
            COALESCE(SUM(d.cantidad * d.precio_compra), 0)::float8 AS costo,
            COALESCE(SUM(d.cantidad), 0)::float8 AS kilos
       FROM detalle_venta d
       JOIN ventas v ON v.id = d.venta_id
       JOIN productos p ON p.id = d.producto_id
      WHERE v.estado <> 'cancelado'${whereDetalle}
      GROUP BY p.id, p.codigo, p.nombre
      ORDER BY ingresos DESC`,
    paramsDetalle as never[],
  );

  const paramsLotes: unknown[] = [];
  const whereLotes = filtro("l.fecha_recepcion", rango, paramsLotes);
  const proveedores = await query(
    `SELECT pr.id AS proveedor_id, pr.codigo AS proveedor_codigo, pr.nombre AS proveedor_nombre,
            COALESCE(SUM(l.cantidad_recibida), 0)::float8 AS entregado,
            COALESCE(SUM(l.cantidad_recibida - l.cantidad_disponible - l.merma), 0)::float8 AS vendido
       FROM lotes l
       JOIN proveedores pr ON pr.id = l.proveedor_id
      WHERE TRUE${whereLotes}
      GROUP BY pr.id, pr.codigo, pr.nombre
      ORDER BY entregado DESC`,
    paramsLotes as never[],
  );

  const paramsClientes: unknown[] = [];
  const whereClientes = filtro("v.fecha", rango, paramsClientes);
  const clientes = await query(
    `SELECT c.id AS cliente_id, c.codigo AS cliente_codigo, c.nombre AS cliente_nombre,
            COUNT(v.id)::int AS compras,
            COALESCE(SUM(v.total), 0)::float8 AS total
       FROM ventas v
       JOIN clientes c ON c.id = v.cliente_id
      WHERE v.estado <> 'cancelado'${whereClientes}
      GROUP BY c.id, c.codigo, c.nombre
      ORDER BY total DESC`,
    paramsClientes as never[],
  );

  const totalVentas = ventasPorMes.rows.reduce((sum, row) => sum + toNum(row.total), 0);
  const totalMerma = mermaPorProducto.rows.reduce((sum, row) => sum + toNum(row.merma), 0);

  return {
    rango: { desde: rango.desde ?? null, hasta: rango.hasta ?? null },
    ventasPorMes: ventasPorMes.rows.map((row) => ({
      mes: row.mes,
      ventas: Number(row.ventas),
      total: toNum(row.total),
    })),
    mermaPorProducto: mermaPorProducto.rows.map((row) => ({
      productoId: row.producto_id,
      productoCodigo: row.producto_codigo,
      productoNombre: row.producto_nombre,
      merma: toNum(row.merma),
    })),
    rentabilidadPorProducto: rentabilidad.rows.map((row) => {
      const ingresos = toNum(row.ingresos);
      const costo = toNum(row.costo);
      return {
        productoId: row.producto_id,
        productoCodigo: row.producto_codigo,
        productoNombre: row.producto_nombre,
        kilos: toNum(row.kilos),
        ingresos,
        costo,
        utilidad: round2(ingresos - costo),
        margen: ingresos > 0 ? round2(((ingresos - costo) / ingresos) * 100) : 0,
      };
    }),
    mejoresProveedores: proveedores.rows.map((row) => ({
      proveedorId: row.proveedor_id,
      proveedorCodigo: row.proveedor_codigo,
      proveedorNombre: row.proveedor_nombre,
      entregado: toNum(row.entregado),
      vendido: toNum(row.vendido),
    })),
    mejoresClientes: clientes.rows.map((row) => ({
      clienteId: row.cliente_id,
      clienteCodigo: row.cliente_codigo,
      clienteNombre: row.cliente_nombre,
      compras: Number(row.compras),
      total: toNum(row.total),
    })),
    resumen: {
      totalVentas: round2(totalVentas),
      totalMerma: round2(totalMerma),
      utilidad: round2(
        rentabilidad.rows.reduce((sum, row) => sum + (toNum(row.ingresos) - toNum(row.costo)), 0),
      ),
    },
  };
}

/** Exporta el reporte como CSV con BOM UTF-8 para Excel. */
export async function exportarReporteCSV(rango: RangoFechas): Promise<string> {
  const reporte = await generarReporte(rango);
  const lines: string[] = [];
  lines.push("CampoBodega,Reporte operativo");
  lines.push(`Desde,${reporte.rango.desde ?? "Inicio"}`);
  lines.push(`Hasta,${reporte.rango.hasta ?? "Hoy"}`);
  lines.push("");

  lines.push("Ventas por mes");
  lines.push("Mes,Numero de ventas,Total");
  for (const vm of reporte.ventasPorMes) {
    lines.push(`${vm.mes},${vm.ventas},${vm.total}`);
  }
  lines.push("");

  lines.push("Merma por producto");
  lines.push("Producto,Merma (kg)");
  for (const m of reporte.mermaPorProducto) {
    lines.push(`${m.productoNombre},${m.merma}`);
  }
  lines.push("");

  lines.push("Rentabilidad por producto");
  lines.push("Producto,Ingresos,Costo,Utilidad,Margen %");
  for (const r of reporte.rentabilidadPorProducto) {
    lines.push(`${r.productoNombre},${r.ingresos},${r.costo},${r.utilidad},${r.margen}`);
  }
  lines.push("");

  lines.push("Mejores proveedores");
  lines.push("Proveedor,Entregado (kg),Vendido (kg)");
  for (const p of reporte.mejoresProveedores) {
    lines.push(`${p.proveedorNombre},${p.entregado},${p.vendido}`);
  }
  lines.push("");

  lines.push("Mejores clientes");
  lines.push("Cliente,Compras,Total");
  for (const c of reporte.mejoresClientes) {
    lines.push(`${c.clienteNombre},${c.compras},${c.total}`);
  }
  lines.push("");

  lines.push("Resumen");
  lines.push(`Total ventas,${reporte.resumen.totalVentas}`);
  lines.push(`Total merma,${reporte.resumen.totalMerma}`);
  lines.push(`Utilidad,${reporte.resumen.utilidad}`);

  const bom = "\uFEFF";
  return bom + lines.join("\n");
}

/** Corte de caja: efectivo esperado por los pagos del día. */
export interface CorteCalculado {
  fecha: string;
  efectivo: number;
  spei: number;
  tarjeta: number;
  oxxo: number;
  mercadopago: number;
  total: number;
  movimientos: number;
}

export async function calcularCorte(fecha: string): Promise<CorteCalculado> {
  const result = await query(
    `SELECT COALESCE(SUM(monto) FILTER (WHERE metodo = 'efectivo'), 0)::float8    AS efectivo,
            COALESCE(SUM(monto) FILTER (WHERE metodo = 'spei'), 0)::float8        AS spei,
            COALESCE(SUM(monto) FILTER (WHERE metodo = 'tarjeta'), 0)::float8     AS tarjeta,
            COALESCE(SUM(monto) FILTER (WHERE metodo = 'oxxo'), 0)::float8        AS oxxo,
            COALESCE(SUM(monto) FILTER (WHERE metodo = 'mercadopago'), 0)::float8 AS mercadopago,
            COUNT(*)::int AS movimientos
       FROM pagos_clientes
      WHERE fecha = $1::date`,
    [fecha],
  );
  const row = result.rows[0] as Row;
  const totales = {
    efectivo: toNum(row.efectivo),
    spei: toNum(row.spei),
    tarjeta: toNum(row.tarjeta),
    oxxo: toNum(row.oxxo),
    mercadopago: toNum(row.mercadopago),
  };

  // Restar pagos en efectivo a proveedores del mismo día
  const proveedoresEfectivo = await query(
    `SELECT COALESCE(SUM(pagado) FILTER (WHERE metodo = 'efectivo'), 0)::float8 AS efectivo_proveedores
       FROM pagos_proveedores
      WHERE fecha_pago = $1::date`,
    [fecha],
  );
  const efectivoProveedores = toNum((proveedoresEfectivo.rows[0] as Row)?.efectivo_proveedores);
  totales.efectivo = round2(totales.efectivo - efectivoProveedores);

  const total = Object.values(totales).reduce((sum, value) => sum + value, 0);
  return { fecha, ...totales, total, movimientos: Number(row.movimientos) };
}
