import { useState } from "react";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { DataTable } from "../components/DataTable";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { Vacio } from "../components/States";
import { formatNumber } from "../lib/domain";
import { mensajeDeError, useStore } from "../store/StoreContext";

export function PhysicalCount() {
  const { state, acciones, guardando } = useStore();
  const operationalDate = state.fechaOperativa ?? new Date().toISOString().slice(0, 10);
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(state.lots.map((lot) => [lot.id, lot.cantidadDisponible])),
  );
  const [counted, setCounted] = useState<Record<string, boolean>>({});
  const [applied, setApplied] = useState(false);
  const [error, setError] = useState("");

  const countedLots = state.lots.filter((lot) => counted[lot.id]).length;
  const progress = state.lots.length > 0 ? Math.round((countedLots / state.lots.length) * 100) : 0;
  const differences = state.lots.filter(
    (lot) => (counts[lot.id] ?? lot.cantidadDisponible) !== lot.cantidadDisponible,
  );

  const adjust = async () => {
    setError("");
    try {
      for (const lot of differences) {
        const quantity = Math.max(0, counts[lot.id] ?? lot.cantidadDisponible);
        await acciones.registrarConteo(lot.id, quantity, "Ajuste por conteo físico");
      }
      setApplied(true);
    } catch (e) {
      setError(mensajeDeError(e));
    }
  };

  return (
    <>
      <PageTitle
        eyebrow="INVENTARIO / AUDITORÍA"
        title="Conteo físico"
        subtitle="Compara las existencias reales contra el sistema."
        actions={
          <Button icon="check" onClick={adjust} disabled={differences.length === 0 || guardando}>
            {guardando ? "Aplicando..." : "Ajustar inventario"}
          </Button>
        }
      />
      {applied && (
        <div className="success-toast">
          <Icon name="check" /> Conteo aplicado. Las diferencias se registraron como merma o ajuste.
        </div>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {state.lots.length === 0 ? (
        <Vacio
          icono="scan"
          titulo="Sin lotes para contar"
          texto="Recibe producto en la bodega para iniciar un conteo físico."
        />
      ) : (
        <section className="panel">
          <div className="count-progress">
            <div>
              <span>Avance del conteo</span>
              <b>
                {countedLots} de {state.lots.length} lotes
              </b>
            </div>
            <i>
              <span style={{ width: `${progress}%` }} />
            </i>
            <b>{progress}%</b>
          </div>
          <DataTable
            heads={[
              "Producto",
              "Lote",
              "Ubicación",
              "Sistema",
              "Cantidad contada",
              "Diferencia",
              "Resultado",
            ]}
            rows={state.lots.map((lot) => {
              const product = state.products.find((product) => product.id === lot.productoId);
              const difference =
                (counts[lot.id] ?? lot.cantidadDisponible) - lot.cantidadDisponible;
              return [
                <b key="producto">{product?.nombre}</b>,
                <span key="lote">{lot.codigo}</span>,
                <span key="ubicacion">{lot.ubicacion}</span>,
                <span key="sistema">{formatNumber(lot.cantidadDisponible)} kg</span>,
                <input
                  key="input"
                  className="count-input"
                  type="number"
                  min={0}
                  max={lot.cantidadRecibida}
                  value={counts[lot.id] ?? lot.cantidadDisponible}
                  onChange={(event) => {
                    const value = Math.max(0, Number(event.target.value));
                    setCounts((current) => ({ ...current, [lot.id]: value }));
                    setCounted((current) => ({ ...current, [lot.id]: true }));
                  }}
                />,
                <strong key="diferencia" className={difference < 0 ? "red-text" : "green-text"}>
                  {difference > 0 ? "+" : ""}
                  {formatNumber(difference)} kg
                </strong>,
                <Badge
                  key="badge"
                  tone={difference === 0 ? "green" : difference > 0 ? "orange" : "red"}
                >
                  {difference === 0 ? "Correcto" : difference > 0 ? "Ajuste" : "Merma"}
                </Badge>,
              ];
            })}
          />
        </section>
      )}
    </>
  );
}
