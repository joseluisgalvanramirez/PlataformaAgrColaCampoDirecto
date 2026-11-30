import { pool } from "../db/pool";
import { hoy as fechaHoy } from "../lib/reloj";
import { round2, toNum } from "../lib/serialize";
import type { Row } from "../types";

export interface DashboardMetrics {
  fechaHoy: string;
  ventasHoy: number;
  totalVentasHoy: number;
  ventasHoyCount: number;
  inventarioTotal: number;
  lotesActivos: number;
  lotesPorVencer: number;
  porCobrar: number;
  porCobrarCount: number;
  porPagar: number;
  proveedoresPendientes: number;
  bajaStock: number;
  vencidos: number;
  ventasSemanales: { fecha: string; total: number }[];
}

export async function obtenerDashboard(): Promise<DashboardMetrics> {
  const fechaActual = fechaHoy();

  // Ventas del día
  const ventasHoyResult = await pool.query(
    `SELECT COUNT(*)::int AS total_count,
            COALESCE(SUM(total), 0)::float8 AS total_sum
       FROM ventas
      WHERE fecha = $1::date AND estado <> 'cancelado'`,
    [fechaActual],
  );
  const vh = ventasHoyResult.rows[0] as Row;
  const ventasHoyCount = Number(vh.total_count);
  const totalVentasHoy = toNum(vh.total_sum);

  // Inventario total
  const invResult = await pool.query(
    `SELECT COALESCE(SUM(cantidad_disponible), 0)::float8 AS total_inv,
            COUNT(*) FILTER (WHERE cantidad_disponible > 0)::int AS lotes_activos,
            COUNT(*) FILTER (WHERE cantidad_disponible = 0)::int AS lotes_agotados,
            COUNT(*) FILTER (
              WHERE cantidad_disponible > 0
                AND fecha_caducidad IS NOT NULL
                AND fecha_caducidad < $1::date
            )::int AS lotes_vencidos,
            COUNT(*) FILTER (
              WHERE cantidad_disponible > 0
                AND fecha_caducidad IS NOT NULL
                AND fecha_caducidad >= $1::date
                AND fecha_caducidad <= ($1::date + interval '7 days')
            )::int AS lotes_por_vencer
       FROM lotes`,
    [fechaActual],
  );
  const ir = invResult.rows[0] as Row;
  const inventarioTotal = toNum(ir.total_inv);
  const lotesActivos = Number(ir.lotes_activos);
  const lotesPorVencer = Number(ir.lotes_por_vencer);
  const vencidos = Number(ir.lotes_vencidos);

  // Por cobrar (ventas con saldo pendiente)
  const porCobrarResult = await pool.query(
    `SELECT COUNT(*)::int AS total_count,
            COALESCE(SUM(v.total - COALESCE(p.pagado, 0)), 0)::float8 AS total_sum
       FROM ventas v
       LEFT JOIN (
         SELECT venta_id, SUM(monto) AS pagado
           FROM pagos_clientes
          GROUP BY venta_id
       ) p ON p.venta_id = v.id
      WHERE v.estado <> 'cancelado'
        AND v.total > COALESCE(p.pagado, 0)`,
  );
  const pc = porCobrarResult.rows[0] as Row;
  const porCobrarCount = Number(pc.total_count);
  const porCobrar = toNum(pc.total_sum);

  // Por pagar (pagos a proveedores pendientes)
  const porPagarResult = await pool.query(
    `SELECT COUNT(*)::int AS total_count,
            COALESCE(SUM(monto - pagado), 0)::float8 AS total_sum
       FROM pagos_proveedores
      WHERE monto > pagado`,
  );
  const pp = porPagarResult.rows[0] as Row;
  const porPagar = toNum(pp.total_sum);
  const proveedoresPendientes = Number(pp.total_count);

  // Baja stock: productos con stock disponible menor al mínimo
  const bajaStockResult = await pool.query(
    `SELECT COUNT(*)::int AS total_count
       FROM (
         SELECT p.id, SUM(l.cantidad_disponible) AS disponible, p.stock_minimo
           FROM productos p
           JOIN lotes l ON l.producto_id = p.id
          WHERE p.activo = TRUE
          GROUP BY p.id, p.stock_minimo
         HAVING SUM(l.cantidad_disponible) < p.stock_minimo
       ) sub`,
  );
  const bajaStock = Number(bajaStockResult.rows[0]?.total_count ?? 0);

  // Ventas semanales (últimos 7 días)
  const semanasResult = await pool.query(
    `SELECT to_char(fecha, 'YYYY-MM-DD') AS fecha,
            COALESCE(SUM(total), 0)::float8 AS total
       FROM ventas
      WHERE fecha >= ($1::date - interval '6 days')
        AND fecha <= $1::date
        AND estado <> 'cancelado'
      GROUP BY fecha
      ORDER BY fecha`,
    [fechaActual],
  );
  const ventasSemanales = semanasResult.rows.map((row) => ({
    fecha: row.fecha,
    total: toNum(row.total),
  }));

  return {
    fechaHoy: fechaActual,
    ventasHoy: totalVentasHoy,
    totalVentasHoy,
    ventasHoyCount,
    inventarioTotal,
    lotesActivos,
    lotesPorVencer,
    porCobrar,
    porCobrarCount,
    porPagar,
    proveedoresPendientes,
    bajaStock,
    vencidos,
    ventasSemanales,
  };
}
