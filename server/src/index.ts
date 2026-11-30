import { createAppWithShutdown } from "./app";
import { config } from "./config";
import { logger } from "./lib/logger";

const { startServer, gracefulShutdown } = createAppWithShutdown();

startServer();
logger.info(
  { databaseUrl: config.databaseUrl.replace(/:[^:@/]*@/, ":****@") },
  "Base de datos configurada",
);

const shutdown = (signal: string) => {
  void gracefulShutdown(signal).catch((error: unknown) => {
    logger.error({ error }, "Error durante el apagado del servidor");
    process.exitCode = 1;
  });
};

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));
