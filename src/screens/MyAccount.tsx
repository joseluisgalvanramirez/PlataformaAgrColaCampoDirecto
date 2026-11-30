import React, { useState } from "react";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { PageTitle } from "../components/PageTitle";
import { mensajeDeError, useStore } from "../store/StoreContext";

export function MyAccount() {
  const { currentUser, acciones, guardando } = useStore();
  const [passwordActual, setPasswordActual] = useState("");
  const [passwordNueva, setPasswordNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMensaje("");
    if (passwordNueva !== confirmacion) {
      setError("La confirmación no coincide con la contraseña nueva.");
      return;
    }

    try {
      await acciones.cambiarPassword(passwordActual, passwordNueva);
      setPasswordActual("");
      setPasswordNueva("");
      setConfirmacion("");
      setMensaje("La contraseña se actualizó correctamente.");
    } catch (error_) {
      setError(mensajeDeError(error_));
    }
  };

  return (
    <>
      <PageTitle
        eyebrow="SEGURIDAD"
        title="Mi cuenta"
        subtitle={currentUser?.correo ?? "Actualiza las credenciales de tu cuenta."}
      />
      <form className="panel form-panel" onSubmit={submit}>
        <div className="fields">
          <Field label="Contraseña actual">
            <input
              type="password"
              value={passwordActual}
              onChange={(event) => setPasswordActual(event.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>
          <Field label="Contraseña nueva">
            <input
              type="password"
              value={passwordNueva}
              onChange={(event) => setPasswordNueva(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </Field>
          <Field label="Confirmar contraseña nueva">
            <input
              type="password"
              value={confirmacion}
              onChange={(event) => setConfirmacion(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </Field>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {mensaje && (
          <p className="success-toast" role="status">
            {mensaje}
          </p>
        )}
        <div className="user-form-actions">
          <Button type="submit" icon="check" disabled={guardando}>
            {guardando ? "Actualizando..." : "Cambiar contraseña"}
          </Button>
        </div>
      </form>
    </>
  );
}
