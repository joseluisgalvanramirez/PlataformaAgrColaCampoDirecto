import { type FormEvent, useMemo, useState } from "react";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { DataTable } from "../components/DataTable";
import { Field } from "../components/Field";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { Vacio } from "../components/States";
import { formatMoney } from "../lib/domain";
import { mensajeDeError, useStore } from "../store/StoreContext";
import type { Client } from "../types";

type ClienteForm = {
  nombre: string;
  rfc: string;
  tipo: "mayorista" | "restaurante" | "publico";
  telefono: string;
  correo: string;
  creditoAutorizado: boolean;
  limiteCredito: number;
  diasCredito: number;
};

const emptyForm: ClienteForm = {
  nombre: "",
  rfc: "",
  tipo: "publico",
  telefono: "",
  correo: "",
  creditoAutorizado: false,
  limiteCredito: 0,
  diasCredito: 0,
};

const tipoLabels: Record<ClienteForm["tipo"], string> = {
  mayorista: "Mayorista",
  restaurante: "Restaurante",
  publico: "Público",
};

export function Clientes() {
  const { state, currentUser, acciones, guardando } = useStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ClienteForm>(emptyForm);
  const [error, setError] = useState("");

  const sorted = useMemo(
    () =>
      [...state.clients].sort((a, b) => {
        if (a.activo !== b.activo) return a.activo ? -1 : 1;
        return a.nombre.localeCompare(b.nombre);
      }),
    [state.clients],
  );

  const startCreate = () => {
    setEditingId("new");
    setForm(emptyForm);
    setError("");
  };

  const startEdit = (client: Client) => {
    setEditingId(client.id);
    setForm({
      nombre: client.nombre,
      rfc: client.rfc,
      tipo: client.tipo,
      telefono: "",
      correo: "",
      creditoAutorizado: client.creditoAutorizado,
      limiteCredito: client.limiteCredito,
      diasCredito: client.diasCredito,
    });
    setError("");
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.nombre.trim() || !form.rfc.trim() || !form.correo.trim()) {
      setError("Nombre, RFC y correo son obligatorios.");
      return;
    }
    if (form.creditoAutorizado && currentUser?.rol !== "admin") {
      setError("Solo el administrador puede autorizar crédito.");
      return;
    }
    if (!editingId) return;
    try {
      const input = {
        nombre: form.nombre.trim(),
        rfc: form.rfc.trim().toUpperCase(),
        tipo: form.tipo,
        telefono: form.telefono.trim(),
        correo: form.correo.trim(),
        creditoAutorizado: form.creditoAutorizado,
        limiteCredito: form.limiteCredito,
        diasCredito: form.diasCredito,
      };
      if (editingId === "new") {
        await acciones.crearCliente(input);
      } else {
        await acciones.actualizarCliente(editingId, input);
      }
    } catch (caught) {
      setError(mensajeDeError(caught));
      return;
    }
    setEditingId(null);
    setForm(emptyForm);
    setError("");
  };

  const toggleActivo = async (client: Client) => {
    setError("");
    try {
      await acciones.toggleClienteActivo(client.id, !client.activo);
    } catch (caught) {
      setError(mensajeDeError(caught));
    }
  };

  return (
    <>
      <PageTitle
        eyebrow="FINANZAS / CLIENTES"
        title="Clientes"
        subtitle="Gestiona la cartera de clientes, su crédito y su estado de cuenta."
        actions={
          <Button icon="plus" onClick={startCreate}>
            Nuevo cliente
          </Button>
        }
      />

      {editingId && (
        <form className="panel form-panel" onSubmit={save}>
          <div className="panel-head">
            <div>
              <h2>{editingId === "new" ? "Crear cliente" : "Editar cliente"}</h2>
              <p>Registra los datos fiscales y las condiciones de crédito del cliente.</p>
            </div>
            <button type="button" onClick={() => setEditingId(null)}>
              Cerrar
            </button>
          </div>
          <div className="fields">
            <Field label="Nombre del cliente">
              <input
                value={form.nombre}
                onChange={(event) => setForm({ ...form, nombre: event.target.value })}
                required
              />
            </Field>
            <Field label="RFC">
              <input
                value={form.rfc}
                onChange={(event) => setForm({ ...form, rfc: event.target.value })}
                required
              />
            </Field>
            <Field label="Tipo">
              <select
                value={form.tipo}
                onChange={(event) =>
                  setForm({ ...form, tipo: event.target.value as ClienteForm["tipo"] })
                }
              >
                {Object.entries(tipoLabels).map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Teléfono">
              <input
                value={form.telefono}
                onChange={(event) => setForm({ ...form, telefono: event.target.value })}
                required
              />
            </Field>
            <Field label="Correo electrónico">
              <input
                type="email"
                value={form.correo}
                onChange={(event) => setForm({ ...form, correo: event.target.value })}
                required
              />
            </Field>
            <Field label="Crédito autorizado">
              <input
                type="checkbox"
                checked={form.creditoAutorizado}
                onChange={(event) => setForm({ ...form, creditoAutorizado: event.target.checked })}
              />
              {currentUser?.rol !== "admin" && (
                <span style={{ fontSize: "0.85rem", color: "#666" }}>
                  (Solo el administrador puede autorizar crédito)
                </span>
              )}
            </Field>
            {form.creditoAutorizado && (
              <>
                <Field label="Límite de crédito">
                  <div className="input-unit prefix">
                    <span>$</span>
                    <input
                      type="number"
                      min={0}
                      value={form.limiteCredito}
                      onChange={(event) =>
                        setForm({ ...form, limiteCredito: Number(event.target.value) || 0 })
                      }
                    />
                  </div>
                </Field>
                <Field label="Días de crédito">
                  <input
                    type="number"
                    min={0}
                    value={form.diasCredito}
                    onChange={(event) =>
                      setForm({ ...form, diasCredito: Number(event.target.value) || 0 })
                    }
                  />
                </Field>
              </>
            )}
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
              {guardando ? "Guardando..." : "Guardar cliente"}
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
            <h2>Directorio de clientes</h2>
            <p>{state.clients.filter((c) => c.activo).length} clientes activos</p>
          </div>
        </div>
        {sorted.length === 0 ? (
          <Vacio
            icono="user"
            titulo="Sin clientes registrados"
            texto="Da de alta tu primer cliente para comenzar a vender."
          />
        ) : (
          <DataTable
            heads={["Nombre", "RFC", "Tipo", "Crédito", "Límite", "Estado", "Acciones"]}
            rows={sorted.map((client) => [
              <b>{client.nombre}</b>,
              client.rfc,
              tipoLabels[client.tipo],
              client.creditoAutorizado ? "Autorizado" : "Sin crédito",
              client.creditoAutorizado ? formatMoney(client.limiteCredito) : "—",
              <Badge tone={client.activo ? "green" : "gray"}>
                {client.activo ? "Activo" : "Desactivado"}
              </Badge>,
              <div className="table-actions">
                <button className="download-link" onClick={() => startEdit(client)}>
                  <Icon name="user" size={16} /> Editar
                </button>
                <Button
                  variant={client.activo ? "danger" : "secondary"}
                  disabled={guardando}
                  onClick={() => void toggleActivo(client)}
                >
                  {client.activo ? "Desactivar" : "Reactivar"}
                </Button>
              </div>,
            ])}
          />
        )}
      </section>
    </>
  );
}
