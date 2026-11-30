import type { NextFunction, Request, Response } from "express";
import { ZodError, type ZodSchema } from "zod";
import { HttpError, badRequest } from "./errors";

type Schemas = {
  body?: ZodSchema;
  params?: ZodSchema;
  query?: ZodSchema;
};

/**
 * Valida y normaliza body / params / query con zod.
 * Ante datos inválidos responde 400 con el detalle de los campos con error.
 */
export function validate(schemas: Schemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.body) req.body = schemas.body.parse(req.body ?? {});
      if (schemas.params) req.params = schemas.params.parse(req.params ?? {});
      if (schemas.query) req.query = schemas.query.parse(req.query ?? {});
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        next(badRequest("Los datos enviados no son válidos", error.flatten()));
        return;
      }
      next(error);
    }
  };
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new HttpError(404, "NOT_FOUND", `Ruta no encontrada: ${req.method} ${req.originalUrl}`));
}
