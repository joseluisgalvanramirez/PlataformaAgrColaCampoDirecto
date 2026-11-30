import { describe, expect, it } from "vitest";
import { allowedScreens } from "../../src/lib/permissions";
import type { Screen, UserRole } from "../../src/types";
import { PERMISOS, type Recurso } from "../src/lib/permissions";

const recursosPorPantalla: Record<Screen, Partial<Record<UserRole, readonly Recurso[]>>> = {
  login: {},
  "bodega-dashboard": {
    admin: ["inventario"],
    almacenista: ["inventario"],
    cajero: ["inventario"],
    vendedor: ["inventario"],
  },
  recepcion: { admin: ["recepcion"], almacenista: ["recepcion"] },
  inventario: {
    admin: ["inventario"],
    almacenista: ["inventario"],
    cajero: ["inventario"],
    vendedor: ["inventario"],
  },
  precios: { admin: ["productosEscritura"], almacenista: ["productosEscritura"] },
  venta: {
    admin: ["ventasEscritura", "inventario", "clientesLectura"],
    cajero: ["ventasEscritura", "inventario", "clientesLectura"],
    vendedor: ["ventasEscritura", "inventario", "clientesLectura"],
  },
  cuentas: {
    admin: [
      "pagosClientesLectura",
      "pagosClientesEscritura",
      "pagosProveedores",
      "clientesLectura",
      "proveedoresLista",
    ],
    cajero: [
      "pagosClientesLectura",
      "pagosClientesEscritura",
      "pagosProveedores",
      "clientesLectura",
      "proveedoresLista",
    ],
    vendedor: [
      "pagosClientesLectura",
      "pagosClientesEscritura",
      "pagosProveedores",
      "clientesLectura",
      "proveedoresLista",
    ],
  },
  corte: { admin: ["cortesCaja"], cajero: ["cortesCaja"] },
  conteo: { admin: ["conteoFisico"], almacenista: ["conteoFisico"] },
  reportes: {
    admin: ["reportes"],
    almacenista: ["reportes"],
    vendedor: ["reportes"],
  },
  "agricultor-dashboard": { agricultor: ["proveedoresCuenta", "pagosProveedores"] },
  entregas: { agricultor: ["proveedoresCuenta"] },
  pagos: { agricultor: ["proveedoresCuenta", "pagosProveedores"] },
  catalogo: { cliente: ["catalogo"] },
  detalle: { cliente: ["catalogo"] },
  carrito: { cliente: ["catalogo", "checkoutCarrito"] },
  pedidos: { cliente: ["pedidosCliente"] },
  "pedidos-bodega": {
    admin: ["pedidosBodega"],
    almacenista: ["pedidosBodega"],
    cajero: ["pedidosBodega"],
    vendedor: ["pedidosBodega"],
  },
  etiqueta: {
    admin: ["inventario"],
    almacenista: ["inventario"],
    cajero: ["inventario"],
    vendedor: ["inventario"],
    agricultor: ["proveedoresCuenta"],
    cliente: ["catalogo"],
  },
  usuarios: { admin: ["usuarios"] },
  auditoria: { admin: ["auditoriaLectura"] },
  proveedores: {
    admin: ["proveedoresLista", "proveedoresEscritura"],
    almacenista: ["proveedoresLista", "proveedoresEscritura"],
  },
  clientes: {
    admin: ["clientesLectura", "clientesEscritura"],
    almacenista: ["clientesLectura", "clientesEscritura"],
  },
  productos: {
    admin: ["productosLectura", "productosEscritura", "productosDesactivar"],
    almacenista: ["productosLectura", "productosEscritura", "productosDesactivar"],
  },
  "mi-cuenta": {
    admin: ["perfilPropio"],
    almacenista: ["perfilPropio"],
    cajero: ["perfilPropio"],
    vendedor: ["perfilPropio"],
    agricultor: ["perfilPropio"],
    cliente: ["perfilPropio"],
  },
  registro: {},
  "olvide-contrasena": {},
  "reset-password": {},
};

describe("Matriz de permisos de pantallas", () => {
  it("no permite pantallas sin autorización en la matriz backend", () => {
    for (const role of Object.keys(allowedScreens) as UserRole[]) {
      for (const screen of allowedScreens[role]) {
        const resources = recursosPorPantalla[screen][role];
        expect(resources, `Falta mapear ${screen} para ${role} a recursos backend`).toBeDefined();
        for (const resource of resources ?? []) {
          expect(PERMISOS[resource], `${role} puede ver ${screen}, pero no ${resource}`).toContain(
            role,
          );
        }
      }
    }
  });
});
