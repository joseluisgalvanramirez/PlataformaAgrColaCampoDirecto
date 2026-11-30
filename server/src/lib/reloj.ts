import { config } from "../config";

/** Fecha fija inyectada solo para pruebas. Cuando se establece, `hoy()` y `ahora()` la respetan. */
let fechaFija: string | null = null;

/**
 * Establece una fecha fija (YYYY-MM-DD) para que hoy() y ahora() la devuelvan.
 * Solo debe usarse en entornos de prueba (NODE_ENV === "test").
 */
export function fijarFecha(fecha: string): void {
  if (config.nodeEnv !== "test" && config.nodeEnv !== "development") {
    throw new Error("fijarFecha solo puede usarse en entorno de desarrollo o prueba");
  }
  fechaFija = fecha;
}

/** Limpia la fecha fija, restaurando el comportamiento basado en el reloj real. */
export function limpiarFechaFija(): void {
  fechaFija = null;
}

/** Devuelve la fecha fija si está establecida, o null. */
export function obtenerFechaFija(): string | null {
  return fechaFija;
}

/**
 * Devuelve la fecha actual (YYYY-MM-DD) en la zona horaria configurada por TIMEZONE
 * (por defecto "America/Mexico_City").
 */
export function hoy(): string {
  if (fechaFija) return fechaFija;
  const tz = config.timezone ?? "America/Mexico_City";
  return new Date().toLocaleDateString("en-CA", { timeZone: tz });
}

/**
 * Devuelve la fecha y hora actual (ISO 8601) en la zona horaria configurada por TIMEZONE.
 */
export function ahora(): string {
  if (fechaFija) return `${fechaFija}T00:00:00.000Z`;
  const tz = config.timezone ?? "America/Mexico_City";
  return new Date().toLocaleString("en-CA", {
    timeZone: tz,
    hour12: false,
  });
}

/**
 * Devuelve true si la fecha dada es hoy en la zona horaria configurada.
 */
export function esHoy(fecha: string): boolean {
  return fecha === hoy();
}

/**
 * Devuelve true si la fecha dada es estrictamente pasada respecto a hoy.
 */
export function esPasada(fecha: string): boolean {
  return fecha < hoy();
}

/**
 * Devuelve el número de días entre dos fechas (YYYY-MM-DD), usando la zona horaria configurada.
 */
export function diasEntre(from: string, to: string): number {
  const tz = config.timezone ?? "America/Mexico_City";
  const start = new Date(`${from}T12:00:00`);
  const end = new Date(`${to}T12:00:00`);
  // Normalizar a la zona horaria configurada para evitar diferencias de UTC
  const startLocal = new Date(start.toLocaleString("en-CA", { timeZone: tz, hour12: false }));
  const endLocal = new Date(end.toLocaleString("en-CA", { timeZone: tz, hour12: false }));
  return Math.round((endLocal.getTime() - startLocal.getTime()) / 86_400_000);
}
