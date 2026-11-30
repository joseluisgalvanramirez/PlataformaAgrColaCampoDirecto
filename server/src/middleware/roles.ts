import type { NextFunction, Request, Response } from "express";
import { forbidden, unauthorized } from "../lib/errors";
import type { UserRole } from "../types";

/** Middleware de roles: solo los roles indicados pueden continuar. */
export function allowRoles(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const user = req.user;
    if (!user) {
      next(unauthorized());
      return;
    }
    if (!roles.includes(user.rol)) {
      next(
        forbidden(
          `El rol "${user.rol}" no tiene permisos para esta operación. Roles autorizados: ${roles.join(", ")}`,
        ),
      );
      return;
    }
    next();
  };
}
