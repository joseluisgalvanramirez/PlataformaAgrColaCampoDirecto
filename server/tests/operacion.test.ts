import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { pool } from "../src/db/pool";
import { registrarAuditoria } from "../src/services/auditoria.service";
import {
  app,
  CORREOS,
  crearLoteTest,
  disponibleDeLote,
  establecerFecha,
  hoy,
  IDS,
  resetYSeed,
  tokenDe,
} from "./helpers";
import { addDays } from "../src/lib/serialize";

describe("Operación de bodega", () => {
  beforeEach(async () => {
    await resetYSeed();
    establecerFecha("2026-03-03");
  });

  it("registra merma sobre un lote y descuenta el inventario", async () => {
    const lote = await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.almacenista);

    const respuesta = await request(app)
      .post(`/lotes/${lote.id}/merma`)
      .set("Authorization", `Bearer ${token}`)
      .send({ cantidad: 20, nota: "Producto golpeado" });

    expect(respuesta.status).toBe(201);
    expect(respuesta.body.lote.cantidadDisponible).toBe(480);
    expect(respuesta.body.lote.merma).toBe(20);

    const movimientos = await pool.query(
      `SELECT tipo, cantidad::float8 AS cantidad FROM movimientos WHERE lote_id = $1 AND tipo = 'merma'`,
      [lote.id],
    );
    expect(movimientos.rows).toHaveLength(1);
    expect(Number(movimientos.rows[0].cantidad)).toBe(20);
  });

  it("el conteo físico genera movimiento de ajuste o merma", async () => {
    const lote = await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.almacenista);

    const falta = await request(app)
      .post("/conteo")
      .set("Authorization", `Bearer ${token}`)
      .send({ loteId: lote.id, cantidadFisica: 480, nota: "Contejo de cierre" });
    expect(falta.status).toBe(201);
    expect(falta.body.tipo).toBe("merma");
    expect(falta.body.diferencia).toBe(-20);
    expect(await disponibleDeLote(lote.id)).toBe(480);

    const sobra = await request(app)
      .post("/conteo")
      .set("Authorization", `Bearer ${token}`)
      .send({ loteId: lote.id, cantidadFisica: 490 });
    expect(sobra.status).toBe(201);
    expect(sobra.body.tipo).toBe("ajuste");
    expect(await disponibleDeLote(lote.id)).toBe(490);
  });

  it("el inventario clasifica los lotes por estado", async () => {
    await crearLoteTest({ codigo: "LT-OK-001", cantidad: 100, fechaCaducidad: addDays(hoy(), 59) });
    await crearLoteTest({
      codigo: "LT-VEN-001",
      cantidad: 50,
      fechaCaducidad: addDays(hoy(), -30),
    });
    await crearLoteTest({ codigo: "LT-AGO-001", cantidad: 0, fechaCaducidad: addDays(hoy(), 59) });
    await crearLoteTest({ codigo: "LT-PVE-001", cantidad: 20, fechaCaducidad: addDays(hoy(), 2) });

    const token = await tokenDe(CORREOS.cajero);
    const respuesta = await request(app).get("/inventario").set("Authorization", `Bearer ${token}`);

    expect(respuesta.status).toBe(200);
    const estados = respuesta.body.productos[0].lotes.map(
      (lote: { codigo: string; estado: string }) => [lote.codigo, lote.estado],
    );
    expect(estados).toContainEqual(["LT-OK-001", "disponible"]);
    expect(estados).toContainEqual(["LT-VEN-001", "vencido"]);
    expect(estados).toContainEqual(["LT-AGO-001", "agotado"]);
    expect(estados).toContainEqual(["LT-PVE-001", "por_vencer"]);
  });

  it("el corte de caja resume los pagos del día", async () => {
    await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.cajero);

    await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        metodo: "efectivo",
        items: [{ productoId: IDS.producto, cantidad: 10 }],
      });

    const corte = await request(app)
      .post("/cortes")
      .set("Authorization", `Bearer ${token}`)
      .send({ efectivoEsperado: 500 });

    expect(corte.status).toBe(201);
    expect(corte.body.corte.totalesPorMetodo.efectivo).toBe(450);
    expect(corte.body.corte.totalCaja).toBe(450);
    expect(corte.body.corte.diferencia).toBe(50);
  });

  it("los reportes devuelven ventas por mes, merma y rentabilidad", async () => {
    await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.vendedor);

    await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        items: [{ productoId: IDS.producto, cantidad: 100 }],
      });

    const reportes = await request(app).get("/reportes").set("Authorization", `Bearer ${token}`);

    expect(reportes.status).toBe(200);
    expect(reportes.body.ventasPorMes.length).toBeGreaterThan(0);
    expect(reportes.body.rentabilidadPorProducto[0].ingresos).toBe(4500);
    expect(reportes.body.rentabilidadPorProducto[0].costo).toBe(2000);
    expect(reportes.body.mejoresClientes.length).toBeGreaterThan(0);
    expect(reportes.body.mejoresProveedores.length).toBeGreaterThan(0);
  });

  it("el dashboard devuelve la serie semanal y cuenta vencidos con stock", async () => {
    await crearLoteTest({
      codigo: "LT-DASH-VENC",
      cantidad: 10,
      fechaCaducidad: addDays(hoy(), -1),
    });
    const lotePorVencer = await crearLoteTest({
      codigo: "LT-DASH-PVE",
      cantidad: 20,
      fechaCaducidad: addDays(hoy(), 2),
    });
    await crearLoteTest({
      codigo: "LT-DASH-AGOT",
      cantidad: 0,
      fechaCaducidad: addDays(hoy(), 29),
    });
    const token = await tokenDe(CORREOS.cajero);
    await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        items: [{ productoId: IDS.producto, cantidad: 1, loteId: lotePorVencer.id }],
      });

    const respuesta = await request(app).get("/dashboard").set("Authorization", `Bearer ${token}`);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.vencidos).toBe(1);
    expect(respuesta.body.lotesPorVencer).toBe(1);
    expect(respuesta.body.ventasSemanales).toEqual([
      expect.objectContaining({ fecha: expect.any(String), total: expect.any(Number) }),
    ]);
  });

  it("auditoría devuelve correo y fecha con los nombres de campo del contrato", async () => {
    const accion = `AUDITORIA_TEST_${Date.now()}`;
    await registrarAuditoria({
      usuarioId: IDS.admin,
      accion,
      entidad: "test",
      entidadId: IDS.producto,
    });
    const token = await tokenDe(CORREOS.admin);

    const respuesta = await request(app)
      .get(`/auditoria?accion=${accion}`)
      .set("Authorization", `Bearer ${token}`);

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.datos).toHaveLength(1);
    expect(respuesta.body.datos[0].usuarioCorreo).toBe(CORREOS.admin);
    expect(respuesta.body.datos[0].creadoEn).toBeTruthy();
  });

  it("el administrador crea, edita y desactiva usuarios (sin exponer el hash)", async () => {
    const token = await tokenDe(CORREOS.admin);

    const contraseñaCorta = await request(app)
      .post("/usuarios")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Contraseña corta",
        correo: "corta@test.mx",
        password: "1234567",
        rol: "vendedor",
      });
    expect(contraseñaCorta.status).toBe(400);

    const creado = await request(app)
      .post("/usuarios")
      .set("Authorization", `Bearer ${token}`)
      .send({
        nombre: "Nuevo Vendedor",
        correo: "nuevo@test.mx",
        password: "12345678",
        rol: "vendedor",
      });
    expect(creado.status).toBe(201);
    expect(creado.body.usuario.rol).toBe("vendedor");
    expect(JSON.stringify(creado.body)).not.toContain("password_hash");

    const editado = await request(app)
      .put(`/usuarios/${creado.body.usuario.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ nombre: "Vendedor Editado" });
    expect(editado.status).toBe(200);
    expect(editado.body.usuario.nombre).toBe("Vendedor Editado");

    const desactivado = await request(app)
      .delete(`/usuarios/${creado.body.usuario.id}`)
      .set("Authorization", `Bearer ${token}`);
    expect(desactivado.status).toBe(200);
    expect(desactivado.body.usuario.activo).toBe(false);

    // Un usuario desactivado ya no puede iniciar sesión.
    const login = await request(app)
      .post("/auth/login")
      .send({ correo: "nuevo@test.mx", password: "12345678" });
    expect(login.status).toBe(401);
  });

  it("los pedidos avanzan de preparando a listo y a entregado", async () => {
    const token = await tokenDe(CORREOS.cajero);

    const creado = await request(app)
      .post("/pedidos")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        items: [{ productoId: IDS.producto, cantidad: 5 }],
      });
    expect(creado.status).toBe(201);
    expect(creado.body.pedido.estadoPedido).toBe("preparando");

    const invalido = await request(app)
      .patch(`/pedidos/${creado.body.pedido.id}/estado`)
      .set("Authorization", `Bearer ${token}`)
      .send({ estadoPedido: "entregado" });
    expect(invalido.status).toBe(422);

    const listo = await request(app)
      .patch(`/pedidos/${creado.body.pedido.id}/estado`)
      .set("Authorization", `Bearer ${token}`)
      .send({ estadoPedido: "listo" });
    expect(listo.status).toBe(200);
    expect(listo.body.pedido.estadoPedido).toBe("listo");

    const entregado = await request(app)
      .patch(`/pedidos/${creado.body.pedido.id}/estado`)
      .set("Authorization", `Bearer ${token}`)
      .send({ estadoPedido: "entregado" });
    expect(entregado.status).toBe(200);
    expect(entregado.body.pedido.estadoPedido).toBe("entregado");
  });

  it("la cuenta del proveedor muestra entregas, vendido, saldo y pagos", async () => {
    const lote = await crearLoteTest({ cantidad: 500 });
    const token = await tokenDe(CORREOS.almacenista);

    await request(app)
      .post(`/lotes/${lote.id}/merma`)
      .set("Authorization", `Bearer ${token}`)
      .send({ cantidad: 10 });

    const cuenta = await request(app)
      .get(`/proveedores/${IDS.proveedor}/cuenta`)
      .set("Authorization", `Bearer ${token}`);

    expect(cuenta.status).toBe(200);
    expect(cuenta.body.resumen.entregado).toBe(500);
    expect(cuenta.body.resumen.merma).toBe(10);
    expect(cuenta.body.resumen.vendido).toBe(0);
    expect(cuenta.body.resumen.disponible).toBe(490);
    expect(cuenta.body.lotes).toHaveLength(1);
  });

  it("CP-48 · no se puede vender un lote vencido (409)", async () => {
    const loteVencido = await crearLoteTest({
      codigo: "LT-VENCIDO",
      cantidad: 100,
      fechaCaducidad: addDays(hoy(), -1), // venció ayer
    });

    const token = await tokenDe(CORREOS.cajero);
    const respuesta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        items: [{ productoId: IDS.producto, cantidad: 10, loteId: loteVencido.id }],
      });

    expect(respuesta.status).toBe(409);
    expect(respuesta.body.error.codigo).toBe("CONFLICT");
    expect(respuesta.body.error.mensaje).toContain("vencido");
  });

  it("CP-49 · venta a crédito con fecha límite pasada pasa a vencido", async () => {
    // Crear lote con existencia suficiente y fecha futura (no vencido)
    const loteValido = await crearLoteTest({
      codigo: "LT-VALIDO",
      cantidad: 500,
      fechaCaducidad: addDays(hoy(), 30),
    });

    const token = await tokenDe(CORREOS.vendedor);

    // Crear venta a crédito con fecha límite ayer (debe aceptarse, pero al listarse pasa a vencido)
    const creada = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "credito",
        items: [{ productoId: IDS.producto, cantidad: 10, loteId: loteValido.id }],
        fechaLimite: addDays(hoy(), -1),
      });

    expect(creada.status).toBe(201);
    expect(creada.body.venta.estado).toBe("pendiente");

    // Al listar, la venta con fecha límite vencida debe mostrarse como vencida
    const listada = await request(app).get("/ventas").set("Authorization", `Bearer ${token}`);

    expect(listada.status).toBe(200);
    const ventaEnLista = listada.body.datos.find((v: any) => v.codigo === creada.body.venta.codigo);
    expect(ventaEnLista.estado).toBe("vencido");
  });

  it("CP-50 · corte de caja no se puede cerrar dos veces el mismo día (409)", async () => {
    const token = await tokenDe(CORREOS.cajero);

    // Crear un lote con existencia para poder vender
    await crearLoteTest({ codigo: "LT-CORTE", cantidad: 100, fechaCaducidad: addDays(hoy(), 30) });

    // Crear un pago de hoy para tener algo en el corte
    const venta = await request(app)
      .post("/ventas")
      .set("Authorization", `Bearer ${token}`)
      .send({
        clienteId: IDS.cliente,
        condicion: "contado",
        metodo: "efectivo",
        items: [{ productoId: IDS.producto, cantidad: 5 }],
      });

    expect(venta.status).toBe(201);

    await request(app).post("/pagos").set("Authorization", `Bearer ${token}`).send({
      ventaId: venta.body.venta.id,
      monto: 500,
      metodo: "efectivo",
      tipo: "completo",
    });

    // Primer corte: exitoso
    const corte1 = await request(app)
      .post("/cortes")
      .set("Authorization", `Bearer ${token}`)
      .send({ efectivoEsperado: 500 });

    expect(corte1.status).toBe(201);

    // Segundo corte el mismo día: 409
    const corte2 = await request(app)
      .post("/cortes")
      .set("Authorization", `Bearer ${token}`)
      .send({ efectivoEsperado: 500 });

    expect(corte2.status).toBe(409);
    expect(corte2.body.error.codigo).toBe("CONFLICT");
  });
});
