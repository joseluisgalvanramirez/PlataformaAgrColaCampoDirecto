import { config } from "../config";
import { reiniciarBaseDeDatos } from "./aplicar";
import { closePool } from "./pool";

async function main() {
  if (config.nodeEnv === "production") {
    throw new Error("db:reset no puede ejecutarse en producción");
  }

  await reiniciarBaseDeDatos();
  console.log("✓ Base de datos reiniciada: esquema + datos de ejemplo para desarrollo");
  console.log(`  Base de datos: ${config.databaseUrl.replace(/:[^:@/]*@/, ":****@")}`);
}

main()
  .then(() => closePool())
  .catch(async (error) => {
    console.error("✗ Error al reiniciar la base de datos:", error);
    await closePool();
    process.exit(1);
  });
