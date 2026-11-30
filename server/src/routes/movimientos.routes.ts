import { Router } from "express";
import { z } from "zod";
import { pool, query } from "../db/pool";
import { asyncHandler } from "../lib/http";
import { rolesDe } from "../lib/permissions";
import { toNum } from "../lib/serialize";
import { validate } from "../lib/validate";
import { authenticate } from "../middleware/auth";
import { allowRoles } from "../middleware/roles";

const router = Router();

router.use(authenticate);

/** GET /movimientos → movimientos de inventario paginados (filtros opcionales). */
router.get(
  "/",
  allowRoles(...rolesDe("movimientos")),
  validate({
    query: z.object({
      page: z.coerce.number().int().positive().optional(),
      pageSize: z.coerce.number().int().positive().optional(),
      q: z.string().optional(),
      loteId: z.string().uuid().optional(),
      tipo: z.enum(["entrada", "salida", "merma", "ajuste"]).optional(),
      desde: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
      hasta: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const queryParams = req.query as {
      page?: number;
      pageSize?: number;
      q?: string;
      loteId?: string;
      tipo?: string;
      desde?: string;
      hasta?: string;
    };
    const condiciones: string[] = [];
    const params: unknown[] = [];

    if (queryParams.loteId) {
      params.push(queryParams.loteId);
      condiciones.push(`m.lote_id = $${params.length}`);
    }
    if (queryParams.tipo) {
      params.push(queryParams.tipo);
      condiciones.push(`m.tipo = $${params.length}`);
    }
    if (queryParams.desde) {
      params.push(queryParams.desde);
      condiciones.push(`m.fecha >= $${params.length}::date`);
    }
    if (queryParams.hasta) {
      params.push(queryParams.hasta);
      condiciones.push(`m.fecha <= $${params.length}::date`);
    }
    if (queryParams.q) {
      params.push(`%${queryParams.q}%`);
      condiciones.push(
        `(l.codigo ILIKE $${params.length} OR p.codigo ILIKE $${params.length} OR p.nombre ILIKE $${params.length})`,
      );
    }
    const where = condiciones.length > 0 ? `WHERE ${condiciones.join(" AND ")}` : "";

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total
         FROM movimientos m
         JOIN lotes l ON l.id = m.lote_id
         JOIN productos p ON p.id = l.producto_id
        ${where}`,
      params as never[],
    );
    const total = Number(countResult.rows[0]?.total ?? 0);

    const page = Math.max(1, queryParams.page ?? 1);
    let pageSize = Math.max(1, queryParams.pageSize ?? 20);
    if (pageSize > 100) pageSize = 100;
    const offset = (page - 1) * pageSize;

    const result = await query(
      `SELECT m.id, m.tipo, m.lote_id, m.cantidad::float8 AS cantidad,
              m.fecha::text AS fecha, m.nota,
              l.codigo AS lote_codigo, p.id AS producto_id, p.codigo AS producto_codigo,
              p.nombre AS producto_nombre
         FROM movimientos m
         JOIN lotes l ON l.id = m.lote_id
         JOIN productos p ON p.id = l.producto_id
         ${where}
        ORDER BY m.fecha DESC, m.creado_en DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, offset] as never[],
    );

    res.json({
      datos: result.rows.map((row) => ({
        id: row.id,
        tipo: row.tipo,
        loteId: row.lote_id,
        loteCodigo: row.lote_codigo,
        productoId: row.producto_id,
        productoNombre: row.producto_nombre,
        cantidad: toNum(row.cantidad),
        fecha: row.fecha,
        nota: row.nota,
      })),
      total,
      page,
      pageSize,
    });
  }),
);

export default router;
