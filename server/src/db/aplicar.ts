import { readFile } from "node:fs/promises";
import path from "node:path";
import type { PoolClient } from "pg";
import { pool } from "./pool";

const schemaPath = path.resolve(__dirname, "../../db/schema.sql");
const seedPath = path.resolve(__dirname, "../../db/dev/seed.sql");

const leer = async (file: string) => readFile(file, "utf8");

/** Aplica `db/schema.sql` (idempotente). */
export async function aplicarEsquema(client?: PoolClient): Promise<void> {
  const sql = await leer(schemaPath);
  if (client) {
    await client.query(sql);
  } else {
    await pool.query(sql);
  }
}

/** Carga `db/dev/seed.sql` (datos de ejemplo para desarrollo). */
export async function cargarSeed(client?: PoolClient): Promise<void> {
  const sql = await leer(path.resolve(__dirname, "../../db/seed.sql"));
  if (client) {
    await client.query(sql);
  } else {
    await pool.query(sql);
  }
}

/** Borra el esquema público y lo vuelve a crear con esquema + seed. */
export async function reiniciarBaseDeDatos(): Promise<void> {
  await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await aplicarEsquema();
  await cargarSeed();
}

export { schemaPath, seedPath };
