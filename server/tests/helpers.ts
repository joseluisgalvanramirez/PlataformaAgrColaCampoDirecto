import bcrypt from "bcrypt";
import request from "supertest";
import { createApp } from "../src/app";
import { pool } from "../src/db/pool";
import { fijarFecha, limpiarFechaFija, hoy as hoyFunc } from "../src/lib/reloj";
import { addDays } from "../src/lib/serialize";

export const app = createApp();
export const PASSWORD = "TestPass123!";
export { hoyFunc as hoy };

export function fechaHoy(): string {
  return hoyFunc();
}

export function establecerFecha(fecha: string): void {
  fijarFecha(fecha);
}

export function limpiarFecha(): void {
  limpiarFechaFija();
}

export const IDS = {
  proveedor: "a1111111-1111-4111-8111-111111111111",
  cliente: "b2222222-2222-4222-8222-222222222222",
  clienteSinCredito: "c3333333-3333-4333-8333-333333333333",
  clienteRestaurante: "d3333333-3333-4333-8333-333333333333",
  producto: "d4444444-4444-4444-8444-444444444444",
  admin: "e5555555-5555-4555-8555-555555555555",
  almacenista: "f6666666-6666-4666-8666-666666666666",
  cajero: "a7777777-7777-4777-8777-777777777777",
  vendedor: "d7777777-7777-4777-8777-777777777777",
  usuarioCliente: "b8888888-8888-4888-8888-888888888888",
  agricultor: "c9999999-9999-4999-8999-999999999999",
};

export const CORREOS = {
  admin: "admin@test.mx",
  almacenista: "almacen@test.mx",
  cajero: "caja@test.mx",
  vendedor: "ventas@test.mx",
  cliente: "cliente@test.mx",
  agricultor: "agricultor@test.mx",
};

export async function resetDb() {
  await pool.query(
    `TRUNCATE TABLE
       login_intentos_fallidos, pedidos, cortes_caja, movimientos, pagos_proveedores, pagos_clientes,
       detalle_venta, ventas, lotes, precios, productos, usuarios, clientes, proveedores
     RESTART IDENTITY CASCADE`,
  );
}

/** Datos mínimos para operar: proveedor, clientes, producto con precios y usuarios. */
export async function seedFixtures() {
  const hash = await bcrypt.hash(PASSWORD, 10);

  await pool.query(
    `INSERT INTO proveedores (id, codigo, nombre, contacto, telefono, tipo_pago)
     VALUES ($1,'PROV-T','Finca Test','Juan Test','555 000 0000','consignacion')`,
    [IDS.proveedor],
  );

  await pool.query(
    `INSERT INTO clientes (id, codigo, nombre, rfc, tipo, limite_credito, dias_credito, credito_autorizado)
     VALUES ($1,'CLI-T','Cliente Test','TST000000AA1','mayorista',100000,15,TRUE),
            ($2,'CLI-S','Cliente Sin Credito','TST000000BB1','publico',10000,7,FALSE),
            ($3,'CLI-OCASO','Restaurante Ocaso','ROC190823AB1','restaurante',50000,15,TRUE)`,
    [IDS.cliente, IDS.clienteSinCredito, IDS.clienteRestaurante],
  );

  await pool.query(
    `INSERT INTO productos (id, codigo, nombre, categoria, unidad, organico, stock_minimo)
     VALUES ($1,'AGU-0426','Aguacate Hass','Frutas','kg',TRUE,50)`,
    [IDS.producto],
  );

  await pool.query(
    `INSERT INTO precios (producto_id, calidad, precio_compra, precio_venta, precio_mayoreo, precio_restaurante)
     VALUES ($1,'primera',20,50,45,48)`,
    [IDS.producto],
  );

  await pool.query(
    `INSERT INTO usuarios (id, nombre, correo, password_hash, rol, proveedor_id, cliente_id)
     VALUES ($1,'Admin Test',$2,$3,'admin',NULL,NULL),
            ($4,'Almacen Test',$5,$3,'almacenista',NULL,NULL),
            ($6,'Cajero Test',$7,$3,'cajero',NULL,NULL),
            ($14,'Vendedor Test',$15,$3,'vendedor',NULL,NULL),
            ($8,'Cliente Test',$9,$3,'cliente',NULL,$10),
            ($11,'Agricultor Test',$12,$3,'agricultor',$13,NULL)`,
    [
      IDS.admin,
      CORREOS.admin,
      hash,
      IDS.almacenista,
      CORREOS.almacenista,
      IDS.cajero,
      CORREOS.cajero,
      IDS.usuarioCliente,
      CORREOS.cliente,
      IDS.cliente,
      IDS.agricultor,
      CORREOS.agricultor,
      IDS.proveedor,
      IDS.vendedor,
      CORREOS.vendedor,
    ],
  );
}

export async function resetYSeed() {
  await resetDb();
  await seedFixtures();
}

/** Inicia sesión y devuelve el token JWT. */
export async function tokenDe(correo: string, password = PASSWORD): Promise<string> {
  const respuesta = await request(app).post("/auth/login").send({ correo, password });
  if (respuesta.status !== 200) {
    throw new Error(
      `No se pudo iniciar sesión con ${correo}: ${respuesta.status} ${JSON.stringify(respuesta.body)}`,
    );
  }
  return respuesta.body.token as string;
}

export interface LoteTest {
  codigo: string;
  fechaCaducidad: string;
  fechaRecepcion?: string;
  cantidad: number;
  formaPagoProveedor?: "al_recibir" | "consignacion" | "plazo";
}

/** Inserta un lote directamente en la base para preparar escenarios. */
export async function crearLoteTest(
  datos: Partial<LoteTest> & { productoId?: string; proveedorId?: string } = {},
) {
  const codigo = datos.codigo ?? `LT-TEST-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const cantidad = datos.cantidad ?? 500;
  const fechaCaducidad = datos.fechaCaducidad ?? addDays(hoyFunc(), 20);
  const fechaRecepcion = datos.fechaRecepcion ?? hoyFunc();
  const productoId = datos.productoId ?? IDS.producto;
  const proveedorId = datos.proveedorId ?? IDS.proveedor;

  const resultado = await pool.query(
    `INSERT INTO lotes (
       codigo, producto_id, proveedor_id, calidad, ubicacion,
       fecha_recepcion, fecha_cosecha, fecha_caducidad,
       cantidad_recibida, cantidad_disponible, merma, precio_compra, forma_pago_proveedor
     ) VALUES ($1,$2,$3,'primera','A-01',$4,$4,$5,$6,$6,0,20,$7)
     RETURNING id, codigo, cantidad_disponible::float8 AS cantidad_disponible`,
    [
      codigo,
      productoId,
      proveedorId,
      fechaRecepcion,
      fechaCaducidad,
      cantidad,
      datos.formaPagoProveedor ?? "consignacion",
    ],
  );
  return resultado.rows[0] as { id: string; codigo: string; cantidad_disponible: number };
}

export async function disponibleDeLote(loteId: string): Promise<number> {
  const resultado = await pool.query(
    `SELECT cantidad_disponible::float8 AS cantidad_disponible FROM lotes WHERE id = $1`,
    [loteId],
  );
  return Number(resultado.rows[0]?.cantidad_disponible ?? -1);
}
