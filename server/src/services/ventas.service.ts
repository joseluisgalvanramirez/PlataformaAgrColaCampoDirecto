import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { pool, withTransaction } from "../db/pool";
import { hoy as fechaHoy } from "../lib/reloj";
import { conflict, forbidden, notFound, unprocessable } from "../lib/errors";
import { addDays, round2, toNum } from "../lib/serialize";
import { registrarAuditoria } from "../services/auditoria.service";
import type { AuthUser, CondicionVenta, MetodoPago, Row } from "../types";

export interface ItemVentaInput {
  productoId: string;
  cantidad: number;
  precioUnitario?: number;
  loteId?: string;
}

export interface CrearVentaInput {
  clienteId: string;
  items: ItemVentaInput[];
  condicion: CondicionVenta;
  motivoPrecioManual?: string;
  tipoPago?: "completo" | "anticipo" | "parcial";
  metodo?: MetodoPago;
  monto?: number;
  fechaLimite?: string;
  /** Conceptos adicionales (p. ej. costo de envío) que se suman al total. */
  montoEnvio?: number;
  /** Cuando es true, la venta además genera un pedido en estado "preparando". */
  generarPedido?: boolean;
}

interface Asignacion {
  loteId: string;
  loteCodigo: string;
  productoId: string;
  productoNombre: string;
  calidad: string;
  cantidad: number;
  precioUnitario: number;
  precioCompra: number;
  precioManual: boolean;
  formaPagoProveedor: string;
  proveedorId: string;
}

const precioParaCliente = (precios: Row[], calidad: string, tipoCliente: string): number => {
  const exacto = precios.find((precio) => precio.calidad === calidad);
  const base = exacto ?? precios.find((precio) => precio.calidad === "primera") ?? precios[0];
  if (!base) return 0;
  if (tipoCliente === "restaurante") return toNum(base.precio_restaurante);
  if (tipoCliente === "mayorista") return toNum(base.precio_mayoreo);
  return toNum(base.precio_venta);
};

/**
 * Determina el estado actual de una venta considerando su fecha_limite.
 * Una venta a crédito con fecha límite pasada se considera "vencido".
 */
const estadoActualVenta = (estado: string, fechaLimite: string | Date | null): string => {
  if (estado === "cancelado") return "cancelado";
  if (estado === "pagado") return "pagado";
  if (fechaLimite) {
    const limiteStr =
      fechaLimite instanceof Date
        ? fechaLimite.toISOString().slice(0, 10)
        : String(fechaLimite).slice(0, 10);
    const hoyActual = fechaHoy();
    if (hoyActual > limiteStr) return "vencido";
  }
  return estado;
};

/**
 * Bloquea (SELECT ... FOR UPDATE) los lotes candidatos.
 * Con loteId explícito usa ese lote; si no, aplica PEPS:
 * el más antiguo por vencer, sin vencer y con existencias.
 */
const lotesCandidatos = async (
  client: PoolClient,
  item: ItemVentaInput,
  fechaHoy: string,
): Promise<Row[]> => {
  if (item.loteId) {
    const result = await client.query(
      `SELECT id, codigo, calidad,
              cantidad_disponible::float8 AS cantidad_disponible,
              precio_compra::float8 AS precio_compra,
              fecha_caducidad::text AS fecha_caducidad,
              forma_pago_proveedor,
              proveedor_id
         FROM lotes
        WHERE id = $1 AND producto_id = $2
        FOR UPDATE`,
      [item.loteId, item.productoId],
    );
    const lote = result.rows[0] as Row | undefined;
    if (!lote) throw notFound("El lote indicado no existe o no pertenece al producto");
    if (lote.fecha_caducidad && String(lote.fecha_caducidad) < fechaHoy) {
      throw conflict("El lote indicado está vencido y no puede venderse");
    }
    return [lote];
  }

  const result = await client.query(
    `SELECT id, codigo, calidad,
            cantidad_disponible::float8 AS cantidad_disponible,
            precio_compra::float8 AS precio_compra,
            fecha_caducidad::text AS fecha_caducidad,
            forma_pago_proveedor,
            proveedor_id
       FROM lotes
      WHERE producto_id = $1
        AND cantidad_disponible > 0
        AND (fecha_caducidad IS NULL OR fecha_caducidad >= $2::date)
      ORDER BY fecha_caducidad ASC NULLS LAST, fecha_recepcion ASC
      FOR UPDATE`,
    [item.productoId, fechaHoy],
  );
  return result.rows;
};

