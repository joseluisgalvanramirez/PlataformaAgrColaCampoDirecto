import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react";
import { Login } from "../screens/Login";

// Mock del contexto de tienda para aislar el componente de la API real.
vi.mock("../store/StoreContext", () => ({
  useStore: vi.fn(),
}));

import { useStore } from "../store/StoreContext";

const mockUseStore = useStore as ReturnType<typeof vi.fn>;

describe("Login · credenciales incorrectas", () => {
  beforeEach(() => {
    mockUseStore.mockReturnValue({
      login: vi.fn().mockResolvedValue(false),
      error: null,
      cargando: false,
      guardando: false,
    } as any);
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  it("muestra un aviso cuando las credenciales son inválidas", async () => {
    render(<Login go={vi.fn()} />);

    const correo = screen.getByLabelText(/Correo electrónico/i);
    const password = screen.getByLabelText(/Contraseña/i);
    const boton = screen.getByRole("button", { name: /Entrar a mi cuenta/i });

    fireEvent.change(correo, { target: { value: "malo@campo.mx" } });
    fireEvent.change(password, { target: { value: "wrong" } });

    await act(async () => {
      fireEvent.click(boton);
    });

    await waitFor(() => {
      const alerta = screen.getByRole("alert");
      expect(alerta.textContent).toContain("Correo o contraseña incorrectos");
    });
  });

  it("deshabilita el botón mientras se envía", async () => {
    let resolveLogin: (value: boolean) => void = () => {};
    mockUseStore.mockReturnValue({
      login: vi.fn().mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveLogin = resolve;
          }),
      ),
      error: null,
      cargando: false,
      guardando: false,
    } as any);

    render(<Login go={vi.fn()} />);

    const correo = screen.getByLabelText(/Correo electrónico/i);
    const password = screen.getByLabelText(/Contraseña/i);
    const boton = screen.getByRole("button", { name: /Entrar a mi cuenta/i });

    fireEvent.change(correo, { target: { value: "admin@campo.mx" } });
    fireEvent.change(password, { target: { value: "TestPass123!" } });

    act(() => {
      fireEvent.click(boton);
    });

    expect(boton).toHaveAttribute("disabled");

    act(() => {
      resolveLogin(true);
    });

    await waitFor(() => {
      expect(boton).not.toHaveAttribute("disabled");
    });
  });
});
