import bcrypt from "bcrypt";
import { config } from "../config";
import { closePool, pool } from "./pool";

async function main() {
  if (config.nodeEnv === "development") {
    throw new Error(
      "db:bootstrap es solo para producción. Usa `pnpm db:seed:dev` para cargar datos de ejemplo en desarrollo.",
    );
  }

  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    throw new Error(
      "ADMIN_EMAIL y ADMIN_PASSWORD son requeridos en producción. " +
        "Ejemplo: ADMIN_EMAIL=admin@empresa.com ADMIN_PASSWORD=Cambiar123#",
    );
  }

  const passwordHash = await bcrypt.hash(adminPassword, 10);

  const existente = await pool.query(`SELECT id FROM usuarios WHERE lower(correo) = $1`, [
    adminEmail.toLowerCase(),
  ]);
  if (existente.rows.length > 0) {
    console.log(`✓ El administrador ${adminEmail} ya existe (idempotente)`);
    await closePool();
    return;
  }

  await pool.query(
    `INSERT INTO usuarios (id, nombre, correo, password_hash, rol, activo, creado_en, actualizado_en, password_cambiado_en)
     VALUES ($1, $2, $3, $4, 'admin', TRUE, now(), now(), null)
     RETURNING id, nombre, correo, rol, activo`,
    [crypto.randomUUID(), "Administrador", adminEmail.toLowerCase(), passwordHash],
  );

  console.log(`✓ Administrador creado: ${adminEmail}`);
  console.log("  Contraseña temporal: (la proporcionada en ADMIN_PASSWORD)");
  console.log("  Deberá cambiarla en el primer inicio de sesión");
}

main()
  .then(() => closePool())
  .catch(async (error) => {
    console.error("✗ Error en el bootstrap de producción:", error);
    await closePool();
    process.exit(1);
  });
