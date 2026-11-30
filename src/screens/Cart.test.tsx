import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { Cart } from "../screens/Cart";

vi.mock("../store/StoreContext", () => ({
  useStore: vi.fn(),
  mensajeDeError: vi.fn((e: unknown) => String(e)),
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
      clienteId: "c1",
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
      cantidadDisponible: 100,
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
  cart: [],
  sales: [],
  payments: [],
  movements: [],
};

describe("Cart · carrito y compra", () => {
  beforeEach(() => {
    mockUseStore.mockReturnValue({
      state: baseState,
      currentUser: {
        id: "u1",
        nombre: "Cliente Test",
        correo: "cliente@campo.mx",
        rol: "cliente",
        clienteId: "c1",
        activo: true,
      },
      acciones: {
        crearPedido: vi.fn().mockResolvedValue({
          id: "p1",
          codigo: "CB-E2E-001",
          total: 680,
          estadoPedido: "preparando",
        }),
      },
      dispatch: vi.fn(),
      guardando: false,
      error: null,
    } as any);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("muestra carrito vacío cuando no hay productos", () => {
    render(<Cart go={vi.fn()} />);

    expect(screen.getByText(/Tu carrito está vacío/i)).toBeVisible();
  });

  it("muestra el botón ir al catálogo cuando el carrito está vacío", () => {
    render(<Cart go={vi.fn()} />);

    expect(screen.getByRole("button", { name: /ir al catálogo/i })).toBeVisible();
  });
});
