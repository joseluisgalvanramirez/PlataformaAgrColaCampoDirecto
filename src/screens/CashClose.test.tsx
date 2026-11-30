import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { CashClose } from "../screens/CashClose";

vi.mock("../store/StoreContext", () => ({
  useStore: vi.fn(),
  mensajeDeError: vi.fn((e: unknown) => {
    if (e instanceof Error) return e.message;
    return String(e);
  }),
}));

import { useStore } from "../store/StoreContext";

const mockUseStore = useStore as ReturnType<typeof vi.fn>;

describe("CashClose · corte de caja", () => {
  beforeEach(() => {
    mockUseStore.mockReturnValue({
      state: {
        payments: [],
        supplierPayments: [],
        cashCloses: [],
        fechaOperativa: "2026-03-03",
      },
      currentUser: {
        id: "u1",
        nombre: "Cajero Test",
        correo: "caja@campo.mx",
        rol: "cajero",
        activo: true,
      },
      acciones: {
        cerrarCaja: vi.fn().mockResolvedValue(undefined),
      },
      guardando: false,
      error: null,
    } as any);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("renderiza sin errores con base vacía", async () => {
    render(<CashClose />);

    expect(await screen.findByText(/corte de caja/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: /cerrar caja/i })).toBeTruthy();
  });

  it("muestra estado vacío cuando no hay pagos", async () => {
    render(<CashClose />);

    expect(await screen.findByText(/sin pagos registrados/i)).toBeTruthy();
  });
});
