import { useEffect, useState } from "react";
import { Badge } from "../components/Badge";
import { Bars } from "../components/Bars";
import { Button } from "../components/Button";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { downloadCsv, formatMoney, formatNumber } from "../lib/domain";
import { useStore } from "../store/StoreContext";
import { mensajeDeError } from "../store/StoreContext";
import { api, type ReporteDto } from "../api/campobodega";

export function Reports() {
  const { state } = useStore();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [report, setReport] = useState<ReporteDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const invalidRange = Boolean(from && to && from > to);

  const fetchReport = async () => {
    if (invalidRange) return;
    setLoading(true);
    setError("");
    try {
      const queryParams = new URLSearchParams();
      if (from) queryParams.set("desde", from);
      if (to) queryParams.set("hasta", to);
      setReport(await api.reportes(queryParams));
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchReport();
  }, []);

  const exportReport = () => {
    if (invalidRange || !report) return;
    const fileName = `reporte-campobodega-${from || "inicio"}-${to || "hoy"}.csv`;
    downloadCsv(fileName, [
      ["CampoBodega", "Reporte operativo"],
      ["Desde", from || "Inicio"],
      ["Hasta", to || "Hoy"],
      [],
      ["Ventas por mes"],
      ["Mes", "Número de ventas", "Total"],
      ...report.ventasPorMes.map((item) => [item.mes, item.ventas, item.total]),
      [],
      ["Merma por producto"],
      ["Producto", "Merma (kg)"],
      ...report.mermaPorProducto.map((item) => [item.productoNombre, item.merma]),
      [],
      ["Rentabilidad por producto"],
      ["Producto", "Ingresos", "Costo", "Utilidad", "Margen %"],
      ...report.rentabilidadPorProducto.map((item) => [
        item.productoNombre,
        item.ingresos,
        item.costo,
        item.utilidad,
        item.margen,
      ]),
      [],
      ["Mejores proveedores"],
      ["Proveedor", "Entregado (kg)", "Vendido (kg)"],
      ...report.mejoresProveedores.map((item) => [
        item.proveedorNombre,
        item.entregado,
        item.vendido,
      ]),
      [],
      ["Mejores clientes"],
      ["Cliente", "Compras", "Total"],
      ...report.mejoresClientes.map((item) => [item.clienteNombre, item.compras, item.total]),
      [],
      ["Resumen"],
      ["Total ventas", report.resumen.totalVentas],
      ["Total merma", report.resumen.totalMerma],
      ["Utilidad", report.resumen.utilidad],
    ]);
  };

  const donutColors = ["#2e7d32", "#f9a825", "#b8d7b5", "#3976aa", "#754da4", "#d32f2f"];

  const reportData: ReporteDto = report ?? {
    rango: { desde: null, hasta: null },
    ventasPorMes: [],
    mermaPorProducto: [],
    rentabilidadPorProducto: [],
    mejoresProveedores: [],
    mejoresClientes: [],
    resumen: { totalVentas: 0, totalMerma: 0, utilidad: 0 },
  };

  const monthlySales: [string, number][] = reportData.ventasPorMes.map((vm) => [
    new Intl.DateTimeFormat("es-MX", { month: "short", year: "2-digit" }).format(
      new Date(`${vm.mes}-02T12:00:00`),
    ),
    vm.total,
  ]);

  const totalSales = reportData.resumen.totalVentas;
  const totalWaste = reportData.resumen.totalMerma;
  const wasteRate = totalSales > 0 ? (totalWaste / totalSales) * 100 : 0;

  const donutSegments = reportData.mermaPorProducto.map((item, index) => {
    const percentage = totalWaste > 0 ? (item.merma / totalWaste) * 100 : 0;
    return `${donutColors[index % donutColors.length]} ${percentage}%`;
  });
  const donutBackground =
    donutSegments.length > 0
      ? `conic-gradient(${donutSegments.join(",")})`
      : "conic-gradient(#edf1ec 0 100%)";

  return (
    <>
      <PageTitle
        eyebrow="ANÁLISIS"
        title="Reportes"
        subtitle="Entiende el desempeño comercial y operativo."
        actions={
          <>
            <input
              className="date-select"
              type="date"
              aria-label="Fecha inicial"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
            />
            <input
              className="date-select"
              type="date"
              aria-label="Fecha final"
              value={to}
              onChange={(event) => setTo(event.target.value)}
            />
            <Button icon="search" onClick={fetchReport} disabled={loading}>
              Consultar
            </Button>
            <Button icon="download" onClick={exportReport} disabled={loading || !report}>
              Exportar CSV
            </Button>
          </>
        }
      />
      {invalidRange && (
        <p className="form-error">
          La fecha inicial no puede ser posterior a la fecha final. Corrige el rango para continuar.
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="stats four report-stats">
        <div className="stat">
          <div className="stat-icon">
            <Icon name="trend" />
          </div>
          <div>
            <span>Ventas del periodo</span>
            <strong>{formatMoney(totalSales)}</strong>
            <small>{reportData.ventasPorMes.length} meses con ventas</small>
          </div>
        </div>
        <div className="stat orange">
          <div className="stat-icon">
            <Icon name="alert" />
          </div>
          <div>
            <span>Merma del periodo</span>
            <strong>{formatNumber(totalWaste)} kg</strong>
            <small>{wasteRate.toFixed(1)}% de las ventas</small>
          </div>
        </div>
        <div className="stat blue">
          <div className="stat-icon">
            <Icon name="box" />
          </div>
          <div>
            <span>Productos con merma</span>
            <strong>{reportData.mermaPorProducto.length}</strong>
            <small>Productos con mermas registradas</small>
          </div>
        </div>
        <div className="stat purple">
          <div className="stat-icon">
            <Icon name="chart" />
          </div>
          <div>
            <span>Utilidad del periodo</span>
            <strong>{formatMoney(reportData.resumen.utilidad)}</strong>
            <small>Ingresos menos costos</small>
          </div>
        </div>
      </div>
      <div className="report-grid">
        <section className="panel report-main">
          <div className="panel-head">
            <div>
              <h2>Ventas por mes</h2>
              <p>Ingresos netos del periodo</p>
            </div>
            <b>{formatMoney(totalSales)}</b>
          </div>
          {reportData.ventasPorMes.length > 0 ? (
            <Bars values={monthlySales} scaleToMax formatValue={(value) => formatMoney(value, 0)} />
          ) : (
            <div className="empty-chart">No hay ventas en el rango seleccionado.</div>
          )}
        </section>
        <section className="panel donut-card">
          <div className="panel-head">
            <div>
              <h2>Merma por producto</h2>
              <p>Total: {formatNumber(totalWaste)} kg</p>
            </div>
          </div>
          <div className="donut-wrap">
            <div className="donut" style={{ background: donutBackground }}>
              <span>
                <b>{wasteRate.toFixed(1)}%</b>
              </span>
            </div>
            <ul>
              {reportData.mermaPorProducto.length === 0 ? (
                <li>Sin mermas registradas</li>
              ) : (
                reportData.mermaPorProducto.map((item, index) => (
                  <li key={item.productoId}>
                    <i
                      style={{
                        background: donutColors[index % donutColors.length],
                      }}
                    />
                    {item.productoNombre}{" "}
                    <b>
                      {totalWaste > 0 ? `${Math.round((item.merma / totalWaste) * 100)}%` : "0%"}
                    </b>
                  </li>
                ))
              )}
            </ul>
          </div>
        </section>
        <section className="panel ranking">
          <div className="panel-head">
            <h2>Rentabilidad por producto</h2>
          </div>
          {reportData.rentabilidadPorProducto.length === 0 ? (
            <div className="empty-ranking">Sin ventas en el periodo.</div>
          ) : (
            reportData.rentabilidadPorProducto.map((item, index) => (
              <div key={item.productoId}>
                <span>{index + 1}</span>
                <b>{item.productoNombre}</b>
                <strong>{item.margen.toFixed(1)}%</strong>
              </div>
            ))
          )}
        </section>
        <section className="panel ranking">
          <div className="panel-head">
            <h2>Mejores proveedores</h2>
          </div>
          {reportData.mejoresProveedores.length === 0 ? (
            <div className="empty-ranking">Sin entregas en el periodo.</div>
          ) : (
            reportData.mejoresProveedores.map((item, index) => (
              <div key={item.proveedorId}>
                <span>{index + 1}</span>
                <b>{item.proveedorNombre}</b>
                <strong>{formatNumber(item.entregado)} kg</strong>
              </div>
            ))
          )}
        </section>
        <section className="panel ranking">
          <div className="panel-head">
            <h2>Mejores clientes</h2>
            <Badge>{reportData.mejoresClientes.length} clientes</Badge>
          </div>
          {reportData.mejoresClientes.length === 0 ? (
            <div className="empty-ranking">Sin compras en el periodo.</div>
          ) : (
            reportData.mejoresClientes.map((item, index) => (
              <div key={item.clienteId}>
                <span>{index + 1}</span>
                <b>{item.clienteNombre}</b>
                <strong>{formatMoney(item.total, 0)}</strong>
              </div>
            ))
          )}
        </section>
      </div>
    </>
  );
}
