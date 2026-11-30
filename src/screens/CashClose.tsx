import { useMemo, useState } from "react";
import type { IconName, Payment } from "../types";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { Field } from "../components/Field";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { downloadCsv, formatDate, formatMoney } from "../lib/domain";
import { mensajeDeError, useStore } from "../store/StoreContext";

const methodLabels: Record<Payment["metodo"], string> = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  spei: "Transferencia SPEI",
  oxxo: "OXXO",
  mercadopago: "Mercado Pago",
};

const methodIcons: Record<Payment["metodo"], IconName> = {
  efectivo: "cash",
  tarjeta: "card",
  spei: "trend",
  oxxo: "box",
  mercadopago: "wallet",
};

export function CashClose() {
  const { state, acciones, guardando } = useStore();
  const [closed, setClosed] = useState(false);
  const [counted, setCounted] = useState(0);
  const [error, setError] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const operationalDate = state.fechaOperativa ?? new Date().toISOString().slice(0, 10);

  const summary = useMemo(() => {
    const totals: Record<Payment["metodo"], number> = {
      efectivo: 0,
      spei: 0,
      tarjeta: 0,
      oxxo: 0,
      mercadopago: 0,
    };
    const counts: Record<Payment["metodo"], number> = {
      efectivo: 0,
      spei: 0,
      tarjeta: 0,
      oxxo: 0,
      mercadopago: 0,
    };
    const dayPayments = state.payments.filter((payment) => payment.fecha === operationalDate);
    for (const payment of dayPayments) {
      totals[payment.metodo] += payment.monto;
      counts[payment.metodo] += 1;
    }
    const salidas = state.supplierPayments
      .filter((payment) => payment.fechaPago === operationalDate && payment.pagado > 0)
      .reduce((sum, payment) => sum + payment.pagado, 0);
    const entradas = Object.values(totals).reduce((sum, total) => sum + total, 0);
    const expectedCash = totals.efectivo - salidas;
    return { totals, counts, salidas, entradas, expectedCash, dayPayments };
  }, [operationalDate, state.payments, state.supplierPayments]);

  const alreadyClosed = state.cashCloses.some((close) => close.fecha === operationalDate);

  const closeCash = async () => {
    setError("");
    setConfirmOpen(true);
  };

  const confirmarCierre = async () => {
    setError("");
    try {
      await acciones.cerrarCaja(counted);
      setClosed(true);
    } catch (e) {
      setError(mensajeDeError(e));
    }
  };

  const exportReport = () => {
    downloadCsv("corte-de-caja.csv", [
      ["CampoBodega", "Corte de caja"],
      ["Fecha", operationalDate],
      ["Entradas", summary.entradas],
      ["Salidas", summary.salidas],
      ["Total esperado en efectivo", summary.expectedCash],
      ["Total contado", counted],
      ["Diferencia", counted - summary.expectedCash],
      [],
      ["Método", "Monto", "Operaciones"],
      ...Object.keys(summary.totals).map((method) => [
        methodLabels[method as Payment["metodo"]],
        summary.totals[method as Payment["metodo"]],
        summary.counts[method as Payment["metodo"]],
      ]),
    ]);
  };

  return (
    <>
      <PageTitle
        eyebrow={`CAJA / ${formatDate(operationalDate).toUpperCase()}`}
        title="Corte de caja diario"
        subtitle="Revisa y concilia los movimientos del día."
        actions={
          <Button variant="outline" icon="download" onClick={exportReport}>
            Descargar reporte
          </Button>
        }
      />
      <div className="cash-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Ventas por método de pago</h2>
              <p>{summary.dayPayments.length} operaciones registradas</p>
            </div>
            <b>{formatMoney(summary.entradas)}</b>
          </div>
          {summary.dayPayments.length === 0 ? (
            <div className="empty-state compact">
              <Icon name="cash" size={32} />
              <p>Sin pagos registrados hoy.</p>
            </div>
          ) : (
            Object.keys(summary.totals).map((method) => (
              <div className="payment-row" key={method}>
                <i>
                  <Icon name={methodIcons[method as Payment["metodo"]]} />
                </i>
                <b>{methodLabels[method as Payment["metodo"]]}</b>
                <span>{summary.counts[method as Payment["metodo"]]} pagos</span>
                <strong>{formatMoney(summary.totals[method as Payment["metodo"]])}</strong>
              </div>
            ))
          )}
        </section>
        <section className="panel close-card">
          <span className="eyebrow">RESUMEN DEL DÍA</span>
          <dl>
            <div>
              <dt>Saldo inicial</dt>
              <dd>{formatMoney(0)}</dd>
            </div>
            <div>
              <dt>Entradas registradas</dt>
              <dd className="green-text">+{formatMoney(summary.entradas)}</dd>
            </div>
            <div>
              <dt>Salidas / pagos a proveedores</dt>
              <dd className="red-text">−{formatMoney(summary.salidas)}</dd>
            </div>
            <div className="total">
              <dt>Efectivo esperado en caja</dt>
              <dd>{formatMoney(summary.expectedCash)}</dd>
            </div>
          </dl>
          <Field label="Efectivo contado">
            <div className="input-unit prefix">
              <span>$</span>
              <input
                type="number"
                min={0}
                value={counted}
                onChange={(event) => setCounted(Math.max(0, Number(event.target.value)))}
              />
            </div>
          </Field>
          <div className="difference">
            <span>Diferencia</span>
            <b>{formatMoney(counted - summary.expectedCash)}</b>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <Button
            onClick={closeCash}
            icon="cash"
            full
            disabled={closed || alreadyClosed || guardando}
          >
            {closed
              ? "Caja cerrada correctamente"
              : alreadyClosed
                ? "Ya existe un corte para esta fecha"
                : guardando
                  ? "Cerrando caja..."
                  : "Cerrar caja"}
          </Button>
        </section>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={confirmarCierre}
        title="¿Cerrar la caja de hoy?"
        description={
          <span>
            Al cerrar el corte no podrás modificar los pagos de esta fecha. Efectivo contado:{" "}
            <b>{formatMoney(counted)}</b> · Esperado: <b>{formatMoney(summary.expectedCash)}</b>
          </span>
        }
        confirmLabel="Cerrar caja"
        cancelLabel="Volver"
        destructive
      />
    </>
  );
}
