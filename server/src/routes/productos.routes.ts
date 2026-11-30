import { Router } from "express";
import { z } from "zod";
import { query, withTransaction } from "../db/pool";
import { conflict, notFound, unprocessable } from "../lib/errors";
import { asyncHandler } from "../lib/http";
import { toNum } from "../lib/serialize";
import { hoy } from "../lib/reloj";
import { validate } from "../lib/validate";
import { authenticate } from "../middleware/auth";
import { allowRoles } from "../middleware/roles";
import { rolesDe } from "../lib/permissions";

const router = Router();

const precioSchema = z.object({
  calidad: z.string().min(2, "La calidad es obligatoria"),
  precioCompra: z.coerce.number().nonnegative(),
  precioVenta: z.coerce.number().nonnegative(),
  precioMayoreo: z.coerce.number().nonnegative(),
  precioRestaurante: z.coerce.number().nonnegative(),
});

const productoSchema = z.object({
  codigo: z.string().min(2).max(32),
  nombre: z.string().min(2, "El nombre es obligatorio"),
  categoria: z.string().min(2, "La categoría es obligatoria"),
  unidad: z.string().min(1).default("kg"),
  organico: z.coerce.boolean().default(false),
  stockMinimo: z.coerce.number().nonnegative().default(0),
  activo: z.boolean().optional(),
  precios: z.array(precioSchema).optional(),
});

router.use(authenticate);

/** GET /productos → catálogo completo (todos los roles autenticados). */
router.get(
  "/",
  allowRoles(...rolesDe("productosLectura")),
  asyncHandler(async (_req, res) => {
    const result = await query(
      `SELECT p.id, p.codigo, p.nombre, p.categoria, p.unidad, p.organico,
              p.stock_minimo::float8 AS stock_minimo, p.activo,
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
                SELECT SUM(l.cantidad_disponible) FROM lotes l WHERE l.producto_id = p.id
              ), 0)::float8 AS inventario
         FROM productos p
        ORDER BY p.nombre`,
    );

    res.json({
      productos: result.rows.map((row) => ({
        id: row.id,
        codigo: row.codigo,
        nombre: row.nombre,
        categoria: row.categoria,
        unidad: row.unidad,
        organico: row.organico,
        stockMinimo: toNum(row.stock_minimo),
        activo: row.activo,
        inventario: toNum(row.inventario),
        precios: row.precios,
      })),
    });
  }),
);