const creditoDisponible = async (client: PoolClient, clienteId: string) => {
  const result = await client.query(
    `SELECT COALESCE(SUM(v.total), 0)::float8 AS facturado,
            COALESCE((
              SELECT SUM(p.monto)
                FROM pagos_clientes p
                JOIN ventas vv ON vv.id = p.venta_id
               WHERE vv.cliente_id = $1 AND vv.estado <> 'cancelado'
            ), 0)::float8 AS pagado
       FROM ventas v
      WHERE v.cliente_id = $1 AND v.estado <> 'cancelado'`,
    [clienteId],
  );
  const row = result.rows[0] as Row;
  const facturado = toNum(row.facturado);
  const pagado = toNum(row.pagado);
  return { facturado, pagado, saldo: round2(facturado - pagado) };
};

/**
 * Registra una venta completa dentro de UNA transacción:
 *  1. bloquea al cliente y valida el crédito (422 si excede el límite),
 *  2. bloquea los lotes candidatos con SELECT ... FOR UPDATE,
 *  3. asigna por PEPS (409 si no hay stock suficiente),
 *  4. descuenta inventario, crea detalle, movimientos y pago opcional.
 */
export async function crearVenta(input: CrearVentaInput, user: AuthUser): Promise<Row> {
  const tienePrecioManual = input.items.some((item) => item.precioUnitario !== undefined);
  if (tienePrecioManual && user.rol !== "admin") {
    throw forbidden("Solo el administrador puede enviar un precio unitario manual");
  }
  if (tienePrecioManual && !input.motivoPrecioManual?.trim()) {
    throw unprocessable("El motivo es obligatorio para autorizar un precio manual");
  }

  return withTransaction(async (client: PoolClient) => {
    const clienteResult = await client.query(
      `SELECT id, codigo, nombre, tipo,
              limite_credito::float8 AS limite_credito,
              dias_credito, credito_autorizado
         FROM clientes
        WHERE id = $1 AND activo = TRUE
        FOR UPDATE`,
      [input.clienteId],
    );
    const cliente = clienteResult.rows[0] as Row | undefined;
    if (!cliente) throw notFound("El cliente no existe o está inactivo");

    const fecha = fechaHoy();
    const asignaciones: Asignacion[] = [];

    for (const item of input.items) {
      const productoResult = await client.query(
        `SELECT id, codigo, nombre FROM productos WHERE id = $1 AND activo = TRUE`,
        [item.productoId],
      );
      const producto = productoResult.rows[0] as Row | undefined;
      if (!producto) throw notFound(`El producto ${item.productoId} no existe o está inactivo`);

      const preciosResult = await client.query(
        `SELECT calidad,
                precio_venta::float8       AS precio_venta,
                precio_mayoreo::float8     AS precio_mayoreo,
                precio_restaurante::float8 AS precio_restaurante
           FROM precios
          WHERE producto_id = $1`,
        [item.productoId],
      );

      let restante = round2(item.cantidad);
      const lotes = await lotesCandidatos(client, item, fecha);

      for (const lote of lotes) {
        if (restante <= 0) break;
        const disponible = toNum(lote.cantidad_disponible);
        if (disponible <= 0) continue;
        const tomar = round2(Math.min(restante, disponible));
        const precioCompra = toNum(lote.precio_compra);
        if (item.precioUnitario !== undefined && item.precioUnitario < precioCompra) {
          throw unprocessable(
            "El precio manual no puede ser inferior al precio de compra del lote",
            {
              loteId: String(lote.id),
              precioCompra,
              precioManual: item.precioUnitario,
            },
          );
        }
        const precio =
          item.precioUnitario ??
          precioParaCliente(preciosResult.rows, String(lote.calidad), String(cliente.tipo));
        asignaciones.push({
          loteId: String(lote.id),
          loteCodigo: String(lote.codigo),
          productoId: String(item.productoId),
          productoNombre: String(producto.nombre),
          calidad: String(lote.calidad),
          cantidad: tomar,
          precioUnitario: round2(precio),
          precioCompra,
          precioManual: item.precioUnitario !== undefined,
          formaPagoProveedor: String(lote.forma_pago_proveedor),
          proveedorId: String(lote.proveedor_id),
        });
        restante = round2(restante - tomar);
      }

      if (restante > 0.001) {
        throw conflict(`No hay stock suficiente de ${producto.nombre}`, {
          producto: producto.nombre,
          productoId: item.productoId,
          solicitado: round2(item.cantidad),
          faltante: restante,
        });
      }
    }

    const subtotal = round2(
      asignaciones.reduce(
        (sum, asignacion) => sum + asignacion.cantidad * asignacion.precioUnitario,
        0,
      ) + (input.montoEnvio ?? 0),
    );
    const iva = round2(0); // IVA 0% por defecto (Facturama no configurado; lista para futuro CFDI)
    const total = round2(subtotal + iva);

    let credito = { limite: 0, saldo: 0, disponible: 0 };
    if (input.condicion === "credito") {
      if (!cliente.credito_autorizado) {
        throw unprocessable("El cliente no tiene crédito autorizado");
      }
      const { saldo } = await creditoDisponible(client, String(cliente.id));
      const limite = toNum(cliente.limite_credito);
      const disponible = round2(limite - saldo);
      credito = { limite, saldo, disponible };
      if (total > disponible + 0.001) {
        throw unprocessable("El total de la venta excede el crédito disponible del cliente", {
          limite,
          saldo,
          disponible,
          solicitado: total,
        });
      }
    }

    let montoPago = 0;
    let tipoPago: "completo" | "anticipo" | "parcial" = "parcial";
    const metodo: MetodoPago = input.metodo ?? "efectivo";

    if (input.condicion === "contado") {
      montoPago = round2(input.monto ?? total);
      if (montoPago > total + 0.001) {
        throw unprocessable("El monto pagado no puede superar el total de la venta");
      }
      tipoPago = montoPago >= total - 0.001 ? "completo" : "parcial";
    } else if (input.monto !== undefined) {
      montoPago = round2(input.monto);
      if (montoPago > total + 0.001) {
        throw unprocessable("El anticipo no puede superar el total de la venta");
      }
      tipoPago = "anticipo";
    }

    const estado = montoPago >= total - 0.001 ? "pagado" : montoPago > 0 ? "parcial" : "pendiente";
    const fechaLimite =
      input.condicion === "credito"
        ? (input.fechaLimite ?? addDays(fecha, toNum(cliente.dias_credito)))
        : null;

    const ventaId = randomUUID();
    const codigo = `VTA-${ventaId.replace(/-/g, "").slice(0, 8).toUpperCase()}`;

    const ventaResult = await client.query(
      `INSERT INTO ventas (id, codigo, cliente_id, usuario_id, fecha, subtotal, iva, total, condicion, fecha_limite, estado)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       RETURNING *`,
      [
        ventaId,
        codigo,
        cliente.id,
        user.id,
        fecha,
        subtotal,
        iva,
        total,
        input.condicion,
        fechaLimite,
        estado,
      ],
    );
    const venta = ventaResult.rows[0] as Row;

    for (const asignacion of asignaciones) {
      const ivaLinea = round2(0); // IVA 0% por defecto
      await client.query(
        `INSERT INTO detalle_venta (venta_id, lote_id, producto_id, cantidad, precio_unitario, precio_compra, iva)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [
          venta.id,
          asignacion.loteId,
          asignacion.productoId,
          asignacion.cantidad,
          asignacion.precioUnitario,
          asignacion.precioCompra,
          ivaLinea,
        ],
      );

      await client.query(
        `UPDATE lotes
            SET cantidad_disponible = cantidad_disponible - $2
          WHERE id = $1`,
        [asignacion.loteId, asignacion.cantidad],
      );

      await client.query(
        `INSERT INTO movimientos (tipo, lote_id, cantidad, fecha, nota, usuario_id)
         VALUES ('salida', $1, $2, $3, $4, $5)`,
        [
          asignacion.loteId,
          asignacion.cantidad,
          fecha,
          asignacion.precioManual
            ? `Venta ${codigo}; precio manual ${asignacion.precioUnitario.toFixed(2)} por unidad; autorizado por ${user.nombre} (${user.id}); motivo: ${input.motivoPrecioManual}`
            : `Venta ${codigo}`,
          user.id,
        ],
      );

      // Consignación: generar o aumentar cuenta por pagar al proveedor
      if (asignacion.formaPagoProveedor === "consignacion") {
        const montoConsignacion = round2(asignacion.precioCompra * asignacion.cantidad);
        const pagoExistente = await client.query(
          `SELECT id, monto::float8 AS monto, pagado::float8 AS pagado, estado
             FROM pagos_proveedores
            WHERE proveedor_id = $1 AND estado <> 'pagado'
            ORDER BY fecha_pago ASC, creado_en ASC
            LIMIT 1`,
          [asignacion.proveedorId],
        );
        if (pagoExistente.rows.length > 0) {
          const pago = pagoExistente.rows[0] as Row;
          const nuevoMonto = round2(toNum(pago.monto) + montoConsignacion);
          const nuevoPagado = toNum(pago.pagado);
          const nuevoEstado =
            nuevoPagado >= nuevoMonto ? "pagado" : nuevoPagado > 0 ? "parcial" : "pendiente";
          await client.query(
            `UPDATE pagos_proveedores
                SET monto = $2, estado = $3, actualizado_en = $4
              WHERE id = $1`,
            [pago.id, nuevoMonto, nuevoEstado, fecha],
          );
        } else {
          const codigoPago = `PAG-${randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
          await client.query(
            `INSERT INTO pagos_proveedores (codigo, proveedor_id, concepto, referencia, metodo, monto, pagado, fecha_pago, estado, creado_en)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
            [
              codigoPago,
              asignacion.proveedorId,
              `Consignación venta ${codigo} · lote ${asignacion.loteCodigo}`,
              codigo,
              "spei",
              montoConsignacion,
              0,
              fecha,
              "pendiente",
              fecha,
            ],
          );
        }
      }
    }

    let pago: Row | null = null;
    if (montoPago > 0) {
      const pagoResult = await client.query(
        `INSERT INTO pagos_clientes (codigo, venta_id, cliente_id, usuario_id, metodo, tipo, monto, fecha)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         RETURNING *`,
        [
          `PAG-${randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`,
          venta.id,
          cliente.id,
          user.id,
          metodo,
          tipoPago,
          montoPago,
          fecha,
        ],
      );
      pago = pagoResult.rows[0] as Row;
    }

    let pedido: Row | null = null;
    if (input.generarPedido) {
      const pedidoId = randomUUID();
      const pedidoResult = await client.query(
        `INSERT INTO pedidos (id, codigo, cliente_id, venta_id, fecha, items, total, estado_pedido)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,'preparando')
         RETURNING *`,
        [
          pedidoId,
          `CB-${pedidoId.replace(/-/g, "").slice(0, 8).toUpperCase()}`,
          cliente.id,
          venta.id,
          fecha,
          JSON.stringify(
            asignaciones.map((asignacion) => ({
              productoId: asignacion.productoId,
              cantidad: asignacion.cantidad,
              precioUnitario: asignacion.precioUnitario,
            })),
          ),
          total,
        ],
      );
      pedido = pedidoResult.rows[0] as Row;
    }

    // Auditar venta con precio manual
    const tienePrecioManual = asignaciones.some((a) => a.precioManual);
    if (tienePrecioManual) {
      await pool.query(
        `INSERT INTO audit_log (usuario_id, accion, entidad, entidad_id, antes, despues, ip)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          user.id,
          "venta_precio_manual",
          "venta",
          venta.id,
          JSON.stringify({ monto: null }),
          JSON.stringify({ monto: total, items: asignaciones.length }),
          null,
        ],
      );
    }

    return {
      id: venta.id,
      codigo: venta.codigo,
      clienteId: venta.cliente_id,
      clienteNombre: cliente.nombre,
      usuarioId: venta.usuario_id,
      fecha: venta.fecha,
      subtotal: toNum(venta.subtotal),
      iva: toNum(venta.iva),
      total: toNum(venta.total),
      condicion: venta.condicion,
      fechaLimite: venta.fecha_limite,
      estado,
      items: asignaciones.map((asignacion) => ({
        loteId: asignacion.loteId,
        loteCodigo: asignacion.loteCodigo,
        productoId: asignacion.productoId,
        productoNombre: asignacion.productoNombre,
        calidad: asignacion.calidad,
        cantidad: asignacion.cantidad,
        precioUnitario: asignacion.precioUnitario,
        precioCompra: asignacion.precioCompra,
      })),
      pago: pago
        ? {
            id: pago.id,
            metodo: pago.metodo,
            tipo: pago.tipo,
            monto: toNum(pago.monto),
            fecha: pago.fecha,
          }
        : null,
      pedido: pedido
        ? {
            id: pedido.id,
            codigo: pedido.codigo,
            clienteId: pedido.cliente_id,
            fecha: pedido.fecha,
            items: pedido.items,
            total: toNum(pedido.total),
            estadoPedido: pedido.estado_pedido,
            ventaId: pedido.venta_id,
          }
        : null,
      saldo: round2(total - montoPago),
      credito,
    };
  });
}

export async function listarVentas(
  filtros: {
    clienteId?: string;
    estado?: string;
    page?: number;
    pageSize?: number;
    q?: string;
    desde?: string;
    hasta?: string;
  } = {},
) {
  const condiciones: string[] = ["v.estado <> 'cancelado'"];
  const params: unknown[] = [];
  if (filtros.clienteId) {
    params.push(filtros.clienteId);
    condiciones.push(`v.cliente_id = $${params.length}`);
  }
  if (filtros.estado) {
    params.push(filtros.estado);
    condiciones.push(`v.estado = $${params.length}`);
  }
  if (filtros.q) {
    params.push(`%${filtros.q}%`);
    condiciones.push(`(v.codigo ILIKE $${params.length} OR c.nombre ILIKE $${params.length})`);
  }
  if (filtros.desde) {
    params.push(filtros.desde);
    condiciones.push(`v.fecha >= $${params.length}::date`);
  }
  if (filtros.hasta) {
    params.push(filtros.hasta);
    condiciones.push(`v.fecha <= $${params.length}::date`);
  }
  const where = condiciones.join(" AND ");

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total
       FROM ventas v
       JOIN clientes c ON c.id = v.cliente_id
      WHERE ${where}`,
    params as never[],
  );
  const total = Number(countResult.rows[0]?.total ?? 0);

  const page = Math.max(1, filtros.page ?? 1);
  let pageSize = Math.max(1, filtros.pageSize ?? 20);
  if (pageSize > 100) pageSize = 100;
  const offset = (page - 1) * pageSize;

  const result = await pool.query(
    `SELECT v.*, c.nombre AS cliente_nombre,
            COALESCE((SELECT SUM(p.monto) FROM pagos_clientes p WHERE p.venta_id = v.id), 0)::float8 AS pagado
       FROM ventas v
       JOIN clientes c ON c.id = v.cliente_id
      WHERE ${where}
      ORDER BY v.fecha DESC, v.codigo DESC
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
      subtotal: toNum(row.subtotal),
      iva: toNum(row.iva),
      total: toNum(row.total),
      pagado: toNum(row.pagado),
      saldo: round2(toNum(row.total) - toNum(row.pagado)),
      condicion: row.condicion,
      fechaLimite: row.fecha_limite,
      estado: estadoActualVenta(row.estado as string, row.fecha_limite as string | null),
    })),
    total,
    page,
    pageSize,
  };
}

