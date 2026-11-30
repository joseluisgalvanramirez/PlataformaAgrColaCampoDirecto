import { test, expect } from "@playwright/test";

const ADMIN_EMAIL = "admin@campo.mx";
const ADMIN_PASSWORD = "1234";
const ALMACEN_EMAIL = "almacen@campo.mx";
const CAJA_EMAIL = "caja@campo.mx";
const VENTAS_EMAIL = "ventas@campo.mx";
const AGRICULTOR_EMAIL = "agricultor@campo.mx";
const CLIENTE_EMAIL = "cliente@campo.mx";

async function login(page: Page, email: string, password = "1234") {
  await page.goto("/login");
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Entrar a mi cuenta" }).click();
  await expect(page.locator(".workspace, .client-shell")).toBeVisible();
}

test.describe("E2E - Funcionalidad básica de CampoBodega", () => {
  test("El servidor de la API responde en /health", async ({ page }) => {
    const respuesta = await page.request.get("http://localhost:3001/health");
    expect(respuesta.status()).toBe(200);
    const body = await respuesta.json();
    expect(body.ok).toBe(true);
  });

  test("El frontend carga correctamente", async ({ page }) => {
    const respuesta = await page.request.get("http://localhost:5173");
    expect(respuesta.status()).toBe(200);
  });

  test("Login de administrador funciona", async ({ page }) => {
    const respuesta = await page.request.post("http://localhost:3001/auth/login", {
      data: {
        correo: "admin@campo.mx",
        password: "1234",
      },
    });
    expect(respuesta.status()).toBe(200);
    const body = await respuesta.json();
    expect(body.token).toBeTruthy();
    expect(body.usuario.correo).toBe("admin@campo.mx");
    expect(body.usuario.rol).toBe("admin");
  });

  test("Login de almacén funciona", async ({ page }) => {
    const respuesta = await page.request.post("http://localhost:3001/auth/login", {
      data: {
        correo: "almacen@campo.mx",
        password: "1234",
      },
    });
    expect(respuesta.status()).toBe(200);
    const body = await respuesta.json();
    expect(body.token).toBeTruthy();
    expect(body.usuario.correo).toBe("almacen@campo.mx");
    expect(body.usuario.rol).toBe("almacenista");
  });

  test("Login de cajero funciona", async ({ page }) => {
    const respuesta = await page.request.post("http://localhost:3001/auth/login", {
      data: {
        correo: "caja@campo.mx",
        password: "1234",
      },
    });
    expect(respuesta.status()).toBe(200);
    const body = await respuesta.json();
    expect(body.token).toBeTruthy();
    expect(body.usuario.correo).toBe("caja@campo.mx");
    expect(body.usuario.rol).toBe("cajero");
  });

  test("Login de vendedor funciona", async ({ page }) => {
    const respuesta = await page.request.post("http://localhost:3001/auth/login", {
      data: {
        correo: "ventas@campo.mx",
        password: "1234",
      },
    });
    expect(respuesta.status()).toBe(200);
    const body = await respuesta.json();
    expect(body.token).toBeTruthy();
    expect(body.usuario.correo).toBe("ventas@campo.mx");
    expect(body.usuario.rol).toBe("vendedor");
  });

  test("Login de agricultor funciona", async ({ page }) => {
    const respuesta = await page.request.post("http://localhost:3001/auth/login", {
      data: {
        correo: "agricultor@campo.mx",
        password: "1234",
      },
    });
    expect(respuesta.status()).toBe(200);
    const body = await respuesta.json();
    expect(body.token).toBeTruthy();
    expect(body.usuario.correo).toBe("agricultor@campo.mx");
    expect(body.usuario.rol).toBe("agricultor");
  });

  test("Login de cliente funciona", async ({ page }) => {
    const respuesta = await page.request.post("http://localhost:3001/auth/login", {
      data: {
        correo: "cliente@campo.mx",
        password: "1234",
      },
    });
    expect(respuesta.status()).toBe(200);
    const body = await respuesta.json();
    expect(body.token).toBeTruthy();
    expect(body.usuario.correo).toBe("cliente@campo.mx");
    expect(body.usuario.rol).toBe("cliente");
  });

  test("Página de login carga correctamente", async ({ page }) => {
    await page.goto("/login");
    await expect(page).toHaveURL("/login");
    await expect(page.getByRole("heading", { name: "Inicia sesión" })).toBeVisible();
    await expect(page.getByLabel("Correo electrónico")).toBeVisible();
    await expect(page.getByLabel("Contraseña")).toBeVisible();
  });
});
