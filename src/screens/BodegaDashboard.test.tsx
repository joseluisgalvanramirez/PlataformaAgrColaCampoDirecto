import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { BodegaDashboard } from "./BodegaDashboard";

vi.mock("../store/StoreContext", () => ({
  useStore: () => ({
    state: {
      users: [],
      suppliers: [],
      clients: [],
      products: [],
      lots: [],
      sales: [],
      payments: [],
      movements: [],
    },
    currentUser: {
      id: "admin-1",
      nombre: "Admin Test",
      correo: "admin@test.mx",
      rol: "admin",
      activo: true,
    },
  }),
}));

vi.mock("../api/campobodega", () => ({
  api: {
    dashboard: vi.fn(),
  },
}));

import { api } from "../api/campobodega";

describe("BodegaDashboard", () => {
  afterEach(() => vi.resetAllMocks());

  it("renderiza las métricas y alertas desde la respuesta del servidor", async () => {
    vi.mocked(api.dashboard).mockResolvedValue({
      fechaOperativa: "2026-03-03",
      ventasHoy: 200,
      totalVentasHoy: 200,
      ventasHoyCount: 1,
      inventarioTotal: 80,
      lotesActivos: 2,
      lotesPorVencer: 1,
      porCobrar: 100,
      porCobrarCount: 1,
      porPagar: 0,
      proveedoresPendientes: 0,
      bajaStock: 2,
      vencidos: 1,
      ventasSemanales: [{ fecha: "2026-03-03", total: 200 }],
    });

    render(<BodegaDashboard go={vi.fn()} />);

    expect(await screen.findByText("Lotes vencidos")).toBeVisible();
    expect(screen.getByText("Stock bajo")).toBeVisible();
    expect(screen.getByText("Ventas semanales")).toBeVisible();
    await waitFor(() => expect(api.dashboard).toHaveBeenCalledOnce());
  });
});
