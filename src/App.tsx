import React, { Suspense, useEffect, useState } from "react";
import { Shell } from "./components/Shell";
import { Button } from "./components/Button";
import { Icon } from "./components/Icon";
import { Cargando } from "./components/States";
import { useStore } from "./store/StoreContext";
import type { Screen, UserRole } from "./types";
import { Login } from "./screens/Login";
import { Registro } from "./screens/Registro";
import { OlvideContraseña } from "./screens/OlvideContrasena";
import { ResetPassword } from "./screens/ResetPassword";
import { canAccess, homeForRole } from "./lib/permissions";

const Accounts = React.lazy(() =>
  import("./screens/Accounts").then((m) => ({ default: m.Accounts })),
);
const BodegaDashboard = React.lazy(() =>
  import("./screens/BodegaDashboard").then((m) => ({ default: m.BodegaDashboard })),
);
const BodegaOrders = React.lazy(() =>
  import("./screens/BodegaOrders").then((m) => ({ default: m.BodegaOrders })),
);
const Cart = React.lazy(() => import("./screens/Cart").then((m) => ({ default: m.Cart })));
const CashClose = React.lazy(() =>
  import("./screens/CashClose").then((m) => ({ default: m.CashClose })),
);
const Catalog = React.lazy(() => import("./screens/Catalog").then((m) => ({ default: m.Catalog })));
const ClientOrders = React.lazy(() =>
  import("./screens/ClientOrders").then((m) => ({ default: m.ClientOrders })),
);
const Clientes = React.lazy(() =>
  import("./screens/Clientes").then((m) => ({ default: m.Clientes })),
);
const Deliveries = React.lazy(() =>
  import("./screens/Deliveries").then((m) => ({ default: m.Deliveries })),
);
const FarmerDashboard = React.lazy(() =>
  import("./screens/FarmerDashboard").then((m) => ({ default: m.FarmerDashboard })),
);
const FarmerPayments = React.lazy(() =>
  import("./screens/FarmerPayments").then((m) => ({ default: m.FarmerPayments })),
);
const Inventory = React.lazy(() =>
  import("./screens/Inventory").then((m) => ({ default: m.Inventory })),
);
const LotLabel = React.lazy(() =>
  import("./screens/LotLabel").then((m) => ({ default: m.LotLabel })),
);
const MyAccount = React.lazy(() =>
  import("./screens/MyAccount").then((m) => ({ default: m.MyAccount })),
);
const PhysicalCount = React.lazy(() =>
  import("./screens/PhysicalCount").then((m) => ({ default: m.PhysicalCount })),
);
const Prices = React.lazy(() => import("./screens/Prices").then((m) => ({ default: m.Prices })));
const ProductDetail = React.lazy(() =>
  import("./screens/ProductDetail").then((m) => ({ default: m.ProductDetail })),
);
const Productos = React.lazy(() =>
  import("./screens/Productos").then((m) => ({ default: m.Productos })),
);
const Auditoria = React.lazy(() =>
  import("./screens/Auditoria").then((m) => ({ default: m.Auditoria })),
);
const Proveedores = React.lazy(() =>
  import("./screens/Proveedores").then((m) => ({ default: m.Proveedores })),
);
const Reception = React.lazy(() =>
  import("./screens/Reception").then((m) => ({ default: m.Reception })),
);
const Reports = React.lazy(() => import("./screens/Reports").then((m) => ({ default: m.Reports })));
const Sale = React.lazy(() => import("./screens/Sale").then((m) => ({ default: m.Sale })));
const Users = React.lazy(() => import("./screens/Users").then((m) => ({ default: m.Users })));

const CartWrapper: React.ComponentType<{ go: (s: Screen, id?: string) => void }> = ({ go }) => (
  <Cart go={go} />
);
const CatalogWrapper: React.ComponentType<{ go: (s: Screen, id?: string) => void }> = ({ go }) => (
  <Catalog open={() => {}} add={() => {}} />
);
const ProductDetailWrapper: React.ComponentType<{ go: (s: Screen, id?: string) => void }> = ({
  go,
}) => <ProductDetail go={go} add={() => {}} productId="" />;

