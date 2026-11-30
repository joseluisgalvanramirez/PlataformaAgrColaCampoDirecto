import { useEffect, useMemo, useState } from "react";
import type { Payment, Sale as SaleModel, Screen } from "../types";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { Vacio } from "../components/States";
import { photos, productImages } from "../assets/photos";
import { addDays, availableCredit, formatMoney, formatNumber, priceForClient } from "../lib/domain";
import { api } from "../api/campobodega";
import { mensajeDeError, useStore } from "../store/StoreContext";

export function Sale({ go }: { readonly go: (screen: Screen, lotId?: string) => void }) {
  const [confirmedSaleId, setConfirmedSaleId] = useState("");
  const [facturaGenerada, setFacturaGenerada] = useState(false);
  const [facturaError, setFacturaError] = useState("");
  const [method, setMethod] = useState<Payment["metodo"]>("spei");
  const [paymentMode, setPaymentMode] = useState<"contado" | "anticipo" | "credito">("contado");
  const [quantity, setQuantity] = useState(1);
  const [unitPrice, setUnitPrice] = useState(0);
  const [manualPrice, setManualPrice] = useState(false);
  const [manualPriceReason, setManualPriceReason] = useState("");
  const [error, setError] = useState("");
  const [sugeridoId, setSugeridoId] = useState<string | null>(null);
  const { state, currentUser, acciones, guardando } = useStore();

  const availableLots = useMemo(
    () =>
      state.lots
        .filter((lot) => lot.cantidadDisponible > 0)
        .sort(
          (a, b) =>
            a.fechaCaducidad.localeCompare(b.fechaCaducidad) ||
            a.fechaRecepcion.localeCompare(b.fechaRecepcion),
        ),
    [state.lots],
  );
  const [clientId, setClientId] = useState(state.clients[0]?.id ?? "");
  const [lotId, setLotId] = useState(availableLots[0]?.id ?? "");
  const client = state.clients.find((item) => item.id === clientId);
  const lot = state.lots.find((item) => item.id === lotId);
  const product = state.products.find((item) => item.id === lot?.productoId);
  const price = state.prices.find((item) => item.productoId === lot?.productoId);
  const total = quantity * unitPrice;
  const today = state.fechaOperativa ?? new Date().toISOString().slice(0, 10);
  const creditLimitDate = client ? addDays(today, client.diasCredito) : undefined;
  const creditAuthorized = client?.creditoAutorizado ?? false;
  const creditAvailable = availableCredit(state, client);
  const creditExceeded = paymentMode === "credito" && total > creditAvailable;
  const stockExceeded = quantity > (lot?.cantidadDisponible ?? 0);

  useEffect(() => {
    if (!client?.creditoAutorizado && paymentMode !== "contado") setPaymentMode("contado");
  }, [client?.creditoAutorizado, paymentMode]);

  useEffect(() => {
    if (!lot || !price) return;
    setUnitPrice(priceForClient(price, client?.tipo ?? "publico"));
    setManualPrice(false);
    setManualPriceReason("");
    setQuantity((current) => Math.min(Math.max(1, current), lot.cantidadDisponible));
  }, [client?.tipo, lot, price]);

  // Sugerencia PEPS del servidor para el producto seleccionado.
  useEffect(() => {
    if (!lot?.productoId) return;
    let vivo = true;
    acciones
      .sugerirLote(lot.productoId)
      .then((sugerencia) => {
        if (!vivo) return;
        setSugeridoId(sugerencia.lote?.id ?? null);
        if (
          sugerencia.lote &&
          (!lotId || !state.lots.some((l) => l.id === lotId && l.cantidadDisponible > 0))
        ) {
          setLotId(sugerencia.lote.id);
        }
      })
      .catch(() => {
        if (vivo) setSugeridoId(null);
      });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lot?.productoId]);

  const confirmSale = async () => {
    if (!lot || !client || !currentUser || !product) return;
    if (paymentMode === "credito" && (!creditAuthorized || creditExceeded)) return;
    if (stockExceeded) return;
    if (manualPrice && !manualPriceReason.trim()) {
      setError("Indica el motivo del precio manual.");
      return;
    }
    setError("");
    const isCash = paymentMode === "contado";
    const condition: SaleModel["condicion"] = isCash ? "contado" : "credito";
    const paymentAmount = isCash ? total : paymentMode === "anticipo" ? total * 0.3 : 0;
    try {
      const venta = await acciones.registrarVenta({
        clienteId: client.id,
        items: [
          {
            productoId: product.id,
            cantidad: quantity,
            loteId: lot.id,
            ...(currentUser.rol === "admin" && manualPrice ? { precioUnitario: unitPrice } : {}),
          },
        ],
        condicion: condition,
        ...(currentUser.rol === "admin" && manualPrice
          ? { motivoPrecioManual: manualPriceReason.trim() }
          : {}),
        tipoPago: isCash ? "completo" : paymentMode === "anticipo" ? "anticipo" : undefined,
        metodo: method,
        monto: paymentAmount > 0 ? paymentAmount : undefined,
        fechaLimite: paymentMode === "credito" ? creditLimitDate : undefined,
      });
      setConfirmedSaleId(venta.codigo);
    } catch (e) {
      // 409 (sin stock) y 422 (crédito) llegan con el mensaje del servidor.
      setError(mensajeDeError(e));
    }
  };

  const generarFacturaCFDI = async () => {
    if (!confirmedSaleId) return;
    setFacturaError("");
    try {
      await api.generarFactura(confirmedSaleId);
      setFacturaGenerada(true);
    } catch (e) {
      setFacturaError(mensajeDeError(e));
    }
  };

  if (!client || !lot || !product || !price) {
    return (
      <>
        <PageTitle
          eyebrow="SALIDAS / NUEVA VENTA"
          title="Venta de mercancía"
          subtitle="No hay clientes o lotes disponibles para registrar una venta."
        />
        <Vacio
          icono="cart"
          titulo="Sin inventario para vender"
          texto="Recibe producto o espera a que existan lotes con existencias disponibles."
        />
      </>
    );
  }

  return (
    <>
      <PageTitle
        eyebrow="SALIDAS / NUEVA VENTA"
        title="Venta de mercancía"
        subtitle="El sistema prioriza automáticamente los lotes con método PEPS."
      />
      <div className="sale-layout">
        <section className="form-stack">
          <div className="panel form-panel">
            <div className="panel-head">
              <div>
                <h2>Cliente</h2>
                <p>Datos fiscales y condición comercial</p>
              </div>
            </div>
            <div className="fields">
              <Field label="Seleccionar cliente">
                <select
                  value={clientId}
                  onChange={(event) => {
                    setClientId(event.target.value);
                    const nextClient = state.clients.find((item) => item.id === event.target.value);
                    if (!nextClient?.creditoAutorizado) setPaymentMode("contado");
                  }}
                >
                  {state.clients.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.nombre} · RFC {item.rfc}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Condición">
                <input
                  value={
                    creditAuthorized
                      ? `Crédito autorizado · ${client.diasCredito} días`
                      : "Pago completo · Sin crédito"
                  }
                  readOnly
                />
              </Field>
            </div>
          </div>
          <div className="panel form-panel">
            <div className="panel-head">
              <div>
                <h2>Productos</h2>
                <p>Agrega mercancía a la salida</p>
              </div>
            </div>
            <div className="sale-product">
              <img src={productImages[product.codigo] ?? photos.vegetables} alt={product.nombre} />
              <div>
                <span>{product.codigo}</span>
                <b>{product.nombre}</b>
                <small>
                  <Badge tone="orange">PEPS</Badge> {lot.codigo} ·{" "}
                  {formatNumber(lot.cantidadDisponible)} kg
                </small>
              </div>
              <Field label="Lote">
                <select value={lotId} onChange={(event) => setLotId(event.target.value)}>
                  {availableLots.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.codigo} · {formatNumber(item.cantidadDisponible)} kg
                      {item.id === sugeridoId ? " · PEPS" : ""}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Cantidad">
                <div className="input-unit">
                  <input
                    type="number"
                    min={1}
                    max={lot.cantidadDisponible}
                    value={quantity}
                    onChange={(event) =>
                      setQuantity(
                        Math.min(lot.cantidadDisponible, Math.max(1, Number(event.target.value))),
                      )
                    }
                  />
                  <span>kg</span>
                </div>
              </Field>
              <Field label="Precio / kg">
                <div className="input-unit prefix">
                  <span>$</span>
                  <input
                    type="number"
                    value={unitPrice}
                    readOnly={currentUser?.rol !== "admin"}
                    onChange={(event) => {
                      setUnitPrice(Number(event.target.value));
                      setManualPrice(true);
                    }}
                  />
                </div>
              </Field>
              {currentUser?.rol === "admin" && manualPrice && (
                <Field label="Motivo del precio manual">
                  <input
                    value={manualPriceReason}
                    onChange={(event) => setManualPriceReason(event.target.value)}
                    required
                  />
                </Field>
              )}
              <strong>{formatMoney(total)}</strong>
            </div>
          </div>
          <div className="panel form-panel">
            <div className="panel-head">
              <div>
                <h2>Pago y facturación</h2>
                <p>Selecciona método y modalidad</p>
              </div>
            </div>
            <div className="choice-grid">
              {[
                ["Efectivo", "efectivo"],
                ["Transferencia SPEI", "spei"],
                ["Tarjeta", "tarjeta"],
                ["OXXO", "oxxo"],
                ["Mercado Pago", "mercadopago"],
              ].map(([label, value]) => (
                <button
                  className={method === value ? "selected" : ""}
                  key={value}
                  onClick={() => setMethod(value as Payment["metodo"])}
                >
                  <i />
                  {label}
                </button>
              ))}
            </div>
            <div className="choice-grid three">
              <button
                className={paymentMode === "contado" ? "selected" : ""}
                onClick={() => setPaymentMode("contado")}
              >
                <i /> Pago completo
              </button>
              {creditAuthorized && (
                <>
                  <button
                    className={paymentMode === "anticipo" ? "selected" : ""}
                    onClick={() => setPaymentMode("anticipo")}
                  >
                    <i /> Anticipo 30%
                  </button>
                  <button
                    className={paymentMode === "credito" ? "selected" : ""}
                    onClick={() => setPaymentMode("credito")}
                  >
                    <i /> Crédito con fecha límite
                  </button>
                </>
              )}
            </div>
            {creditAuthorized && paymentMode === "credito" && (
              <div className="fields">
                <Field label="Fecha límite">
                  <input type="date" value={creditLimitDate} readOnly />
                </Field>
                <Field label="Crédito disponible">
                  <input value={formatMoney(creditAvailable)} readOnly />
                </Field>
              </div>
            )}
            {creditExceeded && (
              <p className="form-error">
                El total excede el crédito disponible del cliente ({formatMoney(creditAvailable)}).
              </p>
            )}
            {stockExceeded && (
              <p className="form-error">
                La cantidad supera las existencias disponibles del lote {lot.codigo}.
              </p>
            )}
          </div>
        </section>
        <aside className="panel order-box">
          <span className="eyebrow">RESUMEN DE VENTA</span>
          <h3>{client.nombre}</h3>
          <div className="order-line">
            <span>{product.nombre}</span>
            <b>{formatMoney(total)}</b>
            <small>
              {quantity} kg × {formatMoney(unitPrice)}
            </small>
          </div>
          <dl>
            <div>
              <dt>Subtotal</dt>
              <dd>{formatMoney(total)}</dd>
            </div>
            <div>
              <dt>IVA</dt>
              <dd>{formatMoney(0)}</dd>
            </div>
            <div className="total">
              <dt>Total</dt>
              <dd>{formatMoney(total)}</dd>
            </div>
          </dl>
          {confirmedSaleId ? (
            <div className="confirmed">
              <Icon name="check" />
              <b>Venta confirmada</b>
              <small>Folio {confirmedSaleId}</small>
              <Button onClick={() => window.print()} icon="download" full>
                Imprimir comprobante
              </Button>
              <Button onClick={() => go("cuentas")} full>
                Ir a cuentas por cobrar
              </Button>
            </div>
          ) : (
            <>
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
              <Button
                onClick={confirmSale}
                icon="check"
                full
                disabled={creditExceeded || stockExceeded || guardando}
              >
                {guardando ? "Registrando..." : "Confirmar venta"}
              </Button>
              {facturaGenerada ? (
                <p className="form-error" style={{ color: "var(--green)" }}>
                  Factura CFDI generada (folio {confirmedSaleId})
                </p>
              ) : facturaError ? (
                <p className="form-error" role="alert">
                  {facturaError.includes("no configurada")
                    ? "Facturación no configurada"
                    : facturaError}
                </p>
              ) : (
                <Button variant="outline" icon="receipt" full onClick={generarFacturaCFDI}>
                  Generar factura CFDI
                </Button>
              )}
            </>
          )}
        </aside>
      </div>
    </>
  );
}
