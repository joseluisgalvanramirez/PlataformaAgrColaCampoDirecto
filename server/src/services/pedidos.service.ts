import { randomUUID } from "node:crypto";
import { pool, withTransaction } from "../db/pool";
import { hoy as fechaHoy } from "../lib/reloj";
import { conflict, notFound, unprocessable } from "../lib/errors";
import { round2, toNum } from "../lib/serialize";
import type { AuthUser, EstadoPedido, Row } from "../types";

const siguienteEstado: Record<EstadoPedido, EstadoPedido | null> = {
  preparando: "listo",
  listo: "entregado",
  entregado: null,
};

export interface CrearPedidoInput {
  clienteId: string;
  items: { productoId: string; cantidad: number }[];
  fecha?: string;
}

export async function listarPedidos(
  filtros: {
    clienteId?: string;
    estado?: EstadoPedido;
    page?: number;
    pageSize?: number;
    q?: string;
    desde?: string;
    hasta?: string;
  } = {},
) {
  const condiciones: string[] = [];
  const params: unknown[] = [];
  if (filtros.clienteId) {
    params.push(filtros.clienteId);
    condiciones.push(`p.cliente_id = $${params.length}`);
  }
  if (filtros.estado) {
    params.push(filtros.estado);
    condiciones.push(`p.estado_pedido = $${params.length}`);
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
       FROM pedidos p
       JOIN clientes c ON c.id = p.cliente_id
      ${where}`,
    params as never[],
  );
  const total = Number(countResult.rows[0]?.total ?? 0);

  const page = Math.max(1, filtros.page ?? 1);
  let pageSize = Math.max(1, filtros.pageSize ?? 20);
  if (pageSize > 100) pageSize = 100;
  const offset = (page - 1) * pageSize;

  const result = await pool.query(
    `SELECT p.*, c.nombre AS cliente_nombre
       FROM pedidos p
       JOIN clientes c ON c.id = p.cliente_id
      ${where}
      ORDER BY p.fecha DESC, p.codigo DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, pageSize, offset] as never[],
  );

  return {
    datos: result.rows.map((row) => ({
      id: row.id,
      codigo: row.codigo,
      clienteId: row.cliente_id,
      clienteNombre: row.cliente_nombre,
      fecha: row.fecha,
      items: row.items,
      total: toNum(row.total),
      estadoPedido: row.estado_pedido,
      ventaId: row.venta_id,
    })),
    total,
    page,
    pageSize,
  };
}

export async function crearPedido(input: CrearPedidoInput, user: AuthUser): Promise<Row> {
  return withTransaction(async (client) => {
    const clienteResult = await client.query(
      `SELECT id, nombre FROM clientes WHERE id = $1 AND activo = TRUE`,
      [input.clienteId],
    );
    if (!clienteResult.rows[0]) throw notFound("El cliente no existe o está inactivo");

    const items: { productoId: string; cantidad: number; precioUnitario: number }[] = [];
    let total = 0;
    for (const item of input.items) {
      const precioResult = await client.query(
        `SELECT precio_venta::float8 AS precio_venta FROM precios WHERE producto_id = $1 ORDER BY id LIMIT 1`,
        [item.productoId],
      );
      const precio = toNum(precioResult.rows[0]?.precio_venta);
      items.push({ ...item, precioUnitario: precio });
      total = round2(total + item.cantidad * precio);
    }

    const fecha = input.fecha ?? fechaHoy();
    const id = randomUUID();
    const codigo = `CB-${id.replace(/-/g, "").slice(0, 8).toUpperCase()}`;
    const result = await client.query(
      `INSERT INTO pedidos (id, codigo, cliente_id, fecha, items, total, estado_pedido)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6,'preparando')
       RETURNING *`,
      [id, codigo, input.clienteId, fecha, JSON.stringify(items), total],
    );
    const pedido = result.rows[0] as Row;
    return {
      id: pedido.id,
      codigo: pedido.codigo,
      clienteId: pedido.cliente_id,
      fecha: pedido.fecha,
      items: pedido.items,
      total: toNum(pedido.total),
      estadoPedido: pedido.estado_pedido,
      creadoPor: user.id,
    };
  });
}

/** Avanza el pedido: preparando -> listo -> entregado. */
export async function cambiarEstadoPedido(id: string, destino: EstadoPedido): Promise<Row> {
  const result = await pool.query(`SELECT * FROM pedidos WHERE id = $1`, [id]);
  const pedido = result.rows[0] as Row | undefined;
  if (!pedido) throw notFound("El pedido no existe");

  const actual = pedido.estado_pedido as EstadoPedido;
  const siguiente = siguienteEstado[actual];
  if (!siguiente) throw conflict("El pedido ya fue entregado");
  if (destino !== siguiente) {
    throw unprocessable(
      `Transición inválida: el pedido está en "${actual}" y solo puede pasar a "${siguiente}"`,
    );
  }

  const actualizado = await pool.query(
    `UPDATE pedidos SET estado_pedido = $2 WHERE id = $1 RETURNING *`,
    [id, destino],
  );
  const row = actualizado.rows[0] as Row;
  return {
    id: row.id,
    codigo: row.codigo,
    clienteId: row.cliente_id,
    fecha: row.fecha,
    items: row.items,
    total: toNum(row.total),
    estadoPedido: row.estado_pedido,
  };
}
