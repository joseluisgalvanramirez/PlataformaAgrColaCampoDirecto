import { useEffect, useState } from "react";
import { Button } from "./Button";
import { borrarToken, leerToken } from "../api/client";
import { useStore } from "../store/StoreContext";

/** Decodifica el payload de un JWT sin validar la firma. */
function decodeJwt(token: string): { exp?: number; iat?: number } | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = parts[1];
    const decoded = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(decoded) as { exp?: number; iat?: number };
  } catch {
    return null;
  }
}

/**
 * Indicador de sesión por expirar.
 * Muestra un aviso cuando faltan menos de 5 minutos para que el JWT expire,
 * con opción de renovar (recargar el token haciendo una petición segura) o
 * cerrar sesión.
 */
export function SessionExpiry() {
  const { logout } = useStore();
  const [warning, setWarning] = useState<{ expiresIn: number; expiresAt: number } | null>(null);
  const [dismissedExpiry, setDismissedExpiry] = useState<number | null>(null);

  const RENEW_WINDOW = 5 * 60 * 1000; // 5 minutos

  useEffect(() => {
    const interval = setInterval(() => {
      const token = leerToken();
      if (!token) {
        setWarning(null);
        setDismissedExpiry(null);
        return;
      }
      const payload = decodeJwt(token);
      if (!payload?.exp) {
        setWarning(null);
        return;
      }
      const expiresAt = payload.exp * 1000;
      const now = Date.now();
      const remaining = expiresAt - now;

      if (remaining <= 0) {
        setWarning(null);
        setDismissedExpiry(null);
        borrarToken();
        logout();
      } else {
        setWarning(
          remaining < RENEW_WINDOW && expiresAt !== dismissedExpiry
            ? { expiresIn: Math.ceil(remaining / 1000), expiresAt }
            : null,
        );
      }
    }, 10000);

    return () => clearInterval(interval);
  }, [dismissedExpiry, logout]);

  if (!warning) return null;

  const minutos = Math.floor(warning.expiresIn / 60);
  const segundos = warning.expiresIn % 60;

  return (
    <div
      className="fixed bottom-4 left-4 z-50 bg-amber-50 border border-amber-200 rounded-lg shadow-lg p-4 max-w-sm animate-in fade-in slide-in-from-bottom-2 duration-300"
      role="alert"
      aria-live="polite"
    >
      <div className="flex items-start gap-3">
        <span role="img" aria-label="Advertencia">
          ⚠️
        </span>
        <div>
          <h3 className="text-sm font-semibold text-amber-800">Sesión por expirar</h3>
          <p className="text-xs text-amber-700">
            Tu sesión expira en {minutos}m {segundos}s. No se renueva automáticamente; guarda tu
            trabajo antes de volver a iniciar sesión.
          </p>
        </div>
      </div>
      <div className="mt-4 flex justify-end gap-2">
        <Button
          variant="outline"
          onClick={() => {
            setDismissedExpiry(warning.expiresAt);
            setWarning(null);
          }}
        >
          Entendido
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            borrarToken();
            logout();
          }}
        >
          Cerrar sesión
        </Button>
      </div>
    </div>
  );
}
