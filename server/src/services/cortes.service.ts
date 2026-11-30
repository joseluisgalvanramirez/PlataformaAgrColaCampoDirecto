import { query } from "../db/pool";
import { conflict } from "../lib/errors";
import { hoy as fechaHoy } from "../lib/reloj";
import { round2, toNum } from "../lib/serialize";
import { registrarAuditoria } from "./auditoria.service";
import { calcularCorte } from "./reportes.service";
import type { AuthUser, Row } from "../types";

export interface CorteInput {
  fecha?: string;
  efectivoEsperado?: number;
}

/**
 * Genera el corte de caja del día.
 * Un mismo día solo puede cerrarse una vez: el segundo intento responde 409.
 */
export async function registrarCorte(input: CorteInput, user: AuthUser): Promise<Row> {
  const fecha = input.fecha ?? fechaHoy();
  const calculo = await calcularCorte(fecha);
  const totalCaja = round2(calculo.total);
  const diferencia =
    input.efectivoEsperado !== undefined ? round2(input.efectivoEsperado - totalCaja) : 0;

  const result = await insertarCorte(fecha, calculo, totalCaja, diferencia, user.id);

  const row = result.rows[0] as Row | undefined;
  if (!row) {
    throw conflict(`Ya existe un corte de caja para la fecha ${fecha}`, { fecha });
  }

  await registrarAuditoria({
    usuarioId: user.id,
    accion: "cierre_caja",
    entidad: "corte_caja",
    entidadId: String(row.id),
    despues: {
      fecha,
      totalCaja,
      diferencia,
      totalesPorMetodo: {
        efectivo: calculo.efectivo,
        spei: calculo.spei,
        tarjeta: calculo.tarjeta,
        oxxo: calculo.oxxo,
        mercadopago: calculo.mercadopago,
      },
    },
  });

  return mapearCorte(row);
}

async function insertarCorte(
  fecha: string,
  calculo: Awaited<ReturnType<typeof calcularCorte>>,
  totalCaja: number,
  diferencia: number,
  usuarioId: string,
) {
  return query(
    `INSERT INTO cortes_caja (
       fecha, total_efectivo, total_spei, total_tarjeta, total_oxxo, total_mercadopago,
       entradas, salidas, total_caja, diferencia, usuario_id
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     ON CONFLICT (fecha) DO NOTHING
     RETURNING *`,
    [
      fecha,
      calculo.efectivo,
      calculo.spei,
      calculo.tarjeta,
      calculo.oxxo,
      calculo.mercadopago,
      calculo.movimientos,
      0,
      totalCaja,
      diferencia,
      usuarioId,
    ],
  );
}

function mapearCorte(row: Row): Row {
  return {
    id: row.id,
    fecha: row.fecha,
    totalesPorMetodo: {
      efectivo: toNum(row.total_efectivo),
      spei: toNum(row.total_spei),
      tarjeta: toNum(row.total_tarjeta),
      oxxo: toNum(row.total_oxxo),
      mercadopago: toNum(row.total_mercadopago),
    },
    entradas: Number(row.entradas),
    salidas: Number(row.salidas),
    totalCaja: toNum(row.total_caja),
    diferencia: toNum(row.diferencia),
  };
}

export async function listarCortes() {
  const result = await query(`SELECT * FROM cortes_caja ORDER BY fecha DESC`);
  return result.rows.map((row) => ({
    id: row.id,
    fecha: row.fecha,
    totalesPorMetodo: {
      efectivo: toNum(row.total_efectivo),
      spei: toNum(row.total_spei),
      tarjeta: toNum(row.total_tarjeta),
      oxxo: toNum(row.total_oxxo),
      mercadopago: toNum(row.total_mercadopago),
    },
    entradas: Number(row.entradas),
    salidas: Number(row.salidas),
    totalCaja: toNum(row.total_caja),
    diferencia: toNum(row.diferencia),
  }));
}