export async function obtenerVenta(ventaId: string) {
  const result = await pool.query(
    `SELECT v.*, c.nombre AS cliente_nombre,
            COALESCE((SELECT SUM(p.monto) FROM pagos_clientes p WHERE p.venta_id = v.id), 0)::float8 AS pagado
       FROM ventas v
       JOIN clientes c ON c.id = v.cliente_id
      WHERE v.id = $1`,
    [ventaId],
  );
  const venta = result.rows[0] as Row | undefined;
  if (!venta) throw notFound("La venta no existe");

  const detalle = await pool.query(
    `SELECT d.*, l.codigo AS lote_codigo, p.nombre AS producto_nombre
       FROM detalle_venta d
       JOIN lotes l ON l.id = d.lote_id
       JOIN productos p ON p.id = d.producto_id
      WHERE d.venta_id = $1`,
    [ventaId],
  );
  const pagos = await pool.query(
    `SELECT id, codigo, metodo, tipo, monto::float8 AS monto, fecha
       FROM pagos_clientes
      WHERE venta_id = $1
      ORDER BY fecha`,
    [ventaId],
  );

  const total = toNum(venta.total);
  const subtotal = toNum(venta.subtotal);
  const iva = toNum(venta.iva);
  const pagado = toNum(venta.pagado);
  return {
    id: venta.id,
    codigo: venta.codigo,
    clienteId: venta.cliente_id,
    clienteNombre: venta.cliente_nombre,
    usuarioId: venta.usuario_id,
    fecha: venta.fecha,
    subtotal,
    iva,
    total,
    pagado,
    saldo: round2(total - pagado),
    condicion: venta.condicion,
    fechaLimite: venta.fecha_limite,
    estado: estadoActualVenta(venta.estado as string, venta.fecha_limite as string | null),
    items: detalle.rows.map((row) => ({
      loteId: row.lote_id,
      loteCodigo: row.lote_codigo,
      productoId: row.producto_id,
      productoNombre: row.producto_nombre,
      cantidad: toNum(row.cantidad),
      precioUnitario: toNum(row.precio_unitario),
      precioCompra: toNum(row.precio_compra),
      iva: toNum(row.iva),
    })),
    pagos: pagos.rows.map((row) => ({
      id: row.id,
      codigo: row.codigo,
      metodo: row.metodo,
      tipo: row.tipo,
      monto: toNum(row.monto),
      fecha: row.fecha,
    })),
  };
}

