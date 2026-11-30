import { useEffect, useState } from "react";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { DataTable } from "../components/DataTable";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { Vacio } from "../components/States";
import { formatMoney } from "../lib/domain";
import { mensajeDeError, useStore } from "../store/StoreContext";
import type { Price } from "../types";

export function Prices() {
  const { state, acciones, guardando } = useStore();
  const [items, setItems] = useState<Price[]>(state.prices);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setItems(state.prices);
  }, [state.prices]);

  const update = (index: number, field: keyof Price, value: string) => {
    const numeric = Number(value.replace(/[^0-9.]/g, "").replace(/,/g, ""));
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index && Number.isFinite(numeric) ? { ...item, [field]: numeric } : item,
      ),
    );
    setSaved(false);
  };

  const save = async () => {
    setError("");
    setSaved(false);
    try {
      for (const price of items) await acciones.guardarPrecio(price);
      setSaved(true);
    } catch (error_) {
      setError(mensajeDeError(error_));
    }
  };

  return (
    <>
      <PageTitle
        eyebrow="COMERCIAL / PRECIOS"
        title="Precios y márgenes"
        subtitle="Configura precios por producto y tipo de cliente."
        actions={
          <Button icon="check" onClick={save} disabled={guardando || items.length === 0}>
            {guardando ? "Guardando..." : "Guardar cambios"}
          </Button>
        }
      />
      {saved && (
        <div className="success-toast">
          <Icon name="check" /> Precios actualizados para el catálogo y las ventas.
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {items.length === 0 ? (
        <Vacio
          icono="tag"
          titulo="Sin precios configurados"
          texto="Cuando la bodega tenga productos con precios podrás editarlos aquí."
        />
      ) : (
        <>
          <section className="panel">
            <DataTable
              heads={["Producto", "Calidad", "Compra / kg", "Público", "Restaurante", "Mayoreo"]}
              rows={items.map((price, index) => {
                const product = state.products.find((item) => item.id === price.productoId);
                return [
                  <span key="producto">{product?.nombre}</span>,
                  <span key="calidad">{price.calidad}</span>,
                  <span key="compra">{formatMoney(price.precioCompra)}</span>,
                  <span key="publico">{formatMoney(price.precioVenta)}</span>,
                  <span key="restaurante">{formatMoney(price.precioRestaurante)}</span>,
                  <span key="mayoreo">{formatMoney(price.precioMayoreo)}</span>,
                ];
              })}
            />
          </section>
        </>
      )}
    </>
  );
}
