import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import {
  ApiError,
  borrarToken,
  guardarDestinoLogin,
  guardarToken,
  leerToken,
  onApiEvent,
} from "../api/client";
import {
  api,
  type ClienteDto,
  type EstadoCuentaDto,
  type EntradaLoteInput,
  type LoteDto,
  type PagoDto,
  type PagoProveedorAbonoDto,
  type PagoProveedorDto,
  type PedidoDto,
  type PrecioDto,
  type ProductoDto,
  type ProveedorDto,
  type SugerenciaDto,
  type UsuarioDto,
  type VentaInput,
} from "../api/campobodega";
import type {
  CashClose,
  CartItem,
  Client,
  Lot,
  Movement,
  Order,
  Payment,
  Price,
  Product,
  Sale,
  StoreState,
  Supplier,
  SupplierPayment,
  User,
} from "../types";

export const STORAGE_KEY = "campobodega-token";
const SESION_KEY = "campobodega-sesion";

/* ------------------------------------------------------------------ */
/* Carrito (estado efímero de la interfaz, no son datos de negocio)   */
/* ------------------------------------------------------------------ */

export type CartAction =
  | { type: "ADD_TO_CART"; item: CartItem }
  | { type: "UPDATE_CART_ITEM"; productoId: string; loteId?: string; cantidad: number }
  | { type: "CLEAR_CART" };

function cartReducer(cart: CartItem[], action: CartAction): CartItem[] {
  switch (action.type) {
    case "ADD_TO_CART": {
      const existing = cart.find(
        (item) =>
          item.productoId === action.item.productoId &&
          (item.loteId ?? "") === (action.item.loteId ?? ""),
      );
      if (!existing) return [...cart, action.item];
      return cart.map((item) =>
        item.productoId === action.item.productoId &&
        (item.loteId ?? "") === (action.item.loteId ?? "")
          ? { ...item, cantidad: item.cantidad + action.item.cantidad }
          : item,
      );
    }
    case "UPDATE_CART_ITEM":
      return cart.map((item) =>
        item.productoId === action.productoId && (item.loteId ?? "") === (action.loteId ?? "")
          ? { ...item, cantidad: Math.max(1, action.cantidad) }
          : item,
      );
    case "CLEAR_CART":
      return [];
  }
}

/* ------------------------------------------------------------------ */
/* Traducción DTO → modelo de la interfaz                              */
/* ------------------------------------------------------------------ */

const estadoVacio = (): StoreState => ({
  users: [],
  suppliers: [],
  clients: [],
  products: [],
  prices: [],
  lots: [],
  sales: [],
  payments: [],
  supplierPayments: [],
  movements: [],
  cashCloses: [],
  orders: [],
  cart: [],
  fechaOperativa: undefined,
});

const mapUsuario = (dto: UsuarioDto): User => ({
  id: dto.id,
  nombre: dto.nombre,
  correo: dto.correo,
  rol: dto.rol,
  activo: dto.activo,
  proveedorId: dto.proveedorId ?? undefined,
  clienteId: dto.clienteId ?? undefined,
});

const mapProducto = (dto: ProductoDto): Product => ({
  id: dto.id,
  codigo: dto.codigo,
  nombre: dto.nombre,
  categoria: dto.categoria,
  unidad: dto.unidad,
  organico: dto.organico,
  stockMinimo: dto.stockMinimo,
  activo: dto.activo,
});

const mapPrecio = (dto: PrecioDto, productoId: string): Price => ({
  productoId,
  calidad: dto.calidad,
  precioCompra: dto.precioCompra,
  precioVenta: dto.precioVenta,
  precioMayoreo: dto.precioMayoreo,
  precioRestaurante: dto.precioRestaurante,
});

