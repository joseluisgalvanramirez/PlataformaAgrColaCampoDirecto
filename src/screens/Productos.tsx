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
import type { Product } from "../types";

type ProductoForm = {
  codigo: string;
  nombre: string;
  categoria: string;
  unidad: string;
  organico: boolean;
  stockMinimo: number;
};

const emptyForm: ProductoForm = {
  codigo: "",
  nombre: "",
  categoria: "",
  unidad: "kg",
  organico: false,
  stockMinimo: 0,
};

export function Productos() {
  const { state, acciones, guardando } = useStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductoForm>(emptyForm);
  const [error, setError] = useState("");

  const sorted = useMemo(
    () =>
      [...state.products].sort((a, b) => {
        if (a.activo !== b.activo) return a.activo ? -1 : 1;
        return a.nombre.localeCompare(b.nombre);
      }),
    [state.products],
  );

  const startCreate = () => {
    setEditingId("new");
    setForm(emptyForm);
    setError("");
  };

  const startEdit = (product: Product) => {
    setEditingId(product.id);
    setForm({
      codigo: product.codigo,
      nombre: product.nombre,
      categoria: product.categoria,
      unidad: product.unidad,
      organico: product.organico,
      stockMinimo: product.stockMinimo,
    });
    setError("");
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.codigo.trim() || !form.nombre.trim() || !form.categoria.trim()) {
      setError("Código, nombre y categoría son obligatorios.");
      return;
    }
    if (!editingId) return;
    try {
      const input = {
        codigo: form.codigo.trim().toUpperCase(),
        nombre: form.nombre.trim(),
        categoria: form.categoria.trim(),
        unidad: form.unidad || "kg",
        organico: form.organico,
        stockMinimo: form.stockMinimo,
      };
      if (editingId === "new") {
        await acciones.crearProducto(input);
      } else {
        await acciones.actualizarProducto(editingId, input);
      }
    } catch (caught) {
      setError(mensajeDeError(caught));
      return;
    }
    setEditingId(null);
    setForm(emptyForm);
    setError("");
  };

  const toggleActivo = async (product: Product) => {
    setError("");
    try {
      await acciones.toggleProductoActivo(product.id, !product.activo);
    } catch (caught) {
      setError(mensajeDeError(caught));
    }
  };

  return (
    <>
      <PageTitle
        eyebrow="OPERACIÓN / PRODUCTOS"
        title="Productos"
        subtitle="Gestiona el catálogo de productos, sus precios y su estado."
        actions={
          <Button icon="plus" onClick={startCreate}>
            Nuevo producto
          </Button>
        }
      />

      {editingId && (
        <form className="panel form-panel" onSubmit={save}>
          <div className="panel-head">
            <div>
              <h2>{editingId === "new" ? "Crear producto" : "Editar producto"}</h2>
              <p>
                Registra los datos del producto. Los precios se configuran en Precios y márgenes.
              </p>
            </div>
            <button type="button" onClick={() => setEditingId(null)}>
              Cerrar
            </button>
          </div>
          <div className="fields">
            <Field label="Código del producto">
              <input
                value={form.codigo}
                onChange={(event) => setForm({ ...form, codigo: event.target.value })}
                required
              />
            </Field>
            <Field label="Nombre del producto">
              <input
                value={form.nombre}
                onChange={(event) => setForm({ ...form, nombre: event.target.value })}
                required
              />
            </Field>
            <Field label="Categoría">
              <input
                value={form.categoria}
                onChange={(event) => setForm({ ...form, categoria: event.target.value })}
                required
              />
            </Field>
            <Field label="Unidad de medida">
              <input
                value={form.unidad}
                onChange={(event) => setForm({ ...form, unidad: event.target.value })}
              />
            </Field>
            <Field label="Orgánico">
              <input
                type="checkbox"
                checked={form.organico}
                onChange={(event) => setForm({ ...form, organico: event.target.checked })}
              />
            </Field>
            <Field label="Stock mínimo">
              <div className="input-unit">
                <input
                  type="number"
                  min={0}
                  value={form.stockMinimo}
                  onChange={(event) =>
                    setForm({ ...form, stockMinimo: Number(event.target.value) || 0 })
                  }
                />
                <span>kg</span>
              </div>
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
              {guardando ? "Guardando..." : "Guardar producto"}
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
            <h2>Catálogo de productos</h2>
            <p>{state.products.filter((p) => p.activo).length} productos activos</p>
          </div>
        </div>
        {sorted.length === 0 ? (
          <Vacio
            icono="box"
            titulo="Sin productos registrados"
            texto="Da de alta tu primer producto para comenzar a operar."
          />
        ) : (
          <DataTable
            heads={[
              "Código",
              "Nombre",
              "Categoría",
              "Unidad",
              "Stock mínimo",
              "Orgánico",
              "Estado",
              "Acciones",
            ]}
            rows={sorted.map((product) => [
              <b>{product.codigo}</b>,
              product.nombre,
              product.categoria,
              product.unidad,
              `${formatMoney(product.stockMinimo, 0)} kg`,
              <Badge tone={product.organico ? "green" : "gray"}>
                {product.organico ? "Sí" : "No"}
              </Badge>,
              <Badge tone={product.activo ? "green" : "gray"}>
                {product.activo ? "Activo" : "Desactivado"}
              </Badge>,
              <div className="table-actions">
                <button className="download-link" onClick={() => startEdit(product)}>
                  <Icon name="user" size={16} /> Editar
                </button>
                <Button
                  variant={product.activo ? "danger" : "secondary"}
                  disabled={guardando}
                  onClick={() => void toggleActivo(product)}
                >
                  {product.activo ? "Desactivar" : "Reactivar"}
                </Button>
              </div>,
            ])}
          />
        )}
      </section>
    </>
  );
}
