import { useMemo, useState } from "react";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { DataTable } from "../components/DataTable";
import { Field } from "../components/Field";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { balanceForSale, formatMoney, paidForSale } from "../lib/domain";
import { mensajeDeError, useStore } from "../store/StoreContext";
import type { PagoProveedorAbonoDto } from "../api/campobodega";
import type { Payment } from "../types";

export function Accounts() {
  const [tab, setTab] = useState<"cobrar" | "pagar">("cobrar");
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [paymentSaleId, setPaymentSaleId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<Payment["metodo"]>("spei");
  const [paymentAmount, setPaymentAmount] = useState(0);
  const [error, setError] = useState("");

  /* Pago a proveedor (pestaña "Pagar") */
  const [showProviderPayment, setShowProviderPayment] = useState(false);
  const [providerPaymentId, setProviderPaymentId] = useState("");
  const [providerPaymentMethod, setProviderPaymentMethod] = useState<
    "efectivo" | "spei" | "tarjeta" | "oxxo" | "mercadopago"
  >("spei");
  const [providerPaymentAmount, setProviderPaymentAmount] = useState(0);
  const [providerPaymentDate, setProviderPaymentDate] = useState("");
  const [providerPaymentReferencia, setProviderPaymentReferencia] = useState("");
  const [providerError, setProviderError] = useState("");

  const { state, acciones, guardando } = useStore();
  const operationalDate = state.fechaOperativa ?? new Date().toISOString().slice(0, 10);
  const today = operationalDate;

  const openSales = useMemo(
    () =>
      state.sales
        .filter((sale) => sale.estado !== "cancelado")
        .map((sale) => ({
          sale,
          paid: paidForSale(state, sale.id),
          balance: balanceForSale(state, sale),
        })),
    [state],
  );
  const pendingSales = openSales.filter((item) => item.balance > 0);

  const shortDate = (value?: string) =>
    value
      ? new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "short" }).format(
          new Date(`${value}T12:00:00`),
        )
      : "—";

  const cobrar = pendingSales.map(({ sale, paid, balance }) => [
    state.clients.find((client) => client.id === sale.clienteId)?.nombre ?? sale.clienteId,
    sale.codigo,
    formatMoney(sale.total),
    formatMoney(paid),
    formatMoney(balance),
    shortDate(sale.fechaLimite ?? sale.fecha),
    sale.estado === "vencido" ? "Vencido" : sale.estado[0].toUpperCase() + sale.estado.slice(1),
  ]);
  const pagar = state.supplierPayments.map((payment) => {
    const saldo = payment.monto - payment.pagado;
    const supplier = state.suppliers.find((s) => s.id === payment.proveedorId);
    return [
      supplier?.nombre ?? payment.proveedorId,
      payment.concepto,
      formatMoney(payment.monto),
      formatMoney(payment.pagado),
      shortDate(payment.fechaPago),
      formatMoney(saldo),
      payment.estado[0].toUpperCase() + payment.estado.slice(1),
      saldo > 0 ? (
        <Button
          variant="outline"
          icon="check"
          onClick={() => {
            setProviderPaymentId(payment.id);
            setProviderPaymentAmount(saldo);
            setProviderPaymentDate(today);
            setProviderPaymentReferencia("");
            setProviderError("");
            setShowProviderPayment(true);
          }}
          disabled={guardando}
        >
          Pagar
        </Button>
      ) : (
        <span className="muted-text">—</span>
      ),
    ];
  });
  const data = tab === "cobrar" ? cobrar : pagar;

  const receivable = pendingSales.reduce((sum, item) => sum + item.balance, 0);
  const payable = state.supplierPayments.reduce(
    (sum, payment) => sum + payment.monto - payment.pagado,
    0,
  );
  const overdue = pendingSales
    .filter(({ sale }) => sale.fechaLimite && sale.fechaLimite < operationalDate)
    .reduce((sum, item) => sum + item.balance, 0);
  const pendingSuppliers = new Set(
    state.supplierPayments
      .filter((payment) => payment.monto - payment.pagado > 0)
      .map((payment) => payment.proveedorId),
  ).size;

  const selectedSale = pendingSales.find((item) => item.sale.id === paymentSaleId);
  const amountToPay = paymentAmount > 0 ? paymentAmount : (selectedSale?.balance ?? 0);

  const openPaymentForm = () => {
    setPaymentSaleId(pendingSales[0]?.sale.id ?? "");
    setPaymentAmount(0);
    setShowPaymentForm(true);
  };

  const registerPayment = async () => {
    if (!selectedSale) return;
    const amount = Math.min(amountToPay, selectedSale.balance);
    if (amount <= 0) return;
    setError("");
    try {
      await acciones.registrarPago({
        ventaId: selectedSale.sale.id,
        monto: amount,
        metodo: paymentMethod,
      });
      setShowPaymentForm(false);
    } catch (e) {
      setError(mensajeDeError(e));
    }
  };

  const registerProviderPayment = async () => {
    if (!providerPaymentId) return;
    const amount = Math.min(
      providerPaymentAmount,
      state.supplierPayments.find((p) => p.id === providerPaymentId)?.monto ?? 0,
    );
    if (amount <= 0) return;
    setProviderError("");
    try {
      await acciones.registrarPagoProveedor(providerPaymentId, {
        metodo: providerPaymentMethod,
        monto: amount,
        fecha: providerPaymentDate,
        referencia: providerPaymentReferencia || undefined,
      });
      setShowProviderPayment(false);
    } catch (e) {
      setProviderError(mensajeDeError(e));
    }
  };

  return (
    <>
      <PageTitle
        eyebrow="FINANZAS"
        title="Cuentas por cobrar y pagar"
        subtitle="Controla los compromisos financieros de la bodega."
        actions={
          <Button icon="plus" onClick={openPaymentForm} disabled={pendingSales.length === 0}>
            Registrar pago
          </Button>
        }
      />
      <div className="account-stats">
        <div>
          <span>Saldo por cobrar</span>
          <b>{formatMoney(receivable)}</b>
          <small>{formatMoney(overdue)} vencido</small>
        </div>
        <div>
          <span>Saldo por pagar</span>
          <b>{formatMoney(payable)}</b>
          <small>{pendingSuppliers} proveedores</small>
        </div>
        <div>
          <span>Flujo proyectado</span>
          <b className={receivable - payable >= 0 ? "green-text" : "red-text"}>
            {receivable - payable >= 0 ? "+" : ""}
            {formatMoney(receivable - payable)}
          </b>
          <small>Balance operativo actual</small>
        </div>
      </div>
      {showPaymentForm && (
        <section className="panel form-panel user-form">
          <div className="panel-head">
            <div>
              <h2>Registrar pago</h2>
              <p>Aplica el pago recibido a una cuenta por cobrar.</p>
            </div>
            <button onClick={() => setShowPaymentForm(false)}>Cerrar</button>
          </div>
          <div className="fields">
            <Field label="Venta">
              <select
                value={paymentSaleId}
                onChange={(event) => setPaymentSaleId(event.target.value)}
              >
                {pendingSales.map(({ sale, balance }) => (
                  <option value={sale.id} key={sale.id}>
                    {sale.codigo} ·{" "}
                    {state.clients.find((client) => client.id === sale.clienteId)?.nombre} · saldo{" "}
                    {formatMoney(balance)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Método">
              <select
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value as Payment["metodo"])}
              >
                <option value="spei">Transferencia SPEI</option>
                <option value="tarjeta">Tarjeta</option>
                <option value="efectivo">Efectivo</option>
                <option value="oxxo">OXXO</option>
                <option value="mercadopago">Mercado Pago</option>
              </select>
            </Field>
            <Field label="Monto a aplicar">
              <div className="input-unit prefix">
                <span>$</span>
                <input
                  type="number"
                  min={0}
                  max={selectedSale?.balance ?? 0}
                  value={paymentAmount > 0 ? paymentAmount : (selectedSale?.balance ?? 0)}
                  onChange={(event) => setPaymentAmount(Number(event.target.value))}
                />
              </div>
            </Field>
          </div>
          {error && <p className="form-error">{error}</p>}
          <div className="user-form-actions">
            <Button variant="outline" onClick={() => setShowPaymentForm(false)}>
              Cancelar
            </Button>
            <Button
              icon="check"
              onClick={registerPayment}
              disabled={!selectedSale || amountToPay <= 0 || guardando}
            >
              Aplicar pago
            </Button>
          </div>
        </section>
      )}
      {showProviderPayment && (
        <section className="panel form-panel user-form">
          <div className="panel-head">
            <div>
              <h2>Pagar a proveedor</h2>
              <p>Aplica un abono a una cuenta por pagar.</p>
            </div>
            <button onClick={() => setShowProviderPayment(false)}>Cerrar</button>
          </div>
          <div className="fields">
            <Field label="Método">
              <select
                value={providerPaymentMethod}
                onChange={(event) =>
                  setProviderPaymentMethod(
                    event.target.value as "efectivo" | "spei" | "tarjeta" | "oxxo" | "mercadopago",
                  )
                }
              >
                <option value="spei">Transferencia SPEI</option>
                <option value="tarjeta">Tarjeta</option>
                <option value="efectivo">Efectivo</option>
                <option value="oxxo">OXXO</option>
                <option value="mercadopago">Mercado Pago</option>
              </select>
            </Field>
            <Field label="Fecha">
              <input
                type="date"
                value={providerPaymentDate}
                onChange={(event) => setProviderPaymentDate(event.target.value)}
              />
            </Field>
            <Field label="Monto a abonar">
              <div className="input-unit prefix">
                <span>$</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={providerPaymentAmount}
                  onChange={(event) => setProviderPaymentAmount(Number(event.target.value) || 0)}
                />
              </div>
            </Field>
            <Field label="Referencia (opcional)">
              <input
                value={providerPaymentReferencia}
                onChange={(event) => setProviderPaymentReferencia(event.target.value)}
              />
            </Field>
          </div>
          {providerError && <p className="form-error">{providerError}</p>}
          <div className="user-form-actions">
            <Button variant="outline" onClick={() => setShowProviderPayment(false)}>
              Cancelar
            </Button>
            <Button
              icon="check"
              onClick={registerProviderPayment}
              disabled={!providerPaymentId || providerPaymentAmount <= 0 || guardando}
            >
              Aplicar pago
            </Button>
          </div>
        </section>
      )}
      <section className="panel">
        <div className="tabs">
          <button className={tab === "cobrar" ? "active" : ""} onClick={() => setTab("cobrar")}>
            Por cobrar <i>{cobrar.length}</i>
          </button>
          <button className={tab === "pagar" ? "active" : ""} onClick={() => setTab("pagar")}>
            Por pagar <i>{pagar.length}</i>
          </button>
        </div>
        <div className="table-tools">
          <div className="search-input">
            <Icon name="search" />
            <input placeholder="Buscar cuenta..." />
          </div>
          <select aria-label="Estado de la cuenta">
            <option>Todos los estados</option>
          </select>
        </div>
        {data.length === 0 ? (
          <div className="empty-state compact">
            <Icon name="wallet" size={32} />
            <p>No hay cuentas en este estado.</p>
          </div>
        ) : (
          <DataTable
            heads={
              tab === "cobrar"
                ? ["Cliente", "Folio", "Monto", "Pagado", "Saldo", "Fecha límite", "Estado"]
                : [
                    "Agricultor",
                    "Entrega",
                    "Monto",
                    "Pagado",
                    "Fecha de pago",
                    "Saldo",
                    "Estado",
                    "Acción",
                  ]
            }
            rows={data.map((r) =>
              r.map((x, i) =>
                tab === "pagar" && i === 7 ? (
                  x
                ) : i === 6 ? (
                  <Badge tone={x === "Pagado" ? "green" : x === "Vencido" ? "red" : "orange"}>
                    {x}
                  </Badge>
                ) : i === 0 ? (
                  <b>{x}</b>
                ) : (
                  x
                ),
              ),
            )}
          />
        )}
      </section>
    </>
  );
}
