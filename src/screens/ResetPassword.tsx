import { type FormEvent, useState } from "react";
import { Button, Field, Icon, Logo } from "../components";
import { useStore } from "../store/StoreContext";
import { mensajeDeError } from "../store/StoreContext";

export function ResetPassword({ go }: { go: (screen: string) => void }) {
  const [token, setToken] = useState("");
  const [passwordNueva, setPasswordNueva] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");
  const { resetPassword, error: storeError } = useStore();

  // Leer token de los parámetros de URL si está presente
  if (typeof window !== "undefined" && !token) {
    const params = new URLSearchParams(window.location.search);
    const urlToken = params.get("token");
    if (urlToken) setToken(urlToken);
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setExito("");

    if (passwordNueva !== passwordConfirm) {
      setError("Las contraseñas no coinciden");
      return;
    }

    setEnviando(true);
    try {
      const respuesta = await resetPassword(token, passwordNueva);
      setExito(respuesta.mensaje || "Contraseña restablecida correctamente");
      setToken("");
      setPasswordNueva("");
      setPasswordConfirm("");
    } catch (e) {
      setError(mensajeDeError(e) || storeError || "Error al restablecer la contraseña");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <main className="login">
      <section
        className="login-visual"
        style={{
          backgroundImage: `linear-gradient(165deg,rgba(15,55,28,.2),rgba(14,58,27,.9)),url(https://images.unsplash.com/photo-1632776350300-11016768b521?auto=format&fit=crop&w=1600&q=85)`,
        }}
      >
        <Logo light />
        <div>
          <span className="overline">CAMPOBODEGA</span>
          <h1>Restablecer contraseña</h1>
          <p>Ingresa tu nueva contraseña. Debe tener al menos 8 caracteres.</p>
        </div>
      </section>
      <section className="login-form">
        <form onSubmit={submit}>
          <div className="mobile-logo">
            <Logo />
          </div>
          <span className="eyebrow">NUEVA CONTRASEÑA</span>
          <h2>Restablecer acceso</h2>

          <Field label="Nueva contraseña">
            <input
              type="password"
              value={passwordNueva}
              onChange={(event) => setPasswordNueva(event.target.value)}
              placeholder="••••••••"
              required
              minLength={8}
            />
          </Field>

          <Field label="Confirmar nueva contraseña">
            <input
              type="password"
              value={passwordConfirm}
              onChange={(event) => setPasswordConfirm(event.target.value)}
              placeholder="••••••••"
              required
              minLength={8}
            />
          </Field>

          {(error || storeError) && (
            <small className="form-error" role="alert">
              {error || storeError}
            </small>
          )}

          {exito && (
            <small className="form-success" role="status">
              {exito}
            </small>
          )}

          <Button type="submit" full disabled={enviando || !token}>
            {enviando ? "Restableciendo..." : "Restablecer contraseña"}
          </Button>

          <p className="login-link">
            ¿Recuerdas tu contraseña?{" "}
            <button type="button" onClick={() => go("login")} className="link">
              Inicia sesión
            </button>
          </p>
          {!token && (
            <p className="login-link">
              ¿No recibiste el enlace?{" "}
              <button type="button" onClick={() => go("olvide-contrasena")} className="link">
                Solicitar nuevamente
              </button>
            </p>
          )}
        </form>
      </section>
    </main>
  );
}
