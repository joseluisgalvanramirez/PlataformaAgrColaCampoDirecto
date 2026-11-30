/**
 * Servicio de auditoría de CampoBodega.
 *
 * Registra acciones sensibles en la tabla audit_log para trazabilidad:
 * - Altas, ediciones y desactivaciones de usuarios
 * - Altas, ediciones y desactivaciones de productos, clientes, proveedores
 * - Ventas con precio manual
 * - Pagos de clientes y proveedores
 * - Mermas y ajustes de conteo físico
 * - Cierres de caja
 * - Cambios de precios
 */

import { pool } from "../db/pool";
import type { Row } from "../types";

export interface AuditoriaInput {
  usuarioId: string;
  accion: string;
  entidad: string;
  entidadId?: string;
  antes?: Record<string, unknown>;
  despues?: Record<string, unknown>;
  ip?: string;
}

/** Registra un evento de auditoría. */
export async function registrarAuditoria(input: AuditoriaInput): Promise<void> {
  await pool.query(
    `INSERT INTO audit_log (usuario_id, accion, entidad, entidad_id, antes, despues, ip)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      input.usuarioId,
      input.accion,
      input.entidad,
      input.entidadId ?? null,
      input.antes ? JSON.stringify(input.antes) : null,
      input.despues ? JSON.stringify(input.despues) : null,
      input.ip ?? null,
    ],
  );
}

/** Obtiene el log de auditoría con paginación y filtros. */
export async function listarAuditoria(filtros: {
  usuarioId?: string;
  accion?: string;
  entidad?: string;
  desde?: string;
  hasta?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ datos: Row[]; total: number; page: number; pageSize: number }> {
  const params: unknown[] = [];
  const condiciones: string[] = [];

  if (filtros.usuarioId) {
    params.push(filtros.usuarioId);
    condiciones.push(`usuario_id = $${params.length}`);
  }
  if (filtros.accion) {
    params.push(filtros.accion);
    condiciones.push(`accion = $${params.length}`);
  }
  if (filtros.entidad) {
    params.push(filtros.entidad);
    condiciones.push(`entidad = $${params.length}`);
  }
  if (filtros.desde) {
    params.push(filtros.desde);
    condiciones.push(`creado_en >= $${params.length}`);
  }
  if (filtros.hasta) {
    params.push(filtros.hasta);
    condiciones.push(`creado_en <= $${params.length}`);
  }

  const where = condiciones.length > 0 ? `WHERE ${condiciones.join(" AND ")}` : "";

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total FROM audit_log ${where}`,
    params as never[],
  );
  const total = Number(countResult.rows[0]?.total ?? 0);

  const page = Math.max(1, filtros.page ?? 1);
  let pageSize = Math.max(1, filtros.pageSize ?? 50);
  if (pageSize > 100) pageSize = 100;
  const offset = (page - 1) * pageSize;

  const result = await pool.query(
    `SELECT al.id, al.usuario_id, u.nombre AS usuario_nombre, u.correo AS usuario_correo,
            al.accion, al.entidad, al.entidad_id, al.antes, al.despues, al.ip, al.creado_en
       FROM audit_log al
       LEFT JOIN usuarios u ON u.id = al.usuario_id
       ${where}
       ORDER BY al.creado_en DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, pageSize, offset] as never[],
  );

  return {
    datos: result.rows.map((row) => ({
      id: row.id,
      usuarioId: row.usuario_id,
      usuarioNombre: row.usuario_nombre,
      usuarioCorreo: row.usuario_correo,
      accion: row.accion,
      entidad: row.entidad,
      entidadId: row.entidad_id,
      antes: row.antes,
      despues: row.despues,
      ip: row.ip,
      creadoEn: row.creado_en,
    })),
    total,
    page,
    pageSize,
  };
}
