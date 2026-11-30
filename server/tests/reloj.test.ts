import { describe, expect, it, beforeEach, afterEach } from "vitest";
import {
  hoy,
  ahora,
  fijarFecha,
  limpiarFechaFija,
  esHoy,
  esPasada,
  diasEntre,
} from "../src/lib/reloj";

describe("Servicio de reloj", () => {
  const FECHA_PRUEBA = "2026-03-03";

  beforeEach(() => {
    fijarFecha(FECHA_PRUEBA);
  });

  afterEach(() => {
    limpiarFechaFija();
  });

  it("CP-51 · hoy() devuelve la fecha fija configurada", () => {
    expect(hoy()).toBe(FECHA_PRUEBA);
  });

  it("CP-52 · ahora() devuelve la fecha fija con hora UTC", () => {
    const resultado = ahora();
    expect(resultado).toMatch(/^2026-03-03T/);
  });

  it("CP-53 · esHoy() devuelve true para la fecha fija", () => {
    expect(esHoy(FECHA_PRUEBA)).toBe(true);
  });

  it("CP-54 · esHoy() devuelve false para otra fecha", () => {
    expect(esHoy("2026-03-04")).toBe(false);
  });

  it("CP-55 · esPasada() devuelve true para fecha anterior", () => {
    expect(esPasada("2026-03-01")).toBe(true);
  });

  it("CP-56 · esPasada() devuelve false para hoy y fechas futuras", () => {
    expect(esPasada(FECHA_PRUEBA)).toBe(false);
    expect(esPasada("2026-03-05")).toBe(false);
  });

  it("CP-57 · diasEntre() calcula días entre dos fechas", () => {
    expect(diasEntre("2026-03-03", "2026-03-10")).toBe(7);
    expect(diasEntre("2026-03-10", "2026-03-03")).toBe(-7);
    expect(diasEntre("2026-03-03", "2026-03-03")).toBe(0);
  });

  it("CP-58 · limpiarFechaFija() restaura el comportamiento basado en el reloj real", () => {
    limpiarFechaFija();
    const hoyReal = new Date().toLocaleDateString("en-CA", {
      timeZone: "America/Mexico_City",
    });
    expect(hoy()).toBe(hoyReal);
  });
});
