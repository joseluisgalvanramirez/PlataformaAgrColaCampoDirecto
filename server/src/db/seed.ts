import bcrypt from "bcrypt";
import { config } from "../config";
import { hoy } from "../lib/reloj";
import { addDays } from "../lib/serialize";
import { closePool, pool } from "./pool";

const FECHA_BASE = hoy();

/** Fecha relativa a hoy: hoy + N días. */
function fechaRelativa(dias: number): string {
  return addDays(FECHA_BASE, dias);
}

async function main() {
  if (config.nodeEnv === "production") {
    throw new Error(
      "db:seed no puede ejecutarse en producción. Usa `pnpm db:bootstrap` para crear el administrador inicial.",
    );
  }

  const hash = await bcrypt.hash("TestPass123!", 10);

  const ahoraISO = new Date().toISOString();

  // 1. Proveedores
  await pool.query(
    `INSERT INTO proveedores (id, codigo, nombre, contacto, telefono, tipo_pago, activo, creado_en, actualizado_en) VALUES
     ($1, 'PROV-001', 'Finca El Encino', 'Juan Pérez', '443 555 0182', 'consignacion', TRUE, $2, $2),
     ($3, 'PROV-002', 'Huerta San José', 'Elena García', '222 555 0140', 'plazo', TRUE, $2, $2),
     ($4, 'PROV-003', 'Rancho La Palma', 'Miguel Soto', '442 555 0166', 'al_recibir', TRUE, $2, $2),
     ($5, 'PROV-004', 'Tierra Dorada', 'Ana Mejía', '961 555 0174', 'consignacion', TRUE, $2, $2)`,
    [
      "11111111-0000-4000-8000-000000000001",
      ahoraISO,
      "11111111-0000-4000-8000-000000000002",
      "11111111-0000-4000-8000-000000000003",
      "11111111-0000-4000-8000-000000000004",
    ],
  );

  // 2. Clientes
  await pool.query(
    `INSERT INTO clientes (id, codigo, nombre, rfc, telefono, correo, tipo, limite_credito, dias_credito, credito_autorizado, activo, creado_en, actualizado_en) VALUES
     ($1, 'CLI-001', 'Restaurante Ocaso', 'ROC190823AB1', '555-0101', 'contacto@restauranteocaso.mx', 'restaurante', 50000, 15, TRUE, TRUE, $2, $2),
     ($3, 'CLI-002', 'Mercado La Central', 'MLC200101AB2', '555-0202', 'ventas@mercadolacentral.mx', 'mayorista', 30000, 15, TRUE, TRUE, $2, $2),
     ($4, 'CLI-003', 'Cliente Público', 'CPU200101AB3', '555-0303', 'cliente@publico.mx', 'publico', 5000, 7, FALSE, TRUE, $2, $2)`,
    [
      "22222222-0000-4000-8000-000000000001",
      ahoraISO,
      "22222222-0000-4000-8000-000000000002",
      "22222222-0000-4000-8000-000000000003",
    ],
  );

  // 3. Usuarios (demo, sin proveedor/cliente asignado)
  const adminId = "e5555555-5555-4555-8555-555555555555";
  const almacenistaId = "f6666666-6666-4666-8666-666666666666";
  const cajeroId = "a7777777-7777-4777-8777-777777777777";
  const vendedorId = "d7777777-7777-4777-8777-777777777777";
  const clienteUserId = "b8888888-8888-4888-8888-888888888888";
  const agricultorId = "c9999999-9999-4999-8999-999999999999";

  await pool.query(
    `INSERT INTO usuarios (id, nombre, correo, password_hash, rol, proveedor_id, cliente_id, activo, creado_en, actualizado_en) VALUES
     ($1, 'Admin Demo', 'admin@campo.mx', $2, 'admin', NULL, NULL, TRUE, $3, $3),
     ($4, 'Almacen Demo', 'almacen@campo.mx', $2, 'almacenista', NULL, NULL, TRUE, $3, $3),
     ($5, 'Cajero Demo', 'caja@campo.mx', $2, 'cajero', NULL, NULL, TRUE, $3, $3),
     ($6, 'Vendedor Demo', 'ventas@campo.mx', $2, 'vendedor', NULL, NULL, TRUE, $3, $3),
     ($7, 'Cliente Demo', 'cliente@campo.mx', $2, 'cliente', NULL, $8, TRUE, $3, $3),
     ($9, 'Agricultor Demo', 'agricultor@campo.mx', $2, 'agricultor', $10, NULL, TRUE, $3, $3)`,
    [
      adminId,
      hash,
      ahoraISO,
      almacenistaId,
      cajeroId,
      vendedorId,
      clienteUserId,
      "22222222-0000-4000-8000-000000000001",
      agricultorId,
      "11111111-0000-4000-8000-000000000001",
    ],
  );

  // 4. Productos
  const productoId = "44444444-4444-4444-8444-444444444444";
  await pool.query(
    `INSERT INTO productos (id, codigo, nombre, categoria, unidad, organico, stock_minimo, activo, creado_en, actualizado_en) VALUES
     ($1, 'AGU-0426', 'Aguacate Hass', 'Frutas', 'kg', TRUE, 50, TRUE, $2, $2),
     ($3, 'TOM-0526', 'Tomate Cherry', 'Verduras', 'kg', FALSE, 30, TRUE, $2, $2),
     ($4, 'PAP-0626', 'Papa Blanca', 'Tubérculos', 'kg', FALSE, 100, TRUE, $2, $2)`,
    [
      productoId,
      ahoraISO,
      "44444444-4444-4444-8444-444444444445",
      "44444444-4444-4444-8444-444444444446",
    ],
  );

  // 5. Precios
  await pool.query(
    `INSERT INTO precios (producto_id, calidad, precio_compra, precio_venta, precio_mayoreo, precio_restaurante) VALUES
     ($1, 'primera', 48, 68, 56, 65),
     ($1, 'segunda', 32, 45, 38, 42),
     ($1, 'tercera', 20, 28, 24, 26),
     ($3, 'primera', 18, 32, 28, 30),
     ($4, 'primera', 12, 22, 19, 21)`,
    [productoId],
  );

  // 6. Lotes (fechas relativas a hoy)
  const lote1Id = "66666666-0000-4000-8000-000000000001";
  const lote2Id = "66666666-0000-4000-8000-000000000002";
  const lote3Id = "66666666-0000-4000-8000-000000000003";
  const lote4Id = "66666666-0000-4000-8000-000000000004";
  const lote5Id = "66666666-0000-4000-8000-000000000005";

  const hoyStr = FECHA_BASE;
  await pool.query(
    `INSERT INTO lotes (id, codigo, producto_id, proveedor_id, calidad, ubicacion, fecha_recepcion, fecha_cosecha, fecha_caducidad, cantidad_recibida, cantidad_disponible, merma, precio_compra, forma_pago_proveedor, creado_en) VALUES
     ($1, 'LT-HOY-AGU', $2, $3, 'primera', 'A-04 · CF2', $4, $5, $6, 480, 190, 2, 48, 'consignacion', $7),
     ($8, 'LT-AYER-AGU', $2, $9, 'primera', 'B-02 · CF1', $10, $11, $12, 320, 232, 8, 21, 'plazo', $7),
     ($13, 'LT-ANTES-AGU', $2, $14, 'segunda', 'C-08', $15, $16, $17, 210, 41, 4, 24, 'al_recibir', $7),
     ($18, 'LT-ANTES2-AGU', $2, $19, 'primera', 'A-07 · CF2', $20, $21, $22, 180, 0, 12, 34, 'consignacion', $7),
     ($23, 'LT-PLAZO-AGU', $2, $24, 'primera', 'D-03', $25, $26, $27, 640, 0, 0, 16, 'plazo', $7)`,
    [
      lote1Id,
      productoId,
      "11111111-0000-4000-8000-000000000001",
      hoyStr,
      fechaRelativa(-2),
      fechaRelativa(12),
      ahoraISO,
      lote2Id,
      "11111111-0000-4000-8000-000000000002",
      fechaRelativa(-6),
      fechaRelativa(-7),
      fechaRelativa(5),
      ahoraISO,
      lote3Id,
      "11111111-0000-4000-8000-000000000003",
      fechaRelativa(-8),
      fechaRelativa(-9),
      fechaRelativa(15),
      ahoraISO,
      lote4Id,
      "11111111-0000-4000-8000-000000000004",
      fechaRelativa(-11),
      fechaRelativa(-12),
      fechaRelativa(2),
      ahoraISO,
      lote5Id,
      "11111111-0000-4000-8000-000000000001",
      fechaRelativa(-24),
      fechaRelativa(-25),
      fechaRelativa(118),
      ahoraISO,
    ],
  );

  // 7. Movimientos de entrada para los lotes
  await pool.query(
    `INSERT INTO movimientos (tipo, lote_id, cantidad, fecha, nota, usuario_id) VALUES
     ('entrada', $1, 480, $2, 'Recepción de producto', $3),
     ('entrada', $4, 320, $5, 'Recepción de producto', $3),
     ('entrada', $6, 210, $7, 'Recepción de producto', $3),
     ('entrada', $8, 180, $9, 'Recepción de producto', $3),
     ('entrada', $10, 640, $11, 'Recepción de producto', $3)`,
    [
      lote1Id,
      hoyStr,
      almacenistaId,
      lote2Id,
      fechaRelativa(-6),
      almacenistaId,
      lote3Id,
      fechaRelativa(-8),
      almacenistaId,
      lote4Id,
      fechaRelativa(-11),
      almacenistaId,
      lote5Id,
      fechaRelativa(-24),
      almacenistaId,
    ],
  );

  // 8. Ventas
  const venta1Id = "77777777-0000-4000-8000-000000000001";
  const venta2Id = "77777777-0000-4000-8000-000000000002";
  const venta3Id = "77777777-0000-4000-8000-000000000003";
  const venta4Id = "77777777-0000-4000-8000-000000000004";
  const venta5Id = "77777777-0000-4000-8000-000000000005";

  await pool.query(
    `INSERT INTO ventas (id, codigo, cliente_id, usuario_id, fecha, total, condicion, fecha_limite, estado, creado_en) VALUES
     ($1, 'VTA-HOY', $2, $3, $4, 2320, 'credito', $5, 'pendiente', $6),
     ($7, 'VTA-AYER', $8, $9, $10, 18440, 'credito', $11, 'pendiente', $6),
     ($12, 'VTA-ANTES1', $13, $14, $15, 6280, 'contado', NULL, 'pagado', $6),
     ($16, 'VTA-ANTES2', $17, $18, $19, 8736, 'contado', NULL, 'pagado', $6),
     ($20, 'VTA-ANTES3', $21, $22, $23, 17280, 'contado', NULL, 'pagado', $6)`,
    [
      venta1Id,
      "22222222-0000-4000-8000-000000000004",
      vendedorId,
      hoyStr,
      fechaRelativa(15),
      ahoraISO,
      venta2Id,
      "22222222-0000-4000-8000-000000000004",
      vendedorId,
      fechaRelativa(-14),
      fechaRelativa(1),
      ahoraISO,
      venta3Id,
      "22222222-0000-4000-8000-000000000003",
      vendedorId,
      fechaRelativa(-16),
      ahoraISO,
      venta4Id,
      "22222222-0000-4000-8000-000000000003",
      vendedorId,
      fechaRelativa(-11),
      ahoraISO,
      venta5Id,
      "22222222-0000-4000-8000-8000-000000000002",
      vendedorId,
      fechaRelativa(-24),
      ahoraISO,
    ],
  );

  // 9. Pagos clientes
  await pool.query(
    `INSERT INTO pagos_clientes (codigo, venta_id, cliente_id, usuario_id, metodo, tipo, monto, fecha, creado_en) VALUES
     ('PAG-HOY-1', $1, $2, $3, 'spei', 'parcial', 10000, $4, $5),
     ('PAG-HOY-2', $6, $7, $8, 'tarjeta', 'completo', 6280, $9, $5),
     ('PAG-HOY-3', $10, $11, $12, 'efectivo', 'completo', 8736, $13, $5),
     ('PAG-HOY-4', $14, $15, $16, 'spei', 'completo', 17280, $17, $5)`,
    [
      venta2Id,
      "22222222-0000-4000-8000-000000000002",
      vendedorId,
      fechaRelativa(-8),
      ahoraISO,
      venta3Id,
      "22222222-0000-4000-8000-000000000003",
      vendedorId,
      fechaRelativa(-16),
      ahoraISO,
      venta4Id,
      "22222222-0000-4000-8000-000000000003",
      vendedorId,
      fechaRelativa(-11),
      ahoraISO,
      venta5Id,
      "22222222-0000-4000-8000-000000000002",
      vendedorId,
      fechaRelativa(-24),
      ahoraISO,
    ],
  );

  // 10. Pagos proveedores
  await pool.query(
    `INSERT INTO pagos_proveedores (codigo, proveedor_id, lote_id, concepto, referencia, metodo, monto, pagado, fecha_pago, estado, creado_en) VALUES
     ('PP-HOY-1', $1, $2, 'Consignación venta VTA-HOY · lote LT-HOY-AGU', 'VTA-HOY', 'spei', 23040, 0, $3, 'pendiente', $4),
     ('PP-HOY-2', $5, $6, 'Consignación venta VTA-AYER · lote LT-AYER-AGU', 'VTA-AYER', 'spei', 6720, 4000, $7, 'parcial', $4),
     ('PP-HOY-3', $8, $9, 'Consignación venta VTA-ANTES1 · lote LT-ANTES-AGU', 'VTA-ANTES1', 'spei', 6120, 6120, $10, 'pagado', $4),
     ('PP-HOY-4', $11, $12, 'Consignación venta VTA-ANTES2 · lote LT-ANTES2-AGU', 'VTA-ANTES2', 'spei', 5040, 5040, $13, 'pagado', $4),
     ('PP-HOY-5', $14, $15, 'Consignación venta VTA-ANTES3 · lote LT-PLAZO-AGU', 'VTA-ANTES3', 'spei', 10240, 0, $16, 'pendiente', $4)`,
    [
      "11111111-0000-4000-8000-000000000001",
      lote1Id,
      fechaRelativa(15),
      ahoraISO,
      "11111111-0000-4000-8000-000000000002",
      lote2Id,
      fechaRelativa(5),
      ahoraISO,
      "11111111-0000-4000-8000-000000000003",
      lote3Id,
      fechaRelativa(15),
      ahoraISO,
      "11111111-0000-4000-8000-000000000004",
      lote4Id,
      fechaRelativa(2),
      ahoraISO,
      "11111111-0000-4000-8000-000000000001",
      lote5Id,
      fechaRelativa(118),
      ahoraISO,
    ],
  );

  // 11. Detalle de ventas (para las ventas contado)
  await pool.query(
    `INSERT INTO detalle_venta (venta_id, lote_id, producto_id, cantidad, precio_unitario, precio_compra) VALUES
     ($1, $2, $3, 100, 68, 48),
     ($4, $5, $3, 200, 32, 21),
     ($6, $7, $3, 400, 22, 12)`,
    [venta3Id, lote1Id, productoId, venta4Id, lote4Id, productoId, venta5Id, lote5Id, productoId],
  );

  // 12. Movimientos de salida para las ventas
  await pool.query(
    `INSERT INTO movimientos (tipo, lote_id, cantidad, fecha, nota, usuario_id) VALUES
     ('salida', $1, 100, $2, 'Venta VTA-ANTES1', $3),
     ('salida', $4, 200, $5, 'Venta VTA-ANTES2', $3),
     ('salida', $6, 400, $7, 'Venta VTA-ANTES3', $3)`,
    [
      lote1Id,
      fechaRelativa(-16),
      vendedorId,
      lote4Id,
      fechaRelativa(-11),
      vendedorId,
      lote5Id,
      fechaRelativa(-24),
      vendedorId,
    ],
  );

  console.log(`✓ Datos de ejemplo para desarrollo cargados (fecha base: ${FECHA_BASE})`);
}

main()
  .then(() => closePool())
  .catch(async (error) => {
    console.error("✗ Error al cargar el seed:", error);
    await closePool();
    process.exit(1);
  });
