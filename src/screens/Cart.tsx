import { useEffect, useMemo, useState } from "react";
import type { Screen } from "../types";
import { Button } from "../components/Button";
import { Field } from "../components/Field";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { Vacio } from "../components/States";
import { photos, productImages } from "../assets/photos";
import { addDays, availableCredit, formatMoney, formatNumber, priceForClient } from "../lib/domain";
import { mensajeDeError, useStore } from "../store/StoreContext";
import type { Payment } from "../types";

type CartMode = "contado" | "anticipo" | "credito";

export function Cart({ go }: { readonly go: (screen: Screen, lotId?: string) => void }) {
  const [done, setDone] = useState(false);
  const [method, setMethod] = useState<Payment["metodo"]>("spei");
  const [mode, setMode] = useState<CartMode>("contado");
  const [orderId, setOrderId] = useState("");
  const [confirmedTotal, setConfirmedTotal] = useState(0);
  const [error, setError] = useState("");
  const [sugerencias, setSugerencias] = useState<Record<string, { id: string; codigo: string }>>(
    {},
  );
  const { state, currentUser, dispatch, acciones, guardando } = useStore();
  const client = state.clients.find((item) => item.id === currentUser?.clienteId);
  const creditAuthorized = client?.creditoAutorizado ?? false;

  const cartRows = useMemo(
    () =>
      state.cart
        .map((item) => {
          const product = state.products.find((candidate) => candidate.id === item.productoId);
          const price = state.prices.find((candidate) => candidate.productoId === item.productoId);
          const sugerencia = sugerencias[item.productoId];
          const lot =
            state.lots.find((candidate) => candidate.id === (sugerencia?.id ?? item.loteId)) ??
            state.lots
              .filter((candidate) => candidate.productoId === item.productoId)
              .sort((a, b) => a.fechaCaducidad.localeCompare(b.fechaCaducidad))[0];
          return { item, product, lot, price };
        })
        .filter((row) => row.product && row.lot && row.price),
    [state.cart, state.lots, state.products, state.prices, sugerencias],
  );

  // PEPS: el servidor sugiere el lote que expira antes por cada producto.
  useEffect(() => {
    let vivo = true;
    const productos = [...new Set(state.cart.map((item) => item.productoId))];
    if (productos.length === 0) return;
    Promise.all(
      productos.map(async (productoId) => {
        try {
          const sugerencia = await acciones.sugerirLote(productoId);
          return [productoId, sugerencia.lote] as const;
        } catch {
          return [productoId, null] as const;
        }
      }),
    ).then((resultados) => {
      if (!vivo) return;
      const mapa: Record<string, { id: string; codigo: string }> = {};
      for (const [productoId, lote] of resultados) {
        if (lote) mapa[productoId] = { id: lote.id, codigo: lote.codigo };
      }
      setSugerencias(mapa);
    });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.cart.map((item) => item.productoId).join(",")]);

  const rowKey = (productId: string, lotId?: string) => `${productId}:${lotId ?? ""}`;
  const quantityOf = (productId: string, lotId?: string) =>
    state.cart.find(
      (item) => item.productoId === productId && (item.loteId ?? "") === (lotId ?? ""),
    )?.cantidad ?? 1;
  const subtotal = cartRows.reduce((sum, row) => {
    const unitPrice = row.price ? priceForClient(row.price, client?.tipo ?? "publico") : 0;
    return sum + quantityOf(row.item.productoId, row.lot?.id) * unitPrice;
  }, 0);
  const deliveryFee = 120;
  const total = subtotal + deliveryFee;
  const displaySubtotal = done ? confirmedTotal - deliveryFee : subtotal;
  const displayTotal = done ? confirmedTotal : total;
  const today = state.fechaOperativa ?? new Date().toISOString().slice(0, 10);
  const creditLimitDate = client ? addDays(today, client.diasCredito) : undefined;
  const creditAvailable = availableCredit(state, client);
  const creditExceeded = mode === "credito" && total > creditAvailable;
  const stockIssue = cartRows.find(
    (row) => quantityOf(row.item.productoId, row.lot?.id) > (row.lot?.cantidadDisponible ?? 0),
  );
  const canConfirm = cartRows.length > 0 && !creditExceeded && !stockIssue;

  const confirm = async () => {
    if (!currentUser?.clienteId || !client || cartRows.length === 0) return;
    if (mode === "credito" && !creditAuthorized) return;
    setError("");
    const items = cartRows.map((row) => {
      const quantity = quantityOf(row.item.productoId, row.lot?.id);
      return {
        loteId: row.lot!.id,
        productoId: row.item.productoId,
        cantidad: quantity,
      };
    });
    const isCash = mode === "contado";
    const isPartial = mode === "anticipo";
    const paymentAmount = isCash ? total : isPartial ? total * 0.3 : 0;
    try {
      const resultado = await acciones.confirmarCarrito({
        clienteId: currentUser.clienteId,
        items,
        condicion: isCash ? "contado" : "credito",
        tipoPago: isCash ? "completo" : isPartial ? "anticipo" : undefined,
        metodo: method,
        monto: paymentAmount > 0 ? paymentAmount : undefined,
        montoEnvio: deliveryFee,
        fechaLimite: mode === "credito" ? creditLimitDate : undefined,
      });
      dispatch({ type: "CLEAR_CART" });
      setOrderId(resultado.pedido?.codigo ?? resultado.venta.codigo);
      setConfirmedTotal(resultado.venta.total);
      setDone(true);
    } catch (e) {
      // 409 (sin stock) y 422 (crédito insuficiente) llegan con el mensaje del servidor.
      setError(mensajeDeError(e));
    }
  };

  if (cartRows.length === 0 && !done) {
    return (
      <main className="client-page">
        <PageTitle
          eyebrow="FINALIZAR COMPRA"
          title="Carrito y pago"
          subtitle="Agrega productos disponibles antes de confirmar tu pedido."
        />
        <Vacio icono="cart" titulo="Tu carrito está vacío">
          <Button onClick={() => go("catalogo")}>Ir al catálogo</Button>
        </Vacio>
      </main>
    );
  }

  return (
    <main className="client-page">
      <PageTitle
        eyebrow="FINALIZAR COMPRA"
        title="Carrito y pago"
        subtitle="Revisa tu pedido antes de confirmar."
      />
      <div className="checkout">
        <section className="form-stack">
          <div className="panel">
            <div className="panel-head">
              <h2>Tu pedido</h2>
              <span>{cartRows.length} productos</span>
            </div>
            {cartRows.map(({ item, product, lot, price }) => {
              const key = rowKey(item.productoId, lot?.id);
              const quantity = quantityOf(item.productoId, lot?.id);
              const maximum = lot?.cantidadDisponible ?? quantity;
              return (
                <div className="cart-row" key={key}>
                  <img
                    src={
                      product
                        ? (productImages[product.codigo] ?? photos.vegetables)
                        : photos.vegetables
                    }
                  />
                  <div>
                    <b>{product?.nombre}</b>
                    <span>
                      {lot?.codigo} · {quantity} kg × {formatMoney(price!.precioVenta)}
                    </span>
                  </div>
                  <div className="stepper">
                    <button
                      onClick={() =>
                        dispatch({
                          type: "UPDATE_CART_ITEM",
                          productoId: item.productoId,
                          loteId: lot?.id,
                          cantidad: Math.max(1, quantity - 1),
                        })
                      }
                    >
                      −
                    </button>
                    <b>{quantity}</b>
                    <button
                      onClick={() =>
                        dispatch({
                          type: "UPDATE_CART_ITEM",
                          productoId: item.productoId,
                          loteId: lot?.id,
                          cantidad: Math.min(maximum, quantity + 1),
                        })
                      }
                    >
                      +
                    </button>
                  </div>
                  <strong>{formatMoney(quantity * price!.precioVenta)}</strong>
                </div>
              );
            })}
          </div>
          <div className="panel form-panel">
            <div className="panel-head">
              <h2>Método de pago</h2>
            </div>
            <div className="choice-grid">
              {[
                ["Transferencia SPEI", "spei"],
                ["Tarjeta", "tarjeta"],
                ["Efectivo / entrega", "efectivo"],
                ["Mercado Pago", "mercadopago"],
              ].map(([label, value]) => (
                <button
                  className={method === value ? "selected" : ""}
                  onClick={() => setMethod(value as Payment["metodo"])}
                  key={value}
                >
                  <i />
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="panel form-panel">
            <div className="panel-head">
              <h2>Modalidad</h2>
              <p>
                {creditAuthorized
                  ? `Crédito autorizado · límite ${formatMoney(client?.limiteCredito ?? 0)} · disponible ${formatMoney(creditAvailable)}`
                  : "Este cliente opera únicamente con pago completo."}
              </p>
            </div>
            <div className="choice-grid three">
              <button
                className={mode === "contado" ? "selected" : ""}
                onClick={() => setMode("contado")}
              >
                <i /> Pago completo
              </button>
              {creditAuthorized && (
                <>
                  <button
                    className={mode === "anticipo" ? "selected" : ""}
                    onClick={() => setMode("anticipo")}
                  >
                    <i /> Anticipo 30%
                  </button>
                  <button
                    className={mode === "credito" ? "selected" : ""}
                    onClick={() => setMode("credito")}
                  >
                    <i /> Crédito con fecha límite
                  </button>
                </>
              )}
            </div>
            {mode === "credito" && creditLimitDate && (
              <Field label="Fecha límite autorizada">
                <input type="date" value={creditLimitDate} readOnly />
              </Field>
            )}
            {creditExceeded && (
              <p className="form-error">
                El total excede tu crédito disponible ({formatMoney(creditAvailable)}). Reduce el
                pedido o elige otra modalidad.
              </p>
            )}
            {stockIssue && (
              <p className="form-error">
                No hay existencias suficientes del lote {stockIssue.lot?.codigo}. Ajusta la cantidad
                antes de confirmar.
              </p>
            )}
          </div>
        </section>
        <aside className="panel order-box">
          <span className="eyebrow">RESUMEN</span>
          <dl>
            <div>
              <dt>Subtotal</dt>
              <dd>{formatMoney(displaySubtotal)}</dd>
            </div>
            <div>
              <dt>Envío</dt>
              <dd>{formatMoney(deliveryFee)}</dd>
            </div>
            <div className="total">
              <dt>Total</dt>
              <dd>{formatMoney(displayTotal)}</dd>
            </div>
          </dl>
          {done ? (
            <div className="confirmed">
              <Icon name="check" />
              <b>¡Pedido confirmado!</b>
              <small>Pedido #{orderId}</small>
              <Button full onClick={() => go("pedidos")}>
                Ver mis pedidos
              </Button>
            </div>
          ) : (
            <>
              {error && <p className="form-error">{error}</p>}
              <Button full onClick={confirm} disabled={!canConfirm || guardando}>
                {guardando ? "Confirmando..." : "Confirmar pedido"}
              </Button>
            </>
          )}
          <p className="safe">
            <Icon name="check" size={16} /> Compra protegida y trazable ·{" "}
            {formatNumber(cartRows.length)} lotes
          </p>
        </aside>
      </div>
    </main>
  );
}