const mapLote = (dto: LoteDto): Lot => ({
  id: dto.id,
  codigo: dto.codigo,
  productoId: dto.productoId,
  proveedorId: dto.proveedorId,
  calidad: dto.calidad,
  ubicacion: dto.ubicacion ?? "",
  fechaRecepcion: dto.fechaRecepcion,
  fechaCosecha: dto.fechaCosecha ?? "",
  fechaCaducidad: dto.fechaCaducidad ?? "",
  cantidadRecibida: dto.cantidadRecibida,
  cantidadDisponible: dto.cantidadDisponible,
  merma: dto.merma,
  precioCompra: dto.precioCompra,
  formaPagoProveedor: dto.formaPagoProveedor,
  estado: dto.estado,
});

const mapCliente = (dto: ClienteDto): Client => ({
  id: dto.id,
  codigo: dto.codigo,
  nombre: dto.nombre,
  rfc: dto.rfc,
  tipo: dto.tipo,
  limiteCredito: dto.limiteCredito,
  diasCredito: dto.diasCredito,
  creditoAutorizado: dto.creditoAutorizado,
  activo: dto.activo ?? true,
});

const mapProveedor = (dto: ProveedorDto): Supplier => ({
  id: dto.id,
  codigo: dto.codigo,
  nombre: dto.nombre,
  contacto: dto.contacto ?? "",
  telefono: dto.telefono ?? "",
  tipoPago: dto.tipoPago,
  activo: dto.activo ?? true,
});

const mapVenta = (dto: {
  id: string;
  codigo: string;
  clienteId: string;
  usuarioId?: string;
  fecha: string;
  total: number;
  pagado?: number;
  saldo?: number;
  condicion: "contado" | "credito";
  fechaLimite?: string | null;
  estado: Sale["estado"];
  items: { loteId: string; productoId: string; cantidad: number; precioUnitario: number }[];
}): Sale => ({
  id: dto.id,
  codigo: dto.codigo,
  clienteId: dto.clienteId,
  usuarioId: dto.usuarioId,
  fecha: dto.fecha,
  items: dto.items.map((item) => ({
    loteId: item.loteId,
    productoId: item.productoId,
    cantidad: item.cantidad,
    precioUnitario: item.precioUnitario,
  })),
  total: dto.total,
  pagado: dto.pagado,
  saldo: dto.saldo,
  condicion: dto.condicion,
  fechaLimite: dto.fechaLimite ?? undefined,
  estado: dto.estado,
});

const mapPago = (dto: PagoDto): Payment => ({
  id: dto.id,
  codigo: dto.codigo,
  ventaId: dto.ventaId,
  metodo: dto.metodo,
  monto: dto.monto,
  fecha: dto.fecha,
});

const mapPagoProveedor = (dto: PagoProveedorDto): SupplierPayment => ({
  id: dto.id,
  codigo: dto.codigo,
  proveedorId: dto.proveedorId,
  loteId: dto.loteId ?? undefined,
  concepto: dto.concepto ?? "",
  referencia: dto.referencia ?? null,
  metodo: dto.metodo,
  monto: dto.monto,
  pagado: dto.pagado,
  fechaPago: dto.fechaPago,
  estado: dto.estado,
});

const mapCorte = (dto: {
  id: string;
  fecha: string;
  totalesPorMetodo: CashClose["totalesPorMetodo"];
  entradas: number;
  salidas: number;
  totalCaja: number;
  diferencia: number;
}): CashClose => ({
  id: dto.id,
  fecha: dto.fecha,
  totalesPorMetodo: dto.totalesPorMetodo,
  entradas: dto.entradas,
  salidas: dto.salidas,
  totalCaja: dto.totalCaja,
  diferencia: dto.diferencia,
});

const mapPedido = (dto: PedidoDto): Order => ({
  id: dto.id,
  codigo: dto.codigo,
  clienteId: dto.clienteId,
  fecha: dto.fecha,
  items: dto.items.map((item) => ({
    loteId: "",
    productoId: item.productoId,
    cantidad: item.cantidad,
    precioUnitario: item.precioUnitario ?? 0,
  })),
  total: dto.total,
  estadoPedido: dto.estadoPedido,
  ventaId: dto.ventaId ?? undefined,
});

