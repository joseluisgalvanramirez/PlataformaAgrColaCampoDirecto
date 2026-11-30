# Documentación de la API - CampoBodega

Este documento describe los endpoints de la API REST de CampoBodega.

## Base URL

```
http://localhost:3001
```

## Autenticación

CampoBodega utiliza autenticación basada en JWT (JSON Web Tokens). Todas las peticiones autenticadas deben incluir el token en el encabezado `Authorization`:

```
Authorization: Bearer <token>
```

## Endpoints de Autenticación

### POST /auth/login

Inicia sesión con correo y contraseña.

**Body:**

```json
{
  "correo": "admin@campo.mx",
  "password": "1234"
}
```

**Respuesta:**

```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "tokenType": "Bearer",
  "expiraEn": 28800,
  "expiraEnHoras": 8,
  "usuario": {
    "id": "e5555555-5555-4555-8555-555555555555",
    "nombre": "Laura Méndez",
    "correo": "admin@campo.mx",
    "rol": "admin",
    "activo": true
  }
}
```

### POST /auth/register

Registra un nuevo usuario.

**Body:**

```json
{
  "nombre": "Juan Pérez",
  "correo": "juan@campo.mx",
  "password": "Test1234!",
  "rol": "vendedor"
}
```

### POST /auth/forgot-password

Solicita restablecimiento de contraseña. Envía un token de restablecimiento al correo del usuario (en desarrollo, el token se devuelve en la respuesta).

**Body:**

```json
{
  "correo": "admin@campo.mx"
}
```

### POST /auth/reset-password

Restablece la contraseña usando un token válido.

**Body:**

```json
{
  "token": "abc123def456...",
  "passwordNueva": "NuevaContraseña123!"
}
```

### PATCH /auth/password

Cambia la contraseña del usuario autenticado (requiere autenticación).

**Headers:** `Authorization: Bearer <token>`

**Body:**

```json
{
  "passwordActual": "ContraseñaActual123!",
  "passwordNueva": "NuevaContraseña123!"
}
```

## Endpoints de Ventas

### POST /ventas

Crea una nueva venta.

**Headers:** `Authorization: Bearer <token>`

**Body:**

```json
{
  "clienteId": "22222222-0000-4000-8000-000000000001",
  "condicion": "credito",
  "items": [
    {
      "productoId": "prod1",
      "cantidad": 10,
      "loteId": "lot1",
      "precioUnitario": 68
    }
  ],
  "metodo": "spei",
  "tipoPago": "completo",
  "monto": 680
}
```

### GET /ventas

Lista las ventas con paginación y filtros.

**Query Params:**

- `page`: Número de página (default: 1)
- `pageSize`: Tamaño de página (default: 20)
- `q`: Búsqueda por texto
- `clienteId`: Filtrar por cliente
- `estado`: Filtrar por estado (pendiente, parcial, pagado, cancelado, vencido)
- `desde`: Fecha desde (YYYY-MM-DD)
- `hasta`: Fecha hasta (YYYY-MM-DD)

### GET /ventas/:id

Obtiene los detalles de una venta específica.

## Endpoints de Productos

### GET /productos

Lista todos los productos con sus precios.

### POST /productos

Crea un nuevo producto.

**Body:**

```json
{
  "codigo": "AGU-0426",
  "nombre": "Aguacate Hass",
  "categoria": "Frutas",
  "unidad": "kg",
  "organico": true,
  "stockMinimo": 100,
  "precios": [
    {
      "calidad": "Primera",
      "precioCompra": 48,
      "precioVenta": 68,
      "precioMayoreo": 56,
      "precioRestaurante": 65
    }
  ]
}
```

### GET /productos/:id

Obtiene los detalles de un producto específico.

## Endpoints de Lotes

### GET /lotes

Lista los lotes con paginación y filtros.

**Query Params:**

- `productoId`: Filtrar por producto
- `proveedorId`: Filtrar por proveedor
- `calidad`: Filtrar por calidad
- `desde`: Fecha de recepción desde
- `hasta`: Fecha de recepción hasta

### POST /lotes

Crea un nuevo lote (recepción de producto).

**Body:**

```json
{
  "productoId": "prod1",
  "proveedorId": "prov1",
  "calidad": "primera",
  "ubicacion": "A-04 · CF2",
  "fechaCosecha": "2026-03-01",
  "fechaCaducidad": "2026-03-15",
  "cantidad": 500,
  "precioCompra": 48,
  "formaPagoProveedor": "consignacion"
}
```

## Endpoints de Clientes

### GET /clientes

Lista los clientes con paginación y filtros.

### POST /clientes

Crea un nuevo cliente.

**Body:**

```json
{
  "nombre": "Restaurante Ocaso",
  "rfc": "ROC190823AB1",
  "tipo": "restaurante",
  "telefono": "555-0101",
  "correo": "contacto@restauranteocaso.mx",
  "creditoAutorizado": true,
  "limiteCredito": 50000,
  "diasCredito": 15
}
```

## Endpoints de Proveedores

### GET /proveedores

Lista los proveedores.

### POST /proveedores

Crea un nuevo proveedor.

**Body:**

```json
{
  "nombre": "Finca El Encino",
  "contacto": "Juan Pérez",
  "telefono": "443 555 0182",
  "rfc": "FE12345678",
  "tipoPago": "consignacion"
}
```

## Endpoints de Pagos

### POST /pagos

Registra un pago de cliente.

**Body:**

```json
{
  "ventaId": "venta1",
  "monto": 100,
  "metodo": "efectivo",
  "tipo": "completo"
}
```

## Endpoints de Cortes de Caja

### POST /cortes

Cierra la caja del día.

**Body:**

```json
{
  "efectivoEsperado": 500
}
```

## Códigos de Error

| Código | Descripción                                         |
| ------ | --------------------------------------------------- |
| 400    | Datos de entrada inválidos                          |
| 401    | No autorizado (token inválido o expirado)           |
| 403    | No tiene permisos para esta operación               |
| 404    | Recurso no encontrado                               |
| 409    | Conflicto (ej. venta duplicada, stock insuficiente) |
| 422    | Error de validación (datos inválidos)               |

## Códigos de Rol

| Rol         | Descripción                         |
| ----------- | ----------------------------------- |
| admin       | Administrador con acceso completo   |
| almacenista | Gestiona recepción e inventario     |
| cajero      | Gestiona ventas y corte de caja     |
| vendedor    | Registra ventas                     |
| agricultor  | Consulta su cuenta de proveedor     |
| cliente     | Consulta catálogo y realiza pedidos |
