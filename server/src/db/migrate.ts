import { readFile } from "node:fs/promises";
import crypto from "node:crypto";
import path from "node:path";
import { Pool } from "pg";

const migrationsDir = path.resolve(__dirname, "../../db/migrations");

const leer = async (file: string) => readFile(file, "utf8");

/** Calcula el checksum SHA-256 del contenido de una migración. */
function checksumDe(sql: string): string {
  return crypto.createHash("sha256").update(sql).digest("hex");
}

/** Obtiene la lista de archivos de migración ordenados por nombre. */
async function listarMigraciones(): Promise<string[]> {
  const { readdir } = await import("node:fs/promises");
  const archivos = await readdir(migrationsDir);
  return archivos.filter((f) => f.endsWith(".sql")).sort();
}

/** Crea un pool de conexión usando la DATABASE_URL del entorno actual. */
function crearPool(): Pool {
  return new Pool({ connectionString: process.env.DATABASE_URL });
}

/** Asegura que la tabla schema_migrations exista con la columna checksum. */
async function asegurarTablaMigraciones(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version       TEXT PRIMARY KEY,
      checksum      TEXT NOT NULL DEFAULT '',
      aplicado_en   TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);
}

/** Aplica las migraciones pendientes dentro de transacciones. */
export async function aplicarMigraciones(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL no está definida");
  }

  const pool = crearPool();
  try {
    await asegurarTablaMigraciones(pool);

    const archivos = await listarMigraciones();

    for (const archivo of archivos) {
      const sql = await leer(path.join(migrationsDir, archivo));
      const checksum = checksumDe(sql);

      const yaAplicado = await pool.query(
        `SELECT version, checksum FROM schema_migrations WHERE version = $1`,
        [archivo],
      );

      if (yaAplicado.rows.length > 0) {
        const registro = yaAplicado.rows[0];
        const checksumExistente = String(registro.checksum ?? "");

        // Si el checksum está vacío (migración aplicada antes de agregar checksums),
        // solo actualizamos el checksum sin volver a ejecutar el SQL
        if (checksumExistente === "" || checksumExistente === checksum) {
          if (checksumExistente === "") {
            await pool.query(`UPDATE schema_migrations SET checksum = $1 WHERE version = $2`, [
              checksum,
              archivo,
            ]);
            console.log(`✓ Checksum actualizado: ${archivo}`);
          }
          continue; // Ya aplicada, saltar
        }

        throw new Error(
          `Migración '${archivo}' ha cambiado desde que se aplicó. ` +
            `Checksum esperado: ${checksumExistente}, actual: ${checksum}. ` +
            "No se puede continuar para garantizar la integridad del esquema.",
        );
      }

      // Ejecutar dentro de una transacción para atomicidad
      await pool.query("BEGIN");
      try {
        await pool.query(sql);
        await pool.query(`INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)`, [
          archivo,
          checksum,
        ]);
        await pool.query("COMMIT");
        console.log(`✓ Migración aplicada: ${archivo}`);
      } catch (error) {
        await pool.query("ROLLBACK");
        throw error;
      }
    }

    console.log(`✓ Todas las migraciones están al día`);
  } finally {
    await pool.end();
  }
}

/** Devuelve la lista de migraciones ya aplicadas. */
export async function obtenerMigracionesAplicadas(): Promise<string[]> {
  const pool = crearPool();
  try {
    await asegurarTablaMigraciones(pool);
    const result = await pool.query(`SELECT version FROM schema_migrations ORDER BY version`);
    return result.rows.map((row) => row.version as string);
  } finally {
    await pool.end();
  }
}

export { leer, checksumDe };

if (require.main === module) {
  aplicarMigraciones()
    .then(() => process.exit(0))
    .catch(async (error: unknown) => {
      console.error("✗ Error al aplicar migraciones:", error);
      process.exitCode = 1;
    });
}
