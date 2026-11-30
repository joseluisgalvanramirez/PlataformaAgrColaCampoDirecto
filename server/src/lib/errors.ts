export class HttpError extends Error {
  readonly status: number;
  readonly codigo: string;
  readonly detalles?: unknown;

  constructor(status: number, codigo: string, mensaje: string, detalles?: unknown) {
    super(mensaje);
    this.name = "HttpError";
    this.status = status;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

export const badRequest = (mensaje: string, detalles?: unknown) =>
  new HttpError(400, "BAD_REQUEST", mensaje, detalles);

export const unauthorized = (mensaje = "Credenciales o token inválidos") =>
  new HttpError(401, "UNAUTHORIZED", mensaje);

export const forbidden = (mensaje = "Tu rol no tiene permisos para esta operación") =>
  new HttpError(403, "FORBIDDEN", mensaje);

export const notFound = (mensaje = "Recurso no encontrado") =>
  new HttpError(404, "NOT_FOUND", mensaje);

export const conflict = (mensaje: string, detalles?: unknown) =>
  new HttpError(409, "CONFLICT", mensaje, detalles);

export const unprocessable = (mensaje: string, detalles?: unknown) =>
  new HttpError(422, "UNPROCESSABLE_ENTITY", mensaje, detalles);
