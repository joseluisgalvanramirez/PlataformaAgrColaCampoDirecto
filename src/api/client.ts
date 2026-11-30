/**
 * Cliente HTTP de CampoBodega.
 *
 * - La URL base sale de `VITE_API_URL` (por defecto `/api`, que el proxy de
 *   Vite reenvía a `http://localhost:3001`). Una URL absoluta con sufijo `/api`
 *   se normaliza al origen porque Express expone las rutas desde la raíz.
 * - El JWT se manda en el encabezado `Authorization: Bearer <token>`.
 * - Los errores del servidor se traducen a `ApiError`:
 *     · 401 → se borra la sesión y se notifica a la aplicación.
 *     · 403 → "Sin acceso".
 *     · 409 / 422 → se muestra el mensaje que devuelve el servidor.
 */

const configuredApiBase = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/+$/, "");
export const API_BASE = import.meta.env.DEV
  ? "/api"
  : /^https?:\/\//i.test(configuredApiBase)
    ? configuredApiBase.replace(/\/api$/i, "")
    : configuredApiBase;

const TOKEN_KEY = "campobodega-token";
const REDIRECT_AFTER_LOGIN_KEY = "campobodega-redirect-after-login";

export class ApiError extends Error {
  readonly status: number;
  readonly codigo: string;
  readonly detalles?: unknown;

  constructor(status: number, codigo: string, mensaje: string, detalles?: unknown) {
    super(mensaje);
    this.name = "ApiError";
    this.status = status;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

export type ApiEvent = "desautorizado" | "sin-acceso";

type ApiEventListener = (evento: ApiEvent, error: ApiError) => void;

const listeners = new Set<ApiEventListener>();

/** Permite que el store reaccione a un 401 (cerrar sesión) o a un 403. */
export function onApiEvent(listener: ApiEventListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emitir(evento: ApiEvent, error: ApiError) {
  for (const listener of listeners) listener(evento, error);
}

/* ------------------------------------------------------------------ */
/* Token                                                               */
/* ------------------------------------------------------------------ */

export function leerToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

/** Guarda el token. Con `persistir` en localStorage (Recordarme), si no en la sesión. */
export function guardarToken(token: string, persistir: boolean) {
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    (persistir ? localStorage : sessionStorage).setItem(TOKEN_KEY, token);
  } catch {
    // Si el navegador bloquea el almacenamiento la sesión vive solo en memoria.
  }
}

export function borrarToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(REDIRECT_AFTER_LOGIN_KEY);
  } catch {
    // sin efecto
  }
}

/** Guarda la pantalla a la que regresar tras un login exitoso (usado tras 401). */
export function guardarDestinoLogin(destino: string) {
  try {
    sessionStorage.setItem(REDIRECT_AFTER_LOGIN_KEY, destino);
  } catch {
    // sin efecto
  }
}

/** Lee y borra la pantalla guardada para redirigir tras login. */
export function leerYBorrarDestinoLogin(): string | null {
  try {
    const destino = sessionStorage.getItem(REDIRECT_AFTER_LOGIN_KEY);
    sessionStorage.removeItem(REDIRECT_AFTER_LOGIN_KEY);
    return destino;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Peticiones                                                          */
/* ------------------------------------------------------------------ */

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
}

type ErrorPayload = {
  error?: { codigo?: string; mensaje?: string; detalles?: unknown };
};

const MENSAJES_GENERICOS: Record<number, string> = {
  400: "Los datos enviados no son válidos",
  401: "Tu sesión expiró. Inicia sesión nuevamente.",
  403: "Sin acceso",
  404: "No encontramos el recurso solicitado",
  409: "No se pudo completar la operación",
  422: "No se pudo completar la operación",
  500: "Ocurrió un error interno en el servidor",
};

function construirError(status: number, payload?: ErrorPayload, hadToken = false): ApiError {
  const codigo = payload?.error?.codigo ?? "ERROR";
  const delServidor = payload?.error?.mensaje;
  const detalles = payload?.error?.detalles;

  if (status === 401) {
    // Solo una petición autenticada con token expirado cierra la sesión.
    // Un login con credenciales incorrectas no debe disparar ese evento.
    if (!hadToken) {
      return new ApiError(401, codigo, delServidor ?? MENSAJES_GENERICOS[401], detalles);
    }
    const error = new ApiError(401, codigo, MENSAJES_GENERICOS[401], detalles);
    borrarToken();
    emitir("desautorizado", error);
    return error;
  }

  if (status === 403) {
    const error = new ApiError(403, codigo, MENSAJES_GENERICOS[403], {
      ...(typeof detalles === "object" && detalles ? detalles : {}),
      detalleServidor: delServidor,
    });
    emitir("sin-acceso", error);
    return error;
  }

  // 409 y 422 muestran tal cual el mensaje del servidor.
  const mensaje = delServidor ?? MENSAJES_GENERICOS[status] ?? "No se pudo completar la operación";
  return new ApiError(status, codigo, mensaje, detalles);
}

const parsear = (texto: string): unknown => {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
};

export async function apiRequest<T>(ruta: string, opciones: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, signal } = opciones;
  const token = leerToken();

  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let respuesta: Response;
  try {
    respuesta = await fetch(`${API_BASE}${ruta}`, {
      method,
      headers,
      signal,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw error;
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "No se pudo conectar con el servidor. Verifica que la API esté encendida.",
    );
  }

  const texto = await respuesta.text();
  const datos = texto ? parsear(texto) : null;

  if (!respuesta.ok) {
    throw construirError(
      respuesta.status,
      (datos as ErrorPayload | null) ?? undefined,
      Boolean(token),
    );
  }

  return datos as T;
}
