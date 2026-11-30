import type { QueryResult } from "pg";
import { pool } from "../db/pool";
import type { Row } from "../types";

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

export interface PaginatedResponse<T> {
  datos: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PaginationParams {
  page?: number;
  pageSize?: number;
  q?: string;
  desde?: string;
  hasta?: string;
  estado?: string;
  clienteId?: string;
  productoId?: string;
  proveedorId?: string;
  tipo?: string;
  loteId?: string;
  sortBy?: string;
  sortDir?: "asc" | "desc";
}

export function parsePagination(params: Record<string, string | undefined>): PaginationParams {
  const page = Math.max(1, Number(params.page) || 1);
  let pageSize = Math.max(1, Number(params.pageSize) || DEFAULT_PAGE_SIZE);
  if (pageSize > MAX_PAGE_SIZE) pageSize = MAX_PAGE_SIZE;

  return {
    page,
    pageSize,
    q: params.q?.trim(),
    desde: params.desde,
    hasta: params.hasta,
    estado: params.estado,
    clienteId: params.clienteId,
    productoId: params.productoId,
    proveedorId: params.proveedorId,
    tipo: params.tipo,
    loteId: params.loteId,
    sortBy: params.sortBy,
    sortDir: params.sortDir === "asc" ? "asc" : "desc",
  };
}

/**
 * Ejecuta una consulta paginada. `countSql` y `dataSql` son plantillas que
 * reciben los params ya numerados (sin LIMIT/OFFSET). Devuelve
 * { datos, total, page, pageSize }.
 */
export async function paginate<T extends Row>(
  countSql: string,
  dataSql: string,
  params: unknown[],
  pagination: PaginationParams,
): Promise<PaginatedResponse<T>> {
  const page = pagination.page ?? 1;
  const pageSize = pagination.pageSize ?? DEFAULT_PAGE_SIZE;
  const offset = (page - 1) * pageSize;

  const countResult = await pool.query(countSql, params as never[]);
  const total = Number((countResult.rows[0] as Row)?.total ?? 0);

  const paginatedSql = `${dataSql}
    ORDER BY ${pagination.sortBy ?? "creado_en"} ${pagination.sortDir ?? "desc"}
    LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;

  const allParams = [...params, pageSize, offset];
  const dataResult = await pool.query(paginatedSql, allParams as never[]);

  const datos = dataResult.rows as unknown as T[];

  return {
    datos,
    total,
    page,
    pageSize,
  };
}

export { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE };
