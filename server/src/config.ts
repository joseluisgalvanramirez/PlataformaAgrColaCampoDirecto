import "dotenv/config";
import { z } from "zod";

const DEFAULT_DATABASE_URL = "postgres://postgres:postgres@localhost:5432/campobodega";
const DEFAULT_JWT_SECRET = "campobodega-dev-secret-cambiar-en-produccion";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL es requerido").default(DEFAULT_DATABASE_URL),
  DATABASE_URL_TEST: z.string().min(1).optional(),
  JWT_SECRET: z
    .string()
    .min(8, "JWT_SECRET debe tener al menos 8 caracteres")
    .default(DEFAULT_JWT_SECRET),
  PORT: z.coerce.number().int().positive().default(3001),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  PUBLIC_BASE_URL: z.string().url().default("http://localhost:3001"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  // Usuario administrador inicial (requerido en producción)
  ADMIN_EMAIL: z.string().email().optional(),
  ADMIN_PASSWORD: z.string().min(8).optional(),
  // Pagos (opcional: si no se configuran, se usa ManualGateway)
  PAYMENT_PROVIDER: z.enum(["mercadopago", "manual"]).default("manual"),
  MP_ACCESS_TOKEN: z.string().optional(),
  MP_PUBLIC_KEY: z.string().optional(),
  // Facturación (opcional: si no se configura, se usa NullProvider)
  INVOICE_PROVIDER: z.enum(["facturama", "null"]).default("null"),
  FACTURAMA_API_KEY: z.string().optional(),
  FACTURAMA_API_SECRET: z.string().optional(),
  // SMTP para restablecimiento de contraseña (opcional)
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.string().email().optional(),
  // Seguridad de cuentas
  MAX_INTENTOS_FALLIDOS: z.coerce.number().int().positive().default(5),
  BLOQUEO_MINUTOS: z.coerce.number().int().positive().default(30),
  // Observabilidad
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  // Zona horaria del servidor (afecta hoy(), ahora(), y el corte de fechas de DATE)
  TIMEZONE: z.string().default("America/Mexico_City"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Configuración inválida:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const env = parsed.data;

if (env.NODE_ENV === "production") {
  const erroresProduccion: string[] = [];
  if (env.JWT_SECRET === DEFAULT_JWT_SECRET || env.JWT_SECRET.length < 32) {
    erroresProduccion.push(
      "JWT_SECRET debe ser distinto del valor por defecto y tener al menos 32 caracteres",
    );
  }
  if (env.DATABASE_URL === DEFAULT_DATABASE_URL) {
    erroresProduccion.push(
      "DATABASE_URL debe apuntar a la base de datos de producción, no al valor por defecto",
    );
  }
  // CORS_ORIGIN no debe ser "*" en producción
  if (env.CORS_ORIGIN === "*") {
    erroresProduccion.push(
      "CORS_ORIGIN no puede ser '*' en producción. Especifica el dominio exacto del frontend.",
    );
  }
  // ADMIN_EMAIL es requerido en producción para crear el administrador inicial
  if (!env.ADMIN_EMAIL) {
    erroresProduccion.push(
      "ADMIN_EMAIL es requerido en producción para crear el administrador inicial",
    );
  }
  if (!env.ADMIN_PASSWORD) {
    erroresProduccion.push(
      "ADMIN_PASSWORD es requerido en producción para crear el administrador inicial",
    );
  }
  if (erroresProduccion.length > 0) {
    console.error(`Configuración de producción inválida: ${erroresProduccion.join("; ")}`);
    process.exit(1);
  }
}

/** 8 horas, en segundos. */
export const JWT_EXPIRES_IN_SECONDS = 8 * 60 * 60;

export const config = {
  port: env.PORT,
  databaseUrl: env.DATABASE_URL,
  jwtSecret: env.JWT_SECRET,
  jwtExpiresInSeconds: JWT_EXPIRES_IN_SECONDS,
  corsOrigin: env.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  publicBaseUrl: env.PUBLIC_BASE_URL,
  nodeEnv: env.NODE_ENV,
  isTest: env.NODE_ENV === "test",
  // Usuario administrador inicial
  adminEmail: env.ADMIN_EMAIL,
  adminPassword: env.ADMIN_PASSWORD,
  // Pagos
  paymentProvider: env.PAYMENT_PROVIDER,
  mercadoPagoAccessToken: env.MP_ACCESS_TOKEN,
  mercadoPagoPublicKey: env.MP_PUBLIC_KEY,
  // Facturación
  invoiceProvider: env.INVOICE_PROVIDER,
  facturamaApiKey: env.FACTURAMA_API_KEY,
  facturamaApiSecret: env.FACTURAMA_API_SECRET,
  // SMTP para restablecimiento de contraseña
  smtpHost: env.SMTP_HOST,
  smtpPort: env.SMTP_PORT,
  smtpUser: env.SMTP_USER,
  smtpPassword: env.SMTP_PASSWORD,
  smtpFrom: env.SMTP_FROM,
  // Seguridad de cuentas
  maxIntentosFallidos: env.MAX_INTENTOS_FALLIDOS,
  bloqueoMinutos: env.BLOQUEO_MINUTOS,
  // Observabilidad
  logLevel: env.LOG_LEVEL,
  // Zona horaria
  timezone: env.TIMEZONE,
};

/**
 * URL de la base de datos usada por las pruebas.
 * Si no se define DATABASE_URL_TEST se deriva de DATABASE_URL usando el sufijo `_test`.
 */
export function resolveTestDatabaseUrl(): string {
  if (env.DATABASE_URL_TEST) return env.DATABASE_URL_TEST;
  try {
    const url = new URL(env.DATABASE_URL);
    const database = url.pathname.replace(/^\//, "") || "campobodega";
    url.pathname = `/${database}_test`;
    return url.toString();
  } catch {
    return "postgres://postgres:postgres@localhost:5432/campobodega_test";
  }
}
