import { type FormEvent, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import type { Screen } from "../types";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { addDays, formatMoney, formatNumber } from "../lib/domain";
import { mensajeDeError, useStore } from "../store/StoreContext";

export function Reception({ go }: { go: (screen: Screen, lotId?: string) => void }) {
  const { state, acciones, guardando } = useStore();
  const firstProduct = state.products[0];
  const firstPrice = state.prices.find((price) => price.productoId === firstProduct?.id);
  const operationalDate = state.fechaOperativa ?? new Date().toISOString().slice(0, 10);
  const [saved, setSaved] = useState(false);
  const [savedLotId, setSavedLotId] = useState<string>();
  const [error, setError] = useState("");
  const [showScan, setShowScan] = useState(false);
  const [scanCode, setScanCode] = useState("");
  const [scanError, setScanError] = useState("");
  const [supplierId, setSupplierId] = useState(state.suppliers[0]?.id ?? "");
  const [productId, setProductId] = useState(firstProduct?.id ?? "");
  const [quality, setQuality] = useState("primera");
  const [quantity, setQuantity] = useState(1);
  const [purchasePrice, setPurchasePrice] = useState(firstPrice?.precioCompra ?? 0);
  const [harvestDate, setHarvestDate] = useState(operationalDate);
  const [expiryDate, setExpiryDate] = useState(addDays(operationalDate, 14));
  const [aisle, setAisle] = useState("A");
  const [rack, setRack] = useState("04");
  const [camera, setCamera] = useState("CF2");
  const location = `${aisle}-${rack} · ${camera}`;
  const selectedProduct = state.products.find((product) => product.id === productId);
  const selectedSupplier = state.suppliers.find((supplier) => supplier.id === supplierId);
  const savedLot = state.lots.find((lot) => lot.id === savedLotId);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget as HTMLFormElement);
    setError("");
    try {
      const lote = await acciones.recibirLote({
        productoId: productId,
        proveedorId: supplierId,
        calidad: quality as "primera" | "segunda" | "tercera",
        ubicacion: location,
        fechaCosecha: harvestDate,
        fechaCaducidad: expiryDate,
        cantidad: quantity,
        precioCompra: purchasePrice,
        formaPagoProveedor: String(data.get("formaPago")) as
          | "al_recibir"
          | "consignacion"
          | "plazo",
      });
      setSavedLotId(lote.id);
      setSaved(true);
    } catch (e) {
      setError(mensajeDeError(e));
    }
  };

  const qrPayload = savedLot
    ? JSON.stringify({
        tipo: "lote",
        id: savedLot.codigo,
        producto: state.products.find((product) => product.id === savedLot.productoId)?.nombre,
        proveedor: state.suppliers.find((supplier) => supplier.id === savedLot.proveedorId)?.nombre,
        fechaCosecha: savedLot.fechaCosecha,
      })
    : "";

  const submitScan = () => {
    const code = scanCode.trim().toUpperCase();
    const lot = state.lots.find((item) => item.codigo.toUpperCase() === code);
    if (!lot) {
      setScanError("No encontramos un lote con ese código.");
      return;
    }
    setShowScan(false);
    setScanError("");
    go("etiqueta", lot.id);
  };

  return (
    <>
      <PageTitle
        eyebrow="ENTRADAS / NUEVA RECEPCIÓN"
        title="Recepción de producto"
        subtitle="Registra el ingreso y genera la trazabilidad del lote."
        actions={
          <Button
            variant="outline"
            icon="scan"
            onClick={() => {
              setShowScan((current) => !current);
              setScanError("");
            }}
          >
            Escanear QR
          </Button>
        }
      />
      {showScan && (
        <section className="panel form-panel user-form">
          <div className="panel-head">
            <div>
              <h2>Consultar lote por QR</h2>
              <p>Captura el código impreso en la etiqueta para abrir su trazabilidad.</p>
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
      {saved && (
        <div className="success-toast">
          <Icon name="check" /> Entrada {savedLot?.codigo ?? savedLotId} guardada correctamente.{" "}
          <button onClick={() => go("inventario")}>Ver en inventario</button>
        </div>
      )}
      {error && <p className="form-error">{error}</p>}
      <form className="form-layout" onSubmit={submit}>
        <div className="form-stack">
          <section className="panel form-panel">
            <div className="form-section-title">
              <span>01</span>
              <div>
                <h2>Proveedor y producto</h2>
                <p>Identifica el origen de la mercancía.</p>
              </div>
            </div>
            <div className="fields">
              <Field label="Proveedor">
                <select
                  name="proveedorId"
                  value={supplierId}
                  onChange={(event) => setSupplierId(event.target.value)}
                  required
                >
                  {state.suppliers.map((supplier) => (
                    <option value={supplier.id} key={supplier.id}>
                      {supplier.nombre}
                      {supplier.contacto ? ` · ${supplier.contacto}` : ""}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Producto">
                <select
                  name="productoId"
                  value={productId}
                  onChange={(event) => {
                    const nextProductId = event.target.value;
                    setProductId(nextProductId);
                    const nextPrice = state.prices.find(
                      (price) => price.productoId === nextProductId,
                    );
                    if (nextPrice) setPurchasePrice(nextPrice.precioCompra);
                  }}
                  required
                >
                  {state.products.map((product) => (
                    <option value={product.id} key={product.id}>
                      {product.nombre}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Calidad / grado">
                <select
                  name="calidad"
                  value={quality}
                  onChange={(event) => setQuality(event.target.value)}
                >
                  <option value="primera">Primera</option>
                  <option value="segunda">Segunda</option>
                  <option value="tercera">Tercera</option>
                </select>
              </Field>
              <Field label="Peso recibido">
                <div className="input-unit">
                  <input
                    name="cantidad"
                    type="number"
                    min={1}
                    value={quantity}
                    onChange={(event) => setQuantity(Number(event.target.value))}
                  />
                  <span>kg</span>
                </div>
              </Field>
            </div>
          </section>
          <section className="panel form-panel">
            <div className="form-section-title">
              <span>02</span>
              <div>
                <h2>Trazabilidad y ubicación</h2>
                <p>Fechas y espacio asignado en bodega.</p>
              </div>
            </div>
            <div className="fields three">
              <Field label="Fecha de cosecha">
                <input
                  name="fechaCosecha"
                  type="date"
                  value={harvestDate}
                  onChange={(event) => setHarvestDate(event.target.value)}
                />
              </Field>
              <Field label="Fecha de caducidad">
                <input
                  name="fechaCaducidad"
                  type="date"
                  value={expiryDate}
                  onChange={(event) => setExpiryDate(event.target.value)}
                />
              </Field>
              <Field label="Lote autogenerado">
                <input value={savedLot?.codigo ?? "Se genera al guardar"} readOnly />
              </Field>
              <Field label="Pasillo">
                <select value={aisle} onChange={(event) => setAisle(event.target.value)}>
                  {["A", "B", "C", "D"].map((pasillo) => (
                    <option key={pasillo}>Pasillo {pasillo}</option>
                  ))}
                </select>
              </Field>
              <Field label="Rack">
                <select value={rack} onChange={(event) => setRack(event.target.value)}>
                  {["02", "03", "04", "07", "08"].map((rack) => (
                    <option key={rack}>{rack}</option>
                  ))}
                </select>
              </Field>
              <Field label="Cámara">
                <select value={camera} onChange={(event) => setCamera(event.target.value)}>
                  <option>CF1</option>
                  <option>CF2</option>
                </select>
              </Field>
            </div>
          </section>
          <section className="panel form-panel">
            <div className="form-section-title">
              <span>03</span>
              <div>
                <h2>Condiciones de compra</h2>
                <p>Define el costo y acuerdo de pago.</p>
              </div>
            </div>
            <div className="fields">
              <Field label="Precio de compra por kg">
                <div className="input-unit prefix">
                  <span>$</span>
                  <input
                    name="precioCompra"
                    type="number"
                    value={purchasePrice}
                    onChange={(event) => setPurchasePrice(Number(event.target.value))}
                  />
                </div>
              </Field>
              <Field label="Forma de pago">
                <select name="formaPago" defaultValue="consignacion">
                  <option value="consignacion">Consignación</option>
                  <option value="al_recibir">Al recibir</option>
                  <option value="plazo">A plazo · 15 días</option>
                </select>
              </Field>
            </div>
          </section>
        </div>
        <aside className="receipt-summary panel">
          <div className="qr-box">
            {savedLot ? (
              <QRCodeSVG value={qrPayload} size={94} level="M" includeMargin />
            ) : (
              <Icon name="qr" size={72} />
            )}
          </div>
          <span className="eyebrow">ETIQUETA DE LOTE</span>
          <h3>{savedLot?.codigo ?? "Nuevo lote"}</h3>
          <dl>
            <div>
              <dt>Producto</dt>
              <dd>{selectedProduct?.nombre ?? "Sin producto"}</dd>
            </div>
            <div>
              <dt>Proveedor</dt>
              <dd>{selectedSupplier?.nombre ?? "Sin proveedor"}</dd>
            </div>
            <div>
              <dt>Peso</dt>
              <dd>{formatNumber(quantity)} kg</dd>
            </div>
            <div>
              <dt>Ubicación</dt>
              <dd>{location}</dd>
            </div>
            <div>
              <dt>Valor entrada</dt>
              <dd>{formatMoney(quantity * purchasePrice)}</dd>
            </div>
          </dl>
          <Button
            variant="outline"
            icon="qr"
            full
            disabled={!savedLotId}
            onClick={() => savedLotId && go("etiqueta", savedLotId)}
          >
            {savedLotId ? "Abrir etiqueta QR" : "Guarda para generar la etiqueta"}
          </Button>
          <Button type="submit" icon="check" full disabled={guardando}>
            {guardando ? "Guardando..." : saved ? "Entrada guardada" : "Guardar entrada"}
          </Button>
        </aside>
      </form>
    </>
  );
}
