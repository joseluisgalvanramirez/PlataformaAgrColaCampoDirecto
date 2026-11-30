import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { pool, withTransaction } from "../db/pool";
import { hoy as fechaHoy } from "../lib/reloj";
import { conflict, notFound, unprocessable } from "../lib/errors";
import { addDays, round2, toNum } from "../lib/serialize";
import { registrarAuditoria } from "./auditoria.service";
import type { AuthUser, Row } from "../types";

export type Calidad = "primera" | "segunda" | "tercera";
export type FormaPagoProveedor = "al_recibir" | "consignacion" | "plazo";

export interface CrearLoteInput {
  productoId: string;
  proveedorId: string;
  calidad: Calidad;
  ubicacion?: string;
  fechaCosecha?: string;
  fechaCaducidad?: string;
  cantidad: number;
  precioCompra: number;
  formaPagoProveedor: FormaPagoProveedor;
  fechaPagoProveedor?: string;
  mermaInicial?: number;
}

/** Formato LT-DDMMAA-XXX */
export const generarCodigoLote = (fecha: string): string => {
  const [year, month, day] = fecha.split("-");
  const sufijo = randomUUID().replace(/-/g, "").slice(0, 3).toUpperCase();
  return `LT-${day}${month}${year.slice(-2)}-${sufijo}`;
};

function loteRow(row: Row, pagoProveedor?: { monto: number; estado: string } | null) {
  return {
    id: row.id,
    codigo: row.codigo,
    productoId: row.producto_id,
    proveedorId: row.proveedor_id,
    calidad: row.calidad,
    ubicacion: row.ubicacion ?? "",
    fechaRecepcion: row.fecha_recepcion,
    fechaCosecha: row.fecha_cosecha ?? "",
    fechaCaducidad: row.fecha_caducidad ?? "",
    cantidadRecibida: toNum(row.cantidad_recibida),
    cantidadDisponible: toNum(row.cantidad_disponible),
    merma: toNum(row.merma),
    precioCompra: toNum(row.precio_compra),
    formaPagoProveedor: row.forma_pago_proveedor,
    productoNombre: row.producto_nombre,
    proveedorNombre: row.proveedor_nombre,
    pagoProveedor,
  };
}

