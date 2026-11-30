import { type FormEvent, useMemo, useState } from "react";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { DataTable } from "../components/DataTable";
import { Field } from "../components/Field";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { Vacio } from "../components/States";
import { mensajeDeError, useStore } from "../store/StoreContext";
import type { Supplier } from "../types";

type ProveedorForm = {
  nombre: string;
  contacto: string;
  telefono: string;
  ubicacion: string;
  rfc: string;
  tipoPago: "al_recibir" | "consignacion" | "plazo";
};

const emptyForm: ProveedorForm = {
  nombre: "",
  contacto: "",
  telefono: "",
  ubicacion: "",
  rfc: "",
  tipoPago: "consignacion",
};

const tipoPagoLabels: Record<ProveedorForm["tipoPago"], string> = {
  al_recibir: "Al recibir",
  consignacion: "Consignación",
  plazo: "Plazo",
};

export function Proveedores() {
  const { state, acciones, guardando } = useStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProveedorForm>(emptyForm);
  const [error, setError] = useState("");

  const sorted = useMemo(
    () =>
      [...state.suppliers].sort((a, b) => {
        if (a.activo !== b.activo) return a.activo ? -1 : 1;
        return a.nombre.localeCompare(b.nombre);
      }),
    [state.suppliers],
  );

  const startCreate = () => {
    setEditingId("new");
    setForm(emptyForm);
    setError("");
  };

  const startEdit = (supplier: Supplier) => {
    setEditingId(supplier.id);
    setForm({
      nombre: supplier.nombre,
      contacto: supplier.contacto,
      telefono: supplier.telefono,
      ubicacion: "",
      rfc: "",
      tipoPago: supplier.tipoPago,
    });
    setError("");
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.nombre.trim() || !form.contacto.trim() || !form.telefono.trim()) {
      setError("Nombre, contacto y teléfono son obligatorios.");
      return;
    }
    if (!editingId) return;
    try {
      const input = {
        nombre: form.nombre.trim(),
        contacto: form.contacto.trim(),
        telefono: form.telefono.trim(),
        ubicacion: form.ubicacion.trim() || undefined,
        rfc: form.rfc.trim() || undefined,
        tipoPago: form.tipoPago,
      };
      if (editingId === "new") {
        await acciones.crearProveedor(input);
      } else {
        await acciones.actualizarProveedor(editingId, input);
      }
    } catch (caught) {
      setError(mensajeDeError(caught));
      return;
    }
    setEditingId(null);
    setForm(emptyForm);
    setError("");
  };

  const toggleActivo = async (supplier: Supplier) => {
    setError("");
    try {
      await acciones.toggleProveedorActivo(supplier.id, !supplier.activo);
    } catch (caught) {
      setError(mensajeDeError(caught));
    }
  };

  return (
    <>
      <PageTitle
        eyebrow="OPERACIÓN / PROVEEDORES"
        title="Proveedores"
        subtitle="Gestiona a los agricultores y productores que entregan producto a la bodega."
        actions={
          <Button icon="plus" onClick={startCreate}>
            Nuevo proveedor
          </Button>
        }
      />

      {editingId && (
        <form className="panel form-panel" onSubmit={save}>
          <div className="panel-head">
            <div>
              <h2>{editingId === "new" ? "Crear proveedor" : "Editar proveedor"}</h2>
              <p>Registra los datos del proveedor y su forma de pago.</p>
            </div>
            <button type="button" onClick={() => setEditingId(null)}>
              Cerrar
            </button>
          </div>
          <div className="fields">
            <Field label="Nombre del proveedor">
              <input
                value={form.nombre}
                onChange={(event) => setForm({ ...form, nombre: event.target.value })}
                required
              />
            </Field>
            <Field label="Contacto">
              <input
                value={form.contacto}
                onChange={(event) => setForm({ ...form, contacto: event.target.value })}
                required
              />
            </Field>
            <Field label="Teléfono">
              <input
                value={form.telefono}
                onChange={(event) => setForm({ ...form, telefono: event.target.value })}
                required
              />
            </Field>
            <Field label="Ubicación">
              <input
                value={form.ubicacion}
                onChange={(event) => setForm({ ...form, ubicacion: event.target.value })}
              />
            </Field>
            <Field label="RFC (opcional)">
              <input
                value={form.rfc}
                onChange={(event) => setForm({ ...form, rfc: event.target.value })}
              />
            </Field>
            <Field label="Tipo de pago">
              <select
                value={form.tipoPago}
                onChange={(event) =>
                  setForm({ ...form, tipoPago: event.target.value as ProveedorForm["tipoPago"] })
                }
              >
                {Object.entries(tipoPagoLabels).map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="user-form-actions">
            <Button variant="outline" onClick={() => setEditingId(null)}>
              Cancelar
            </Button>
            <Button type="submit" icon="check" disabled={guardando}>
              {guardando ? "Guardando..." : "Guardar proveedor"}
            </Button>
          </div>
        </form>
      )}

      {error && !editingId && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Directorio de proveedores</h2>
            <p>{state.suppliers.filter((s) => s.activo).length} proveedores activos</p>
          </div>
        </div>
        {sorted.length === 0 ? (
          <Vacio
            icono="truck"
            titulo="Sin proveedores registrados"
            texto="Da de alta tu primer proveedor para comenzar a recibir producto."
          />
        ) : (
          <DataTable
            heads={["Nombre", "Contacto", "Teléfono", "Tipo de pago", "Estado", "Acciones"]}
            rows={sorted.map((supplier) => [
              <b>{supplier.nombre}</b>,
              supplier.contacto,
              supplier.telefono,
              tipoPagoLabels[supplier.tipoPago],
              <Badge tone={supplier.activo ? "green" : "gray"}>
                {supplier.activo ? "Activo" : "Desactivado"}
              </Badge>,
              <div className="table-actions">
                <button className="download-link" onClick={() => startEdit(supplier)}>
                  <Icon name="user" size={16} /> Editar
                </button>
                <Button
                  variant={supplier.activo ? "danger" : "secondary"}
                  disabled={guardando}
                  onClick={() => void toggleActivo(supplier)}
                >
                  {supplier.activo ? "Desactivar" : "Reactivar"}
                </Button>
              </div>,
            ])}
          />
        )}
      </section>
    </>
  );
}
