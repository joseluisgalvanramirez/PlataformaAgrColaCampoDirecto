import { Client } from "pg";
import { aplicarMigraciones } from "../src/db/migrate";
import { resolveTestDatabaseUrl } from "../src/config";

/**
 * Prepara la base de datos de pruebas:
 * 1. Recrea la base de datos desde cero (estado limpio para CI).
 * 2. Aplica todas las migraciones dentro de transacciones.
 */
export default async function setup() {
  const testUrl = resolveTestDatabaseUrl();
  const dbName = testUrl.split("/").pop()!; // campobodega_test
  const adminUrl = testUrl.replace(/_test$/, ""); // campobodega

  // Recrear la base de datos desde cero
  const admin = new Client({ connectionString: adminUrl });
  await admin.connect();
  try {
    await admin.query(
      `SELECT pg_terminate_backend(pid)
       FROM pg_stat_activity
       WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [dbName],
    );
    await admin.query(`DROP DATABASE IF EXISTS "${dbName}"`);
    await admin.query(`CREATE DATABASE "${dbName}"`);
    console.log(`[tests] Base de datos recreada: ${testUrl}`);
  } finally {
    await admin.end();
  }

  // Forzar DATABASE_URL a la base de prueba para que aplicarMigraciones use el pool correcto
  process.env.DATABASE_URL = testUrl;

  // Aplicar migraciones
  await aplicarMigraciones();
  console.log(`[tests] Esquema listo en ${testUrl}`);
}