export async function crearLote(input: CrearLoteInput, user: AuthUser): Promise<Row> {
  const fecha = input.fechaPagoProveedor ?? fechaHoy();
  const codigo = generarCodigoLote(fecha);

  return withTransaction(async (client) => {
    const result = await client.query(
      `INSERT INTO lotes (
         codigo, producto_id, proveedor_id, calidad, ubicacion,
         fecha_recepcion, fecha_cosecha, fecha_caducidad,
         cantidad_recibida, cantidad_disponible, merma, precio_compra, forma_pago_proveedor
       ) VALUES ($1,$2,$3,$4,$5,$6::date,$7::date,$8::date,$9,$9,0,$10,$11)
       RETURNING *`,
      [
        codigo,
        input.productoId,
        input.proveedorId,
        input.calidad,
        input.ubicacion ?? null,
        fecha,
        input.fechaCosecha ?? null,
        input.fechaCaducidad ?? null,
        input.cantidad,
        input.precioCompra,
        input.formaPagoProveedor,
      ],
    );
    // Determinar pagoProveedor para la respuesta
    let pagoProveedor: { monto: number; estado: string } | null = null;
    if (input.formaPagoProveedor === "al_recibir") {
      pagoProveedor = { monto: round2(input.cantidad * input.precioCompra), estado: "pagado" };
    } else if (input.formaPagoProveedor === "plazo") {
      pagoProveedor = { monto: round2(input.cantidad * input.precioCompra), estado: "pendiente" };
    }

    // Movimiento de entrada
    await client.query(
      `INSERT INTO movimientos (tipo, lote_id, cantidad, fecha, nota, usuario_id)
       VALUES ('entrada', $1, $2, $3::date, $4, $5)`,
      [result.rows[0].id, input.cantidad, fecha, `Entrada de ${input.cantidad} kg`, user.id],
    );

    // Pago al proveedor según forma de pago
    if (input.formaPagoProveedor === "al_recibir") {
      const pagoCodigo = `PAG-${randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
      await client.query(
        `INSERT INTO pagos_proveedores (codigo, proveedor_id, lote_id, concepto, referencia, metodo, monto, pagado, fecha_pago, estado, creado_en)
         VALUES ($1,$2,$3,$4,$5,'efectivo',$6,$6,$7::date,'pagado',$7::date)`,
        [
          pagoCodigo,
          input.proveedorId,
          result.rows[0].id,
          `Pago al recibir · lote ${codigo}`,
          codigo,
          input.cantidad * input.precioCompra,
          fecha,
        ],
      );
    } else if (input.formaPagoProveedor === "plazo") {
      const pagoCodigo = `PAG-${randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
      const monto = input.cantidad * input.precioCompra;
      await client.query(
        `INSERT INTO pagos_proveedores (codigo, proveedor_id, lote_id, concepto, referencia, metodo, monto, pagado, fecha_pago, estado, creado_en)
         VALUES ($1,$2,$3,$4,$5,'spei',$6,0,$7::date,'pendiente',$7::date)`,
        [
          pagoCodigo,
          input.proveedorId,
          result.rows[0].id,
          `Pago a plazo · lote ${codigo}`,
          codigo,
          monto,
          fecha,
        ],
      );
    }
    // consignacion: no se genera pago

    return loteRow(result.rows[0] as Row, pagoProveedor);
  });
}

export async function registrarMerma(
  input: { loteId: string; cantidad: number; nota?: string },
  user: AuthUser,
) {
  return withTransaction(async (client) => {
    const loteResult = await client.query(`SELECT * FROM lotes WHERE id = $1 FOR UPDATE`, [
      input.loteId,
    ]);
    const lote = loteResult.rows[0] as Row | undefined;
    if (!lote) throw notFound("El lote no existe");

    const disponible = Number(lote.cantidad_disponible);
    if (input.cantidad > disponible) {
      throw unprocessable(
        `La merma (${input.cantidad} kg) supera la existencia disponible del lote (${disponible} kg)`,
      );
    }

    await client.query(
      `UPDATE lotes
          SET cantidad_disponible = cantidad_disponible - $2,
              merma = merma + $2
        WHERE id = $1`,
      [input.loteId, input.cantidad],
    );

    await client.query(
      `INSERT INTO movimientos (tipo, lote_id, cantidad, fecha, nota, usuario_id)
       VALUES ('merma', $1, $2, $3, $4, $5)`,
      [input.loteId, input.cantidad, fechaHoy(), input.nota ?? "Merma registrada", user.id],
    );

    // Obtener el lote actualizado para la respuesta
    const updated = await client.query(`SELECT * FROM lotes WHERE id = $1`, [input.loteId]);
    const updatedLote = updated.rows[0] as Row;

    await registrarAuditoria({
      usuarioId: user.id,
      accion: "merma_lote",
      entidad: "lote",
      entidadId: input.loteId,
      antes: { cantidadDisponible: lote.cantidad_disponible, merma: lote.merma },
      despues: {
        cantidadDisponible: updatedLote.cantidad_disponible,
        merma: updatedLote.merma,
        cantidadMerma: input.cantidad,
      },
    });

    return { lote: loteRow(updatedLote) };
  });
}

export async function listarLotes(
  filtros: {
    productoId?: string;
    proveedorId?: string;
    page?: number;
    pageSize?: number;
    q?: string;
    desde?: string;
    hasta?: string;
  } = {},
) {
  const { pool } = await import("../db/pool");
  const condiciones: string[] = [];
  const params: unknown[] = [];
  if (filtros.productoId) {
    params.push(filtros.productoId);
    condiciones.push(`l.producto_id = $${params.length}`);
  }
  if (filtros.proveedorId) {
    params.push(filtros.proveedorId);
    condiciones.push(`l.proveedor_id = $${params.length}`);
  }
  if (filtros.q) {
    params.push(`%${filtros.q}%`);
    condiciones.push(
      `(l.codigo ILIKE $${params.length} OR p.codigo ILIKE $${params.length} OR p.nombre ILIKE $${params.length})`,
    );
  }
  if (filtros.desde) {
    params.push(filtros.desde);
    condiciones.push(`l.fecha_recepcion >= $${params.length}::date`);
  }
  if (filtros.hasta) {
    params.push(filtros.hasta);
    condiciones.push(`l.fecha_recepcion <= $${params.length}::date`);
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

  const result = await pool.query(
    `SELECT l.*, p.nombre AS producto_nombre, pr.nombre AS proveedor_nombre
       FROM lotes l
       JOIN productos p ON p.id = l.producto_id
       JOIN proveedores pr ON pr.id = l.proveedor_id
      ${where}
      ORDER BY l.fecha_recepcion DESC, l.codigo
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, pageSize, offset] as never[],
  );

  return {
    datos: result.rows.map((row) => loteRow(row)),
    total,
    page,
    pageSize,
  };
}
