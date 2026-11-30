import { useMemo, useState } from "react";
import type { Screen } from "../types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { DataTable } from "../components/DataTable";
import { Field } from "../components/Field";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { Vacio } from "../components/States";
import { daysBetween, formatDate, formatNumber } from "../lib/domain";
import { mensajeDeError, useStore } from "../store/StoreContext";

type InventoryStatus = "Disponible" | "Por vencer" | "Vencido" | "Agotado";

export function Inventory({ go }: { go: (screen: Screen, lotId?: string) => void }) {
  const { state, acciones, guardando } = useStore();
  const [query, setQuery] = useState("");
  const [productId, setProductId] = useState("todos");
  const [statusFilter, setStatusFilter] = useState<"todos" | InventoryStatus>("todos");
  const [showWaste, setShowWaste] = useState(false);
  const [wasteLotId, setWasteLotId] = useState(
    state.lots.find((lot) => lot.cantidadDisponible > 0)?.id ?? "",
  );
  const [wasteKg, setWasteKg] = useState(1);
  const [error, setError] = useState("");
  const [showScan, setShowScan] = useState(false);
  const [scanCode, setScanCode] = useState("");
  const [scanError, setScanError] = useState("");
  const operationalDate = state.fechaOperativa ?? new Date().toISOString().slice(0, 10);

  const rows = useMemo(() => {
    return state.lots
      .map((lot) => {
        const product = state.products.find((item) => item.id === lot.productoId);
        const supplier = state.suppliers.find((item) => item.id === lot.proveedorId);
        const daysToExpiry = daysBetween(operationalDate, lot.fechaCaducidad);
        const status: InventoryStatus =
          lot.cantidadDisponible === 0
            ? "Agotado"
            : daysToExpiry < 0
              ? "Vencido"
              : daysToExpiry <= 7
                ? "Por vencer"
                : "Disponible";
        return { lot, product, supplier, status, daysToExpiry };
      })
      .filter((row) => {
        const matchesQuery =
          `${row.lot.codigo} ${row.product?.nombre ?? ""} ${row.supplier?.nombre ?? ""}`
            .toLowerCase()
            .includes(query.toLowerCase());
        const matchesProduct = productId === "todos" || row.lot.productoId === productId;
        const matchesStatus = statusFilter === "todos" || row.status === statusFilter;
        return matchesQuery && matchesProduct && matchesStatus;
      });
  }, [
    operationalDate,
    productId,
    query,
    state.lots,
    state.products,
    state.suppliers,
    statusFilter,
  ]);

  // PEPS: primero el lote que expira antes (igual que el servidor).
  const sellFirstId = [...state.lots]
    .filter((lot) => lot.cantidadDisponible > 0)
    .sort(
      (a, b) =>
        a.fechaCaducidad.localeCompare(b.fechaCaducidad) ||
        a.fechaRecepcion.localeCompare(b.fechaRecepcion),
    )[0]?.id;
  const activeLots = state.lots.filter((lot) => lot.cantidadDisponible > 0).length;
  const availableQuantity = state.lots.reduce((sum, lot) => sum + lot.cantidadDisponible, 0);
  const expiringLots = state.lots.filter((lot) => {
    const days = daysBetween(operationalDate, lot.fechaCaducidad);
    return lot.cantidadDisponible > 0 && days >= 0 && days <= 7;
  }).length;

  const registerWaste = async () => {
    const lot = state.lots.find((item) => item.id === wasteLotId);
    if (!lot || wasteKg <= 0 || wasteKg > lot.cantidadDisponible) return;
    setError("");
    try {
      await acciones.registrarMerma(lot.id, wasteKg, "Merma registrada desde inventario");
      setShowWaste(false);
      setWasteKg(1);
    } catch (e) {
      setError(mensajeDeError(e));
    }
  };

  const openScan = () => {
    setScanCode("");
    setScanError("");
    setShowScan(true);
  };

  const submitScan = () => {
    const code = scanCode.trim().toUpperCase();
    const lot = state.lots.find((item) => item.codigo.toUpperCase() === code);
    if (!lot) {
      setScanError("No encontramos un lote con ese código.");
      return;
    }
    setShowScan(false);
    go("etiqueta", lot.id);
  };

  return (
    <>
      <PageTitle
        eyebrow="INVENTARIO / LOTES"
        title="Inventario por lote"
        subtitle="Control PEPS, ubicación y disponibilidad en tiempo real."
        actions={
          <>
            <Button
              variant="outline"
              icon="alert"
              onClick={() => setShowWaste((current) => !current)}
            >
              Registrar merma
            </Button>
            <Button icon="scan" onClick={openScan}>
              Escanear QR
            </Button>
          </>
        }
      />
      {showWaste && (
        <section className="panel form-panel user-form">
          <div className="panel-head">
            <div>
              <h2>Registrar merma</h2>
              <p>La merma descuenta existencias y queda registrada en la trazabilidad del lote.</p>
            </div>
            <button onClick={() => setShowWaste(false)}>Cerrar</button>
          </div>
          <div className="fields">
            <Field label="Lote">
              <select value={wasteLotId} onChange={(event) => setWasteLotId(event.target.value)}>
                {state.lots
                  .filter((lot) => lot.cantidadDisponible > 0)
                  .map((lot) => (
                    <option value={lot.id} key={lot.id}>
                      {lot.codigo} ·{" "}
                      {state.products.find((product) => product.id === lot.productoId)?.nombre} ·{" "}
                      {formatNumber(lot.cantidadDisponible)} kg
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Merma (kg)">
              <div className="input-unit">
                <input
                  type="number"
                  min={1}
                  value={wasteKg}
                  onChange={(event) => setWasteKg(Number(event.target.value))}
                />
                <span>kg</span>
              </div>
            </Field>
          </div>
          {error && <p className="form-error">{error}</p>}
          <div className="user-form-actions">
            <Button variant="outline" onClick={() => setShowWaste(false)}>
              Cancelar
            </Button>
            <Button icon="check" onClick={registerWaste} disabled={guardando}>
              Registrar merma
            </Button>
          </div>
        </section>
      )}
      {showScan && (
        <section className="panel form-panel user-form">
          <div className="panel-head">
            <div>
              <h2>Escanear código QR</h2>
              <p>Captura el código del lote para abrir su etiqueta de trazabilidad.</p>
            </div>
            <button onClick={() => setShowScan(false)}>Cerrar</button>
          </div>
          <div className="fields">
            <Field label="Código del lote">
              <input
                value={scanCode}
                onChange={(event) => setScanCode(event.target.value)}
                placeholder="LT-030326-AGU"
              />
            </Field>
          </div>
          {scanError && <p className="form-error">{scanError}</p>}
          <div className="user-form-actions">
            <Button variant="outline" onClick={() => setShowScan(false)}>
              Cancelar
            </Button>
            <Button icon="qr" onClick={submitScan}>
              Abrir etiqueta
            </Button>
          </div>
        </section>
      )}
      <div className="filters-bar panel">
        <div className="search-input">
          <Icon name="search" size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar producto, ID o lote..."
          />
        </div>
        <select value={productId} onChange={(event) => setProductId(event.target.value)}>
          <option value="todos">Todos los productos</option>
          {state.products.map((product) => (
            <option value={product.id} key={product.id}>
              {product.nombre}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
        >
          <option value="todos">Todos los estados</option>
          <option value="Disponible">Disponible</option>
          <option value="Por vencer">Por vencer</option>
          <option value="Vencido">Vencido</option>
          <option value="Agotado">Agotado</option>
        </select>
      </div>
      <section className="panel inventory-panel">
        <div className="table-summary">
          <span>
            <b>{activeLots}</b> lotes activos
          </span>
          <span>
            <i className="dot green" /> {formatNumber(availableQuantity)} kg disponibles
          </span>
          <span>
            <i className="dot orange" /> {expiringLots} por vencer
          </span>
        </div>
        {rows.length === 0 ? (
          <Vacio
            icono="box"
            titulo="Sin lotes para mostrar"
            texto="No hay lotes que coincidan con los filtros seleccionados."
          />
        ) : (
          <DataTable
            heads={[
              "Producto",
              "ID",
              "Lote",
              "Proveedor",
              "Calidad",
              "Ubicación",
              "Recibido",
              "Disponible",
              "Merma",
              "Caducidad",
              "Estado",
              "Etiqueta",
            ]}
            rows={rows.map(({ lot, product, supplier, status }) => [
              product?.nombre ?? lot.productoId,
              product?.codigo ?? "—",
              <div className="lot-cell">
                <b>{lot.codigo}</b>
                {lot.id === sellFirstId && <Badge tone="orange">Vender primero</Badge>}
              </div>,
              supplier?.nombre ?? lot.proveedorId,
              lot.calidad,
              lot.ubicacion || "—",
              `${formatNumber(lot.cantidadRecibida)} kg`,
              `${formatNumber(lot.cantidadDisponible)} kg`,
              `${formatNumber(lot.merma)} kg`,
              formatDate(lot.fechaCaducidad),
              <Badge
                tone={
                  status === "Disponible"
                    ? "green"
                    : status === "Por vencer"
                      ? "orange"
                      : status === "Vencido"
                        ? "red"
                        : "gray"
                }
              >
                {status}
              </Badge>,
              <button className="download-link" onClick={() => go("etiqueta", lot.id)}>
                <Icon name="qr" size={16} /> Ver QR
              </button>,
            ])}
          />
        )}
      </section>
    </>
  );
}
