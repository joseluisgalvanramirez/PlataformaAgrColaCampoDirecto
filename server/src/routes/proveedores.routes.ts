import { Router } from "express";
import { z } from "zod";
import { query, withTransaction } from "../db/pool";
import { conflict, forbidden, notFound, unprocessable } from "../lib/errors";
import { asyncHandler } from "../lib/http";
import { rolesDe } from "../lib/permissions";
import { round2, toNum } from "../lib/serialize";
import { hoy } from "../lib/reloj";
import { validate } from "../lib/validate";
import { authenticate } from "../middleware/auth";
import { allowRoles } from "../middleware/roles";
import { cuentaProveedor } from "../services/proveedores.service";
import { registrarAuditoria } from "../services/auditoria.service";
import { randomUUID } from "node:crypto";
import type { Row } from "../types";

const router = Router();

router.use(authenticate);

const proveedorSchema = z.object({
  nombre: z.string().min(2, "El nombre es obligatorio"),
  contacto: z.string().min(1, "El contacto es obligatorio"),
  telefono: z.string().min(1, "El teléfono es obligatorio"),
  ubicacion: z.string().optional(),
  tipoPago: z.enum(["al_recibir", "consignacion", "plazo"]),
  rfc: z.string().min(1).optional().nullable(),
  activo: z.boolean().optional(),
});

/** GET /proveedores → listado de proveedores. */
router.get(
  "/",
  allowRoles(...rolesDe("proveedoresLista")),
  asyncHandler(async (_req, res) => {
    const result = await query(
      `SELECT id, codigo, nombre, contacto, telefono, tipo_pago, activo, ubicacion, rfc
         FROM proveedores
        ORDER BY nombre`,
    );
    res.json({
      proveedores: result.rows.map((row) => ({
        id: row.id,
        codigo: row.codigo,
        nombre: row.nombre,
        contacto: row.contacto,
        telefono: row.telefono,
        tipoPago: row.tipo_pago,
        ubicacion: row.ubicacion,
        rfc: row.rfc,
        activo: row.activo,
      })),
    });
  }),
);

