import { type FormEvent, useState } from "react";
import { Button, Field, Icon, Logo } from "../components";
import { useStore } from "../store/StoreContext";
import { mensajeDeError } from "../store/StoreContext";

export function OlvideContraseña({ go }: { go: (screen: string) => void }) {
  const [correo, setCorreo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState("");
  const { forgotPassword, error: storeError } = useStore();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setEnviando(true);
    try {
      const respuesta = await forgotPassword(correo.trim().toLowerCase());
      setEnviado(true);
      setCorreo("");
    } catch (e) {
      setError(mensajeDeError(e) || storeError || "Error al solicitar el restablecimiento");
    } finally {
      setEnviando(false);
    }
  };

  if (enviado) {
    return (
      <main className="login">
        <section className="login-visual">
          <Logo light />
          <div>
            <span className="overline">CAMPOBODEGA</span>
            <h1>Revisa tu correo</h1>
            <p>
              Te hemos enviado un enlace para restablecer tu contraseña. Si no lo ves, revisa tu
              carpeta de spam.
            </p>
          </div>
        </section>
        <section className="login-form">
          <div className="mobile-logo">
            <Logo />
          </div>
          <span className="eyebrow">RECUPERACIÓN DE CUENTA</span>
          <h2>Correo enviado</h2>
          <Button type="button" full onClick={() => go("login")}>
            Volver a iniciar sesión
          </Button>
        </section>
      </main>
    );
  }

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
          <h1>¿Olvidaste tu contraseña?</h1>
          <p>
            Ingresa tu correo electrónico y te enviaremos instrucciones para restablecer tu
            contraseña.
          </p>
        </div>
      </section>
      <section className="login-form">
        <form onSubmit={submit}>
          <div className="mobile-logo">
            <Logo />
          </div>
          <span className="eyebrow">RECUPERAR CONTRASEÑA</span>
          <h2>Restablecer contraseña</h2>

          <Field label="Correo electrónico">
            <input
              type="email"
              value={correo}
              onChange={(event) => setCorreo(event.target.value)}
              placeholder="juan@empresa.com"
              required
            />
          </Field>

          {(error || storeError) && (
            <small className="form-error" role="alert">
              {error || storeError}
            </small>
          )}

          <Button type="submit" full disabled={enviando}>
            {enviando ? "Enviando..." : "Enviar instrucciones"}
          </Button>

          <p className="login-link">
            ¿Recuerdas tu contraseña?{" "}
            <button type="button" onClick={() => go("login")} className="link">
              Inicia sesión
            </button>
          </p>
          <p className="login-link">
            ¿No tienes cuenta?{" "}
            <button type="button" onClick={() => go("registro")} className="link">
              Regístrate
            </button>
          </p>
        </form>
      </section>
    </main>
  );
}
