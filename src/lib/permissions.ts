import type { Role, Screen, UserRole } from "../types";

export const roleLabels: Record<UserRole, string> = {
  admin: "Administrador",
  almacenista: "Almacenista",
  cajero: "Cajero",
  vendedor: "Vendedor",
  agricultor: "Agricultor",
  cliente: "Cliente",
};

export const allowedScreens: Record<UserRole, readonly Screen[]> = {
  admin: [
    "bodega-dashboard",
    "recepcion",
    "inventario",
    "precios",
    "venta",
    "cuentas",
    "corte",
    "conteo",
    "reportes",
    "pedidos-bodega",
    "etiqueta",
    "mi-cuenta",
    "usuarios",
    "proveedores",
    "clientes",
    "productos",
    "auditoria",
  ],
  almacenista: [
    "bodega-dashboard",
    "recepcion",
    "inventario",
    "precios",
    "conteo",
    "reportes",
    "pedidos-bodega",
    "etiqueta",
    "mi-cuenta",
    "proveedores",
    "clientes",
    "productos",
  ],
  cajero: [
    "bodega-dashboard",
    "inventario",
    "venta",
    "pedidos-bodega",
    "cuentas",
    "corte",
    "etiqueta",
    "mi-cuenta",
  ],
  vendedor: [
    "bodega-dashboard",
    "inventario",
    "venta",
    "cuentas",
    "reportes",
    "pedidos-bodega",
    "etiqueta",
    "mi-cuenta",
  ],
  agricultor: ["agricultor-dashboard", "entregas", "pagos", "etiqueta", "mi-cuenta"],
  cliente: ["catalogo", "detalle", "carrito", "pedidos", "etiqueta", "mi-cuenta"],
};

export function canAccess(role: UserRole, screen: Screen): boolean {
  return allowedScreens[role].includes(screen);
}

export function roleForUser(role: UserRole): Role {
  if (role === "agricultor") return "agricultor";
  if (role === "cliente") return "cliente";
  return "bodega";
}

export function homeForRole(role: UserRole): Screen {
  if (role === "agricultor") return "agricultor-dashboard";
  if (role === "cliente") return "catalogo";
  return "bodega-dashboard";
}