/* ------------------------------------------------------------------ */
/* Sesión persistida (token + perfil)                                 */
/* ------------------------------------------------------------------ */

function leerSesion(): UsuarioDto | null {
  try {
    const crudo = localStorage.getItem(SESION_KEY) ?? sessionStorage.getItem(SESION_KEY) ?? null;
    return crudo ? (JSON.parse(crudo) as UsuarioDto) : null;
  } catch {
    return null;
  }
}

function guardarSesion(usuario: UsuarioDto, persistir: boolean) {
  try {
    localStorage.removeItem(SESION_KEY);
    sessionStorage.removeItem(SESION_KEY);
    (persistir ? localStorage : sessionStorage).setItem(SESION_KEY, JSON.stringify(usuario));
  } catch {
    // sin efecto
  }
}

function borrarSesion() {
  try {
    localStorage.removeItem(SESION_KEY);
    sessionStorage.removeItem(SESION_KEY);
  } catch {
    // sin efecto
  }
}

/* ------------------------------------------------------------------ */
/* Carga de datos según el rol                                        */
/* ------------------------------------------------------------------ */

const pedir = async <T,>(promesa: Promise<T>): Promise<T | null> => {
  try {
    return await promesa;
  } catch (error) {
    // Un endpoint no permitido (403) no debe tumbar toda la pantalla, pero un
    // fallo de red sí debe mostrarse como error global con opción de reintento.
    if (error instanceof ApiError && error.status === 0) throw error;
    return null;
  }
};

