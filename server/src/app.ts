import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import type { Server } from "node:http";
import helmet from "helmet";
import { ZodError } from "zod";
import { config } from "./config";
import { pool, closePool } from "./db/pool";
import { HttpError } from "./lib/errors";
import { notFoundHandler } from "./lib/validate";
import { createApiRateLimit } from "./middleware/rate-limit";
import { logger } from "./lib/logger";
import authRoutes from "./routes/auth.routes";
import authPublicRoutes from "./routes/auth.public.routes";
import catalogoRoutes from "./routes/catalogo.routes";
import clientesRoutes from "./routes/clientes.routes";
import conteoRoutes from "./routes/conteo.routes";
import cortesRoutes from "./routes/cortes.routes";
import dashboardRoutes from "./routes/dashboard.routes";
import inventarioRoutes from "./routes/inventario.routes";
import lotesRoutes from "./routes/lotes.routes";
import movimientosRoutes from "./routes/movimientos.routes";
import pedidosRoutes from "./routes/pedidos.routes";
import pagosRoutes from "./routes/pagos.routes";
import productosRoutes from "./routes/productos.routes";
import proveedoresRoutes, { pagosProveedoresRouter } from "./routes/proveedores.routes";
import reportesRoutes from "./routes/reportes.routes";
import auditoriaRoutes from "./routes/auditoria.routes";
import usuariosRoutes from "./routes/usuarios.routes";
import ventasRoutes from "./routes/ventas.routes";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin, credentials: true }));
  app.use(express.json({ limit: "1mb" }));

  // Confiar en el proxy (nginx) para obtener la IP real del cliente
  app.set("trust proxy", true);

  // Logging de peticiones HTTP con pino
  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
      const duration = Date.now() - start;
      logger.info(
        {
          req: {
            method: req.method,
            url: req.url,
            headers: req.headers,
            remoteAddress: req.ip,
            user: req.user ? { id: req.user.id, rol: req.user.rol } : undefined,
          },
          res: {
            statusCode: res.statusCode,
          },
          duration: duration,
        },
        "HTTP request",
      );
    });
    next();
  });

  app.get("/health", (_req, res) => {
    res.json({
      ok: true,
      servicio: "campobodega-api",
      version: "1.0.0",
      ambiente: config.nodeEnv,
      fecha: new Date().toISOString(),
    });
  });

  // /ready: verifica que la base de datos esté disponible
  app.get("/ready", async (_req, res) => {
    try {
      await pool.query("SELECT 1");
      res.json({
        ok: true,
        servicio: "campobodega-api",
        ambiente: config.nodeEnv,
        baseDeDatos: "conectada",
        fecha: new Date().toISOString(),
      });
    } catch (error) {
      logger.error({ error }, "Base de datos no disponible");
      res.status(503).json({
        ok: false,
        servicio: "campobodega-api",
        ambiente: config.nodeEnv,
        baseDeDatos: "no disponible",
        fecha: new Date().toISOString(),
      });
    }
  });

  app.use(createApiRateLimit());

  app.use("/auth", authRoutes);
  app.use("/auth", authPublicRoutes);
  app.use("/productos", productosRoutes);
  app.use("/catalogo", catalogoRoutes);
  app.use("/lotes", lotesRoutes);
  app.use("/inventario", inventarioRoutes);
  app.use("/ventas", ventasRoutes);
  app.use("/pagos", pagosRoutes);
  app.use("/pagos-proveedores", pagosProveedoresRouter);
  app.use("/proveedores", proveedoresRoutes);
  app.use("/movimientos", movimientosRoutes);
  app.use("/clientes", clientesRoutes);
  app.use("/conteo", conteoRoutes);
  app.use("/cortes", cortesRoutes);
  app.use("/dashboard", dashboardRoutes);
  app.use("/reportes", reportesRoutes);
  app.use("/auditoria", auditoriaRoutes);
  app.use("/usuarios", usuariosRoutes);
  app.use("/pedidos", pedidosRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

/** Manejador central de errores: nunca filtra detalles internos ni hashes. */
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof HttpError) {
    res.status(error.status).json({
      error: {
        codigo: error.codigo,
        mensaje: error.message,
        ...(error.detalles !== undefined ? { detalles: error.detalles } : {}),
      },
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        codigo: "VALIDATION_ERROR",
        mensaje: "Los datos enviados no son válidos",
        detalles: error.flatten(),
      },
    });
    return;
  }

  logger.error({ error }, "Error no controlado");
  res.status(500).json({
    error: {
      codigo: "INTERNAL_ERROR",
      mensaje: "Ocurrió un error interno en el servidor",
    },
  });
}

export function createAppWithShutdown() {
  const app = createApp();
  let server: Server | undefined;
  let shutdownPromise: Promise<void> | undefined;

  const startServer = (): Server => {
    server = app.listen(config.port, () => {
      logger.info({ puerto: config.port, ambiente: config.nodeEnv }, "Servidor iniciado");
    });
    server.on("error", (error) => {
      logger.error({ error }, "No se pudo iniciar el servidor");
      process.exitCode = 1;
    });
    return server;
  };

  const gracefulShutdown = (signal: string): Promise<void> => {
    if (shutdownPromise) return shutdownPromise;
    logger.info({ señal: signal }, "Recibida señal de apagado, cerrando servidor...");
    shutdownPromise = (async () => {
      if (server) {
        await new Promise<void>((resolve, reject) => {
          server?.close((error) => (error ? reject(error) : resolve()));
        });
      }
      await closePool();
      logger.info("Conexiones a base de datos cerradas");
    })();
    return shutdownPromise;
  };

  return { app, startServer, gracefulShutdown };
}
