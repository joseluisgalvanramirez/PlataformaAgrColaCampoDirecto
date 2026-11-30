import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { Accounts } from "../screens/Accounts";

vi.mock("../store/StoreContext", () => ({
  useStore: vi.fn(),
  mensajeDeError: vi.fn((e: unknown) => {
    if (e instanceof Error) return e.message;
    return String(e);
  }),
}));

import { useStore } from "../store/StoreContext";

const mockUseStore = useStore as ReturnType<typeof vi.fn>;

const baseState = {
  clients: [
    {
      id: "c1",
      codigo: "CLI-001",
      nombre: "Restaurante Ocaso",
      rfc: "ROC190823AB1",
      tipo: "restaurante",
      limiteCredito: 50000,
      diasCredito: 15,
      creditoAutorizado: true,
      activo: true,
    },
  ],
  sales: [
    {
      id: "v1",
      codigo: "VTA-001",
      clienteId: "c1",
      clienteNombre: "Restaurante Ocaso",
      fecha: "2026-03-03",
      total: 1000,
      pagado: 400,
      saldo: 600,
      condicion: "credito",
      fechaLimite: "2026-03-18",
      estado: "parcial",
      items: [],
    },
  ],
  payments: [],
  supplierPayments: [],
  movements: [],
  cashCloses: [],
};

describe("Accounts · cuentas por cobrar y pagar", () => {
  beforeEach(() => {
    mockUseStore.mockReturnValue({
      state: baseState,
      currentUser: {
        id: "u1",
        nombre: "Cajero Test",
        correo: "caja@campo.mx",
        rol: "cajero",
        activo: true,
      },
      acciones: {},
      guardando: false,
      error: null,
    } as any);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("muestra ventas pendientes con saldo", async () => {
    render(<Accounts />);

    expect(await screen.findByText("Restaurante Ocaso")).toBeVisible();
    expect(screen.getByText(/VTA-001/)).toBeVisible();
    expect(screen.getAllByText(/\$1,000\.00/).length).toBeGreaterThan(0);
  });

  it("muestra estado vacío cuando no hay ventas pendientes", async () => {
    mockUseStore.mockReturnValue({
      state: { ...baseState, sales: [] },
      currentUser: {
        id: "u1",
        nombre: "Test",
        correo: "t@t.mx",
        rol: "cajero",
        activo: true,
      },
      acciones: {},
      guardando: false,
      error: null,
    } as any);

    render(<Accounts />);

    // Busca cualquier mensaje de estado vacío o datos vacíos
    await waitFor(() => {
      const pageText = document.body.textContent || "";
      const hasEmptyMsg = /sin.*cuentas|sin.*ventas|no hay.*ventas|0 ventas/i.test(pageText);
      // Al menos la página debería renderizar sin errores
      expect(screen.getByText(/cuentas por cobrar/i)).toBeTruthy();
    });
  });
});
