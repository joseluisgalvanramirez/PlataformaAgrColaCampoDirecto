/**
 * Endpoints de CampoBodega tipados.
 *
 * Cada función devuelve la forma exacta que entrega la API (campos en
 * camelCase). El store es quien traduce esos DTO a los modelos de `src/types.ts`.
 */

import { apiRequest } from "./client";

/* ------------------------------------------------------------------ */
/* DTOs                                                                */
/* ------------------------------------------------------------------ */

export type RolUsuario = "admin" | "almacenista" | "cajero" | "vendedor" | "agricultor" | "cliente";

export interface UsuarioDto {
  id: string;
  nombre: string;
  correo: string;
  rol: RolUsuario;
  activo: boolean;
  proveedorId: string | null;
  clienteId: string | null;
  creadoEn?: string | null;
}

export interface LoginResponse {
  token: string;
  tokenType: string;
  expiraEn: number;
  expiraEnHoras: number;
  usuario: UsuarioDto;
}

export interface RegisterResponse {
  ok: boolean;
  mensaje: string;
  usuario: UsuarioDto;
}

export interface ForgotPasswordResponse {
  ok: boolean;
  mensaje: string;
  token?: string;
}

export interface ResetPasswordResponse {
  ok: boolean;
  mensaje: string;
}

export interface ProductoDto {
  id: string;
  codigo: string;
  nombre: string;
  categoria: string;
  unidad: string;
  organico: boolean;
  stockMinimo: number;
  activo: boolean;
  inventario: number;
  precios: PrecioDto[];
}

export interface PrecioDto {
  calidad: string;
  precioCompra: number;
  precioVenta: number;
  precioMayoreo: number;
  precioRestaurante: number;
}

export interface LoteDto {
  id: string;
  codigo: string;
  productoId: string;
  productoNombre?: string | null;
  proveedorId: string;
  proveedorNombre?: string | null;
  calidad: string;
  ubicacion: string | null;
  fechaRecepcion: string;
  fechaCosecha: string | null;
  fechaCaducidad: string | null;
  cantidadRecibida: number;
  cantidadDisponible: number;
  merma: number;
  precioCompra: number;
  formaPagoProveedor: "al_recibir" | "consignacion" | "plazo";
  estado?: "disponible" | "por_vencer" | "vencido" | "agotado";
}

export interface ClienteDto {
  id: string;
  codigo: string;
  nombre: string;
  rfc: string;
  telefono: string | null;
  correo: string | null;
  tipo: "mayorista" | "restaurante" | "publico";
  limiteCredito: number;
  diasCredito: number;
  creditoAutorizado: boolean;
  activo?: boolean;
}

export interface ProveedorDto {
  id: string;
  codigo: string;
  nombre: string;
  contacto: string | null;
  telefono: string | null;
  ubicacion: string | null;
  rfc: string | null;
  tipoPago: "al_recibir" | "consignacion" | "plazo";
  activo?: boolean;
}

export interface VentaDto {
  id: string;
  codigo: string;
  clienteId: string;
  clienteNombre?: string;
  usuarioId?: string;
  fecha: string;
  total: number;
  pagado?: number;
  saldo?: number;
  condicion: "contado" | "credito";
  fechaLimite: string | null;
  estado: "pendiente" | "parcial" | "pagado" | "cancelado" | "vencido";
  items: ItemVentaDto[];
  pago?: { id: string; metodo: string; tipo: string; monto: number; fecha: string } | null;
}

export interface FacturaDto {
  uuid: string;
  serie?: string;
  folio?: string;
  fecha: string;
  xml: string;
  pdfUrl?: string;
  estado: string;
  proveedor: string;
}

export interface ItemVentaDto {
  loteId: string;
  loteCodigo?: string;
  productoId: string;
  productoNombre?: string;
  calidad?: string;
  cantidad: number;
  precioUnitario: number;
  precioCompra?: number;
}

export interface PagoDto {
  id: string;
  codigo: string;
  ventaId: string;
  ventaCodigo?: string;
  clienteId: string;
  clienteNombre?: string;
  metodo: "efectivo" | "spei" | "tarjeta" | "oxxo" | "mercadopago";
  tipo?: string;
  monto: number;
  fecha: string;
}

