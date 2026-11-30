import type { NextFunction, Request, RequestHandler, Response } from "express";

/**
 * Envuelve handlers async para que los errores lleguen al middleware de errores
 * (Express 4 no captura promesas rechazadas por sí solo).
 */
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
