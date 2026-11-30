import React, { useState } from "react";
import type { Role, Screen, UserRole } from "../types";
import { photos } from "../assets/photos";
import { leerYBorrarDestinoLogin } from "../api/client";
import { useStore } from "../store/StoreContext";
import { Button, Field, Icon, Logo } from "../components";
import { homeForRole } from "../lib/permissions";

export function Login({ go }: { readonly go: (screen: string) => void }) {
  const [role, setRole] = useState<Role>("bodega");
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const { login, error: storeError } = useStore();

  const destinoGuardado = leerYBorrarDestinoLogin();

  const selectRole = (nextRole: Role) => {
    setRole(nextRole);
    setCorreo("");
    setPassword("");
    setError("");
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setEnviando(true);
    setError("");
    const ok = await login(correo, password, remember);
    setEnviando(false);
    if (!ok) {
      setError("Correo o contraseña incorrectos");
      return;
    }
    // Redirigir a la pantalla guardada tras expiración de sesión, o al home por rol
    if (destinoGuardado) {
      go(destinoGuardado as Screen);
    } else {
      const userRole: UserRole =
        role === "agricultor" ? "agricultor" : role === "cliente" ? "cliente" : "admin";
      go(homeForRole(userRole));
    }
  };
  return (
    <main className="login">
      <section
        className="login-visual"
        style={{
          backgroundImage: `linear-gradient(165deg,rgba(15,55,28,.2),rgba(14,58,27,.9)),url(${photos.hero})`,
        }}
      >
        <Logo light />
        <div>
          <span className="overline">CONTROL TOTAL · DEL CAMPO A LA VENTA</span>
          <h1>
            Tu bodega,
            <br />
            <em>más inteligente.</em>
          </h1>
          <p>
            Recibe, controla y vende productos frescos con trazabilidad completa en un solo lugar.
          </p>
          <div className="login-proof">
            <span>
              <b>98%</b> menos errores
            </span>
            <span>
              <b>24/7</b> inventario visible
            </span>
          </div>
        </div>
        <small>Foto: mk. s / Unsplash</small>
      </section>
      <section className="login-form">
        <form onSubmit={submit}>
          <div className="mobile-logo">
            <Logo />
          </div>
          <span className="eyebrow">BIENVENIDO A CAMPOBODEGA</span>
          <h2>Inicia sesión</h2>
          <p>
            {import.meta.env.PROD
              ? "Ingresa tus credenciales para entrar al espacio de trabajo."
              : "Selecciona tu rol para entrar al espacio de trabajo."}
          </p>
          {!import.meta.env.PROD && (
            <div className="role-picker">
              {(["agricultor", "bodega", "cliente"] as Role[]).map((r) => (
                <button
                  type="button"
                  className={role === r ? "selected" : ""}
                  onClick={() => selectRole(r)}
                  key={r}
                >
                  <Icon name={r === "agricultor" ? "leaf" : r === "bodega" ? "box" : "cart"} />
                  <span>{r[0].toUpperCase() + r.slice(1)}</span>
                </button>
              ))}
            </div>
          )}
          <Field label="Correo electrónico">
            <input
              type="email"
              value={correo}
              onChange={(event) => setCorreo(event.target.value)}
              required
            />
          </Field>
          <Field label="Contraseña">
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Field>
          <div className="login-options">
            <label>
              <input
                type="checkbox"
                checked={remember}
                onChange={(event) => setRemember(event.target.checked)}
              />{" "}
              Recordarme
            </label>
          </div>
          {(error || storeError) && (
            <small className="error-note" role="alert">
              {error || storeError}
            </small>
          )}
          <Button type="submit" full disabled={enviando}>
            {enviando ? "Verificando..." : "Entrar a mi cuenta"} <Icon name="chevron" size={17} />
          </Button>
          <p className="login-link">
            ¿No tienes cuenta?{" "}
            <button type="button" onClick={() => go("registro")} className="link">
              Regístrate
            </button>
          </p>
          <p className="login-link">
            ¿Olvidaste tu contraseña?{" "}
            <button type="button" onClick={() => go("olvide-contrasena")} className="link">
              Restablecer contraseña
            </button>
          </p>
        </form>
      </section>
    </main>
  );
}
