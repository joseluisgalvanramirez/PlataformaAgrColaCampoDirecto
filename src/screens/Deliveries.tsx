import { useMemo, useState } from "react";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { DataTable } from "../components/DataTable";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { downloadCsv, formatNumber } from "../lib/domain";
import { useStore } from "../store/StoreContext";

export function Deliveries() {
  const { state, currentUser } = useStore();
  const [query, setQuery] = useState("");
  const proveedorId = currentUser?.proveedorId;
  const lots = useMemo(() => {
    if (!proveedorId) return [];
    const term = query.trim().toLowerCase();
    return state.lots
      .filter((lot) => lot.proveedorId === proveedorId)
      .filter((lot) => {
        if (!term) return true;
        const product = state.products.find((item) => item.id === lot.productoId)?.nombre ?? "";
        return `${lot.codigo} ${product}`.toLowerCase().includes(term);
      })
      .sort((a, b) => b.fechaRecepcion.localeCompare(a.fechaRecepcion));
  }, [proveedorId, query, state.lots, state.products]);

  const exportDeliveries = () => {
    downloadCsv("mis-entregas.csv", [
      ["CampoBodega", "Mis entregas"],
      ["Proveedor", proveedorId ?? "Sin proveedor"],
      [],
      ["Lote", "Producto", "Recibido (kg)", "Vendido (kg)", "Disponible (kg)", "Merma (kg)"],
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
        eyebrow="TRAZABILIDAD"
        title="Mis entregas y lotes"
        subtitle="Sigue cada kilo desde la recepción hasta la venta."
        actions={
          <Button
            variant="outline"
            icon="download"
            onClick={exportDeliveries}
            disabled={!lots.length}
          >
            Exportar
          </Button>
        }
      />
      {!proveedorId ? (
        <section className="panel empty-state">
          <Icon name="alert" size={42} />
          <h2>Sin proveedor vinculado</h2>
          <p>
            Tu usuario no tiene un proveedor asignado, por lo que no hay entregas que mostrar.
            Solicita al administrador que associate tu cuenta.
          </p>
        </section>
      ) : (
        <>
          <div className="filters-bar panel">
            <div className="search-input">
              <Icon name="search" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar entrega o lote..."
              />
            </div>
            <select aria-label="Periodo">
              <option>Todos los periodos</option>
            </select>
            <select aria-label="Estado">
              <option>Todos los estados</option>
            </select>
          </div>
          <section className="panel">
            {lots.length === 0 ? (
              <div className="empty-state compact">
                <Icon name="truck" size={32} />
                <p>No hay entregas que coincidan con el filtro.</p>
              </div>
            ) : (
              <DataTable
                heads={[
                  "Fecha",
                  "Producto",
                  "Lote",
                  "Entregado",
                  "Vendido",
                  "Disponible",
                  "Avance",
                  "Estado",
                ]}
                rows={lots.map((lot) => {
                  const sold = lot.cantidadRecibida - lot.cantidadDisponible - lot.merma;
                  const progress = `${Math.round((sold / lot.cantidadRecibida) * 100)}%`;
                  const row = [
                    new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "short" }).format(
                      new Date(`${lot.fechaRecepcion}T12:00:00`),
                    ),
                    state.products.find((product) => product.id === lot.productoId)?.nombre ??
                      lot.productoId,
                    lot.codigo,
                    `${formatNumber(lot.cantidadRecibida)} kg`,
                    `${formatNumber(sold)} kg`,
                    `${formatNumber(lot.cantidadDisponible)} kg`,
                    progress,
                    lot.cantidadDisponible === 0
                      ? "Vendido"
                      : lot.cantidadDisponible < lot.cantidadRecibida * 0.15
                        ? "Por finalizar"
                        : "En venta",
                  ];
                  return row.map((x, i) =>
                    i === 7 ? (
                      <Badge tone={x === "Vendido" ? "green" : "blue"}>{x}</Badge>
                    ) : i === 1 ? (
                      <b>{x}</b>
                    ) : i === 6 ? (
                      <div className="mini-progress">
                        <i style={{ width: x }} />
                        <span>{x}</span>
                      </div>
                    ) : (
                      x
                    ),
                  );
                })}
              />
            )}
          </section>
        </>
      )}
    </>
  );
}
