import { useMemo } from "react";
import type { Screen } from "../types";
import { Badge } from "../components/Badge";
import { Bars } from "../components/Bars";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { Stat } from "../components/Stat";
import { downloadCsv, formatDate, formatMoney, formatNumber } from "../lib/domain";
import { useStore } from "../store/StoreContext";

export function FarmerDashboard({ go }: { go: (screen: Screen, lotId?: string) => void }) {
  const { state, currentUser } = useStore();
  const supplier = state.suppliers.find((item) => item.id === currentUser?.proveedorId);
  const lots = useMemo(
    () =>
      state.lots
        .filter((lot) => lot.proveedorId === currentUser?.proveedorId)
        .sort((a, b) => b.fechaRecepcion.localeCompare(a.fechaRecepcion)),
    [currentUser?.proveedorId, state.lots],
  );
  const delivered = lots.reduce((sum, lot) => sum + lot.cantidadRecibida, 0);
  const sold = lots.reduce(
    (sum, lot) => sum + lot.cantidadRecibida - lot.cantidadDisponible - lot.merma,
    0,
  );
  const payments = state.supplierPayments.filter(
    (payment) => payment.proveedorId === currentUser?.proveedorId,
  );
  const pendingPayments = payments.filter((payment) => payment.estado !== "pagado");
  const balance = pendingPayments.reduce((sum, payment) => sum + payment.monto - payment.pagado, 0);
  const nextPayment = [...pendingPayments].sort((a, b) =>
    a.fechaPago.localeCompare(b.fechaPago),
  )[0];
  const monthlyDeliveries = useMemo(() => {
    const grouped = new Map<string, number>();
    lots.forEach((lot) => {
      const key = lot.fechaRecepcion.slice(0, 7);
      grouped.set(key, (grouped.get(key) ?? 0) + lot.cantidadRecibida);
    });
    return [...grouped.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, quantity]) => [
        new Intl.DateTimeFormat("es-MX", { month: "short" }).format(
          new Date(`${month}-02T12:00:00`),
        ),
        quantity,
      ]) as [string, number][];
  }, [lots]);

  const exportStatus = () => {
    downloadCsv("estado-mi-cuenta.csv", [
      ["CampoBodega", "Estado de proveedor"],
      ["Proveedor", supplier?.nombre ?? "Sin proveedor"],
      ["Entregado (kg)", delivered],
      ["Vendido (kg)", sold],
      ["Saldo por pagar", balance],
      ["Próximo pago", nextPayment?.fechaPago ?? ""],
      [],
      ["Lote", "Producto", "Recibido", "Vendido", "Disponible", "Merma"],
      ...lots.map((lot) => [
        lot.codigo,
        state.products.find((product) => product.id === lot.productoId)?.nombre ?? lot.productoId,
        lot.cantidadRecibida,
        lot.cantidadRecibida - lot.cantidadDisponible - lot.merma,
        lot.cantidadDisponible,
        lot.merma,
      ]),
    ]);
  };

  return (
    <>
      <PageTitle
        eyebrow={(supplier?.nombre ?? "MI PROVEEDOR").toUpperCase()}
        title={`Buenos días, ${currentUser?.nombre.split(" ")[0] ?? "agricultor"}`}
        subtitle="Consulta cómo avanzan tus entregas y pagos."
        actions={
          <Button variant="outline" icon="download" onClick={exportStatus}>
            Descargar estado
          </Button>
        }
      />
      <div className="stats four">
        <Stat
          icon="truck"
          label="Total entregado"
          value={`${formatNumber(delivered)} kg`}
          note={`${lots.length} entregas registradas`}
        />
        <Stat
          icon="trend"
          label="Total vendido"
          value={`${formatNumber(sold)} kg`}
          note={`${delivered > 0 ? Math.round((sold / delivered) * 100) : 0}% de lo entregado`}
        />
        <Stat
          icon="wallet"
          label="Saldo por recibir"
          value={formatMoney(balance)}
          note={`${pendingPayments.length} pagos pendientes`}
          tone="orange"
        />
        <Stat
          icon="calendar"
          label="Próximo pago"
          value={
            nextPayment
              ? formatDate(nextPayment.fechaPago, { day: "numeric", month: "short" })
              : "Sin fecha"
          }
          note={
            nextPayment
              ? `${formatMoney(nextPayment.monto - nextPayment.pagado)} estimado`
              : "Sin pagos pendientes"
          }
          tone="blue"
        />
      </div>
      <div className="dashboard-split">
        <section className="panel chart-panel">
          <div className="panel-head">
            <div>
              <h2>Entregas por mes</h2>
              <p>Kilogramos recibidos por la bodega</p>
            </div>
          </div>
          {monthlyDeliveries.length > 0 ? (
            <Bars
              values={monthlyDeliveries}
              scaleToMax
              formatValue={(value) => `${formatNumber(value)} kg`}
            />
          ) : (
            <div className="empty-chart">Aún no hay entregas registradas.</div>
          )}
        </section>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Últimas entregas</h2>
              <p>Movimientos recientes</p>
            </div>
            <button onClick={() => go("entregas")}>Ver todas</button>
          </div>
          {lots.length === 0 ? (
            <div className="empty-state compact">
              <Icon name="truck" size={32} />
              <p>No hay entregas vinculadas a tu proveedor.</p>
            </div>
          ) : (
            lots.slice(0, 5).map((lot) => {
              const soldQuantity = lot.cantidadRecibida - lot.cantidadDisponible - lot.merma;
              const status =
                lot.cantidadDisponible === 0
                  ? "Vendido"
                  : soldQuantity > 0
                    ? "En venta"
                    : "Recibido";
              return (
                <div className="delivery-row" key={lot.id}>
                  <i>
                    <Icon name="box" />
                  </i>
                  <div>
                    <b>
                      {state.products.find((product) => product.id === lot.productoId)?.nombre ??
                        lot.productoId}
                    </b>
                    <span>
                      {lot.codigo} · {formatNumber(lot.cantidadRecibida)} kg
                    </span>
                  </div>
                  <Badge
                    tone={
                      status === "Vendido" ? "green" : status === "En venta" ? "blue" : "orange"
                    }
                  >
                    {status}
                  </Badge>
                </div>
              );
            })
          )}
        </section>
      </div>
    </>
  );
}
