import { useEffect, useState } from "react";
import type { IconName, Screen } from "../types";
import { Badge } from "../components/Badge";
import { Bars } from "../components/Bars";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { Stat } from "../components/Stat";
import { ErrorPanel, Vacio } from "../components/States";
import { api, type DashboardDto } from "../api/campobodega";
import { formatDate, formatMoney, formatNumber } from "../lib/domain";
import { canAccess } from "../lib/permissions";
import { useStore } from "../store/StoreContext";

type AlertItem = {
  icon: IconName;
  title: string;
  detail: string;
  tone: "red" | "orange";
  screen: Screen;
};

export function BodegaDashboard({ go }: { go: (screen: Screen, lotId?: string) => void }) {
  const { state, currentUser } = useStore();
  const [dashboard, setDashboard] = useState<DashboardDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchDashboard = async () => {
    setLoading(true);
    setError("");
    try {
      setDashboard(await api.dashboard());
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar el dashboard.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const operationalDate = state.fechaOperativa ?? dashboard?.fechaOperativa;
  const role = currentUser?.rol ?? "admin";

  if (!dashboard) {
    return (
      <>
        <PageTitle
          eyebrow={formatDate(operationalDate, {
            weekday: "long",
            day: "numeric",
            month: "long",
          }).toUpperCase()}
          title={`Buenos días, ${currentUser?.nombre.split(" ")[0] ?? "equipo"}`}
          subtitle="Cargando datos del dashboard…"
          actions={
            canAccess(role, "recepcion") ? (
              <Button icon="plus" onClick={() => go("recepcion")}>
                Nueva entrada
              </Button>
            ) : undefined
          }
        />
        {error ? (
          <ErrorPanel mensaje={error} onReintentar={fetchDashboard} />
        ) : (
          <Vacio
            icono="inbox"
            titulo={loading ? "Cargando datos del dashboard" : "Sin datos del dashboard"}
            texto="Obteniendo la información más reciente del servidor."
          />
        )}
      </>
    );
  }

  const {
    totalVentasHoy,
    ventasHoyCount,
    inventarioTotal,
    lotesActivos,
    lotesPorVencer,
    porCobrar,
    porCobrarCount,
    porPagar,
    proveedoresPendientes,
    bajaStock,
    vencidos,
    ventasSemanales,
  } = dashboard;

  const ventasSemanalesSeries: [string, number][] = ventasSemanales.map(({ fecha, total }) => [
    new Intl.DateTimeFormat("es-MX", { weekday: "short" }).format(new Date(`${fecha}T12:00:00`)),
    total,
  ]);
  const weeklyTotal = ventasSemanales.reduce((sum, venta) => sum + venta.total, 0);

  const alerts: AlertItem[] = [
    ...(bajaStock > 0
      ? [
          {
            icon: "box" as const,
            title: "Stock bajo",
            detail: `${bajaStock} productos por debajo del mínimo`,
            tone: "orange" as const,
            screen: "inventario" as const,
          },
        ]
      : []),
    ...(lotesPorVencer > 0
      ? [
          {
            icon: "clock" as const,
            title: "Lotes por vencer",
            detail: `${lotesPorVencer} lotes vencen en los próximos 7 días`,
            tone: "orange" as const,
            screen: "inventario" as const,
          },
        ]
      : []),
    ...(vencidos > 0
      ? [
          {
            icon: "alert" as const,
            title: "Lotes vencidos",
            detail: `${vencidos} lotes vencidos con existencias`,
            tone: "red" as const,
            screen: "inventario" as const,
          },
        ]
      : []),
  ].filter((alert) => canAccess(role, alert.screen));

  return (
    <>
      <PageTitle
        eyebrow={formatDate(operationalDate, {
          weekday: "long",
          day: "numeric",
          month: "long",
        }).toUpperCase()}
        title={`Buenos días, ${currentUser?.nombre.split(" ")[0] ?? "equipo"}`}
        subtitle="Aquí tienes el pulso de tu operación para hoy."
        actions={
          canAccess(role, "recepcion") ? (
            <Button icon="plus" onClick={() => go("recepcion")}>
              Nueva entrada
            </Button>
          ) : undefined
        }
      />
      <div className="stats five">
        <Stat
          icon="trend"
          label="Ventas del día"
          value={formatMoney(totalVentasHoy)}
          note={`${ventasHoyCount} ventas registradas`}
        />
        <Stat
          icon="box"
          label="Inventario total"
          value={`${formatNumber(inventarioTotal)} kg`}
          note={`${lotesActivos} lotes activos`}
        />
        <Stat
          icon="clock"
          label="Lotes por vencer"
          value={String(lotesPorVencer)}
          note="Próximos 7 días"
          tone="orange"
        />
        <Stat
          icon="wallet"
          label="Por cobrar"
          value={formatMoney(porCobrar)}
          note={`${porCobrarCount} cuentas`}
          tone="blue"
        />
        <Stat
          icon="leaf"
          label="Por pagar"
          value={formatMoney(porPagar)}
          note={`${proveedoresPendientes} proveedores`}
          tone="purple"
        />
      </div>
      <div className="dashboard-split">
        <section className="panel chart-panel">
          <div className="panel-head">
            <div>
              <h2>Ventas semanales</h2>
              <p>Ingresos de los últimos 7 días</p>
            </div>
            <select aria-label="Periodo de ventas">
              <option>Últimos 7 días</option>
            </select>
          </div>
          <div className="chart-total">
            <b>{formatMoney(weeklyTotal)}</b>
            <Badge>{ventasHoyCount} hoy</Badge>
          </div>
          <Bars
            values={ventasSemanalesSeries}
            scaleToMax
            formatValue={(value) => formatMoney(value, 0)}
          />
        </section>
        <section className="panel alerts">
          <div className="panel-head">
            <div>
              <h2>Alertas de operación</h2>
              <p>{alerts.length} asuntos requieren atención</p>
            </div>
            {canAccess(role, "inventario") && (
              <button onClick={() => go("inventario")}>Ver todas</button>
            )}
          </div>
          {alerts.length === 0 ? (
            <div className="alert-row">
              <i className="green">
                <Icon name="check" size={18} />
              </i>
              <div>
                <b>Sin alertas</b>
                <span>La operación está al día.</span>
              </div>
            </div>
          ) : (
            alerts.map((alert, index) => (
              <button
                className="alert-row"
                key={`${alert.title}-${index}`}
                onClick={() => go(alert.screen)}
              >
                <i className={alert.tone}>
                  <Icon name={alert.icon} size={18} />
                </i>
                <div>
                  <b>{alert.title}</b>
                  <span>{alert.detail}</span>
                </div>
                <Icon name="chevron" size={16} />
              </button>
            ))
          )}
        </section>
      </div>
      <section className="panel quick">
        <div className="panel-head">
          <div>
            <h2>Acciones rápidas</h2>
            <p>Continúa con la operación del día</p>
          </div>
        </div>
        <div className="quick-grid">
          {[
            {
              icon: "inbox" as IconName,
              label: "Recepción",
              detail: "Registra una nueva entrada",
              screen: "recepcion" as Screen,
            },
            {
              icon: "scan" as IconName,
              label: "Escanear lote",
              detail: "Consulta con código QR",
              screen: "inventario" as Screen,
            },
            {
              icon: "cart" as IconName,
              label: "Venta / salida",
              detail: "Registra una salida",
              screen: "venta" as Screen,
            },
            {
              icon: "cash" as IconName,
              label: "Corte de caja",
              detail: "Revisa movimientos",
              screen: "corte" as Screen,
            },
          ]
            .filter((action) => canAccess(role, action.screen))
            .map((item) => (
              <button key={item.label} onClick={() => go(item.screen)}>
                <span>
                  <Icon name={item.icon} />
                </span>
                <div>
                  <b>{item.label}</b>
                  <small>{item.detail}</small>
                </div>
                <Icon name="chevron" size={16} />
              </button>
            ))}
        </div>
      </section>

      {role === "admin" && (
        <section className="panel primeros-pasos">
          <div className="panel-head">
            <div>
              <h2>Primeros pasos</h2>
              <p>Configura tu operación para comenzar</p>
            </div>
          </div>
          <div className="pasos-grid">
            {[
              {
                id: "crear-proveedor",
                label: "Crear proveedor",
                detail: "Registra tu primer proveedor de productos",
                screen: "proveedores" as Screen,
                completo: state.suppliers.length > 0,
              },
              {
                id: "crear-producto",
                label: "Crear producto con precios",
                detail: "Da de alta un producto y sus precios por calidad",
                screen: "productos" as Screen,
                completo: state.products.length > 0,
              },
              {
                id: "crear-cliente",
                label: "Crear cliente",
                detail: "Registra tu primer cliente",
                screen: "clientes" as Screen,
                completo: state.clients.length > 0,
              },
              {
                id: "primera-recepcion",
                label: "Registrar primera recepción",
                detail: "Ingresa el primer lote de producto a bodega",
                screen: "recepcion" as Screen,
                completo: state.lots.length > 0,
              },
              {
                id: "crear-usuarios",
                label: "Crear usuarios",
                detail: "Agrega más usuarios al sistema además del administrador",
                screen: "usuarios" as Screen,
                completo: state.users.length > 1,
              },
            ]
              .filter((paso) => canAccess(role, paso.screen) || paso.screen === "usuarios")
              .filter((paso) => !paso.completo)
              .map((paso) => (
                <div key={paso.id} className="paso-row">
                  <input type="checkbox" id={paso.id} disabled defaultChecked={paso.completo} />
                  <label htmlFor={paso.id}>
                    <b>{paso.label}</b>
                    <span>{paso.detail}</span>
                  </label>
                </div>
              ))}
          </div>
        </section>
      )}
    </>
  );
}
