import { type FormEvent, useState } from "react";
import { Button, Field, Icon, Logo } from "../components";
import { useStore } from "../store/StoreContext";
import { mensajeDeError } from "../store/StoreContext";

export function Registro({ go }: { go: (screen: string) => void }) {
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [rol, setRol] = useState<"vendedor" | "cajero" | "cliente">("cliente");
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");
  const [enviando, setEnviando] = useState(false);
  const { register, error: storeError } = useStore();

  const roles: { value: "vendedor" | "cajero" | "cliente"; label: string }[] = [
    { value: "vendedor", label: "Vendedor" },
    { value: "cajero", label: "Cajero" },
    { value: "cliente", label: "Cliente" },
  ];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setExito("");

    if (password !== passwordConfirm) {
      setError("Las contraseñas no coinciden");
      return;
    }

    setEnviando(true);
    try {
      const respuesta = await register({
        nombre: nombre.trim(),
        correo: correo.trim().toLowerCase(),
        password,
        rol,
      });
      setExito(respuesta.mensaje || "Usuario creado correctamente");
      // Limpiar formulario tras éxito
      setNombre("");
      setCorreo("");
      setPassword("");
      setPasswordConfirm("");
    } catch (e) {
      setError(mensajeDeError(e) || storeError || "Error al crear el usuario");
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
          <h1>Crear tu cuenta</h1>
          <p>
            Regístrate para empezar a gestionar tu bodega, inventario y ventas en un solo lugar.
          </p>
        </div>
      </section>
      <section className="login-form">
        <form onSubmit={submit}>
          <div className="mobile-logo">
            <Logo />
          </div>
          <span className="eyebrow">CREAR CUENTA</span>
          <h2>Registro de usuario</h2>
          <p>Completa tus datos para crear una nueva cuenta.</p>

          <Field label="Nombre completo">
            <input
              type="text"
              value={nombre}
              onChange={(event) => setNombre(event.target.value)}
              placeholder="Juan Pérez"
              required
            />
          </Field>

          <Field label="Correo electrónico">
            <input
              type="email"
              value={correo}
              onChange={(event) => setCorreo(event.target.value)}
              placeholder="juan@empresa.com"
              required
            />
          </Field>

          <Field label="Contraseña">
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
              required
              minLength={8}
            />
          </Field>

          <Field label="Confirmar contraseña">
            <input
              type="password"
              value={passwordConfirm}
              onChange={(event) => setPasswordConfirm(event.target.value)}
              placeholder="••••••••"
              required
              minLength={8}
            />
          </Field>

          <Field label="Rol">
            <select
              value={rol}
              onChange={(event) => setRol(event.target.value as "vendedor" | "cajero" | "cliente")}
              required
            >
              {roles.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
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

          <Button type="submit" full disabled={enviando}>
            {enviando ? "Creando cuenta..." : "Crear cuenta"}
          </Button>

          <p className="login-link">
            ¿Ya tienes una cuenta?{" "}
            <button type="button" onClick={() => go("login")} className="link">
              Inicia sesión
            </button>
          </p>
        </form>
      </section>
    </main>
  );
}