/**
 * Cancela una venta: restaura el stock del lote, revierte el estado y
 * registra la acción en auditoría.
 * Solo se pueden cancelar ventas pendientes o parciales (no pagadas ni canceladas).
 */
export async function cancelarVenta(
  ventaId: string,
  motivo: string,
  usuarioId: string,
): Promise<Row> {
  return withTransaction(async (client: PoolClient) => {
    const ventaResult = await client.query(
      `SELECT id, codigo, cliente_id, usuario_id, estado, total::float8 AS total
         FROM ventas
        WHERE id = $1
        FOR UPDATE`,
      [ventaId],
    );
    const venta = ventaResult.rows[0] as Row | undefined;
    if (!venta) throw notFound("La venta no existe");
    if (venta.estado === "cancelado") throw conflict("La venta ya está cancelada");
    if (venta.estado === "pagado") throw conflict("No se puede cancelar una venta pagada");

    // 1. Restaurar stock a los lotes (revertir salidas)
    const detalle = await client.query(
      `SELECT lote_id, cantidad FROM detalle_venta WHERE venta_id = $1`,
      [ventaId],
    );
    for (const row of detalle.rows) {
      await client.query(
        `UPDATE lotes
            SET cantidad_disponible = cantidad_disponible + $2
          WHERE id = $1`,
        [row.lote_id, row.cantidad],
      );
      await client.query(
        `INSERT INTO movimientos (tipo, lote_id, cantidad, fecha, nota, usuario_id)
         VALUES ('ajuste', $1, $2, $3, $4, $5)`,
        [
          row.lote_id,
          row.cantidad,
          fechaHoy(),
          `Cancelación venta ${venta.codigo}: ${motivo}`,
          usuarioId,
        ],
      );
    }

    // 2. Marcar la venta como cancelada
    const updated = await client.query(
      `UPDATE ventas SET estado = 'cancelado' WHERE id = $1 RETURNING *`,
      [ventaId],
    );
    const ventaCancelada = updated.rows[0] as Row;

    // 3. Auditoría
    await registrarAuditoria({
      usuarioId,
      accion: "venta_cancelada",
      entidad: "venta",
      entidadId: ventaId,
      antes: { estado: venta.estado, total: venta.total },
      despues: { estado: "cancelado", motivo, total: venta.total },
    });

    return ventaCancelada;
  });
}
