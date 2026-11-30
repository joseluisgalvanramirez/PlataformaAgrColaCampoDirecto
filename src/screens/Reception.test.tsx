import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { Reception } from "../screens/Reception";

vi.mock("../store/StoreContext", () => ({
  useStore: vi.fn(),
  mensajeDeError: vi.fn((e: unknown) => {
    if (e instanceof Error) return e.message;
    if (typeof e === "object" && e !== null && "mensaje" in e)
      return (e as { mensaje?: string }).mensaje;
    return String(e);
  }),
}));

import { useStore, mensajeDeError } from "../store/StoreContext";

const mockUseStore = useStore as ReturnType<typeof vi.fn>;

const baseState = {
  suppliers: [
    {
      id: "p1",
      codigo: "PROV-001",
      nombre: "Finca El Encino",
      contacto: "Juan",
      telefono: "123",
      tipoPago: "consignacion",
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
  prices: [],
  lots: [],
  sales: [],
  payments: [],
  movements: [],
};

describe("Recepción · entrada de lote", () => {
  beforeEach(() => {
    mockUseStore.mockReturnValue({
      state: baseState,
      acciones: {
        recibirLote: vi.fn().mockResolvedValue({ id: "lote1", codigo: "LT-E2E-001" }),
      },
      guardando: false,
      error: null,
    } as any);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("registra la entrada de un lote exitosamente", async () => {
    const recibirLote = vi.fn().mockResolvedValue({ id: "lote1", codigo: "LT-E2E-001" });
    mockUseStore.mockReturnValue({
      state: baseState,
      acciones: {
        recibirLote,
      },
      guardando: false,
      error: null,
    } as any);

    render(<Reception go={vi.fn()} />);

    const producto = screen.getByLabelText(/Producto/i);
    const cantidad = screen.getByLabelText(/Peso recibido/i);
    const precioCompra = screen.getByLabelText(/Precio de compra por kg/i);
    const boton = screen.getByRole("button", { name: /Guardar entrada/i });

    fireEvent.change(producto, { target: { value: "prod1" } });
    fireEvent.change(cantidad, { target: { value: "500" } });
    fireEvent.change(precioCompra, { target: { value: "48" } });

    await act(async () => {
      fireEvent.click(boton);
    });

    expect(recibirLote).toHaveBeenCalledWith(
      expect.objectContaining({
        productoId: "prod1",
        cantidad: 500,
        precioCompra: 48,
        formaPagoProveedor: "consignacion",
      }),
    );

    await waitFor(() => {
      expect(screen.getByText(/entrada.*guardada correctamente/i)).toBeVisible();
    });
  });

  it("muestra error cuando falla la recepción", async () => {
    const recibirLote = vi.fn().mockRejectedValue(new Error("No hay stock disponible"));
    mockUseStore.mockReturnValue({
      state: baseState,
      acciones: {
        recibirLote,
      },
      guardando: false,
      error: null,
    } as any);

    render(<Reception go={vi.fn()} />);

    const producto = screen.getByLabelText(/Producto/i);
    const cantidad = screen.getByLabelText(/Peso recibido/i);
    const boton = screen.getByRole("button", { name: /Guardar entrada/i });

    fireEvent.change(producto, { target: { value: "prod1" } });
    fireEvent.change(cantidad, { target: { value: "500" } });

    await act(async () => {
      fireEvent.click(boton);
    });

    await waitFor(() => {
      expect(screen.getByText(/No hay stock disponible/i)).toBeVisible();
    });
  });
});
