import { type ReactNode, useState } from "react";
import type { IconName, Role, Screen, UserRole } from "../types";
import { useStore } from "../store/StoreContext";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { SessionExpiry } from "./SessionExpiry";
import { ToastContainer } from "./Toast";
import { roleLabels } from "../lib/permissions";

const titles: Partial<Record<Screen, string>> = {
  "bodega-dashboard": "Dashboard",
  recepcion: "Recepción de producto",
  inventario: "Inventario por lote",
  precios: "Precios y márgenes",
  venta: "Venta / salida",
  cuentas: "Cuentas",
  corte: "Corte de caja",
  conteo: "Conteo físico",
  reportes: "Reportes",
  "pedidos-bodega": "Pedidos",
  usuarios: "Usuarios y permisos",
  "mi-cuenta": "Mi cuenta",
  etiqueta: "Etiqueta de lote",
  "agricultor-dashboard": "Mi panel",
  entregas: "Mis entregas y lotes",
  pagos: "Mi cuenta y pagos",
  catalogo: "Catálogo",
  detalle: "Detalle del producto",
  carrito: "Carrito y pago",
  pedidos: "Mis pedidos",
  proveedores: "Proveedores",
  clientes: "Clientes",
  productos: "Productos",
};

type MenuItem = { screen: Screen; label: string; icon: IconName };
const menus: Record<UserRole, MenuItem[]> = {
  admin: [
    { screen: "bodega-dashboard", label: "Dashboard", icon: "home" },
    { screen: "recepcion", label: "Recepción", icon: "inbox" },
    { screen: "inventario", label: "Inventario por lote", icon: "box" },
    { screen: "precios", label: "Precios y márgenes", icon: "tag" },
    { screen: "venta", label: "Venta / salida", icon: "cart" },
    { screen: "pedidos-bodega", label: "Pedidos", icon: "receipt" },
    { screen: "cuentas", label: "Cuentas", icon: "wallet" },
    { screen: "corte", label: "Corte de caja", icon: "cash" },
    { screen: "conteo", label: "Conteo físico", icon: "scan" },
    { screen: "reportes", label: "Reportes", icon: "chart" },
    { screen: "usuarios", label: "Usuarios y permisos", icon: "user" },
    { screen: "proveedores", label: "Proveedores", icon: "truck" },
    { screen: "clientes", label: "Clientes", icon: "user" },
    { screen: "productos", label: "Productos", icon: "box" },
    { screen: "auditoria", label: "Auditoría", icon: "alert" },
    { screen: "mi-cuenta", label: "Mi cuenta", icon: "user" },
  ],
  almacenista: [
    { screen: "bodega-dashboard", label: "Dashboard", icon: "home" },
    { screen: "recepcion", label: "Recepción", icon: "inbox" },
    { screen: "inventario", label: "Inventario por lote", icon: "box" },
    { screen: "precios", label: "Precios y márgenes", icon: "tag" },
    { screen: "conteo", label: "Conteo físico", icon: "scan" },
    { screen: "reportes", label: "Reportes", icon: "chart" },
    { screen: "proveedores", label: "Proveedores", icon: "truck" },
    { screen: "clientes", label: "Clientes", icon: "user" },
    { screen: "productos", label: "Productos", icon: "box" },
    { screen: "mi-cuenta", label: "Mi cuenta", icon: "user" },
  ],
  cajero: [
    { screen: "bodega-dashboard", label: "Dashboard", icon: "home" },
    { screen: "venta", label: "Venta / salida", icon: "cart" },
    { screen: "pedidos-bodega", label: "Pedidos", icon: "receipt" },
    { screen: "cuentas", label: "Cuentas", icon: "wallet" },
    { screen: "corte", label: "Corte de caja", icon: "cash" },
    { screen: "mi-cuenta", label: "Mi cuenta", icon: "user" },
  ],
  vendedor: [
    { screen: "bodega-dashboard", label: "Dashboard", icon: "home" },
    { screen: "venta", label: "Venta / salida", icon: "cart" },
    { screen: "pedidos-bodega", label: "Pedidos", icon: "receipt" },
    { screen: "cuentas", label: "Cuentas", icon: "wallet" },
    { screen: "reportes", label: "Reportes", icon: "chart" },
    { screen: "mi-cuenta", label: "Mi cuenta", icon: "user" },
  ],
  agricultor: [
    { screen: "agricultor-dashboard", label: "Mi panel", icon: "home" },
    { screen: "entregas", label: "Mis entregas", icon: "truck" },
    { screen: "pagos", label: "Mi cuenta y pagos", icon: "wallet" },
    { screen: "mi-cuenta", label: "Mi cuenta", icon: "user" },
  ],
  cliente: [],
};

