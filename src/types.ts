export type UserRole = "admin" | "almacenista" | "cajero" | "vendedor" | "agricultor" | "cliente";
export type Role = "bodega" | "agricultor" | "cliente";
export type Screen =
  | "login"
  | "registro"
  | "olvide-contrasena"
  | "reset-password"
  | "bodega-dashboard"
  | "recepcion"
  | "inventario"
  | "precios"
  | "venta"
  | "cuentas"
  | "corte"
  | "conteo"
  | "reportes"
  | "agricultor-dashboard"
  | "entregas"
  | "pagos"
  | "catalogo"
  | "detalle"
  | "carrito"
  | "pedidos"
  | "pedidos-bodega"
  | "etiqueta"
  | "mi-cuenta"
  | "usuarios"
  | "proveedores"
  | "clientes"
  | "productos"
  | "auditoria";
export type IconName =
  | "leaf"
  | "home"
  | "inbox"
  | "box"
  | "tag"
  | "cart"
  | "wallet"
  | "cash"
  | "scan"
  | "chart"
  | "truck"
  | "user"
  | "search"
  | "bell"
  | "menu"
  | "x"
  | "arrow"
  | "plus"
  | "download"
  | "alert"
  | "check"
  | "clock"
  | "calendar"
  | "location"
  | "qr"
  | "logout"
  | "receipt"
  | "filter"
  | "chevron"
  | "card"
  | "trend";

/**
 * Los identificadores (`id`) son los UUID que usa la API.
 * Los `codigo` son los identificadores visibles (AGU-0426, LT-030326-AGU, ...).
 */
export interface User {
  id: string;
  nombre: string;
  correo: string;
  rol: UserRole;
  activo: boolean;
  proveedorId?: string | null;
  clienteId?: string | null;
}
export interface Supplier {
  id: string;
  codigo: string;
  nombre: string;
  contacto: string;
  telefono: string;
  tipoPago: "al_recibir" | "consignacion" | "plazo";
  activo: boolean;
}
export interface Client {
  id: string;
  codigo: string;
  nombre: string;
  rfc: string;
  tipo: "mayorista" | "restaurante" | "publico";
  limiteCredito: number;
  diasCredito: number;
  creditoAutorizado: boolean;
  activo: boolean;
}
export interface Product {
  id: string;
  codigo: string;
  nombre: string;
  categoria: string;
  unidad: string;
  organico: boolean;
  stockMinimo: number;
  activo: boolean;
}
export interface Price {
  productoId: string;
  calidad: string;
  precioCompra: number;
  precioVenta: number;
  precioMayoreo: number;
  precioRestaurante: number;
}
export type EstadoLote = "disponible" | "por_vencer" | "vencido" | "agotado";
export interface Lot {
  id: string;
  codigo: string;
  productoId: string;
  proveedorId: string;
  calidad: string;
  ubicacion: string;
  fechaRecepcion: string;
  fechaCosecha: string;
  fechaCaducidad: string;
  cantidadRecibida: number;
  cantidadDisponible: number;
  merma: number;
  precioCompra: number;
  formaPagoProveedor: Supplier["tipoPago"];
  estado?: EstadoLote;
}
export interface SaleItem {
  loteId: string;
  productoId: string;
  cantidad: number;
  precioUnitario: number;
}
export interface Sale {
  id: string;
  codigo: string;
  clienteId: string;
  usuarioId?: string;
  fecha: string;
  items: SaleItem[];
  total: number;
  pagado?: number;
  saldo?: number;
  condicion: "contado" | "credito";
  fechaLimite?: string;
  estado: "pendiente" | "parcial" | "pagado" | "cancelado" | "vencido";
}
export interface Payment {
  id: string;
  codigo: string;
  ventaId: string;
  metodo: "efectivo" | "spei" | "tarjeta" | "oxxo" | "mercadopago";
  monto: number;
  fecha: string;
}
export interface SupplierPayment {
  id: string;
  codigo: string;
  proveedorId: string;
  loteId?: string | null;
  concepto: string;
  referencia: string | null;
  metodo: "efectivo" | "spei" | "tarjeta" | "oxxo" | "mercadopago";
  monto: number;
  pagado: number;
  fechaPago: string;
  estado: "pendiente" | "parcial" | "pagado";
}
export interface Movement {
  id: string;
  tipo: "entrada" | "salida" | "merma" | "ajuste";
  loteId: string;
  cantidad: number;
  fecha: string;
  nota: string;
}
export interface CashClose {
  id: string;
  fecha: string;
  totalesPorMetodo: Record<Payment["metodo"], number>;
  entradas: number;
  salidas: number;
  totalCaja: number;
  diferencia: number;
}
export interface Order {
  id: string;
  codigo: string;
  clienteId: string;
  fecha?: string;
  items: SaleItem[];
  total: number;
  estadoPedido: "preparando" | "listo" | "entregado";
  ventaId?: string | null;
}
export interface CartItem {
  productoId: string;
  cantidad: number;
  loteId?: string;
}
export interface StoreState {
  users: User[];
  suppliers: Supplier[];
  clients: Client[];
  products: Product[];
  prices: Price[];
  lots: Lot[];
  sales: Sale[];
  payments: Payment[];
  supplierPayments: SupplierPayment[];
  movements: Movement[];
  cashCloses: CashClose[];
  orders: Order[];
  cart: CartItem[];
  /** Fecha operativa que reporta el servidor (YYYY-MM-DD). */
  fechaOperativa?: string;
}
