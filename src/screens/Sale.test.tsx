import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { Sale } from "../screens/Sale";

vi.mock("../store/StoreContext", () => ({
  useStore: vi.fn(),
  mensajeDeError: vi.fn((e: unknown) => {
    if (e instanceof Error) return e.message;
    if (typeof e === "object" && e !== null && "mensaje" in e)
      return (e as { mensaje?: string }).mensaje;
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
  products: [
    {
      id: "prod1",
      codigo: "AGU-0426",
      nombre: "Aguacate Hass",
      categoria: "Frutas",
      unidad: "kg",
      organico: true,
      stockMinimo: 100,
      activo: true,
    },
  ],
  lots: [
    {
      id: "lot1",
      codigo: "LT-030326-AGU",
      productoId: "prod1",
      calidad: "Primera",
      cantidadRecibida: 100,
      cantidadDisponible: 10,
      merma: 0,
      precioCompra: 48,
      formaPagoProveedor: "consignacion",
    },
  ],
  prices: [
    {
      productoId: "prod1",
      calidad: "Primera",
      precioCompra: 48,
      precioVenta: 68,
      precioMayoreo: 56,
      precioRestaurante: 65,
    },
  ],
  sales: [],
  payments: [],
  movements: [],
};

describe("Sale · venta y control de stock", () => {
  beforeEach(() => {
    mockUseStore.mockReturnValue({
      state: baseState,
      currentUser: {
        id: "u1",
        nombre: "Vendedor Test",
        correo: "ventas@campo.mx",
        rol: "vendedor",
        activo: true,
      },
      acciones: {
        registrarVenta: vi.fn().mockResolvedValue({
          id: "v1",
          codigo: "VTA-E2E-001",
          total: 650,
          estado: "pendiente",
          saldo: 650,
        }),
        sugerirLote: vi.fn().mockResolvedValue({ id: "lot1", codigo: "LT-030326-AGU" }),
      },
      guardando: false,
      error: null,
    } as any);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("rechaza vender más de lo disponible con error 409", async () => {
    const registrarVenta = vi.fn().mockRejectedValue({
      status: 409,
      codigo: "INSUFFICIENT_STOCK",
      mensaje: "No hay suficiente stock disponible",
    });
    mockUseStore.mockReturnValue({
      state: baseState,
      currentUser: {
        id: "u1",
        nombre: "Vendedor Test",
        correo: "ventas@campo.mx",
        rol: "vendedor",
        activo: true,
      },
      acciones: {
        registrarVenta,
        sugerirLote: vi.fn().mockResolvedValue({ id: "lot1", codigo: "LT-030326-AGU" }),
      },
      guardando: false,
      error: null,
    } as any);

    render(<Sale go={vi.fn()} />);

    const cantidad = screen.getAllByRole("spinbutton")[0];
    const boton = screen.getByRole("button", { name: /confirmar venta/i });

    fireEvent.change(cantidad, { target: { value: "15" } });

    await act(async () => {
      fireEvent.click(boton);
    });

    await waitFor(() => {
      expect(screen.getByText(/no hay suficiente stock/i)).toBeVisible();
    });
  });

  it("completa una venta dentro del stock disponible", async () => {
    const registrarVenta = vi.fn().mockResolvedValue({
      id: "v1",
      codigo: "VTA-E2E-001",
      total: 650,
      estado: "pendiente",
      saldo: 650,
    });
    mockUseStore.mockReturnValue({
      state: baseState,
      currentUser: {
        id: "u1",
        nombre: "Vendedor Test",
        correo: "ventas@campo.mx",
        rol: "vendedor",
        activo: true,
      },
      acciones: {
        registrarVenta,
        sugerirLote: vi.fn().mockResolvedValue({ id: "lot1", codigo: "LT-030326-AGU" }),
      },
      guardando: false,
      error: null,
    } as any);

    render(<Sale go={vi.fn()} />);

    const cantidad = screen.getAllByRole("spinbutton")[0];
    const boton = screen.getByRole("button", { name: /confirmar venta/i });

    fireEvent.change(cantidad, { target: { value: "10" } });

    await act(async () => {
      fireEvent.click(boton);
    });

    expect(registrarVenta).toHaveBeenCalledWith(
      expect.objectContaining({
        items: [
          expect.objectContaining({
            cantidad: 10,
            productoId: "prod1",
          }),
        ],
      }),
    );
  });
});