export function Shell({
  role,
  screen,
  go,
  logout,
  children,
  cartCount,
}: {
  readonly role: Role;
  readonly screen: Screen;
  readonly go: (screen: Screen, lotId?: string) => void;
  readonly logout: () => void;
  readonly children: ReactNode;
  readonly cartCount: number;
}) {
  const [open, setOpen] = useState(false);
  const { state, currentUser, guardando } = useStore();
  const userRole: UserRole = currentUser?.rol ?? (role === "cliente" ? "cliente" : "admin");
  const initials =
    currentUser?.nombre
      .split(" ")
      .map((part) => part[0])
      .slice(0, 2)
      .join("") ?? "CB";
  const supplier = state.suppliers.find((item) => item.id === currentUser?.proveedorId);

  if (role === "cliente")
    return (
      <div className="client-shell">
        <header className="client-header">
          <Logo />
          <nav>
            {[
              { s: "catalogo", l: "Catálogo" },
              { s: "pedidos", l: "Mis pedidos" },
              { s: "mi-cuenta", l: "Mi cuenta" },
            ].map((item) => (
              <button
                className={screen === item.s ? "active" : ""}
                onClick={() => go(item.s as Screen)}
                key={item.s}
              >
                {item.l}
              </button>
            ))}
          </nav>
          <div className="header-tools">
            <button className="icon-btn" onClick={() => go("carrito")}>
              <Icon name="cart" />
              {cartCount > 0 && <i>{cartCount}</i>}
            </button>
            <button className="user-chip" onClick={logout}>
              <span>{initials}</span>
              <b>{currentUser?.nombre ?? "Cliente"}</b>
            </button>
            <button className="icon-btn mobile-only" onClick={() => setOpen(!open)}>
              <Icon name={open ? "x" : "menu"} />
            </button>
          </div>
          {open && (
            <div className="mobile-client-nav">
              <button
                onClick={() => {
                  go("catalogo");
                  setOpen(false);
                }}
              >
                Catálogo
              </button>
              <button
                onClick={() => {
                  go("pedidos");
                  setOpen(false);
                }}
              >
                Mis pedidos
              </button>
              <button
                onClick={() => {
                  go("mi-cuenta");
                  setOpen(false);
                }}
              >
                Mi cuenta
              </button>
              <button onClick={logout}>Cerrar sesión</button>
            </div>
          )}
        </header>
        {children}
      </div>
    );

  return (
    <div className="workspace">
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="side-logo">
          <Logo light />
          <button onClick={() => setOpen(false)}>
            <Icon name="x" />
          </button>
        </div>
        <div className="workspace-label">
          <span>{role === "bodega" ? "OPERACIÓN" : "PORTAL"}</span>
          <b>{role === "bodega" ? "Bodega Central" : (supplier?.nombre ?? "Mi proveedor")}</b>
        </div>
        <nav>
          {menus[userRole].map((item) => (
            <button
              key={item.screen}
              className={screen === item.screen ? "active" : ""}
              onClick={() => {
                go(item.screen);
                setOpen(false);
              }}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="side-user">
          <span>{initials}</span>
          <div>
            <b>{currentUser?.nombre ?? "Usuario"}</b>
            <small>{roleLabels[userRole]}</small>
          </div>
          <button onClick={logout}>
            <Icon name="logout" size={18} />
          </button>
        </div>
      </aside>
      <section className="work-area">
        <header className="topbar">
          <button className="hamburger" onClick={() => setOpen(true)}>
            <Icon name="menu" />
          </button>
          <div>
            <span>CampoBodega</span>
            <b>{titles[screen]}</b>
          </div>
          <div className="top-actions">
            <button className="icon-btn">
              <Icon name="search" />
            </button>
            <div className="top-profile">
              <span>{initials}</span>
              <div>
                <b>{currentUser?.nombre ?? "Usuario"}</b>
                <small>{roleLabels[userRole]}</small>
              </div>
            </div>
          </div>
        </header>
        <main className="page">{children}</main>
      </section>
      {open && <button className="scrim" onClick={() => setOpen(false)} aria-label="Cerrar menú" />}
      <SessionExpiry />
      <ToastContainer />
    </div>
  );
}
