import path from "node:path";
import { defineConfig } from "vitest/config";
import { resolveTestDatabaseUrl } from "./src/config";

const testDatabaseUrl = resolveTestDatabaseUrl();

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/globalSetup.ts"],
    env: {
      NODE_ENV: "test",
      DATABASE_URL: testDatabaseUrl,
      JWT_SECRET: process.env.JWT_SECRET ?? "campobodega-test-secret",
    },
    // Las pruebas comparten la misma base de datos: se ejecutan de forma secuencial.
    fileParallelism: false,
    pool: "forks",
    poolOptions: {
      forks: { singleFork: true },
    },
    testTimeout: 30000,
    hookTimeout: 60000,
    reporters: ["verbose"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