const RegistroWrapper: React.ComponentType<{ go: (s: Screen, id?: string) => void }> = ({ go }) => (
  <Registro go={(screen) => go(screen as Screen)} />
);
const OlvideContrasenaWrapper: React.ComponentType<{
  go: (s: Screen, id?: string) => void;
}> = ({ go }) => <OlvideContraseña go={(screen) => go(screen as Screen)} />;
const ResetPasswordWrapper: React.ComponentType<{
  go: (s: Screen, id?: string) => void;
}> = ({ go }) => <ResetPassword go={(screen) => go(screen as Screen)} />;

function AccessDenied({ onReturn }: { onReturn: () => void }) {
  return (
    <section className="panel empty-state access-denied">
      <Icon name="alert" size={42} />
      <h1>Sin acceso</h1>
      <p>Tu rol no tiene permisos para consultar esta pantalla.</p>
      <Button onClick={onReturn}>Volver al inicio</Button>
    </section>
  );
}

function Splash() {
  return (
    <main className="login">
      <section className="login-form">
        <div className="panel empty-state loading-state">
          <Icon name="clock" size={42} />
          <h2>Cargando CampoBodega...</h2>
        </div>
      </section>
    </main>
  );
}

export function App() {
  const { currentUser, cargando, logout } = useStore();
  const [screen, setScreen] = useState<Screen | null>(null);

  const navigate = (screenName: string) => setScreen(screenName as Screen);

  useEffect(() => {
    if (currentUser) {
      navigate(homeForRole(currentUser.rol as UserRole));
    } else {
      navigate("login");
    }
  }, [currentUser, homeForRole]);

  if (cargando) {
    return <Splash />;
  }

  if (!currentUser) {
    return <Login go={navigate} />;
  }

  const currentScreen: Screen = screen ?? "login";

  if (!canAccess(currentUser.rol as UserRole, currentScreen)) {
    return <AccessDenied onReturn={() => navigate(homeForRole(currentUser.rol as UserRole))} />;
  }

  const screenMap: Partial<
    Record<Screen, React.ComponentType<{ go: (s: Screen, id?: string) => void }>>
  > = {
    "bodega-dashboard": BodegaDashboard,
    recepcion: Reception,
    inventario: Inventory,
    precios: Prices,
    venta: Sale,
    cuentas: Accounts,
    corte: CashClose,
    conteo: PhysicalCount,
    reportes: Reports,
    "pedidos-bodega": BodegaOrders,
    usuarios: Users,
    "mi-cuenta": MyAccount,
    etiqueta: LotLabel,
    "agricultor-dashboard": FarmerDashboard,
    entregas: Deliveries,
    pagos: FarmerPayments,
    catalogo: CatalogWrapper,
    detalle: ProductDetailWrapper,
    carrito: CartWrapper,
    pedidos: ClientOrders,
    proveedores: Proveedores,
    clientes: Clientes,
    productos: Productos,
    auditoria: Auditoria,
    registro: RegistroWrapper,
    "olvide-contrasena": OlvideContrasenaWrapper,
    "reset-password": ResetPasswordWrapper,
  };

  const LazyScreen = screenMap[currentScreen];

  const roleMap: Record<UserRole, import("./types").Role> = {
    admin: "bodega",
    almacenista: "bodega",
    cajero: "bodega",
    vendedor: "bodega",
    agricultor: "agricultor",
    cliente: "cliente",
  };

  const shellRole = roleMap[currentUser.rol];

  return (
    <Shell role={shellRole} screen={currentScreen} go={navigate} logout={logout} cartCount={0}>
      <Suspense fallback={<Cargando />}>
        {LazyScreen ? <LazyScreen go={navigate} /> : <AccessDenied onReturn={() => {}} />}
      </Suspense>
    </Shell>
  );
}

export default App;
