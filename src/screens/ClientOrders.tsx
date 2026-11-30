import { Badge } from "../components/Badge";
import { DataTable } from "../components/DataTable";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { formatMoney } from "../lib/domain";
import { useStore } from "../store/StoreContext";

export function ClientOrders() {
  const { state, currentUser } = useStore();
  const clienteId = currentUser?.clienteId;
  const orders = clienteId ? state.orders.filter((order) => order.clienteId === clienteId) : [];
  return (
    <main className="client-page">
      <PageTitle
        eyebrow="MI CUENTA"
        title="Mis pedidos"
        subtitle="Sigue el avance de tus compras y descarga facturas."
      />
      {!clienteId ? (
        <section className="panel empty-state">
          <Icon name="alert" size={42} />
          <h2>Sin cliente vinculado</h2>
          <p>
            Tu usuario no tiene una cuenta de cliente asociada, por lo que no hay pedidos que
            mostrar.
          </p>
        </section>
      ) : (
        <section className="panel">
          {orders.length === 0 ? (
            <div className="empty-state compact">
              <Icon name="receipt" size={32} />
              <p>Aún no tienes pedidos registrados.</p>
            </div>
          ) : (
            <DataTable
              heads={[
                "Pedido",
                "Fecha",
                "Productos",
                "Total",
                "Estado del pedido",
                "Pago",
                "Factura",
              ]}
              rows={orders.map((order) => {
                const sale = state.sales.find((item) => item.id === order.ventaId);
                const products = order.items
                  .map(
                    (item) =>
                      state.products.find((product) => product.id === item.productoId)?.nombre ??
                      item.productoId,
                  )
                  .join(", ");
                const orderDate = order.fecha ?? sale?.fecha;
                const date = orderDate
                  ? new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" }).format(
                      new Date(`${orderDate}T12:00:00`),
                    )
                  : "Sin fecha";
                const row = [
                  order.codigo,
                  date,
                  products,
                  formatMoney(order.total),
                  order.estadoPedido[0].toUpperCase() + order.estadoPedido.slice(1),
                  sale?.estado === "pagado" ? "Pagado" : "Pendiente",
                ];
                return [
                  ...row.map((x, i) =>
                    i === 4 ? (
                      <Badge
                        tone={x === "Preparando" ? "orange" : x === "Listo" ? "blue" : "green"}
                      >
                        {x}
                      </Badge>
                    ) : i === 5 ? (
                      <Badge tone={x === "Pagado" ? "green" : "red"}>{x}</Badge>
                    ) : i === 0 ? (
                      <b>{x}</b>
                    ) : (
                      x
                    ),
                  ),
                  <button className="download-link">
                    <Icon name="download" size={16} /> Factura
                  </button>,
                ];
              })}
            />
          )}
        </section>
      )}
    </main>
  );
}
