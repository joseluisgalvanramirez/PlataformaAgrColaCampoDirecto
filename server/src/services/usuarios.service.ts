import bcrypt from "bcrypt";
import { query, withTransaction } from "../db/pool";
import { notFound, unprocessable } from "../lib/errors";
import { usuarioPublico } from "../lib/serialize";
import { registrarAuditoria } from "./auditoria.service";
import type { AuthUser, Row, UserRole } from "../types";

export interface CrearUsuarioInput {
  nombre: string;
  correo: string;
  password: string;
  rol: UserRole;
  proveedorId?: string;
  clienteId?: string;
  activo?: boolean;
}

export interface ActualizarUsuarioInput {
  nombre?: string;
  correo?: string;
  password?: string;
  rol?: UserRole;
  proveedorId?: string;
  clienteId?: string;
  activo?: boolean;
}

const columnasUsuario = `
  id, nombre, correo, rol, activo, proveedor_id, cliente_id, creado_en
`;

export async function listarUsuarios() {
  const result = await query(
    `SELECT ${columnasUsuario} FROM usuarios ORDER BY activo DESC, nombre`,
  );
  return result.rows.map(usuarioPublico);
}

export async function obtenerUsuario(id: string) {
  const result = await query(`SELECT ${columnasUsuario} FROM usuarios WHERE id = $1`, [id]);
  const usuario = result.rows[0] as Row | undefined;
  if (!usuario) throw notFound("El usuario no existe");
  return usuarioPublico(usuario);
}

export async function crearUsuario(input: CrearUsuarioInput): Promise<Row> {
  const correo = input.correo.trim().toLowerCase();
  const existe = await query(`SELECT id FROM usuarios WHERE lower(correo) = $1`, [correo]);
  if (existe.rows.length > 0) throw unprocessable("Ya existe un usuario con ese correo");

  const passwordHash = await bcrypt.hash(input.password, 10);
  const result = await query(
    `INSERT INTO usuarios (nombre, correo, password_hash, rol, proveedor_id, cliente_id, activo)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     RETURNING ${columnasUsuario}`,
    [
      input.nombre.trim(),
      correo,
      passwordHash,
      input.rol,
      input.rol === "agricultor" ? (input.proveedorId ?? null) : null,
      input.rol === "cliente" ? (input.clienteId ?? null) : null,
      input.activo ?? true,
    ],
  );
  return usuarioPublico(result.rows[0] as Row);
}

export async function actualizarUsuario(id: string, input: ActualizarUsuarioInput): Promise<Row> {
  const actual = await query(`SELECT ${columnasUsuario} FROM usuarios WHERE id = $1`, [id]);
  const usuario = actual.rows[0] as Row | undefined;
  if (!usuario) throw notFound("El usuario no existe");

  if (input.correo) {
    const correo = input.correo.trim().toLowerCase();
    const existe = await query(`SELECT id FROM usuarios WHERE lower(correo) = $1 AND id <> $2`, [
      correo,
      id,
    ]);
    if (existe.rows.length > 0) throw unprocessable("Ya existe un usuario con ese correo");
  }

  const rol = input.rol ?? (usuario.rol as UserRole);
  const proveedorId =
    rol === "agricultor" ? (input.proveedorId ?? usuario.proveedor_id ?? null) : null;
  const clienteId = rol === "cliente" ? (input.clienteId ?? usuario.cliente_id ?? null) : null;

  if (rol === "agricultor" && !proveedorId) {
    throw unprocessable("Un usuario agricultor debe tener un proveedor asignado");
  }
  if (rol === "cliente" && !clienteId) {
    throw unprocessable("Un usuario cliente debe tener un cliente asignado");
  }

  const passwordHash = input.password ? await bcrypt.hash(input.password, 10) : null;

  const result = await query(
    `UPDATE usuarios
        SET nombre = $2,
            correo = $3,
            rol = $4,
            proveedor_id = $5,
            cliente_id = $6,
            activo = $7,
            password_hash = COALESCE($8, password_hash)
      WHERE id = $1
      RETURNING ${columnasUsuario}`,
    [
      id,
      input.nombre?.trim() ?? usuario.nombre,
      input.correo?.trim().toLowerCase() ?? usuario.correo,
      rol,
      proveedorId,
      clienteId,
      input.activo ?? Boolean(usuario.activo),
      passwordHash,
    ],
  );
  return usuarioPublico(result.rows[0] as Row);
}

/** Desactiva (baja lógica) a un usuario. Nunca se borra físicamente. */
export async function desactivarUsuario(id: string, usuarioActual: AuthUser): Promise<Row> {
  if (id === usuarioActual.id) {
    throw unprocessable("No puedes desactivar tu propia cuenta");
  }
  return withTransaction(async (client) => {
    const result = await client.query(
      `SELECT ${columnasUsuario} FROM usuarios WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const usuario = result.rows[0] as Row | undefined;
    if (!usuario) throw notFound("El usuario no existe");

    if (usuario.rol === "admin" && usuario.activo) {
      const admins = await client.query(
        `SELECT COUNT(*)::int AS total FROM usuarios WHERE rol = 'admin' AND activo = TRUE`,
      );
      if (Number(admins.rows[0].total) <= 1) {
        throw unprocessable("No se puede desactivar al único administrador activo");
      }
    }

    const actualizado = await client.query(
      `UPDATE usuarios SET activo = FALSE WHERE id = $1 RETURNING ${columnasUsuario}`,
      [id],
    );
    await registrarAuditoria({
      usuarioId: usuarioActual.id,
      accion: "desactivar_usuario",
      entidad: "usuario",
      entidadId: id,
      despues: {
        nombre: usuario.nombre,
        correo: usuario.correo,
        rol: usuario.rol,
        activo: false,
      },
    });
    return usuarioPublico(actualizado.rows[0] as Row);
  });
}
