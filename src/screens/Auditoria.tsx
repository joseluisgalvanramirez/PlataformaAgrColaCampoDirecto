import { useEffect, useState } from "react";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { DataTable } from "../components/DataTable";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { Vacio } from "../components/States";
import { mensajeDeError } from "../store/StoreContext";
import { api, type AuditoriaDto } from "../api/campobodega";

type AuditoriaRow = AuditoriaDto["datos"][number];

export function Auditoria() {
  const [auditoria, setAuditoria] = useState<AuditoriaRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [filtroAccion, setFiltroAccion] = useState("");
  const [filtroEntidad, setFiltroEntidad] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      params.append("page", String(page));
      params.append("pageSize", String(pageSize));
      if (filtroAccion) params.append("accion", filtroAccion);
      if (filtroEntidad) params.append("entidad", filtroEntidad);

      const data = await api.auditoria(params);
      setAuditoria(data.datos);
      setTotal(data.total);
    } catch (e) {
      setError(mensajeDeError(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [page, pageSize, filtroAccion, filtroEntidad]);

  return (
    <>
      <PageTitle
        eyebrow="ADMINISTRACIÓN / AUDITORÍA"
        title="Auditoría de operaciones"
        subtitle="Historial de acciones administrativas y cambios en el sistema."
        actions={
          <>
            <input
              type="text"
              placeholder="Filtrar por acción"
              value={filtroAccion}
              onChange={(e) => setFiltroAccion(e.target.value)}
              className="table-input"
            />
            <input
              type="text"
              placeholder="Filtrar por entidad"
              value={filtroEntidad}
              onChange={(e) => setFiltroEntidad(e.target.value)}
              className="table-input"
            />
            <Button onClick={load} disabled={loading}>
              {loading ? "Cargando..." : "Refrescar"}
            </Button>
          </>
        }
      />
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <section className="panel">
        <div className="table-summary">
          <span>
            <b>{total}</b> registros de auditoria
          </span>
        </div>
        {auditoria.length === 0 ? (
          <Vacio
            icono="alert"
            titulo={loading ? "Cargando auditoria" : "Sin auditoria registrada"}
            texto={
              loading
                ? "Consultando el historial de operaciones."
                : "No hay eventos de auditoria para mostrar."
            }
          />
        ) : (
          <DataTable
            heads={["Fecha", "Usuario", "Acción", "Entidad", "ID Entidad", "IP"]}
            rows={auditoria.map((a) => [
              new Date(a.creadoEn).toLocaleString("es-MX", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              }),
              a.usuarioNombre,
              a.accion,
              a.entidad,
              a.entidadId ?? "—",
              a.ip ?? "—",
            ])}
          />
        )}
      </section>
      <div className="pagination-controls">
        <Button variant="outline" onClick={() => setPage(page - 1)} disabled={page <= 1}>
          Anterior
        </Button>
        <span>
          Página {page} de {Math.ceil(total / pageSize)}
        </span>
        <Button
          variant="outline"
          onClick={() => setPage(page + 1)}
          disabled={page >= Math.ceil(total / pageSize)}
        >
          Siguiente
        </Button>
      </div>
    </>
  );
}