/** POST /proveedores → alta de proveedor (admin, almacenista). */
router.post(
  "/",
  allowRoles(...rolesDe("proveedoresEscritura")),
  validate({ body: proveedorSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof proveedorSchema>;
    const usuario = req.user!;

    const existente = await query(`SELECT id FROM proveedores WHERE nombre = $1`, [body.nombre]);
    if (existente.rows.length > 0) throw conflict("Ya existe un proveedor con ese nombre");

    const codigo = `PROV-${hoy().replace(/-/g, "")}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const result = await query(
      `INSERT INTO proveedores (codigo, nombre, contacto, telefono, ubicacion, tipo_pago, rfc, creado_por, actualizado_en)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING id, codigo, nombre, contacto, telefono, tipo_pago, ubicacion, rfc, activo`,
      [
        codigo,
        body.nombre,
        body.contacto,
        body.telefono,
        body.ubicacion ?? null,
        body.tipoPago,
        body.rfc ?? null,
        usuario.id,
        hoy(),
      ],
    );
    await registrarAuditoria({
      usuarioId: usuario.id,
      accion: "alta_proveedor",
      entidad: "proveedor",
      entidadId: result.rows[0].id,
      despues: {
        codigo,
        nombre: body.nombre,
        contacto: body.contacto,
        telefono: body.telefono,
        tipoPago: body.tipoPago,
        rfc: body.rfc ?? null,
      },
    });
    res.status(201).json({ proveedor: result.rows[0] });
  }),
);

/** PUT /proveedores/:id → actualiza proveedor (admin, almacenista). */
router.put(
  "/:id",
  allowRoles(...rolesDe("proveedoresEscritura")),
  validate({
    params: z.object({ id: z.string().uuid("Identificador inválido") }),
    body: proveedorSchema.partial(),
  }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const body = req.body as Partial<z.infer<typeof proveedorSchema>>;
    const usuario = req.user!;

    const actual = await query(`SELECT id FROM proveedores WHERE id = $1`, [id]);
    if (!actual.rows[0]) throw notFound("El proveedor no existe");

    if (body.nombre) {
      const duplicado = await query(`SELECT id FROM proveedores WHERE nombre = $1 AND id <> $2`, [
        body.nombre,
        id,
      ]);
      if (duplicado.rows.length > 0) throw conflict("Ya existe un proveedor con ese nombre");
    }

    const result = await query(
      `UPDATE proveedores
          SET nombre = COALESCE($2, nombre),
              contacto = COALESCE($3, contacto),
              telefono = COALESCE($4, telefono),
              ubicacion = COALESCE($5, ubicacion),
              tipo_pago = COALESCE($6, tipo_pago),
              rfc = COALESCE($7, rfc),
              actualizado_en = $8
        WHERE id = $1
        RETURNING id, codigo, nombre, contacto, telefono, tipo_pago, ubicacion, rfc, activo`,
      [
        id,
        body.nombre ?? null,
        body.contacto ?? null,
        body.telefono ?? null,
        body.ubicacion ?? null,
        body.tipoPago ?? null,
        body.rfc ?? null,
        hoy(),
      ],
    );
    await registrarAuditoria({
      usuarioId: usuario.id,
      accion: "edicion_proveedor",
      entidad: "proveedor",
      entidadId: id,
      despues: {
        nombre: body.nombre,
        contacto: body.contacto,
        telefono: body.telefono,
        ubicacion: body.ubicacion,
        tipoPago: body.tipoPago,
        rfc: body.rfc ?? null,
      },
    });
    res.json({ proveedor: result.rows[0] });
  }),
);

/** PATCH /proveedores/:id/activo → activa/desactiva proveedor (admin, almacenista). */
router.patch(
  "/:id/activo",
  allowRoles(...rolesDe("proveedoresEscritura")),
  validate({
    params: z.object({ id: z.string().uuid("Identificador inválido") }),
    body: z.object({ activo: z.boolean() }),
  }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const { activo } = req.body as { activo: boolean };
    const usuario = req.user!;

    const actual = await query(`SELECT id, nombre FROM proveedores WHERE id = $1`, [id]);
    if (!actual.rows[0]) throw notFound("El proveedor no existe");

    await query(`UPDATE proveedores SET activo = $2, actualizado_en = $3 WHERE id = $1`, [
      id,
      activo,
      hoy(),
    ]);
    await registrarAuditoria({
      usuarioId: usuario.id,
      accion: activo ? "activacion_proveedor" : "desactivacion_proveedor",
      entidad: "proveedor",
      entidadId: id,
      despues: { nombre: actual.rows[0].nombre, activo },
    });
    res.json({ proveedor: { id, nombre: actual.rows[0].nombre, activo } });
  }),
);

/**
 * GET /proveedores/:id/cuenta → entregas, vendido, saldo y pagos del proveedor.
 * El agricultor solo puede consultar la cuenta de su propio proveedor.
 */
router.get(
  "/:id/cuenta",
  allowRoles(...rolesDe("proveedoresCuenta")),
  validate({ params: z.object({ id: z.string().uuid("Identificador inválido") }) }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const usuario = req.user!;

    if (usuario.rol === "agricultor" && usuario.proveedorId !== id) {
      throw forbidden("El agricultor solo puede consultar la cuenta de su propio proveedor");
    }

    const cuenta = await cuentaProveedor(id);
    res.json(cuenta);
  }),
);

/**
 * GET /proveedores/:id/estado-cuenta → movimientos con fechas para descarga.
 * El agricultor solo puede consultar su propio proveedor.
 */
router.get(
  "/:id/estado-cuenta",
  allowRoles(...rolesDe("proveedoresCuenta")),
  validate({
    params: z.object({ id: z.string().uuid("Identificador inválido") }),
    query: z.object({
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
    const { id } = req.params as { id: string };
    const { desde, hasta } = req.query as { desde?: string; hasta?: string };
    const usuario = req.user!;

    if (usuario.rol === "agricultor" && usuario.proveedorId !== id) {
      throw forbidden("El agricultor solo puede consultar la cuenta de su propio proveedor");
    }

    const params: unknown[] = [id];
    let condiciones = "pp.proveedor_id = $1";
    if (desde) {
      params.push(desde);
      condiciones += ` AND pp.fecha_pago >= $${params.length}::date`;
    }
    if (hasta) {
      params.push(hasta);
      condiciones += ` AND pp.fecha_pago <= $${params.length}::date`;
    }

    const proveedorResult = await query(`SELECT nombre, codigo FROM proveedores WHERE id = $1`, [
      id,
    ]);
    const proveedor = proveedorResult.rows[0] as Row | undefined;
    if (!proveedor) throw notFound("El proveedor no existe");

    const movimientos = await query(
      `SELECT pp.id, pp.codigo, pp.referencia, pp.metodo,
              pp.monto::float8 AS monto, pp.pagado::float8 AS pagado,
              pp.fecha_pago::text AS fecha_pago, pp.estado,
              pp.concepto, l.codigo AS lote_codigo
         FROM pagos_proveedores pp
         LEFT JOIN lotes l ON l.id = pp.lote_id
        WHERE ${condiciones}
        ORDER BY pp.fecha_pago DESC, pp.codigo`,
      params as never[],
    );

    const entregas = await query(
      `SELECT l.id, l.codigo AS lote_codigo, l.fecha_recepcion::text AS fecha,
              l.cantidad_recibida::float8 AS cantidad,
              l.precio_compra::float8 AS precio_compra,
              p.nombre AS producto_nombre
         FROM lotes l
         JOIN productos p ON p.id = l.producto_id
        WHERE l.proveedor_id = $1
          ${desde ? `AND l.fecha_recepcion >= $${params.push(desde) && params.length}::date` : ""}
          ${hasta ? `AND l.fecha_recepcion <= $${params.push(hasta) && params.length}::date` : ""}
        ORDER BY l.fecha_recepcion DESC`,
      params as never[],
    );

    res.json({
      proveedor: {
        id,
        codigo: proveedor.codigo,
        nombre: proveedor.nombre,
      },
      pagos: movimientos.rows.map((row) => ({
        id: row.id,
        codigo: row.codigo,
        referencia: row.referencia,
        metodo: row.metodo,
        concepto: row.concepto,
        monto: toNum(row.monto),
        pagado: toNum(row.pagado),
        saldo: round2(toNum(row.monto) - toNum(row.pagado)),
        fecha: row.fecha_pago,
        estado: row.estado,
        loteCodigo: row.lote_codigo,
      })),
      entregas: entregas.rows.map((row) => ({
        id: row.id,
        loteCodigo: row.lote_codigo,
        fecha: row.fecha,
        cantidad: toNum(row.cantidad),
        precioCompra: toNum(row.precio_compra),
        productoNombre: row.producto_nombre,
        monto: round2(toNum(row.cantidad) * toNum(row.precio_compra)),
      })),
    });
  }),
);

export default router;

/** GET /pagos-proveedores → pagos y cuentas por cobrar de los proveedores. */
export const pagosProveedoresRouter = Router();

pagosProveedoresRouter.use(authenticate);

pagosProveedoresRouter.get(
  "/",
  allowRoles(...rolesDe("pagosProveedores")),
  asyncHandler(async (req, res) => {
    const usuario = req.user!;
    const params: unknown[] = [];
    let where = "";
    if (usuario.rol === "agricultor") {
      params.push(usuario.proveedorId);
      where = "WHERE p.proveedor_id = $1";
    }
    const result = await query(
      `SELECT p.id, p.codigo, p.proveedor_id, p.lote_id, p.concepto,
              p.monto::float8 AS monto, p.pagado::float8 AS pagado,
              p.fecha_pago::text AS fecha_pago, p.estado,
              pr.nombre AS proveedor_nombre, pr.codigo AS proveedor_codigo,
              l.codigo AS lote_codigo
         FROM pagos_proveedores p
         JOIN proveedores pr ON pr.id = p.proveedor_id
         LEFT JOIN lotes l ON l.id = p.lote_id
         ${where}
        ORDER BY p.fecha_pago DESC, p.codigo`,
      params as never[],
    );
    res.json({
      pagos: result.rows.map((row) => ({
        id: row.id,
        codigo: row.codigo,
        proveedorId: row.proveedor_id,
        proveedorNombre: row.proveedor_nombre,
        loteId: row.lote_id,
        loteCodigo: row.lote_codigo,
        concepto: row.concepto,
        referencia: row.referencia,
        metodo: row.metodo,
        monto: toNum(row.monto),
        pagado: toNum(row.pagado),
        saldo: round2(toNum(row.monto) - toNum(row.pagado)),
        fechaPago: row.fecha_pago,
        estado: row.estado,
      })),
    });
  }),
);

/** POST /pagos-proveedores/:id/pagos → registra abono o liquidación (admin, cajero). */
pagosProveedoresRouter.post(
  "/:id/pagos",
  allowRoles(...rolesDe("pagosProveedoresEscritura")),
  validate({
    params: z.object({ id: z.string().uuid("Identificador inválido") }),
    body: z.object({
      metodo: z.enum(["efectivo", "spei", "tarjeta", "oxxo", "mercadopago"]),
      monto: z.coerce.number().positive("El monto debe ser mayor a cero"),
      fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      referencia: z.string().optional().nullable(),
      nota: z.string().optional().nullable(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const { metodo, monto, fecha, referencia, nota } = req.body as {
      metodo: string;
      monto: number;
      fecha: string;
      referencia?: string | null;
      nota?: string | null;
    };
    const usuario = req.user!;

    const pago = await withTransaction(async (client) => {
      // Bloquear fila para actualización atómica
      const result = await client.query(
        `SELECT id, codigo, monto::float8 AS monto, pagado::float8 AS pagado, estado
           FROM pagos_proveedores
          WHERE id = $1
          FOR UPDATE`,
        [id],
      );
      const row = result.rows[0] as Row | undefined;
      if (!row) throw notFound("El pago a proveedor no existe");

      const saldoPendiente = round2(toNum(row.monto) - toNum(row.pagado));
      if (monto > saldoPendiente + 0.001) {
        throw unprocessable(`El monto excede el saldo pendiente de ${saldoPendiente.toFixed(2)}`, {
          monto,
          saldo: saldoPendiente,
        });
      }

      const nuevoPagado = round2(toNum(row.pagado) + monto);
      const nuevoEstado =
        nuevoPagado >= toNum(row.monto) - 0.001
          ? "pagado"
          : nuevoPagado > 0
            ? "parcial"
            : "pendiente";

      const updated = await client.query(
        `UPDATE pagos_proveedores
            SET pagado = $2, estado = $3, referencia = COALESCE($4, referencia),
                actualizado_en = $5
          WHERE id = $1
          RETURNING *`,
        [id, nuevoPagado, nuevoEstado, referencia ?? null, hoy()],
      );
      await registrarAuditoria({
        usuarioId: usuario.id,
        accion: "pago_proveedor",
        entidad: "pago_proveedor",
        entidadId: id,
        despues: {
          codigo: updated.rows[0].codigo,
          proveedorId: updated.rows[0].proveedor_id,
          metodo,
          monto,
          pagado: nuevoPagado,
          estado: nuevoEstado,
          fechaPago: fecha,
        },
      });
      return updated.rows[0] as Row;
    });

    // Si el pago es en efectivo, registrar movimiento de salida en caja
    if (metodo === "efectivo") {
      const loteResult = await query(
        `SELECT l.codigo AS lote_codigo, p.nombre AS producto_nombre
           FROM pagos_proveedores pp
           JOIN lotes l ON l.id = pp.lote_id
           JOIN productos p ON p.id = l.producto_id
          WHERE pp.id = $1`,
        [id],
      );
      const loteInfo = loteResult.rows[0];
      const notaMovimiento = nota
        ? `Pago proveedor ${pago.codigo}: ${nota}`
        : `Pago proveedor ${pago.codigo}`;
      await query(
        `INSERT INTO movimientos (tipo, lote_id, cantidad, fecha, nota, usuario_id)
         VALUES ('salida', $1, $2, $3, $4, $5)`,
        [loteInfo?.lote_id ?? null, monto, fecha, notaMovimiento, usuario.id],
      );
    }

    res.status(201).json({
      pago: {
        id: pago.id,
        codigo: pago.codigo,
        proveedorId: pago.proveedor_id,
        monto: toNum(pago.monto),
        pagado: toNum(pago.pagado),
        saldo: round2(toNum(pago.monto) - toNum(pago.pagado)),
        fechaPago: pago.fecha_pago,
        estado: pago.estado,
        metodo,
        referencia: pago.referencia,
      },
    });
  }),
);
