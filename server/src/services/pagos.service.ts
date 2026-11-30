import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { withTransaction } from "../db/pool";
import { hoy as fechaHoy } from "../lib/reloj";
import { conflict, notFound, unprocessable } from "../lib/errors";
import { round2, toNum } from "../lib/serialize";
import { registrarAuditoria } from "./auditoria.service";
import type { AuthUser, MetodoPago, Row } from "../types";

export interface RegistrarPagoInput {
  ventaId: string;
  monto: number;
  metodo: MetodoPago;
  tipo?: "completo" | "anticipo" | "parcial";
  fecha?: string;
}

/**
 * Registra un pago del cliente (completo, anticipo o parcial).
 * No permite exceder el saldo pendiente y actualiza el estado de la venta.
 */
export async function registrarPago(input: RegistrarPagoInput, user: AuthUser): Promise<Row> {
  return withTransaction(async (client: PoolClient) => {
    const ventaResult = await client.query(
      `SELECT id, codigo, cliente_id, total::float8 AS total, estado
         FROM ventas
        WHERE id = $1
        FOR UPDATE`,
      [input.ventaId],
    );
    const venta = ventaResult.rows[0] as Row | undefined;
    if (!venta) throw notFound("La venta no existe");
    if (venta.estado === "cancelado") throw conflict("La venta está cancelada");

    const pagadoResult = await client.query(
      `SELECT COALESCE(SUM(monto), 0)::float8 AS pagado
         FROM pagos_clientes
        WHERE venta_id = $1`,
      [input.ventaId],
    );
    const pagado = toNum(pagadoResult.rows[0]?.pagado);
    const total = toNum(venta.total);
    const saldo = round2(total - pagado);

    if (saldo <= 0) throw conflict("La venta ya está liquidada");
    if (input.monto > saldo + 0.001) {
      throw unprocessable("El pago no puede exceder el saldo pendiente de la venta", {
        total,
        pagado,
        saldo,
        solicitado: input.monto,
      });
    }

    const monto = round2(input.monto);
    const tipo = input.tipo ?? (monto >= saldo - 0.001 ? "completo" : "parcial");
    const fecha = input.fecha ?? fechaHoy();

    const pagoResult = await client.query(
      `INSERT INTO pagos_clientes (codigo, venta_id, cliente_id, usuario_id, metodo, tipo, monto, fecha)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [
        `PAG-${randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`,
        venta.id,
        venta.cliente_id,
        user.id,
        input.metodo,
        tipo,
        monto,
        fecha,
      ],
    );

    const nuevoSaldo = round2(saldo - monto);
    const estado = nuevoSaldo <= 0 ? "pagado" : "parcial";
    await client.query(`UPDATE ventas SET estado = $2 WHERE id = $1`, [venta.id, estado]);

    await registrarAuditoria({
      usuarioId: user.id,
      accion: "pago_cliente",
      entidad: "pago_cliente",
      entidadId: pagoResult.rows[0].id,
      despues: {
        ventaId: venta.id,
        ventaCodigo: venta.codigo,
        metodo: input.metodo,
        tipo,
        monto,
        fecha,
        saldo: nuevoSaldo,
        estado,
      },
    });

    return {
      pago: {
        id: pagoResult.rows[0].id,
        codigo: pagoResult.rows[0].codigo,
        ventaId: venta.id,
        metodo: pagoResult.rows[0].metodo,
        tipo: pagoResult.rows[0].tipo,
        monto,
        fecha,
      },
      venta: {
        id: venta.id,
        codigo: venta.codigo,
        total,
        pagado: round2(pagado + monto),
        saldo: nuevoSaldo,
        estado,
      },
    };
  });
}

export async function listarPagos(
  filtros: {
    clienteId?: string;
    page?: number;
    pageSize?: number;
    q?: string;
    desde?: string;
    hasta?: string;
  } = {},
) {
  const { pool } = await import("../db/pool");
  const params: unknown[] = [];
  const condiciones: string[] = [];
  if (filtros.clienteId) {
    params.push(filtros.clienteId);
    condiciones.push(`p.cliente_id = $${params.length}`);
  }
  if (filtros.q) {
    params.push(`%${filtros.q}%`);
    condiciones.push(`(p.codigo ILIKE $${params.length} OR c.nombre ILIKE $${params.length})`);
  }
  if (filtros.desde) {
    params.push(filtros.desde);
    condiciones.push(`p.fecha >= $${params.length}::date`);
  }
  if (filtros.hasta) {
    params.push(filtros.hasta);
    condiciones.push(`p.fecha <= $${params.length}::date`);
  }
  const where = condiciones.length > 0 ? `WHERE ${condiciones.join(" AND ")}` : "";

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total
       FROM pagos_clientes p
       JOIN clientes c ON c.id = p.cliente_id
       JOIN ventas v ON v.id = p.venta_id
      ${where}`,
    params as never[],
  );
  const total = Number(countResult.rows[0]?.total ?? 0);

  const page = Math.max(1, filtros.page ?? 1);
  let pageSize = Math.max(1, filtros.pageSize ?? 20);
  if (pageSize > 100) pageSize = 100;
  const offset = (page - 1) * pageSize;

  const result = await pool.query(
    `SELECT p.id, p.codigo, p.venta_id, p.cliente_id, p.metodo, p.tipo,
            p.monto::float8 AS monto, p.fecha, c.nombre AS cliente_nombre, v.codigo AS venta_codigo
       FROM pagos_clientes p
       JOIN clientes c ON c.id = p.cliente_id
       JOIN ventas v ON v.id = p.venta_id
       ${where}
      ORDER BY p.fecha DESC, p.codigo DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, pageSize, offset] as never[],
  );

  return {
    datos: result.rows.map((row) => ({
      id: row.id,
      codigo: row.codigo,
      ventaId: row.venta_id,
      ventaCodigo: row.venta_codigo,
      clienteId: row.cliente_id,
      clienteNombre: row.cliente_nombre,
      metodo: row.metodo,
      tipo: row.tipo,
      monto: toNum(row.monto),
      fecha: row.fecha,
    })),
    total,
    page,
    pageSize,
  };
}
