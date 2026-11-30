import { Router } from "express";
import { query } from "../db/pool";
import { asyncHandler } from "../lib/http";
import { rolesDe } from "../lib/permissions";
import { toNum } from "../lib/serialize";
import { authenticate } from "../middleware/auth";
import { allowRoles } from "../middleware/roles";

const router = Router();

router.use(authenticate);

/**
 * GET /catalogo → catálogo con existencias para la venta.
 * Pensado para el portal del cliente: no expone costos de compra ni saldos.
 */
router.get(
  "/",
  allowRoles(...rolesDe("catalogo")),
  asyncHandler(async (_req, res) => {
    const productos = await query(
      `SELECT p.id, p.codigo, p.nombre, p.categoria, p.unidad, p.organico,
              p.stock_minimo::float8 AS stock_minimo,
              COALESCE((
                SELECT json_agg(json_build_object(
                  'calidad', pr.calidad,
                  'precioCompra', pr.precio_compra::float8,
                  'precioVenta', pr.precio_venta::float8,
                  'precioMayoreo', pr.precio_mayoreo::float8,
                  'precioRestaurante', pr.precio_restaurante::float8
                ) ORDER BY pr.calidad)
                  FROM precios pr WHERE pr.producto_id = p.id
              ), '[]'::json) AS precios,
              COALESCE((
                SELECT SUM(l.cantidad_disponible)
                  FROM lotes l
                 WHERE l.producto_id = p.id
                   AND l.cantidad_disponible > 0
                   AND (l.fecha_caducidad IS NULL OR l.fecha_caducidad >= CURRENT_DATE)
              ), 0)::float8 AS inventario
         FROM productos p
        WHERE p.activo = TRUE
        ORDER BY p.nombre`,
    );

    const lotes = await query(
      `SELECT l.id, l.codigo, l.producto_id, l.calidad,
              l.cantidad_disponible::float8 AS cantidad_disponible,
              l.fecha_recepcion::text AS fecha_recepcion,
              l.fecha_cosecha::text   AS fecha_cosecha,
              l.fecha_caducidad::text AS fecha_caducidad,
              pr.nombre AS proveedor_nombre
         FROM lotes l
         JOIN proveedores pr ON pr.id = l.proveedor_id
        WHERE l.cantidad_disponible > 0
          AND (l.fecha_caducidad IS NULL OR l.fecha_caducidad >= CURRENT_DATE)
        ORDER BY l.fecha_caducidad ASC NULLS LAST, l.fecha_recepcion ASC`,
    );

    res.json({
      productos: productos.rows.map((row) => ({
        id: row.id,
        codigo: row.codigo,
        nombre: row.nombre,
        categoria: row.categoria,
        unidad: row.unidad,
        organico: row.organico,
        stockMinimo: toNum(row.stock_minimo),
        inventario: toNum(row.inventario),
        precios: row.precios,
      })),
      lotes: lotes.rows.map((row) => ({
        id: row.id,
        codigo: row.codigo,
        productoId: row.producto_id,
        calidad: row.calidad,
        cantidadDisponible: toNum(row.cantidad_disponible),
        fechaRecepcion: row.fecha_recepcion,
        fechaCosecha: row.fecha_cosecha,
        fechaCaducidad: row.fecha_caducidad,
        proveedorNombre: row.proveedor_nombre,
      })),
    });
  }),
);

export default router;