/** POST /productos → alta de producto (admin, almacenista). */
router.post(
  "/",
  allowRoles(...rolesDe("productosEscritura")),
  validate({ body: productoSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof productoSchema>;

    const existente = await query(`SELECT id FROM productos WHERE codigo = $1`, [body.codigo]);
    if (existente.rows.length > 0) throw conflict("Ya existe un producto con ese código");

    const duplicado = await query(`SELECT id FROM productos WHERE nombre = $1 AND categoria = $2`, [
      body.nombre,
      body.categoria,
    ]);
    if (duplicado.rows.length > 0)
      throw conflict("Ya existe un producto con ese nombre y categoría");

    const producto = await withTransaction(async (client) => {
      const result = await client.query(
        `INSERT INTO productos (codigo, nombre, categoria, unidad, organico, stock_minimo, creado_por, actualizado_en)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         RETURNING id, codigo, nombre, categoria, unidad, organico, stock_minimo::float8 AS stock_minimo, activo`,
        [
          body.codigo,
          body.nombre,
          body.categoria,
          body.unidad,
          body.organico,
          body.stockMinimo,
          req.user!.id,
          hoy(),
        ],
      );
      const nuevo = result.rows[0] as Record<string, unknown>;

      for (const precio of body.precios ?? []) {
        await client.query(
          `INSERT INTO precios (producto_id, calidad, precio_compra, precio_venta, precio_mayoreo, precio_restaurante)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [
            nuevo.id,
            precio.calidad,
            precio.precioCompra,
            precio.precioVenta,
            precio.precioMayoreo,
            precio.precioRestaurante,
          ],
        );
      }
      return nuevo;
    });

    res.status(201).json({
      producto: {
        id: producto.id,
        codigo: producto.codigo,
        nombre: producto.nombre,
        categoria: producto.categoria,
        unidad: producto.unidad,
        organico: producto.organico,
        stockMinimo: toNum(producto.stock_minimo),
        activo: producto.activo,
      },
    });
  }),
);

/** PUT /productos/:id → actualiza producto (admin, almacenista). */
router.put(
  "/:id",
  allowRoles(...rolesDe("productosEscritura")),
  validate({ params: z.object({ id: z.string().uuid("Identificador inválido") }) }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const body = req.body as Partial<z.infer<typeof productoSchema>>;

    const actual = await query(`SELECT id FROM productos WHERE id = $1`, [id]);
    if (!actual.rows[0]) throw notFound("El producto no existe");

    if (body.codigo) {
      const duplicado = await query(`SELECT id FROM productos WHERE codigo = $1 AND id <> $2`, [
        body.codigo,
        id,
      ]);
      if (duplicado.rows.length > 0) throw conflict("Ya existe un producto con ese código");
    }

    if (body.nombre || body.categoria) {
      const current = await query(`SELECT nombre, categoria FROM productos WHERE id = $1`, [id]);
      const nombreFinal = body.nombre ?? current.rows[0].nombre;
      const categoriaFinal = body.categoria ?? current.rows[0].categoria;
      const duplicado = await query(
        `SELECT id FROM productos WHERE nombre = $1 AND categoria = $2 AND id <> $3`,
        [nombreFinal, categoriaFinal, id],
      );
      if (duplicado.rows.length > 0)
        throw conflict("Ya existe un producto con ese nombre y categoría");
    }

    const result = await query(
      `UPDATE productos
          SET codigo = COALESCE($2, codigo),
              nombre = COALESCE($3, nombre),
              categoria = COALESCE($4, categoria),
              unidad = COALESCE($5, unidad),
              organico = COALESCE($6, organico),
              stock_minimo = COALESCE($7, stock_minimo),
              activo = COALESCE($8, activo),
              actualizado_en = $9
        WHERE id = $1
        RETURNING id, codigo, nombre, categoria, unidad, organico, stock_minimo::float8 AS stock_minimo, activo`,
      [
        id,
        body.codigo ?? null,
        body.nombre ?? null,
        body.categoria ?? null,
        body.unidad ?? null,
        body.organico ?? null,
        body.stockMinimo ?? null,
        body.activo ?? null,
        hoy(),
      ],
    );
    const producto = result.rows[0] as Record<string, unknown>;
    res.json({
      producto: {
        id: producto.id,
        codigo: producto.codigo,
        nombre: producto.nombre,
        categoria: producto.categoria,
        unidad: producto.unidad,
        organico: producto.organico,
        stockMinimo: toNum(producto.stock_minimo),
        activo: producto.activo,
      },
    });
  }),
);

/** PATCH /productos/:id/activo → activa/desactiva producto (admin, almacenista). */
router.patch(
  "/:id/activo",
  allowRoles(...rolesDe("productosDesactivar")),
  validate({
    params: z.object({ id: z.string().uuid("Identificador inválido") }),
    body: z.object({ activo: z.boolean() }),
  }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const { activo } = req.body as { activo: boolean };

    const actual = await query(`SELECT id, nombre FROM productos WHERE id = $1`, [id]);
    if (!actual.rows[0]) throw notFound("El producto no existe");

    await query(`UPDATE productos SET activo = $2, actualizado_en = $3 WHERE id = $1`, [
      id,
      activo,
      hoy(),
    ]);
    res.json({ producto: { id, nombre: actual.rows[0].nombre, activo } });
  }),
);

/** POST /productos/:id/precios → alta o actualización de precios. */
router.post(
  "/:id/precios",
  allowRoles(...rolesDe("productosEscritura")),
  validate({
    params: z.object({ id: z.string().uuid("Identificador inválido") }),
    body: precioSchema,
  }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const body = req.body as z.infer<typeof precioSchema>;

    const producto = await query(`SELECT id FROM productos WHERE id = $1`, [id]);
    if (!producto.rows[0]) throw notFound("El producto no existe");

    const result = await query(
      `INSERT INTO precios (producto_id, calidad, precio_compra, precio_venta, precio_mayoreo, precio_restaurante)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (producto_id, calidad) DO UPDATE SET
         precio_compra = EXCLUDED.precio_compra,
         precio_venta = EXCLUDED.precio_venta,
         precio_mayoreo = EXCLUDED.precio_mayoreo,
         precio_restaurante = EXCLUDED.precio_restaurante
       RETURNING id, producto_id, calidad, precio_compra::float8 AS precio_compra,
                  precio_venta::float8 AS precio_venta, precio_mayoreo::float8 AS precio_mayoreo,
                  precio_restaurante::float8 AS precio_restaurante`,
      [
        id,
        body.calidad,
        body.precioCompra,
        body.precioVenta,
        body.precioMayoreo,
        body.precioRestaurante,
      ],
    );

    if (!result.rows[0]) throw unprocessable("No fue posible guardar el precio");
    res.status(201).json({ precio: result.rows[0] });
  }),
);

export default router;
