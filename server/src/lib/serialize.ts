import type { Row } from "../types";

export const toNum = (value: unknown): number => {
  if (value === null || value === undefined) return 0;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

export const todayIso = (): string => new Date().toISOString().slice(0, 10);

export const addDays = (isoDate: string, days: number): string => {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

export const daysBetween = (from: string, to: string): number => {
  const start = Date.parse(`${from}T00:00:00Z`);
  const end = Date.parse(`${to}T00:00:00Z`);
  return Math.round((end - start) / 86_400_000);
};

/**
 * Proyecta una fila de la BD al formato público.
 * NUNCA incluye `password_hash`.
 */
export const usuarioPublico = (row: Row) => ({
  id: row.id,
  nombre: row.nombre,
  correo: row.correo,
  rol: row.rol,
  activo: row.activo,
  proveedorId: row.proveedor_id ?? null,
  clienteId: row.cliente_id ?? null,
  creadoEn: row.creado_en ?? null,
});
