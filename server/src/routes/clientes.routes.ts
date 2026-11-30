import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool";
import { conflict, forbidden, notFound } from "../lib/errors";
import { asyncHandler } from "../lib/http";
import { rolesDe } from "../lib/permissions";
import { round2, toNum } from "../lib/serialize";
import { hoy } from "../lib/reloj";
import { validate } from "../lib/validate";
import { authenticate } from "../middleware/auth";
import { allowRoles } from "../middleware/roles";

const router = Router();

router.use(authenticate);

const clienteSchema = z.object({
  nombre: z.string().min(2, "El nombre es obligatorio"),
  razonSocial: z.string().optional(),
  rfc: z.string().min(1, "El RFC es obligatorio"),
  tipo: z.enum(["mayorista", "restaurante", "publico"]),
  regimenFiscal: z.string().optional(),
  codigoPostal: z.string().optional(),
  usoCfdi: z.string().optional(),
  telefono: z.string().min(1, "El teléfono es obligatorio"),
  correo: z.string().email("El correo no es válido"),
  creditoAutorizado: z.boolean().optional(),
  limiteCredito: z.coerce.number().nonnegative().optional(),
  diasCredito: z.coerce.number().nonnegative().optional(),
  activo: z.boolean().optional(),
});

/** GET /clientes → listado de clientes (operación de bodega). */
router.get(
  "/",
  allowRoles(...rolesDe("clientesLectura")),
  asyncHandler(async (_req, res) => {
    const result = await query(
      `SELECT id, codigo, nombre, razon_social, rfc, tipo,
              regimen_fiscal, codigo_postal, uso_cfdi,
              limite_credito::float8 AS limite_credito,
              dias_credito, credito_autorizado, activo
         FROM clientes
        ORDER BY nombre`,
    );
    res.json({
      clientes: result.rows.map((row) => ({
        id: row.id,
        codigo: row.codigo,
        nombre: row.nombre,
        razonSocial: row.razon_social,
        rfc: row.rfc,
        tipo: row.tipo,
        regimenFiscal: row.regimen_fiscal,
        codigoPostal: row.codigo_postal,
        usoCfdi: row.uso_cfdi,
        limiteCredito: toNum(row.limite_credito),
        diasCredito: Number(row.dias_credito),
        creditoAutorizado: row.credito_autorizado,
        activo: row.activo,
      })),
    });
  }),
);

