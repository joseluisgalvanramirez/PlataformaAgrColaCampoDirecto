export type UserRole = "admin" | "almacenista" | "cajero" | "vendedor" | "agricultor" | "cliente";

export type MetodoPago = "efectivo" | "spei" | "tarjeta" | "oxxo" | "mercadopago";

export type CondicionVenta = "contado" | "credito";

export type EstadoVenta = "pendiente" | "parcial" | "pagado" | "cancelado" | "vencido";

export type EstadoPedido = "preparando" | "listo" | "entregado";

export type EstadoLote = "disponible" | "por_vencer" | "vencido" | "agotado";

export interface AuthUser {
  id: string;
  nombre: string;
  correo: string;
  rol: UserRole;
  proveedorId: string | null;
  clienteId: string | null;
}

export interface JwtPayload {
  sub: string;
  rol: UserRole;
  iat?: number;
  exp?: number;
}

export interface Row {
  [key: string]: unknown;
}