async function cargarDatos(usuario: UsuarioDto): Promise<StoreState> {
  const state = estadoVacio();
  const rol = usuario.rol;

  /* ---------------- Cliente ---------------- */
  if (rol === "cliente") {
    const [catalogo, cuenta, pedidos] = await Promise.all([
      pedir(api.catalogo()),
      pedir(api.miCuenta()),
      pedir(api.pedidos()),
    ]);
    if (catalogo) {
      state.products = catalogo.productos.map(mapProducto);
      state.prices = catalogo.productos.flatMap((producto) =>
        producto.precios.map((precio) => mapPrecio(precio, producto.id)),
      );
      state.lots = catalogo.lotes.map(mapLote);
    }
    if (cuenta) {
      state.clients = [mapCliente(cuenta.cliente)];
      state.sales = cuenta.ventas.map(mapVenta);
      state.payments = cuenta.pagos.map(mapPago);
    }
    if (pedidos) state.orders = pedidos.datos.map(mapPedido);
    return state;
  }

  /* ---------------- Agricultor ---------------- */
  if (rol === "agricultor") {
    const productos = await pedir(api.productos());
    if (productos) {
      state.products = productos.productos.map(mapProducto);
      state.prices = productos.productos.flatMap((producto) =>
        producto.precios.map((precio) => mapPrecio(precio, producto.id)),
      );
    }
    if (usuario.proveedorId) {
      const cuenta = await pedir(api.cuentaProveedor(usuario.proveedorId));
      if (cuenta) {
        state.suppliers = [mapProveedor(cuenta.proveedor)];
        const porCodigo = new Map(state.products.map((producto) => [producto.codigo, producto.id]));
        state.lots = cuenta.lotes
          .map((lote) => {
            const productoId = porCodigo.get(lote.productoCodigo);
            if (!productoId) return null;
            return {
              id: lote.id,
              codigo: lote.codigo,
              productoId,
              proveedorId: cuenta.proveedor.id,
              calidad: "primera",
              ubicacion: "",
              fechaRecepcion: lote.fechaRecepcion,
              fechaCosecha: "",
              fechaCaducidad: lote.fechaCaducidad ?? "",
              cantidadRecibida: lote.cantidadRecibida,
              cantidadDisponible: lote.cantidadDisponible,
              merma: lote.merma,
              precioCompra: lote.precioCompra,
              formaPagoProveedor: cuenta.proveedor.tipoPago,
            } satisfies Lot;
          })
          .filter((lote): lote is Lot => lote !== null);
      }
    }
    const pagosProveedor = await pedir(api.pagosProveedores());
    if (pagosProveedor) state.supplierPayments = pagosProveedor.pagos.map(mapPagoProveedor);
    return state;
  }

  /* ---------------- Bodega ---------------- */
  const [productos, inventario, ventas, pagos, clientes, proveedores, pagosProveedor, pedidos] =
    await Promise.all([
      pedir(api.productos()),
      pedir(api.inventario({ pageSize: 1000 })),
      pedir(api.ventas({ pageSize: 1000 })),
      pedir(api.pagos({ pageSize: 1000 })),
      pedir(api.clientes()),
      pedir(api.proveedores()),
      pedir(api.pagosProveedores()),
      pedir(api.pedidos({ pageSize: 1000 })),
    ]);

  if (productos) {
    state.products = productos.productos.map(mapProducto);
    state.prices = productos.productos.flatMap((producto) =>
      producto.precios.map((precio) => mapPrecio(precio, producto.id)),
    );
  }
  if (inventario) {
    state.fechaOperativa = inventario.fechaOperativa;
    state.lots = inventario.productos.flatMap((producto) => producto.lotes.map(mapLote));
  }
  if (ventas) state.sales = ventas.datos.map(mapVenta);
  if (pagos) state.payments = pagos.datos.map(mapPago);
  if (clientes) state.clients = clientes.clientes.map(mapCliente);
  if (proveedores) state.suppliers = proveedores.proveedores.map(mapProveedor);
  if (pagosProveedor) state.supplierPayments = pagosProveedor.pagos.map(mapPagoProveedor);
  if (pedidos) state.orders = pedidos.datos.map(mapPedido);

  if (rol === "admin" || rol === "almacenista" || rol === "vendedor") {
    const movimientos = await pedir(api.movimientos({ pageSize: 1000 }));
    if (movimientos) {
      state.movements = movimientos.datos.map((movimiento): Movement => ({
        id: movimiento.id,
        tipo: movimiento.tipo,
        loteId: movimiento.loteId,
        cantidad: movimiento.cantidad,
        fecha: movimiento.fecha,
        nota: movimiento.nota ?? "",
      }));
    }
  }

  if (rol === "admin" || rol === "cajero") {
    const cortes = await pedir(api.cortes());
    if (cortes) state.cashCloses = cortes.cortes.map(mapCorte);
  }

  if (rol === "admin") {
    const usuarios = await pedir(api.usuarios());
    if (usuarios) state.users = usuarios.usuarios.map(mapUsuario);
  }

  return state;
}

/* ------------------------------------------------------------------ */
/* Acciones de negocio                                                 */
/* ------------------------------------------------------------------ */

export interface CheckoutInput {
  clienteId: string;
  items: { productoId: string; cantidad: number; loteId?: string }[];
  condicion: "contado" | "credito";
  tipoPago?: "completo" | "anticipo" | "parcial";
  metodo?: "efectivo" | "spei" | "tarjeta" | "oxxo" | "mercadopago";
  monto?: number;
  montoEnvio?: number;
  fechaLimite?: string;
}

