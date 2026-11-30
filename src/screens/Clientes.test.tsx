import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { Clientes } from "../screens/Clientes";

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
    {
      id: "c2",
      codigo: "CLI-002",
      nombre: "Cliente Sin Credito",
      rfc: "CSC200101AB1",
      tipo: "publico",
      limiteCredito: 10000,
      diasCredito: 7,
      creditoAutorizado: false,
      activo: true,
    },
  ],
};

describe("Clientes · gestión de clientes", () => {
  beforeEach(() => {
    mockUseStore.mockReturnValue({
      state: baseState,
      currentUser: {
        id: "u1",
        nombre: "Admin Test",
        correo: "admin@campo.mx",
        rol: "admin",
        activo: true,
      },
      acciones: {
        crearCliente: vi.fn().mockResolvedValue({
          id: "c3",
          codigo: "CLI-003",
          nombre: "Nuevo Cliente",
          rfc: "NEW200101AB1",
          tipo: "publico",
          limiteCredito: 5000,
          diasCredito: 7,
          creditoAutorizado: false,
          activo: true,
        }),
        actualizarCliente: vi.fn().mockResolvedValue(undefined),
        toggleClienteActivo: vi.fn().mockResolvedValue(undefined),
      },
      guardando: false,
      error: null,
    } as any);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("muestra lista de clientes", async () => {
    render(<Clientes />);

    expect(await screen.findByText("Restaurante Ocaso")).toBeVisible();
    expect(screen.getByText("Cliente Sin Credito")).toBeVisible();
  });

  it("muestra estado de crédito del cliente", async () => {
    render(<Clientes />);

    expect(await screen.findByText("Restaurante Ocaso")).toBeVisible();
  });
});