/** POST /clientes → alta de cliente (admin, almacenista). */
router.post(
  "/",
  allowRoles(...rolesDe("clientesEscritura")),
  validate({ body: clienteSchema }),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof clienteSchema>;
    const usuario = req.user!;

    if (body.creditoAutorizado && usuario.rol !== "admin") {
      throw forbidden("Solo el administrador puede autorizar crédito");
    }

    const existente = await query(`SELECT id FROM clientes WHERE rfc = $1`, [body.rfc]);
    if (existente.rows.length > 0) throw conflict("Ya existe un cliente con ese RFC");

    const duplicadoNombre = await query(`SELECT id FROM clientes WHERE nombre = $1`, [body.nombre]);
    if (duplicadoNombre.rows.length > 0) throw conflict("Ya existe un cliente con ese nombre");

    const codigo = `CLI-${hoy().replace(/-/g, "")}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const result = await query(
      `INSERT INTO clientes (codigo, nombre, razon_social, rfc, tipo, regimen_fiscal, codigo_postal, uso_cfdi,
                             telefono, correo, credito_autorizado, limite_credito, dias_credito, creado_por, actualizado_en)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       RETURNING id, codigo, nombre, razon_social, rfc, tipo, regimen_fiscal, codigo_postal, uso_cfdi,
                 telefono, correo, credito_autorizado, limite_credito::float8 AS limite_credito, dias_credito, activo`,
      [
        codigo,
        body.nombre,
        body.razonSocial ?? null,
        body.rfc,
        body.tipo,
        body.regimenFiscal ?? null,
        body.codigoPostal ?? null,
        body.usoCfdi ?? null,
        body.telefono,
        body.correo,
        body.creditoAutorizado ?? false,
        body.limiteCredito ?? 0,
        body.diasCredito ?? 0,
        usuario.id,
        hoy(),
      ],
    );
    const row = result.rows[0] as Record<string, unknown>;
    res.status(201).json({
      cliente: {
        id: row.id,
        codigo: row.codigo,
        nombre: row.nombre,
        razonSocial: row.razon_social,
        rfc: row.rfc,
        tipo: row.tipo,
        regimenFiscal: row.regimen_fiscal,
        codigoPostal: row.codigo_postal,
        usoCfdi: row.uso_cfdi,
        telefono: row.telefono,
        correo: row.correo,
        limiteCredito: toNum(row.limite_credito),
        diasCredito: Number(row.dias_credito),
        creditoAutorizado: row.credito_autorizado,
        activo: row.activo,
      },
    });
  }),
);

/** PUT /clientes/:id → actualiza cliente (admin, almacenista). Solo admin cambia crédito. */
router.put(
  "/:id",
  allowRoles(...rolesDe("clientesEscritura")),
  validate({
    params: z.object({ id: z.string().uuid("Identificador inválido") }),
    body: clienteSchema.partial(),
  }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const body = req.body as Partial<z.infer<typeof clienteSchema>>;
    const usuario = req.user!;

    if (
      (body.creditoAutorizado !== undefined || body.limiteCredito !== undefined) &&
      usuario.rol !== "admin"
    ) {
      throw forbidden("Solo el administrador puede modificar el crédito de un cliente");
    }

    const actual = await query(`SELECT id, nombre FROM clientes WHERE id = $1`, [id]);
    if (!actual.rows[0]) throw notFound("El cliente no existe");

    if (body.rfc) {
      const duplicado = await query(`SELECT id FROM clientes WHERE rfc = $1 AND id <> $2`, [
        body.rfc,
        id,
      ]);
      if (duplicado.rows.length > 0) throw conflict("Ya existe un cliente con ese RFC");
    }

    const result = await query(
      `UPDATE clientes
          SET nombre = COALESCE($2, nombre),
              razon_social = COALESCE($3, razon_social),
              rfc = COALESCE($4, rfc),
              tipo = COALESCE($5, tipo),
              regimen_fiscal = COALESCE($6, regimen_fiscal),
              codigo_postal = COALESCE($7, codigo_postal),
              uso_cfdi = COALESCE($8, uso_cfdi),
              telefono = COALESCE($9, telefono),
              correo = COALESCE($10, correo),
              credito_autorizado = COALESCE($11, credito_autorizado),
              limite_credito = COALESCE($12, limite_credito),
              dias_credito = COALESCE($13, dias_credito),
              actualizado_en = $14
        WHERE id = $1
        RETURNING id, codigo, nombre, razon_social, rfc, tipo, regimen_fiscal, codigo_postal, uso_cfdi,
                 telefono, correo, credito_autorizado, limite_credito::float8 AS limite_credito, dias_credito, activo`,
      [
        id,
        body.nombre ?? null,
        body.razonSocial ?? null,
        body.rfc ?? null,
        body.tipo ?? null,
        body.regimenFiscal ?? null,
        body.codigoPostal ?? null,
        body.usoCfdi ?? null,
        body.telefono ?? null,
        body.correo ?? null,
        body.creditoAutorizado ?? null,
        body.limiteCredito ?? null,
        body.diasCredito ?? null,
        hoy(),
      ],
    );
    const row = result.rows[0] as Record<string, unknown>;
    res.json({
      cliente: {
        id: row.id,
        codigo: row.codigo,
        nombre: row.nombre,
        razonSocial: row.razon_social,
        rfc: row.rfc,
        tipo: row.tipo,
        regimenFiscal: row.regimen_fiscal,
        codigoPostal: row.codigo_postal,
        usoCfdi: row.uso_cfdi,
        telefono: row.telefono,
        correo: row.correo,
        limiteCredito: toNum(row.limite_credito),
        diasCredito: Number(row.dias_credito),
        creditoAutorizado: row.credito_autorizado,
        activo: row.activo,
      },
    });
  }),
);

/** PATCH /clientes/:id/activo → activa/desactiva cliente (admin, almacenista). */
router.patch(
  "/:id/activo",
  allowRoles(...rolesDe("clientesEscritura")),
  validate({
    params: z.object({ id: z.string().uuid("Identificador inválido") }),
    body: z.object({ activo: z.boolean() }),
  }),
  asyncHandler(async (req, res) => {
    const { id } = req.params as { id: string };
    const { activo } = req.body as { activo: boolean };

    const actual = await query(`SELECT id, nombre FROM clientes WHERE id = $1`, [id]);
    if (!actual.rows[0]) throw notFound("El cliente no existe");

    const ventas = await query(`SELECT COUNT(*)::int AS total FROM ventas WHERE cliente_id = $1`, [
      id,
    ]);
    if (Number(ventas.rows[0].total) > 0 && !activo) {
      throw conflict("El cliente tiene ventas registradas y no puede desactivarse");
    }

    await query(`UPDATE clientes SET activo = $2, actualizado_en = $3 WHERE id = $1`, [
      id,
      activo,
      hoy(),
    ]);
    res.json({ cliente: { id, nombre: actual.rows[0].nombre, activo } });
  }),
);

/**
 * GET /clientes/mi-cuenta → cuenta corriente del cliente.
 * El cliente solo puede ver la suya; el personal de bodega puede indicar ?clienteId=
 */
router.get(
  "/mi-cuenta",
  allowRoles(...rolesDe("cuentaPropia")),
  validate({ query: z.object({ clienteId: z.string().uuid().optional() }) }),
  asyncHandler(async (req, res) => {
    const usuario = req.user!;
    const solicitado = (req.query as { clienteId?: string }).clienteId;

    if (usuario.rol === "cliente") {
      if (!usuario.clienteId) throw notFound("El usuario no está vinculado a un cliente");
      if (solicitado && solicitado !== usuario.clienteId) {
        throw forbidden("El cliente solo puede consultar su propia cuenta");
      }
    }

    const clienteId = usuario.rol === "cliente" ? usuario.clienteId : solicitado;
    if (!clienteId) throw notFound("Indica el cliente con ?clienteId=");

    const clienteResult = await query(
      `SELECT id, codigo, nombre, razon_social, rfc, tipo, regimen_fiscal, codigo_postal, uso_cfdi,
              limite_credito::float8 AS limite_credito,
              dias_credito, credito_autorizado, activo
         FROM clientes
        WHERE id = $1`,
      [clienteId],
    );
    const cliente = clienteResult.rows[0] as Record<string, unknown> | undefined;
    if (!cliente) throw notFound("El cliente no existe");

    const ventas = await query(
      `SELECT v.id, v.codigo, v.fecha, v.total::float8 AS total, v.condicion,
              v.fecha_limite, v.estado,
              COALESCE((SELECT SUM(p.monto) FROM pagos_clientes p WHERE p.venta_id = v.id), 0)::float8 AS pagado
         FROM ventas v
        WHERE v.cliente_id = $1 AND v.estado <> 'cancelado'
        ORDER BY v.fecha DESC`,
      [clienteId],
    );
    const pagos = await query(
      `SELECT id, codigo, venta_id, metodo, tipo, monto::float8 AS monto, fecha
         FROM pagos_clientes
        WHERE cliente_id = $1
        ORDER BY fecha DESC`,
      [clienteId],
    );

    const facturado = ventas.rows.reduce((sum, row) => sum + toNum(row.total), 0);
    const pagado = pagos.rows.reduce((sum, row) => sum + toNum(row.monto), 0);
    const saldo = round2(facturado - pagado);
    const limite = toNum(cliente.limite_credito);

    res.json({
      cliente: {
        id: cliente.id,
        codigo: cliente.codigo,
        nombre: cliente.nombre,
        razonSocial: cliente.razon_social,
        rfc: cliente.rfc,
        tipo: cliente.tipo,
        regimenFiscal: cliente.regimen_fiscal,
        codigoPostal: cliente.codigo_postal,
        usoCfdi: cliente.uso_cfdi,
        limiteCredito: limite,
        diasCredito: Number(cliente.dias_credito),
        creditoAutorizado: cliente.credito_autorizado,
        activo: cliente.activo,
      },
      resumen: {
        facturado: round2(facturado),
        pagado: round2(pagado),
        saldo,
        creditoDisponible: cliente.credito_autorizado ? round2(Math.max(0, limite - saldo)) : 0,
      },
      ventas: ventas.rows.map((row) => ({
        id: row.id,
        codigo: row.codigo,
        fecha: row.fecha,
        total: toNum(row.total),
        pagado: toNum(row.pagado),
        saldo: round2(toNum(row.total) - toNum(row.pagado)),
        condicion: row.condicion,
        fechaLimite: row.fecha_limite,
        estado: row.estado,
      })),
      pagos: pagos.rows.map((row) => ({
        id: row.id,
        codigo: row.codigo,
        ventaId: row.venta_id,
        metodo: row.metodo,
        tipo: row.tipo,
        monto: toNum(row.monto),
        fecha: row.fecha,
      })),
    });
  }),
);

export default router;