export interface PagoProveedorDto {
  id: string;
  codigo: string;
  proveedorId: string;
  proveedorNombre?: string;
  loteId: string | null;
  loteCodigo?: string | null;
  concepto: string | null;
  referencia: string | null;
  metodo: "efectivo" | "spei" | "tarjeta" | "oxxo" | "mercadopago";
  monto: number;
  pagado: number;
  saldo?: number;
  fechaPago: string;
  estado: "pendiente" | "parcial" | "pagado";
}

export interface EstadoCuentaDto {
  proveedor: {
    id: string;
    codigo: string;
    nombre: string;
  };
  pagos: {
    id: string;
    codigo: string;
    referencia: string | null;
    metodo: string;
    concepto: string | null;
    monto: number;
    pagado: number;
    saldo: number;
    fecha: string;
    estado: string;
    loteCodigo: string | null;
  }[];
  entregas: {
    id: string;
    loteCodigo: string;
    fecha: string;
    cantidad: number;
    precioCompra: number;
    productoNombre: string;
    monto: number;
  }[];
}

export interface PagoProveedorAbonoDto {
  id: string;
  codigo: string;
  proveedorId: string;
  monto: number;
  pagado: number;
  saldo: number;
  fechaPago: string;
  estado: string;
  metodo: string;
  referencia: string | null;
}

export interface MovimientoDto {
  id: string;
  tipo: "entrada" | "salida" | "merma" | "ajuste";
  loteId: string;
  loteCodigo?: string;
  productoId?: string;
  productoNombre?: string;
  cantidad: number;
  fecha: string;
  nota: string | null;
}

export interface CorteDto {
  id: string;
  fecha: string;
  totalesPorMetodo: Record<"efectivo" | "spei" | "tarjeta" | "oxxo" | "mercadopago", number>;
  entradas: number;
  salidas: number;
  totalCaja: number;
  diferencia: number;
}

export interface PedidoDto {
  id: string;
  codigo: string;
  clienteId: string;
  clienteNombre?: string;
  fecha: string;
  items: { productoId: string; cantidad: number; precioUnitario?: number }[];
  total: number;
  estadoPedido: "preparando" | "listo" | "entregado";
  ventaId?: string | null;
}

export interface SugerenciaDto {
  fechaOperativa: string;
  producto: {
    id: string;
    codigo: string;
    nombre: string;
    categoria: string;
    unidad: string;
    stockMinimo: number;
  };
  lote: Omit<
    LoteDto,
    "productoId" | "ubicacion" | "cantidadRecibida" | "merma" | "precioCompra"
  > | null;
  sugiere: boolean;
  criterio: string;
}

export interface InventarioDto {
  fechaOperativa: string;
  productos: {
    id: string;
    codigo: string;
    nombre: string;
    categoria: string;
    unidad: string;
    organico: boolean;
    stockMinimo: number;
    totalDisponible: number;
    stockBajo: boolean;
    lotes: LoteDto[];
  }[];
  resumen: {
    kgDisponibles: number;
    lotesActivos: number;
    porVencer: number;
    vencidos: number;
    agotados: number;
    productosConStockBajo: number;
  };
}

export interface DashboardDto {
  fechaOperativa: string;
  ventasHoy: number;
  totalVentasHoy: number;
  ventasHoyCount: number;
  inventarioTotal: number;
  lotesActivos: number;
  lotesPorVencer: number;
  porCobrar: number;
  porCobrarCount: number;
  porPagar: number;
  proveedoresPendientes: number;
  bajaStock: number;
  vencidos: number;
  ventasSemanales: { fecha: string; total: number }[];
}

export interface ReporteDto {
  rango: { desde: string | null; hasta: string | null };
  ventasPorMes: { mes: string; ventas: number; total: number }[];
  mermaPorProducto: {
    productoId: string;
    productoCodigo: string;
    productoNombre: string;
    merma: number;
  }[];
  rentabilidadPorProducto: {
    productoId: string;
    productoCodigo: string;
    productoNombre: string;
    kilos: number;
    ingresos: number;
    costo: number;
    utilidad: number;
    margen: number;
  }[];
  mejoresProveedores: {
    proveedorId: string;
    proveedorCodigo: string;
    proveedorNombre: string;
    entregado: number;
    vendido: number;
  }[];
  mejoresClientes: {
    clienteId: string;
    clienteCodigo: string;
    clienteNombre: string;
    compras: number;
    total: number;
  }[];
  resumen: { totalVentas: number; totalMerma: number; utilidad: number };
}

