import pino from "pino";
import type { IncomingMessage, ServerResponse } from "node:http";
import { config } from "../config";

const isProduction = config.nodeEnv === "production";
const isTest = config.nodeEnv === "test";
type LoggedRequest = IncomingMessage & {
  ip?: string;
  user?: { id: string; rol: string };
};

const transport =
  !isTest && !isProduction
    ? {
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "yyyy-mm-dd HH:MM:ss.l",
          ignore: "pid,hostname",
        },
      }
    : undefined;

export const logger = pino({
  level: isTest ? "silent" : config.logLevel,
  transport,
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: ["req.headers.authorization", "res.headers.authorization", "password"],
  serializers: {
    req: (req: LoggedRequest) => ({
      method: req.method,
      url: req.url,
      headers: req.headers,
      remoteAddress: req.ip,
      user: req.user ? { id: req.user.id, rol: req.user.rol } : undefined,
    }),
    res: (res: ServerResponse) => ({
      statusCode: res.statusCode,
    }),
  },
});

export const loggerError = pino({
  level: "error",
  transport,
  timestamp: pino.stdTimeFunctions.isoTime,
});
