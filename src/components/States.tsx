import type { ReactNode } from "react";
import { Button } from "./Button";
import { Icon } from "./Icon";
import type { IconName } from "../types";

/** Estado de carga estándar (se usa mientras la API responde). */
export function Cargando({ texto = "Cargando..." }: { readonly texto?: string }) {
  return (
    <section className="panel empty-state loading-state" role="output" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <h2>{texto}</h2>
      <p>Estamos obteniendo la información más reciente del servidor.</p>
    </section>
  );
}

/** Estado de error con opción de reintento. */
export function ErrorPanel({
  mensaje,
  onReintentar,
}: {
  readonly mensaje: string;
  readonly onReintentar?: () => void;
}) {
  return (
    <section className="panel empty-state" role="alert">
      <Icon name="alert" size={42} />
      <h2>No pudimos cargar la información</h2>
      <p>{mensaje}</p>
      {onReintentar && (
        <Button icon="arrow" onClick={onReintentar}>
          Reintentar
        </Button>
      )}
    </section>
  );
}

/** Estado vacío con mensaje y acción opcional. */
export function Vacio({
  icono = "box",
  titulo,
  texto,
  children,
}: {
  readonly icono?: IconName;
  readonly titulo: string;
  readonly texto?: string;
  readonly children?: ReactNode;
}) {
  return (
    <section className="panel empty-state">
      <Icon name={icono} size={42} />
      <h2>{titulo}</h2>
      {texto && <p>{texto}</p>}
      {children}
    </section>
  );
}
