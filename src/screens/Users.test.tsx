import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { Users } from "../screens/Users";

vi.mock("../store/StoreContext", () => ({
  useStore: vi.fn(),
}));

import { useStore } from "../store/StoreContext";

const mockUseStore = useStore as ReturnType<typeof vi.fn>;

describe("Users · gestión de usuarios", () => {
  beforeEach(() => {
    mockUseStore.mockReturnValue({
      state: {
        users: [
          {
            id: "u1",
            nombre: "Administrador",
            correo: "admin@campo.mx",
            rol: "admin",
            activo: true,
            proveedorId: null,
            clienteId: null,
          },
          {
            id: "u2",
            nombre: "Vendedor",
            correo: "ventas@campo.mx",
            rol: "vendedor",
            activo: true,
            proveedorId: null,
            clienteId: null,
          },
        ],
      },
      currentUser: {
        id: "u1",
        nombre: "Administrador",
        correo: "admin@campo.mx",
        rol: "admin",
        activo: true,
      },
      acciones: {
        crearUsuario: vi.fn().mockResolvedValue({
          id: "u3",
          nombre: "Nuevo Usuario",
          correo: "nuevo@campo.mx",
          rol: "vendedor",
          activo: true,
        }),
        actualizarUsuario: vi.fn().mockResolvedValue({}),
        desactivarUsuario: vi.fn().mockResolvedValue({}),
      },
      guardando: false,
      error: null,
    } as any);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("lista los usuarios existentes", () => {
    render(<Users />);

    expect(screen.getByText(/Administrador/i, { selector: "b" })).toBeVisible();
    expect(screen.getByText(/ventas@campo.mx/i)).toBeVisible();
  });

  it("abre el formulario de creación de usuario", async () => {
    render(<Users />);

    const botonNuevo = screen.getByRole("button", { name: "Nuevo usuario" });
    await act(async () => {
      fireEvent.click(botonNuevo);
    });

    expect(screen.getByLabelText(/Nombre completo/i)).toBeVisible();
    expect(screen.getByLabelText(/Correo electrónico/i)).toBeVisible();
    expect(screen.getByLabelText(/Contraseña inicial/i)).toBeVisible();
  });

  it("crea un usuario nuevo", async () => {
    const crearUsuario = vi.fn().mockResolvedValue({
      id: "u3",
      nombre: "Nuevo Usuario",
      correo: "nuevo@campo.mx",
      rol: "vendedor",
      activo: true,
    });
    mockUseStore.mockReturnValue({
      state: {
        users: [
          {
            id: "u1",
            nombre: "Administrador",
            correo: "admin@campo.mx",
            rol: "admin",
            activo: true,
          },
        ],
      },
      currentUser: {
        id: "u1",
        nombre: "Administrador",
        correo: "admin@campo.mx",
        rol: "admin",
        activo: true,
      },
      acciones: {
        crearUsuario,
        actualizarUsuario: vi.fn(),
        desactivarUsuario: vi.fn(),
      },
      guardando: false,
      error: null,
    } as any);

    render(<Users />);

    const botonNuevo = screen.getByRole("button", { name: "Nuevo usuario" });
    await act(async () => {
      fireEvent.click(botonNuevo);
    });

    const nombre = screen.getByLabelText(/Nombre completo/i);
    const correo = screen.getByLabelText(/Correo electrónico/i);
    const password = screen.getByLabelText(/Contraseña inicial/i);

    fireEvent.change(nombre, { target: { value: "Nuevo Usuario" } });
    fireEvent.change(correo, { target: { value: "nuevo@campo.mx" } });
    fireEvent.change(password, { target: { value: "TestPass123!" } });

    const botonGuardar = screen.getByRole("button", { name: /Guardar usuario/i });
    await act(async () => {
      fireEvent.click(botonGuardar);
    });

    expect(crearUsuario).toHaveBeenCalledWith(
      expect.objectContaining({
        nombre: "Nuevo Usuario",
        correo: "nuevo@campo.mx",
        password: "TestPass123!",
      }),
    );
  });
});
