import React, { useMemo, useState } from "react";
import { Badge } from "../components/Badge";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { DataTable } from "../components/DataTable";
import { Field } from "../components/Field";
import { Icon } from "../components/Icon";
import { PageTitle } from "../components/PageTitle";
import { Vacio } from "../components/States";
import { mensajeDeError, useStore } from "../store/StoreContext";
import { roleLabels } from "../lib/permissions";
import type { User, UserRole } from "../types";

type UserForm = {
  nombre: string;
  correo: string;
  password: string;
  rol: UserRole;
  proveedorId: string;
  clienteId: string;
};

const emptyForm: UserForm = {
  nombre: "",
  correo: "",
  password: "",
  rol: "vendedor",
  proveedorId: "",
  clienteId: "",
};

export function Users() {
  const { state, currentUser, acciones, guardando } = useStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<UserForm>(emptyForm);
  const [error, setError] = useState("");
  const [confirmUser, setConfirmUser] = useState<User | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const activeAdmins = state.users.filter((user) => user.rol === "admin" && user.activo).length;
  const sortedUsers = useMemo(
    () =>
      [...state.users].sort((a, b) => {
        if (a.activo !== b.activo) return a.activo ? -1 : 1;
        return a.nombre.localeCompare(b.nombre);
      }),
    [state.users],
  );

  const startCreate = () => {
    setEditingId("new");
    setForm(emptyForm);
    setError("");
  };

  const startEdit = (user: User) => {
    setEditingId(user.id);
    setForm({
      nombre: user.nombre,
      correo: user.correo,
      password: "",
      rol: user.rol,
      proveedorId: user.proveedorId ?? "",
      clienteId: user.clienteId ?? "",
    });
    setError("");
  };

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = form.correo.trim().toLowerCase();
    if (!form.nombre.trim() || !email) {
      setError("Nombre y correo son obligatorios.");
      return;
    }
    if (state.users.some((user) => user.correo.toLowerCase() === email && user.id !== editingId)) {
      setError("Ya existe un usuario con ese correo.");
      return;
    }
    if (form.rol === "agricultor" && !form.proveedorId) {
      setError("Selecciona el proveedor del agricultor.");
      return;
    }
    if (form.rol === "cliente" && !form.clienteId) {
      setError("Selecciona el cliente asociado.");
      return;
    }
    if (editingId === "new" && form.password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (editingId !== "new" && form.password && form.password.length < 8) {
      setError("La contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (!editingId) return;

    try {
      const input = {
        nombre: form.nombre.trim(),
        correo: email,
        rol: form.rol,
        proveedorId: form.rol === "agricultor" ? form.proveedorId : undefined,
        clienteId: form.rol === "cliente" ? form.clienteId : undefined,
      };
      if (editingId === "new") {
        await acciones.crearUsuario({ ...input, password: form.password });
      } else {
        const previous = state.users.find((item) => item.id === editingId);
        await acciones.actualizarUsuario(editingId, {
          ...input,
          ...(form.password ? { password: form.password } : {}),
          activo: previous?.activo ?? true,
        });
      }
    } catch (error_) {
      setError(mensajeDeError(error_));
      return;
    }
    setEditingId(null);
    setForm(emptyForm);
    setError("");
  };

  const toggleActive = async (user: User) => {
    if (user.id === currentUser?.id) return;
    if (user.rol === "admin" && user.activo && activeAdmins === 1) return;
    setError("");
    if (user.activo) {
      setConfirmUser(user);
      setConfirmOpen(true);
    } else {
      try {
        await acciones.actualizarUsuario(user.id, { activo: true });
      } catch (error_) {
        setError(mensajeDeError(error_));
      }
    }
  };

  const confirmDesactivar = async () => {
    if (!confirmUser) return;
    setError("");
    try {
      await acciones.desactivarUsuario(confirmUser.id);
      setConfirmUser(null);
      setConfirmOpen(false);
    } catch (error_) {
      setError(mensajeDeError(error_));
    }
  };

  return (
    <>
      <PageTitle
        eyebrow="ADMINISTRACIÓN / SEGURIDAD"
        title="Usuarios y permisos"
        subtitle="Administra accesos, roles y disponibilidad de la plataforma."
        actions={
          <Button icon="plus" onClick={startCreate}>
            Nuevo usuario
          </Button>
        }
      />

      {editingId && (
        <form className="panel form-panel user-form" onSubmit={save}>
          <div className="panel-head">
            <div>
              <h2>{editingId === "new" ? "Crear usuario" : "Editar usuario"}</h2>
              <p>
                {editingId === "new"
                  ? "Define una contraseña inicial de al menos 8 caracteres."
                  : "Deja la contraseña vacía para conservarla."}
              </p>
            </div>
            <button type="button" onClick={() => setEditingId(null)}>
              Cerrar
            </button>
          </div>
          <div className="fields">
            <Field label="Nombre completo">
              <input
                value={form.nombre}
                onChange={(event) => setForm({ ...form, nombre: event.target.value })}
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
            <Field label={editingId === "new" ? "Contraseña inicial" : "Nueva contraseña"}>
              <input
                type="password"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                minLength={8}
                required={editingId === "new"}
                autoComplete="new-password"
              />
            </Field>
            <Field label="Rol">
              <select
                value={form.rol}
                disabled={editingId === currentUser?.id}
                onChange={(event) => {
                  const rol = event.target.value as UserRole;
                  setForm({ ...form, rol, proveedorId: "", clienteId: "" });
                }}
              >
                {(Object.keys(roleLabels) as UserRole[]).map((role) => (
                  <option value={role} key={role}>
                    {roleLabels[role]}
                  </option>
                ))}
              </select>
            </Field>
            {form.rol === "agricultor" && (
              <Field label="Proveedor asociado">
                <select
                  value={form.proveedorId}
                  onChange={(event) => setForm({ ...form, proveedorId: event.target.value })}
                  required
                >
                  <option value="">Selecciona un proveedor</option>
                  {state.suppliers.map((supplier) => (
                    <option value={supplier.id} key={supplier.id}>
                      {supplier.nombre}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {form.rol === "cliente" && (
              <Field label="Cliente asociado">
                <select
                  value={form.clienteId}
                  onChange={(event) => setForm({ ...form, clienteId: event.target.value })}
                  required
                >
                  <option value="">Selecciona un cliente</option>
                  {state.clients.map((client) => (
                    <option value={client.id} key={client.id}>
                      {client.nombre}
                    </option>
                  ))}
                </select>
              </Field>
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
              {guardando ? "Guardando..." : "Guardar usuario"}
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
            <h2>Directorio de usuarios</h2>
            <p>{state.users.filter((user) => user.activo).length} usuarios activos</p>
          </div>
        </div>
        {sortedUsers.length === 0 ? (
          <Vacio
            icono="user"
            titulo="Sin usuarios registrados"
            texto="Crea el primer usuario para dar acceso a la plataforma."
          />
        ) : (
          <DataTable
            heads={["Usuario", "Correo", "Rol", "Vinculación", "Estado", "Acciones"]}
            rows={sortedUsers.map((user) => [
              <b>{user.nombre}</b>,
              user.correo,
              roleLabels[user.rol],
              user.rol === "agricultor"
                ? (state.suppliers.find((supplier) => supplier.id === user.proveedorId)?.nombre ??
                  "Sin proveedor")
                : user.rol === "cliente"
                  ? (state.clients.find((client) => client.id === user.clienteId)?.nombre ??
                    "Sin cliente")
                  : "CampoBodega",
              <Badge tone={user.activo ? "green" : "gray"}>
                {user.activo ? "Activo" : "Desactivado"}
              </Badge>,
              <div className="table-actions">
                <button className="download-link" onClick={() => startEdit(user)}>
                  <Icon name="user" size={16} /> Editar
                </button>
                <Button
                  variant={user.activo ? "danger" : "secondary"}
                  disabled={
                    guardando ||
                    user.id === currentUser?.id ||
                    (user.rol === "admin" && activeAdmins === 1)
                  }
                  onClick={() => void toggleActive(user)}
                >
                  {user.activo ? "Desactivar" : "Reactivar"}
                </Button>
              </div>,
            ])}
          />
        )}
      </section>
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={confirmDesactivar}
        title={`¿Desactivar a ${confirmUser?.nombre}?`}
        description={
          confirmUser
            ? `Esta acción desactivará el acceso de ${confirmUser.correo} al sistema. El usuario no podrá iniciar sesión hasta que sea reactivado.`
            : ""
        }
        confirmLabel="Desactivar"
        cancelLabel="Cancelar"
        destructive
      />
    </>
  );
}