export interface Acciones {
  recibirLote: (input: EntradaLoteInput) => Promise<Lot>;
  registrarVenta: (input: VentaInput) => Promise<Sale>;
  confirmarCarrito: (input: CheckoutInput) => Promise<{ venta: Sale; pedido: Order | null }>;
  registrarPago: (input: {
    ventaId: string;
    monto: number;
    metodo: Payment["metodo"];
    tipo?: "completo" | "anticipo" | "parcial";
  }) => Promise<void>;
  cerrarCaja: (efectivoEsperado: number) => Promise<void>;
  registrarMerma: (loteId: string, cantidad: number, nota?: string) => Promise<void>;
  registrarConteo: (loteId: string, cantidadFisica: number, nota?: string) => Promise<void>;
  guardarPrecio: (precio: Price) => Promise<void>;
  crearUsuario: (input: {
    nombre: string;
    correo: string;
    password: string;
    rol: User["rol"];
    proveedorId?: string;
    clienteId?: string;
  }) => Promise<void>;
  actualizarUsuario: (
    id: string,
    input: {
      nombre?: string;
      correo?: string;
      password?: string;
      rol?: User["rol"];
      proveedorId?: string;
      clienteId?: string;
      activo?: boolean;
    },
  ) => Promise<void>;
  desactivarUsuario: (id: string) => Promise<void>;
  cambiarEstadoPedido: (id: string, estadoPedido: Order["estadoPedido"]) => Promise<void>;
  cambiarPassword: (passwordActual: string, passwordNueva: string) => Promise<void>;
  register: (input: {
    nombre: string;
    correo: string;
    password: string;
    rol?: User["rol"];
  }) => Promise<{ ok: boolean; mensaje: string; usuario: UsuarioDto }>;
  forgotPassword: (correo: string) => Promise<{ ok: boolean; mensaje: string; token?: string }>;
  resetPassword: (
    token: string,
    passwordNueva: string,
  ) => Promise<{
    ok: boolean;
    mensaje: string;
  }>;
  sugerirLote: (productoId: string) => Promise<SugerenciaDto>;
  crearProveedor: (input: {
    nombre: string;
    contacto: string;
    telefono: string;
    ubicacion?: string;
    rfc?: string;
    tipoPago: "al_recibir" | "consignacion" | "plazo";
  }) => Promise<Supplier>;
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
  ) => Promise<Supplier>;
  toggleProveedorActivo: (id: string, activo: boolean) => Promise<void>;
  crearCliente: (input: {
    nombre: string;
    rfc: string;
    tipo: "mayorista" | "restaurante" | "publico";
    telefono: string;
    correo: string;
    creditoAutorizado?: boolean;
    limiteCredito?: number;
    diasCredito?: number;
  }) => Promise<Client>;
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
  ) => Promise<Client>;
  toggleClienteActivo: (id: string, activo: boolean) => Promise<void>;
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
  }) => Promise<Product>;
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
  ) => Promise<Product>;
  toggleProductoActivo: (id: string, activo: boolean) => Promise<void>;
  registrarPagoProveedor: (
    proveedorId: string,
    input: {
      metodo: "efectivo" | "spei" | "tarjeta" | "oxxo" | "mercadopago";
      monto: number;
      fecha: string;
      referencia?: string;
      nota?: string;
    },
  ) => Promise<PagoProveedorAbonoDto>;
  estadoCuenta: (proveedorId: string, desde?: string, hasta?: string) => Promise<EstadoCuentaDto>;
}

export interface StoreValue {
  state: StoreState;
  currentUser: User | null;
  /** true mientras se cargan los datos del servidor. */
  cargando: boolean;
  /** Error global de carga (no se pudieron obtener los datos). */
  error: string | null;
  /** true mientras se ejecuta una operación de escritura. */
  guardando: boolean;
  dispatch: React.Dispatch<CartAction>;
  login: (correo: string, password: string, persistir?: boolean) => Promise<boolean>;
  logout: () => void;
  refresh: () => Promise<void>;
  register: (input: {
    nombre: string;
    correo: string;
    password: string;
    rol?: User["rol"];
  }) => Promise<{ ok: boolean; mensaje: string; usuario: UsuarioDto }>;
  forgotPassword: (correo: string) => Promise<{ ok: boolean; mensaje: string; token?: string }>;
  resetPassword: (
    token: string,
    passwordNueva: string,
  ) => Promise<{
    ok: boolean;
    mensaje: string;
  }>;
  acciones: Acciones;
}

const StoreContext = createContext<StoreValue | null>(null);

