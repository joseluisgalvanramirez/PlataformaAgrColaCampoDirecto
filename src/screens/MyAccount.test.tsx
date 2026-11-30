import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MyAccount } from "./MyAccount";

const cambiarPassword = vi.fn();

vi.mock("../store/StoreContext", () => ({
  mensajeDeError: (error: unknown) => (error instanceof Error ? error.message : "Error"),
  useStore: () => ({
    currentUser: { correo: "persona@campo.mx" },
    acciones: { cambiarPassword },
    guardando: false,
  }),
}));

describe("Mi cuenta", () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it("envía la contraseña actual y la nueva cuando coinciden las confirmaciones", async () => {
    cambiarPassword.mockResolvedValue(undefined);
    render(<MyAccount />);

    fireEvent.change(screen.getByLabelText("Contraseña actual"), {
      target: { value: "actual123" },
    });
    fireEvent.change(screen.getByLabelText("Contraseña nueva"), {
      target: { value: "nueva-clave-123" },
    });
    fireEvent.change(screen.getByLabelText("Confirmar contraseña nueva"), {
      target: { value: "nueva-clave-123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cambiar contraseña" }));

    await waitFor(() => {
      expect(cambiarPassword).toHaveBeenCalledWith("actual123", "nueva-clave-123");
    });
    expect(screen.getByRole("status")).toHaveTextContent("se actualizó correctamente");
  });

  it("no envía el formulario si la confirmación no coincide", async () => {
    render(<MyAccount />);
    fireEvent.change(screen.getByLabelText("Contraseña actual"), {
      target: { value: "actual123" },
    });
    fireEvent.change(screen.getByLabelText("Contraseña nueva"), {
      target: { value: "nueva-clave-123" },
    });
    fireEvent.change(screen.getByLabelText("Confirmar contraseña nueva"), {
      target: { value: "otra-clave-123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cambiar contraseña" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("no coincide");
    expect(cambiarPassword).not.toHaveBeenCalled();
  });
});
