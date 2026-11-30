import type { UserRole } from "../types";

/**
 * Matriz de permisos del 2.º avance.
 *
 * Cada recurso declara los roles autorizados. Cuando un recurso tiene versión
 * de lectura y de escritura, la escritura es un subconjunto de la lectura
 * (un almacenista puede consultar las ventas, pero no registrarlas).
 */
export const PERMISOS = {
  productosLectura: ["admin", "almacenista", "cajero", "vendedor", "agricultor", "cliente"],
  productosEscritura: ["admin", "almacenista"],
  recepcion: ["admin", "almacenista"],
  inventario: ["admin", "almacenista", "cajero", "vendedor"],
  // Sugerencia PEPS: la necesitan bodega (ventas) y el cliente (carrito).
  sugerenciaLote: ["admin", "almacenista", "cajero", "vendedor", "cliente"],
  catalogo: ["admin", "almacenista", "cajero", "vendedor", "agricultor", "cliente"],
  ventasLectura: ["admin", "almacenista", "cajero", "vendedor"],
  ventasEscritura: ["admin", "cajero", "vendedor"],
  pagosClientesLectura: ["admin", "almacenista", "cajero", "vendedor"],
  pagosClientesEscritura: ["admin", "cajero", "vendedor"],
  clientesLectura: ["admin", "almacenista", "cajero", "vendedor"],
  clientesEscritura: ["admin", "almacenista"],
  proveedoresLista: ["admin", "almacenista", "cajero", "vendedor"],
  proveedoresEscritura: ["admin", "almacenista"],
  proveedoresCuenta: ["admin", "almacenista", "agricultor"],
  pagosProveedores: ["admin", "almacenista", "cajero", "vendedor", "agricultor"],
  pagosProveedoresEscritura: ["admin", "cajero"],
  movimientos: ["admin", "almacenista", "vendedor"],
  conteoFisico: ["admin", "almacenista"],
  cortesCaja: ["admin", "cajero"],
  reportes: ["admin", "almacenista", "vendedor"],
  usuarios: ["admin"],
  auditoriaLectura: ["admin"],
  pedidosBodega: ["admin", "almacenista", "cajero", "vendedor"],
  pedidosCliente: ["admin", "cajero", "vendedor", "cliente"],
  checkoutCarrito: ["admin", "cajero", "vendedor", "cliente"],
  cuentaPropia: ["admin", "cajero", "vendedor", "cliente"],
  perfilPropio: ["admin", "almacenista", "cajero", "vendedor", "agricultor", "cliente"],
  productosDesactivar: ["admin", "almacenista"],
} as const satisfies Record<string, readonly UserRole[]>;

export type Recurso = keyof typeof PERMISOS;

export function rolesDe(recurso: Recurso): readonly UserRole[] {
  return PERMISOS[recurso];
}