export const mensajeDeError = (error: unknown): string => {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Ocurrió un error inesperado";
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StoreState>(() => estadoVacio());
  const [cart, dispatch] = useReducer(cartReducer, [] as CartItem[]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const usuarioRef = useRef<UsuarioDto | null>(null);

  /* ---------------- Eventos de la API ---------------- */
  useEffect(
    () =>
      onApiEvent((evento) => {
        if (evento === "desautorizado") {
          borrarToken();
          borrarSesion();
          // Guardar la ruta actual para redirigir tras el próximo login
          guardarDestinoLogin(window.location.pathname);
          usuarioRef.current = null;
          setCurrentUser(null);
          setState(estadoVacio());
          setError("Tu sesión expiró. Inicia sesión nuevamente.");
        }
      }),
    [],
  );

  /* ---------------- Restaurar sesión ---------------- */
  useEffect(() => {
    let vivo = true;
    const token = leerToken();
    if (!token) {
      setCargando(false);
      return;
    }
    const guardado = leerSesion();
    api
      .me()
      .then(async ({ usuario }) => {
        if (!vivo) return;
        usuarioRef.current = usuario;
        setCurrentUser(mapUsuario(usuario));
        const datos = await cargarDatos(usuario);
        if (!vivo) return;
        setState({ ...datos, cart: [] });
      })
      .catch(() => {
        if (!vivo) return;
        borrarToken();
        borrarSesion();
        usuarioRef.current = null;
        setCurrentUser(null);
      })
      .finally(() => {
        if (vivo) setCargando(false);
      });
    void guardado;
    return () => {
      vivo = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    const usuario = usuarioRef.current;
    if (!usuario) return;
    try {
      const datos = await cargarDatos(usuario);
      setState({ ...datos, cart });
      setError(null);
    } catch (e) {
      setError(mensajeDeError(e));
    }
  }, [cart]);

  const login = useCallback(async (correo: string, password: string, persistir = true) => {
    setError(null);
    try {
      const respuesta = await api.login(correo, password);
      guardarToken(respuesta.token, persistir);
      guardarSesion(respuesta.usuario, persistir);
      usuarioRef.current = respuesta.usuario;
      setCurrentUser(mapUsuario(respuesta.usuario));
      setCargando(true);
      const datos = await cargarDatos(respuesta.usuario);
      setState({ ...datos, cart: [] });
      return true;
    } catch (e) {
      setError(mensajeDeError(e));
      return false;
    } finally {
      setCargando(false);
    }
  }, []);

  const logout = useCallback(() => {
    borrarToken();
    borrarSesion();
    usuarioRef.current = null;
    setCurrentUser(null);
    setState(estadoVacio());
    setError(null);
  }, []);

  /* ---------------- Acciones ---------------- */
  const acciones = useMemo<Acciones>(() => {
    const ejecutar = async <T,>(operacion: () => Promise<T>): Promise<T> => {
      setGuardando(true);
      try {
        const resultado = await operacion();
        await refresh();
        return resultado;
      } finally {
        setGuardando(false);
      }
    };

    return {
      recibirLote: (input) =>
        ejecutar(async () => {
          const { lote } = await api.crearLote(input);
          return mapLote(lote);
        }),

      registrarVenta: (input) =>
        ejecutar(async () => {
          const { venta } = await api.crearVenta(input);
          return mapVenta(venta);
        }),

      confirmarCarrito: (input) =>
        ejecutar(async () => {
          const respuesta = await api.checkout(input);
          return {
            venta: mapVenta(respuesta.venta),
            pedido: respuesta.pedido ? mapPedido(respuesta.pedido) : null,
          };
        }),

      registrarPago: (input) =>
        ejecutar(async () => {
          await api.registrarPago(input);
        }),

      cerrarCaja: (efectivoEsperado) =>
        ejecutar(async () => {
          await api.crearCorte(efectivoEsperado);
        }),

      registrarMerma: (loteId, cantidad, nota) =>
        ejecutar(async () => {
          await api.registrarMerma(loteId, cantidad, nota);
        }),

      registrarConteo: (loteId, cantidadFisica, nota) =>
        ejecutar(async () => {
          await api.registrarConteo(loteId, cantidadFisica, nota);
        }),

      guardarPrecio: (precio) =>
        ejecutar(async () => {
          await api.guardarPrecio(precio.productoId, {
            calidad: precio.calidad,
            precioCompra: precio.precioCompra,
            precioVenta: precio.precioVenta,
            precioMayoreo: precio.precioMayoreo,
            precioRestaurante: precio.precioRestaurante,
          });
        }),

      crearUsuario: (input) =>
        ejecutar(async () => {
          await api.crearUsuario(input);
        }),

      actualizarUsuario: (id, input) =>
        ejecutar(async () => {
          await api.actualizarUsuario(id, input);
        }),

      desactivarUsuario: (id) =>
        ejecutar(async () => {
          await api.desactivarUsuario(id);
        }),

      cambiarEstadoPedido: (id, estadoPedido) =>
        ejecutar(async () => {
          await api.cambiarEstadoPedido(id, estadoPedido);
        }),

      cambiarPassword: (passwordActual, passwordNueva) =>
        ejecutar(async () => {
          await api.cambiarPassword(passwordActual, passwordNueva);
        }),

      register: (input) =>
        ejecutar(async () => {
          const respuesta = await api.register(input);
          return respuesta;
        }),

      forgotPassword: (correo) =>
        ejecutar(async () => {
          const respuesta = await api.forgotPassword(correo);
          return respuesta;
        }),

      resetPassword: (token, passwordNueva) =>
        ejecutar(async () => {
          const respuesta = await api.resetPassword(token, passwordNueva);
          return respuesta;
        }),

      sugerirLote: (productoId) => api.sugerirLote(productoId),

      crearProveedor: (input) =>
        ejecutar(async () => {
          const { proveedor } = await api.crearProveedor(input);
          return mapProveedor(proveedor);
        }),

      actualizarProveedor: (id, input) =>
        ejecutar(async () => {
          const { proveedor } = await api.actualizarProveedor(id, input);
          return mapProveedor(proveedor);
        }),

      toggleProveedorActivo: (id, activo) =>
        ejecutar(async () => {
          await api.toggleProveedorActivo(id, activo);
        }),

      crearCliente: (input) =>
        ejecutar(async () => {
          const { cliente } = await api.crearCliente(input);
          return mapCliente(cliente);
        }),

      actualizarCliente: (id, input) =>
        ejecutar(async () => {
          const { cliente } = await api.actualizarCliente(id, input);
          return mapCliente(cliente);
        }),

      toggleClienteActivo: (id, activo) =>
        ejecutar(async () => {
          await api.toggleClienteActivo(id, activo);
        }),

      crearProducto: (input) =>
        ejecutar(async () => {
          const { producto } = await api.crearProducto(input);
          return mapProducto(producto);
        }),

      actualizarProducto: (id, input) =>
        ejecutar(async () => {
          const { producto } = await api.actualizarProducto(id, input);
          return mapProducto(producto);
        }),

      toggleProductoActivo: (id, activo) =>
        ejecutar(async () => {
          await api.toggleProductoActivo(id, activo);
        }),

      registrarPagoProveedor: (proveedorId, input) =>
        ejecutar(async () => {
          const { pago } = await api.registrarPagoProveedor(proveedorId, input);
          return pago;
        }),

      estadoCuenta: (proveedorId, desde, hasta) =>
        ejecutar(async () => {
          return await api.estadoCuenta(proveedorId, desde, hasta);
        }),
    };
  }, [refresh]);

  const valor = useMemo<StoreValue>(
    () => ({
      state: { ...state, cart },
      currentUser,
      cargando,
      error,
      guardando,
      dispatch,
      login,
      logout,
      refresh,
      register: acciones.register,
      forgotPassword: acciones.forgotPassword,
      resetPassword: acciones.resetPassword,
      acciones,
    }),
    [state, cart, currentUser, cargando, error, guardando, login, logout, refresh, acciones],
  );

  return <StoreContext.Provider value={valor}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore debe usarse dentro de StoreProvider");
  return value;
}
