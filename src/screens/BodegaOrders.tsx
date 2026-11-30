import { useMemo, useState } from "react";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { DataTable } from "../components/DataTable";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { Vacio } from "../components/States";
import { formatDate, formatMoney } from "../lib/domain";
import { mensajeDeError, useStore } from "../store/StoreContext";
import type { Order } from "../types";

const nextStatus: Record<Order["estadoPedido"], Order["estadoPedido"] | null> = {
  preparando: "listo",
  listo: "entregado",
  entregado: null,
};

const statusLabel: Record<Order["estadoPedido"], string> = {
  preparando: "Preparando",
  listo: "Listo",
  entregado: "Entregado",
};

export function BodegaOrders() {
  const { state, acciones, guardando } = useStore();
  const [filter, setFilter] = useState<"todos" | Order["estadoPedido"]>("todos");
  const [query, setQuery] = useState("");
  const [clientFilter, setClientFilter] = useState("todos");
  const [error, setError] = useState("");
  const orders = useMemo(() => {
    const term = query.trim().toLowerCase();
    return state.orders.filter((order) => {
      const client = state.clients.find((item) => item.id === order.clienteId)?.nombre ?? "";
      const matchesStatus = filter === "todos" || order.estadoPedido === filter;
      const matchesClient = clientFilter === "todos" || order.clienteId === clientFilter;
      const matchesQuery = !term || `${order.codigo} ${client}`.toLowerCase().includes(term);
      return matchesStatus && matchesClient && matchesQuery;
    });
  }, [clientFilter, filter, query, state.clients, state.orders]);

  const advance = async (order: Order) => {
    const status = nextStatus[order.estadoPedido];
    if (!status) return;
    setError("");
    try {
      await acciones.cambiarEstadoPedido(order.id, status);
    } catch (error_) {
      setError(mensajeDeError(error_));
    }
  };

  return (
    <>
      <PageTitle
        eyebrow="OPERACIÓN / PEDIDOS"
        title="Pedidos"
        subtitle="Actualiza el avance de cada pedido hasta su entrega."
      />
      <div className="filters-bar panel">
        <div className="search-input">
          <Icon name="search" size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar pedido o cliente..."
          />
        </div>
        <select value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}>
          <option value="todos">Todos los estados</option>
          <option value="preparando">Preparando</option>
          <option value="listo">Listo</option>
          <option value="entregado">Entregado</option>
        </select>
        <select
          value={clientFilter}
          onChange={(event) => setClientFilter(event.target.value)}
          aria-label="Filtrar por cliente"
        >
          <option value="todos">Todos los clientes</option>
          {state.clients.map((client) => (
            <option value={client.id} key={client.id}>
              {client.nombre}
            </option>
          ))}
        </select>
      </div>
      {orders.length === 0 ? (
        <Vacio
          icono="inbox"
          titulo="Sin pedidos"
          texto="No hay pedidos que coincidan con los filtros seleccionados."
        />
      ) : (
        <section className="panel">
          <DataTable
            heads={["Código", "Cliente", "Estado", "Total", "Acciones"]}
            rows={orders.map((order) => {
              const client = state.clients.find((item) => item.id === order.clienteId);
              return [
                order.codigo,
                client?.nombre ?? "Sin cliente",
                statusLabel[order.estadoPedido] ?? order.estadoPedido,
                formatMoney(order.total),
                <div key="acciones" className="table-actions">
                  <Button
                    variant="primary"
                    onClick={() => advance(order)}
                    disabled={order.estadoPedido === "entregado" || guardando}
                  >
                    {order.estadoPedido === "entregado" ? "Entregado" : "Avanzar"}
                  </Button>
                </div>,
              ];
            })}
          />
        </section>
      )}
    </>
  );
}
