import type { PoolClient } from "pg";
import { withTransaction } from "../db/pool";
import { hoy as fechaHoy } from "../lib/reloj";
import { notFound } from "../lib/errors";
import { round2, toNum } from "../lib/serialize";
import { registrarAuditoria } from "./auditoria.service";
import type { AuthUser, Row } from "../types";

export interface ConteoInput {
  loteId: string;
  cantidadFisica: number;
  nota?: string;
}

/**
 * Conteo físico: compara la existencia contada contra la disponible.
 *  - diferencia negativa (falta) -> merma + movimiento tipo "merma"
 *  - diferencia positiva (sobra) -> ajuste + movimiento tipo "ajuste"
 */
export async function registrarConteo(input: ConteoInput, user: AuthUser): Promise<Row> {
  return withTransaction(async (client: PoolClient) => {
    const loteResult = await client.query(`SELECT * FROM lotes WHERE id = $1 FOR UPDATE`, [
      input.loteId,
    ]);
    const lote = loteResult.rows[0] as Row | undefined;
    if (!lote) throw notFound("El lote no existe");

    const disponible = toNum(lote.cantidad_disponible);
    const diferencia = round2(input.cantidadFisica - disponible);
    const fecha = fechaHoy();
    const nota = input.nota ?? "Conteo físico";

    if (diferencia === 0) {
      await registrarAuditoria({
        usuarioId: user.id,
        accion: "conteo_sin_diferencia",
        entidad: "lote",
        entidadId: input.loteId,
        despues: {
          cantidadDisponible: disponible,
          cantidadFisica: input.cantidadFisica,
          diferencia: 0,
        },
      });
      return {
        tipo: "sin_diferencia",
        diferencia: 0,
        lote: {
          id: lote.id,
          codigo: lote.codigo,
          cantidadDisponible: disponible,
          merma: toNum(lote.merma),
        },
        movimiento: null,
      };
    }

    if (diferencia < 0) {
      const actualizado = await client.query(
        `UPDATE lotes
            SET cantidad_disponible = cantidad_disponible + $2,
                merma = merma - $2
          WHERE id = $1
          RETURNING *`,
        [input.loteId, diferencia],
      );
      const movimiento = await client.query(
        `INSERT INTO movimientos (tipo, lote_id, cantidad, fecha, nota, usuario_id)
         VALUES ('merma', $1, $2, $3, $4, $5)
         RETURNING *`,
        [input.loteId, round2(-diferencia), fecha, nota, user.id],
      );
      return {
        tipo: "merma",
        diferencia,
        lote: {
          id: lote.id,
          codigo: lote.codigo,
          cantidadDisponible: toNum(actualizado.rows[0].cantidad_disponible),
          merma: toNum(actualizado.rows[0].merma),
        },
        movimiento: movimiento.rows[0],
      };
    }

    const actualizado = await client.query(
      `UPDATE lotes
          SET cantidad_disponible = cantidad_disponible + $2
        WHERE id = $1
        RETURNING *`,
      [input.loteId, diferencia],
    );
    const movimiento = await client.query(
      `INSERT INTO movimientos (tipo, lote_id, cantidad, fecha, nota, usuario_id)
       VALUES ('ajuste', $1, $2, $3, $4, $5)
       RETURNING *`,
      [input.loteId, diferencia, fecha, nota, user.id],
    );
    await registrarAuditoria({
      usuarioId: user.id,
      accion: "conteo_ajuste",
      entidad: "lote",
      entidadId: input.loteId,
      antes: { cantidadDisponible: disponible, merma: toNum(lote.merma) },
      despues: {
        cantidadDisponible: toNum(actualizado.rows[0].cantidad_disponible),
        merma: toNum(actualizado.rows[0].merma),
        diferencia,
      },
    });
    return {
      tipo: "ajuste",
      diferencia,
      lote: {
        id: lote.id,
        codigo: lote.codigo,
        cantidadDisponible: toNum(actualizado.rows[0].cantidad_disponible),
        merma: toNum(actualizado.rows[0].merma),
      },
      movimiento: movimiento.rows[0],
    };
  });
}