export interface AuditoriaDto {
  datos: {
    id: string;
    usuarioId: string;
    usuarioNombre: string | null;
    usuarioCorreo: string | null;
    accion: string;
    entidad: string;
    entidadId: string | null;
    antes: unknown;
    despues: unknown;
    ip: string | null;
    creadoEn: string;
  }[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CuentaProveedorDto {
  proveedor: ProveedorDto;
  resumen: {
    entregado: number;
    vendido: number;
    merma: number;
    disponible: number;
    saldo: number;
    pagosPendientes: number;
  };
  lotes: {
    id: string;
    codigo: string;
    productoCodigo: string;
    productoNombre: string;
    fechaRecepcion: string;
    fechaCaducidad: string | null;
    cantidadRecibida: number;
    cantidadDisponible: number;
    merma: number;
    vendido: number;
    precioCompra: number;
  }[];
  pagos: {
    id: string;
    codigo: string;
    loteId: string | null;
    concepto: string | null;
    monto: number;
    pagado: number;
    saldo: number;
    fechaPago: string;
    estado: "pendiente" | "parcial" | "pagado";
  }[];
}

export interface MiCuentaDto {
  cliente: ClienteDto;
  resumen: {
    facturado: number;
    pagado: number;
    saldo: number;
    creditoDisponible: number;
  };
  ventas: VentaDto[];
  pagos: PagoDto[];
}

/* ------------------------------------------------------------------ */
/* Entradas                                                            */
/* ------------------------------------------------------------------ */

export interface EntradaLoteInput {
  productoId: string;
  proveedorId: string;
  calidad: "primera" | "segunda" | "tercera";
  ubicacion?: string;
  fechaCosecha?: string;
  fechaCaducidad?: string;
  cantidad: number;
  precioCompra: number;
  formaPagoProveedor: "al_recibir" | "consignacion" | "plazo";
  fechaPagoProveedor?: string;
  mermaInicial?: number;
}

export interface VentaInput {
  clienteId: string;
  items: {
    productoId: string;
    cantidad: number;
    precioUnitario?: number;
    loteId?: string;
  }[];
  condicion: "contado" | "credito";
  motivoPrecioManual?: string;
  tipoPago?: "completo" | "anticipo" | "parcial";
  metodo?: "efectivo" | "spei" | "tarjeta" | "oxxo" | "mercadopago";
  monto?: number;
  fechaLimite?: string;
}

/* ------------------------------------------------------------------ */
/* Endpoints                                                           */
/* ------------------------------------------------------------------ */

export const api = {
  dashboard: () => apiRequest<DashboardDto>("/dashboard"),

  reportes: (params: URLSearchParams) =>
    apiRequest<ReporteDto>(`/reportes${params.size > 0 ? `?${params.toString()}` : ""}`),

  auditoria: (params: URLSearchParams) =>
    apiRequest<AuditoriaDto>(`/auditoria?${params.toString()}`),
  login: (correo: string, password: string) =>
    apiRequest<LoginResponse>("/auth/login", { method: "POST", body: { correo, password } }),

  me: () => apiRequest<{ usuario: UsuarioDto }>("/auth/me"),

  cambiarPassword: (passwordActual: string, passwordNueva: string) =>
    apiRequest<{ ok: boolean; mensaje: string }>("/auth/password", {
      method: "PATCH",
      body: { passwordActual, passwordNueva },
    }),

  register: (input: { nombre: string; correo: string; password: string; rol?: RolUsuario }) =>
    apiRequest<RegisterResponse>("/auth/register", {
      method: "POST",
      body: input,
    }),

  forgotPassword: (correo: string) =>
    apiRequest<ForgotPasswordResponse>("/auth/forgot-password", {
      method: "POST",
      body: { correo },
    }),

  resetPassword: (token: string, passwordNueva: string) =>
    apiRequest<ResetPasswordResponse>("/auth/reset-password", {
      method: "POST",
      body: { token, passwordNueva },
    }),

  productos: () => apiRequest<{ productos: ProductoDto[] }>("/productos"),

  catalogo: () => apiRequest<{ productos: ProductoDto[]; lotes: LoteDto[] }>("/catalogo"),

  inventario: (params?: { page?: number; pageSize?: number; q?: string }) =>
    apiRequest<InventarioDto>(
      `/inventario${params ? `?${new URLSearchParams(params as Record<string, string>).toString()}` : ""}`,
    ),

  sugerirLote: (productoId: string) =>
    apiRequest<SugerenciaDto>(`/inventario/sugerido/${productoId}`),

  lotes: (params?: {
    page?: number;
    pageSize?: number;
    q?: string;
    productoId?: string;
    proveedorId?: string;
    desde?: string;
    hasta?: string;
  }) =>
    apiRequest<{ datos: LoteDto[]; total: number; page: number; pageSize: number }>(
      `/lotes${params ? `?${new URLSearchParams(params as Record<string, string>).toString()}` : ""}`,
    ),

  crearLote: (input: EntradaLoteInput) =>
    apiRequest<{ lote: LoteDto }>("/lotes", { method: "POST", body: input }),

  registrarMerma: (loteId: string, cantidad: number, nota?: string) =>
    apiRequest<{ lote: LoteDto }>(`/lotes/${loteId}/merma`, {
      method: "POST",
      body: { cantidad, nota },
    }),

  registrarConteo: (loteId: string, cantidadFisica: number, nota?: string) =>
    apiRequest<{ tipo: string; diferencia: number; lote: LoteDto }>("/conteo", {
      method: "POST",
      body: { loteId, cantidadFisica, nota },
    }),

  clientes: () => apiRequest<{ clientes: ClienteDto[] }>("/clientes"),

  miCuenta: (clienteId?: string) =>
    apiRequest<MiCuentaDto>(`/clientes/mi-cuenta${clienteId ? `?clienteId=${clienteId}` : ""}`),

  proveedores: () => apiRequest<{ proveedores: ProveedorDto[] }>("/proveedores"),

  cuentaProveedor: (proveedorId: string) =>
    apiRequest<CuentaProveedorDto>(`/proveedores/${proveedorId}/cuenta`),

  pagosProveedores: () => apiRequest<{ pagos: PagoProveedorDto[] }>("/pagos-proveedores"),

  ventas: (params?: {
    page?: number;
    pageSize?: number;
    q?: string;
    clienteId?: string;
    estado?: string;
    desde?: string;
    hasta?: string;
  }) =>
    apiRequest<{ datos: VentaDto[]; total: number; page: number; pageSize: number }>(
      `/ventas${params ? `?${new URLSearchParams(params as Record<string, string>).toString()}` : ""}`,
    ),

  crearVenta: (input: VentaInput) =>
    apiRequest<{ venta: VentaDto }>("/ventas", { method: "POST", body: input }),

  generarFactura: (ventaId: string) =>
    apiRequest<{ factura: FacturaDto; yaExistia: boolean }>(`/ventas/${ventaId}/factura`, {
      method: "POST",
    }),

  cancelarFactura: (ventaId: string, motivo: string) =>
    apiRequest<{ factura: FacturaDto; yaExistia: boolean; cancelada: boolean }>(
      `/ventas/${ventaId}/factura`,
      { method: "DELETE", body: { motivo } },
    ),

  pagos: (params?: {
    page?: number;
    pageSize?: number;
    q?: string;
    clienteId?: string;
    desde?: string;
    hasta?: string;
  }) =>
    apiRequest<{ datos: PagoDto[]; total: number; page: number; pageSize: number }>(
      `/pagos${params ? `?${new URLSearchParams(params as Record<string, string>).toString()}` : ""}`,
    ),

  registrarPago: (input: {
    ventaId: string;
    monto: number;
    metodo: "efectivo" | "spei" | "tarjeta" | "oxxo" | "mercadopago";
    tipo?: "completo" | "anticipo" | "parcial";
    fecha?: string;
  }) => apiRequest<{ pago: PagoDto; venta: VentaDto }>("/pagos", { method: "POST", body: input }),

  movimientos: (params?: {
    page?: number;
    pageSize?: number;
    q?: string;
    loteId?: string;
    tipo?: string;
    desde?: string;
    hasta?: string;
  }) =>
    apiRequest<{ datos: MovimientoDto[]; total: number; page: number; pageSize: number }>(
      `/movimientos${params ? `?${new URLSearchParams(params as Record<string, string>).toString()}` : ""}`,
    ),

  cortes: () => apiRequest<{ cortes: CorteDto[] }>("/cortes"),

  crearCorte: (efectivoEsperado: number, fecha?: string) =>
    apiRequest<{ corte: CorteDto }>("/cortes", {
      method: "POST",
      body: { efectivoEsperado, fecha },
    }),

  pedidos: (params?: {
    page?: number;
    pageSize?: number;
    q?: string;
    clienteId?: string;
    estado?: string;
    desde?: string;
    hasta?: string;
  }) =>
    apiRequest<{ datos: PedidoDto[]; total: number; page: number; pageSize: number }>(
      `/pedidos${params ? `?${new URLSearchParams(params as Record<string, string>).toString()}` : ""}`,
    ),

  crearPedido: (input: { clienteId: string; items: { productoId: string; cantidad: number }[] }) =>
    apiRequest<{ pedido: PedidoDto }>("/pedidos", { method: "POST", body: input }),

  /** Confirma el carrito: crea la venta (PEPS + crédito) y el pedido. */
  checkout: (input: {
    clienteId: string;
    items: { productoId: string; cantidad: number; precioUnitario?: number; loteId?: string }[];
    condicion: "contado" | "credito";
    tipoPago?: "completo" | "anticipo" | "parcial";
    metodo?: "efectivo" | "spei" | "tarjeta" | "oxxo" | "mercadopago";
    monto?: number;
    montoEnvio?: number;
    fechaLimite?: string;
  }) =>
    apiRequest<{ venta: VentaDto; pedido: PedidoDto | null }>("/pedidos/checkout", {
      method: "POST",
      body: input,
    }),

  cambiarEstadoPedido: (id: string, estadoPedido: "preparando" | "listo" | "entregado") =>
    apiRequest<{ pedido: PedidoDto }>(`/pedidos/${id}/estado`, {
      method: "PATCH",
      body: { estadoPedido },
    }),

  usuarios: () => apiRequest<{ usuarios: UsuarioDto[] }>("/usuarios"),

  crearUsuario: (input: {
    nombre: string;
    correo: string;
    password: string;
    rol: RolUsuario;
    proveedorId?: string;
    clienteId?: string;
  }) => apiRequest<{ usuario: UsuarioDto }>("/usuarios", { method: "POST", body: input }),

  actualizarUsuario: (
    id: string,
    input: {
      nombre?: string;
      correo?: string;
      password?: string;
      rol?: RolUsuario;
      proveedorId?: string;
      clienteId?: string;
      activo?: boolean;
    },
  ) => apiRequest<{ usuario: UsuarioDto }>(`/usuarios/${id}`, { method: "PUT", body: input }),

  desactivarUsuario: (id: string) =>
    apiRequest<{ usuario: UsuarioDto }>(`/usuarios/${id}`, { method: "DELETE" }),

  guardarPrecio: (
    productoId: string,
    precio: {
      calidad: string;
      precioCompra: number;
      precioVenta: number;
      precioMayoreo: number;
      precioRestaurante: number;
    },
  ) =>
    apiRequest<{ precio: unknown }>(`/productos/${productoId}/precios`, {
      method: "POST",
      body: precio,
    }),

  /* ------------------------------------------------------------------ */
  /* Proveedores                                                        */
  /* ------------------------------------------------------------------ */

  crearProveedor: (input: {
    nombre: string;
    contacto: string;
    telefono: string;
    ubicacion?: string;
    rfc?: string;
    tipoPago: "al_recibir" | "consignacion" | "plazo";
  }) =>
    apiRequest<{ proveedor: ProveedorDto }>("/proveedores", {
      method: "POST",
      body: input,
    }),

  actualizarProveedor: (
    id: string,
    input: {
      nombre?: string;
      contacto?: string;
      telefono?: string;
      ubicacion?: string;
      rfc?: string;
      tipoPago?: "al_recibir" | "consignacion" | "plazo";
    },
  ) =>
    apiRequest<{ proveedor: ProveedorDto }>(`/proveedores/${id}`, {
      method: "PUT",
      body: input,
    }),

  toggleProveedorActivo: (id: string, activo: boolean) =>
    apiRequest<{ proveedor: { id: string; nombre: string; activo: boolean } }>(
      `/proveedores/${id}/activo`,
      { method: "PATCH", body: { activo } },
    ),

  /* ------------------------------------------------------------------ */
  /* Clientes                                                           */
  /* ------------------------------------------------------------------ */

  crearCliente: (input: {
    nombre: string;
    rfc: string;
    tipo: "mayorista" | "restaurante" | "publico";
    telefono: string;
    correo: string;
    creditoAutorizado?: boolean;
    limiteCredito?: number;
    diasCredito?: number;
  }) =>
    apiRequest<{ cliente: ClienteDto }>("/clientes", {
      method: "POST",
      body: input,
    }),

  actualizarCliente: (
    id: string,
    input: {
      nombre?: string;
      rfc?: string;
      tipo?: "mayorista" | "restaurante" | "publico";
      telefono?: string;
      correo?: string;
      creditoAutorizado?: boolean;
      limiteCredito?: number;
      diasCredito?: number;
    },
  ) =>
    apiRequest<{ cliente: ClienteDto }>(`/clientes/${id}`, {
      method: "PUT",
      body: input,
    }),

  toggleClienteActivo: (id: string, activo: boolean) =>
    apiRequest<{ cliente: { id: string; nombre: string; activo: boolean } }>(
      `/clientes/${id}/activo`,
      { method: "PATCH", body: { activo } },
    ),

  /* ------------------------------------------------------------------ */
  /* Productos                                                          */
  /* ------------------------------------------------------------------ */

  crearProducto: (input: {
    codigo: string;
    nombre: string;
    categoria: string;
    unidad?: string;
    organico?: boolean;
    stockMinimo?: number;
    precios?: {
      calidad: string;
      precioCompra: number;
      precioVenta: number;
      precioMayoreo: number;
      precioRestaurante: number;
    }[];
  }) =>
    apiRequest<{ producto: ProductoDto }>("/productos", {
      method: "POST",
      body: input,
    }),

  actualizarProducto: (
    id: string,
    input: {
      codigo?: string;
      nombre?: string;
      categoria?: string;
      unidad?: string;
      organico?: boolean;
      stockMinimo?: number;
      activo?: boolean;
    },
  ) =>
    apiRequest<{ producto: ProductoDto }>(`/productos/${id}`, {
      method: "PUT",
      body: input,
    }),

  toggleProductoActivo: (id: string, activo: boolean) =>
    apiRequest<{ producto: { id: string; nombre: string; activo: boolean } }>(
      `/productos/${id}/activo`,
      { method: "PATCH", body: { activo } },
    ),

  /* ------------------------------------------------------------------ */
  /* Pagos a proveedores                                                */
  /* ------------------------------------------------------------------ */

  estadoCuenta: (proveedorId: string, desde?: string, hasta?: string) =>
    apiRequest<EstadoCuentaDto>(
      `/proveedores/${proveedorId}/estado-cuenta${
        desde || hasta
          ? `?${new URLSearchParams(
              Object.fromEntries(
                Object.entries({ desde, hasta }).filter(([, v]) => v != null),
              ) as Record<string, string>,
            )}`
          : ""
      }`,
    ),

  registrarPagoProveedor: (
    proveedorId: string,
    input: {
      metodo: "efectivo" | "spei" | "tarjeta" | "oxxo" | "mercadopago";
      monto: number;
      fecha: string;
      referencia?: string;
      nota?: string;
    },
  ) =>
    apiRequest<{ pago: PagoProveedorAbonoDto }>(`/pagos-proveedores/${proveedorId}/pagos`, {
      method: "POST",
      body: input,
    }),
};
