import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { Proveedores } from "../screens/Proveedores";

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
  suppliers: [
    {
      id: "s1",
      codigo: "PROV-001",
      nombre: "Finca El Encino",
      contacto: "Juan Pérez",
      telefono: "443 555 0182",
      tipoPago: "consignacion",
      activo: true,
    },
    {
      id: "s2",
      codigo: "PROV-002",
      nombre: "Huerta San José",
      contacto: "Elena García",
      telefono: "222 555 0140",
      tipoPago: "plazo",
      activo: true,
    },
  ],
};

describe("Proveedores · gestión de proveedores", () => {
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
        crearProveedor: vi.fn().mockResolvedValue({
          id: "s3",
          codigo: "PROV-003",
          nombre: "Nuevo Proveedor",
          contacto: "Contacto",
          telefono: "555 000 0000",
          tipoPago: "al_recibir",
          activo: true,
        }),
        actualizarProveedor: vi.fn().mockResolvedValue(undefined),
        toggleProveedorActivo: vi.fn().mockResolvedValue(undefined),
      },
      guardando: false,
      error: null,
    } as any);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("muestra lista de proveedores", async () => {
    render(<Proveedores />);

    expect(await screen.findByText("Finca El Encino")).toBeVisible();
    expect(screen.getByText("Huerta San José")).toBeVisible();
  });
});
