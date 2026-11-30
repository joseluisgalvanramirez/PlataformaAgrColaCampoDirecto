import { useMemo, useState } from "react";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { DataTable } from "../components/DataTable";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { downloadCsv, formatMoney } from "../lib/domain";
import { useStore } from "../store/StoreContext";

export function FarmerPayments() {
  const { state, currentUser } = useStore();
  const proveedorId = currentUser?.proveedorId;
  const payments = useMemo(
    () =>
      proveedorId
        ? state.supplierPayments.filter((payment) => payment.proveedorId === proveedorId)
        : [],
    [proveedorId, state.supplierPayments],
  );
  const pending = payments.reduce((sum, payment) => sum + payment.monto - payment.pagado, 0);
  const nextPayment = [...payments]
    .filter((payment) => payment.monto - payment.pagado > 0)
    .sort((a, b) => a.fechaPago.localeCompare(b.fechaPago))[0];
  const history = payments.filter((payment) => payment.pagado > 0);

  /* Comprobante de pago (modal imprimible) */
  const [showComprobante, setShowComprobante] = useState(false);
  const [comprobantePayment, setComprobantePayment] = useState<{
    id: string;
    codigo: string;
    metodo: string;
    monto: number;
    pagado: number;
    saldo: number;
    fechaPago: string;
    estado: string;
    concepto: string | null;
    referencia: string | null;
  } | null>(null);

  const exportStatement = () => {
    downloadCsv("estado-de-cuenta.csv", [
      ["CampoBodega", "Estado de cuenta del proveedor"],
      ["Proveedor", proveedorId ?? "Sin proveedor"],
      ["Saldo pendiente", pending],
      [],
      ["Fecha de pago", "Concepto", "Monto", "Pagado", "Saldo", "Estado"],
      ...payments.map((payment) => [
        payment.fechaPago,
        payment.concepto,
        payment.monto,
        payment.pagado,
        payment.monto - payment.pagado,
        payment.estado,
      ]),
    ]);
  };

  const openComprobante = (payment: {
    id: string;
    codigo: string;
    metodo: string;
    monto: number;
    pagado: number;
    saldo: number;
    fechaPago: string;
    estado: string;
    concepto: string | null;
    referencia: string | null;
  }) => {
    setComprobantePayment(payment);
    setShowComprobante(true);
  };

  const printComprobante = () => {
    window.print();
  };

  const supplier = state.suppliers.find((s) => s.id === proveedorId);

  return (
    <>
      {showComprobante && comprobantePayment && (
        <section className="panel empty-state comprobante-print">
          <div className="comprobante-header">
            <h1>COMPROBANTE DE PAGO</h1>
            <div className="comprobante-folio">
              <b>Folio:</b> {comprobantePayment.codigo}
            </div>
          </div>
          <div className="comprobante-body">
            <div>
              <p>
                <b>Proveedor:</b> {supplier?.nombre ?? "—"}
              </p>
              <p>
                <b>Código:</b> {comprobantePayment.codigo}
              </p>
              <p>
                <b>Fecha:</b>{" "}
                {new Intl.DateTimeFormat("es-MX", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                }).format(new Date(`${comprobantePayment.fechaPago}T12:00:00`))}
              </p>
              <p>
                <b>Método:</b> {comprobantePayment.metodo}
              </p>
              {comprobantePayment.referencia && (
                <p>
                  <b>Referencia:</b> {comprobantePayment.referencia}
                </p>
              )}
              <p>
                <b>Concepto:</b> {comprobantePayment.concepto ?? "—"}
              </p>
            </div>
            <div>
              <p>
                <b>Monto:</b> {formatMoney(comprobantePayment.monto)}
              </p>
              <p>
                <b>Abonado:</b> {formatMoney(comprobantePayment.pagado)}
              </p>
              <p>
                <b>Saldo:</b> {formatMoney(comprobantePayment.saldo)}
              </p>
              <p>
                <b>Estado:</b> {comprobantePayment.estado}
              </p>
            </div>
          </div>
          <div className="comprobante-actions">
            <Button icon="download" onClick={printComprobante}>
              Imprimir / Guardar PDF
            </Button>
            <Button variant="outline" onClick={() => setShowComprobante(false)}>
              Cerrar
            </Button>
          </div>
        </section>
      )}
      <PageTitle
        eyebrow="FINANZAS"
        title="Mi cuenta y pagos"
        subtitle="Consulta saldos, pagos recibidos y comprobantes."
        actions={
          <Button
            variant="outline"
            icon="download"
            onClick={exportStatement}
            disabled={!proveedorId}
          >
            Estado de cuenta
          </Button>
        }
      />
      {!proveedorId ? (
        <section className="panel empty-state">
          <Icon name="alert" size={42} />
          <h2>Sin proveedor vinculado</h2>
          <p>
            Tu usuario no tiene un proveedor asignado, por lo que no hay pagos que mostrar. Solicita
            al administrador que asocie tu cuenta.
          </p>
        </section>
      ) : (
        <>
          <div className="balance-hero">
            <div>
              <span>SALDO PENDIENTE</span>
              <b>{formatMoney(pending)}</b>
              <small>{payments.length} documentos de liquidación</small>
            </div>
            <div>
              <span>Próximo pago</span>
              <b>
                {nextPayment ? formatMoney(nextPayment.monto - nextPayment.pagado) : formatMoney(0)}
              </b>
              <small>
                {nextPayment
                  ? new Intl.DateTimeFormat("es-MX", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    }).format(new Date(`${nextPayment.fechaPago}T12:00:00`))
                  : "Sin pagos pendientes"}
              </small>
            </div>
            <Icon name="wallet" size={48} />
          </div>
          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>Historial de pagos</h2>
                <p>Últimos movimientos</p>
              </div>
            </div>
            {history.length === 0 ? (
              <div className="empty-state compact">
                <Icon name="wallet" size={32} />
                <p>Todavía no registras pagos recibidos.</p>
              </div>
            ) : (
              <DataTable
                heads={["Fecha", "Concepto", "Entrega", "Monto", "Saldo", "Estado", "Comprobante"]}
                rows={history.map((payment) => {
                  const lot = state.lots.find((item) => item.id === payment.loteId);
                  const product = state.products.find((item) => item.id === lot?.productoId);
                  const row = [
                    new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "short" }).format(
                      new Date(`${payment.fechaPago}T12:00:00`),
                    ),
                    `Liquidación ${product?.nombre ?? "de lote"}`,
                    payment.concepto,
                    formatMoney(payment.pagado),
                    formatMoney(payment.monto - payment.pagado),
                    payment.estado[0].toUpperCase() + payment.estado.slice(1),
                  ];
                  return [
                    ...row.map((x, i) =>
                      i === 5 ? (
                        <Badge
                          tone={x === "Pagado" ? "green" : x === "Parcial" ? "orange" : "gray"}
                        >
                          {x}
                        </Badge>
                      ) : i === 3 ? (
                        <b className="green-text">{x}</b>
                      ) : (
                        x
                      ),
                    ),
                    <button
                      className="download-link"
                      onClick={() =>
                        openComprobante({
                          id: payment.id,
                          codigo: payment.codigo,
                          metodo: payment.metodo,
                          monto: payment.monto,
                          pagado: payment.pagado,
                          saldo: payment.monto - payment.pagado,
                          fechaPago: payment.fechaPago,
                          estado: payment.estado,
                          concepto: payment.concepto,
                          referencia: payment.referencia,
                        })
                      }
                    >
                      <Icon name="download" size={16} /> PDF
                    </button>,
                  ];
                })}
              />
            )}
          </section>
        </>
      )}
    </>
  );
}
