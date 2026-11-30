import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { Shell } from "../components/Shell";

vi.mock("../store/StoreContext", () => ({
  useStore: vi.fn(),
}));

import { useStore } from "../store/StoreContext";

const mockUseStore = useStore as ReturnType<typeof vi.fn>;

const renderShell = (role: UserRole) => {
  mockUseStore.mockReturnValue({
    currentUser: { id: "u1", nombre: "Usuario Test", correo: "u@test.mx", rol: role, activo: true },
    state: {
      suppliers: [],
      clients: [],
      users: [],
      products: [],
      lots: [],
      sales: [],
      payments: [],
      supplierPayments: [],
      movements: [],
      cashCloses: [],
      orders: [],
      cart: [],
    },
    guardando: false,
  } as any);
  return render(
    <Shell role="bodega" screen="bodega-dashboard" go={vi.fn()} logout={vi.fn()} cartCount={0}>
      <div>Contenido</div>
    </Shell>,
  );
};

type UserRole = "admin" | "almacenista" | "cajero" | "vendedor" | "agricultor" | "cliente";

describe("Shell · menú lateral por rol", () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it("admin ve todas las opciones de bodega", () => {
    const { container } = renderShell("admin");
    expect(container.textContent).toContain("Dashboard");
    expect(container.textContent).toContain("Recepción");
    expect(container.textContent).toContain("Inventario");
    expect(container.textContent).toContain("Precios");
    expect(container.textContent).toContain("Venta");
    expect(container.textContent).toContain("Usuarios y permisos");
  });

  it("almacenista no ve Usuarios ni Corte de caja", () => {
    const { container } = renderShell("almacenista");
    expect(container.textContent).toContain("Recepción");
    expect(container.textContent).toContain("Inventario");
    expect(container.textContent).not.toContain("Usuarios");
    expect(container.textContent).not.toContain("Corte de caja");
  });

  it("cajero ve Venta y Corte de caja pero no Precios", () => {
    const { container } = renderShell("cajero");
    expect(container.textContent).toContain("Venta");
    expect(container.textContent).toContain("Corte de caja");
    expect(container.textContent).not.toContain("Precios");
  });

  it("cliente ve Catálogo, Mis pedidos y Mi cuenta", () => {
    mockUseStore.mockReturnValue({
      currentUser: {
        id: "u2",
        nombre: "Cliente Test",
        correo: "c@test.mx",
        rol: "cliente",
        activo: true,
      },
      state: {
        suppliers: [],
        clients: [],
        users: [],
        products: [],
        lots: [],
        sales: [],
        payments: [],
        supplierPayments: [],
        movements: [],
        cashCloses: [],
        orders: [],
        cart: [],
      },

      guardando: false,
    } as any);
    const { container } = render(
      <Shell role="cliente" screen="catalogo" go={vi.fn()} logout={vi.fn()} cartCount={0}>
        <div>Contenido</div>
      </Shell>,
    );
    expect(container.textContent).toContain("Catálogo");
    expect(container.textContent).toContain("Mis pedidos");
    expect(container.textContent).toContain("Mi cuenta");
  });
});
