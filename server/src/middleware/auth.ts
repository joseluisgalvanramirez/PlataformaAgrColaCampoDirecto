import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config";
import { query } from "../db/pool";
import { forbidden, unauthorized } from "../lib/errors";
import type { AuthUser, JwtPayload, Row } from "../types";

/**
 * Middleware de autenticación JWT.
 * Verifica la firma, la vigencia y que la cuenta siga existiendo y activa.
 */
export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const header = req.header("authorization") ?? "";
    const [scheme, token] = header.split(" ");
    if (scheme?.toLowerCase() !== "bearer" || !token) {
      throw unauthorized("Falta el encabezado Authorization: Bearer <token>");
    }

    let payload: JwtPayload;
    try {
      payload = jwt.verify(token, config.jwtSecret) as JwtPayload;
    } catch {
      throw unauthorized("El token es inválido o ha expirado");
    }

    const result = await query(
      `SELECT id, nombre, correo, rol, activo, proveedor_id, cliente_id
         FROM usuarios
        WHERE id = $1`,
      [payload.sub],
    );
    const row = result.rows[0] as Row | undefined;
    if (!row) throw unauthorized("La cuenta asociada al token ya no existe");
    if (!row.activo) throw forbidden("La cuenta está desactivada");

    req.user = {
      id: String(row.id),
      nombre: String(row.nombre),
      correo: String(row.correo),
      rol: row.rol as AuthUser["rol"],
      proveedorId: row.proveedor_id ? String(row.proveedor_id) : null,
      clienteId: row.cliente_id ? String(row.cliente_id) : null,
    };
    next();
  } catch (error) {
    next(error);
  }
}
