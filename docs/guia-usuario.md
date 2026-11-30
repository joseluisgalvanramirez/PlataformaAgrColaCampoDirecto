# Guía de Usuario - CampoBodega

Esta guía describe cómo utilizar la plataforma CampoBodega para la gestión de bodega, inventario y ventas de productos agrícolas frescos.

## 1. Inicio de Sesión

Para acceder al sistema, necesitas credenciales válidas proporcionadas por el administrador del sistema.

### Pasos para iniciar sesión:

1. Abre el navegador y dirígete a `http://localhost:5173`
2. Ingresa tu correo electrónico en el campo correspondiente
3. Ingresa tu contraseña
4. Marca la casilla "Recordarme" si deseas que el sistema recuerde tu sesión
5. Haz clic en el botón **"Entrar a mi cuenta"**

### Credenciales de prueba

| Rol           | Correo              | Contraseña |
| ------------- | ------------------- | ---------- |
| Administrador | admin@campo.mx      | 1234       |
| Almacenista   | almacen@campo.mx    | 1234       |
| Cajero        | caja@campo.mx       | 1234       |
| Vendedor      | ventas@campo.mx     | 1234       |
| Agricultor    | agricultor@campo.mx | 1234       |
| Cliente       | cliente@campo.mx    | 1234       |

## 2. Dashboard

Una vez iniciada sesión, serás redirigido a tu panel de control según tu rol:

- **Administrador**: Acceso a todas las funciones del sistema
- **Almacenista**: Gestión de recepción e inventario
- **Cajero**: Gestión de ventas y corte de caja
- **Vendedor**: Registro de ventas
- **Agricultor**: Consulta de su cuenta de proveedor
- **Cliente**: Consulta del catálogo y realización de pedidos

## 3. Recepción de Producto (Almacenista)

Esta función permite registrar la entrada de productos a la bodega.

### Pasos:

1. Inicia sesión como almacenista
2. Haz clic en **"Recepción"** en el menú lateral
3. Completa el formulario con los siguientes datos:
   - **Proveedor**: Selecciona el proveedor
   - **Producto**: Selecciona el producto recibido
   - **Calidad**: Selecciona la calidad del producto
   - **Peso recibido**: Ingresa la cantidad en kg
   - **Fecha de cosecha**: Fecha de cosecha del producto
   - **Fecha de caducidad**: Fecha de caducidad del producto
   - **Forma de pago**: Selecciona cómo se pagará al proveedor
4. Haz clic en **"Guardar entrada"**

El sistema generará automáticamente un lote con un código único y generará una etiqueta QR para trazabilidad.

## 4. Venta de Mercancía (Vendedor)

Esta función permite registrar ventas de productos a clientes.

### Pasos:

1. Inicia sesión como vendedor
2. Haz clic en **"Venta / salida"** en el menú lateral
3. Selecciona al cliente desde el desplegable
4. Selecciona la condición de pago:
   - **Pago completo**: Pago inmediato
   - **Anticipo 30%**: Pago parcial inicial
   - **Crédito con fecha límite**: Pago a crédito
5. Selecciona el lote y la cantidad a vender
6. Selecciona el método de pago
7. Haz clic en **"Confirmar venta"**

El sistema validará automáticamente:

- Que exista stock disponible
- Que el cliente tenga crédito autorizado (si aplica)
- Que el precio sea válido

## 5. Corte de Caja (Cajero)

Esta función permite cerrar la caja del día y conciliar los pagos.

### Pasos:

1. Inicia sesión como cajero
2. Haz clic en **"Cuentas"** en el menú lateral
3. Registra los pagos recibidos si es necesario:
   - Haz clic en "Registrar pago"
   - Ingresa el monto y selecciona el método de pago
   - Haz clic en "Aplicar pago"
4. Haz clic en **"Corte de caja"** en el menú lateral
5. Ingresa el efectivo contado en caja
6. Haz clic en **"Cerrar caja"**

## 6. Consulta de Cuenta (Agricultor)

Esta función permite al agricultor consultar su cuenta y los pagos pendientes.

### Pasos:

1. Inicia sesión como agricultor
2. Haz clic en **"Mi cuenta y pagos"** en el menú lateral
3. Verás la información de tu proveedor asociado y los pagos pendientes

## 7. Compra desde el Catálogo (Cliente)

Esta función permite a los clientes comprar productos desde el catálogo.

### Pasos:

1. Inicia sesión como cliente
2. Verás el catálogo de productos disponibles
3. Haz clic en **"Agregar"** en el producto que deseas comprar
4. Haz clic en el icono del carrito para ver tu carrito
5. Haz clic en **"Confirmar pedido"** para finalizar la compra

## 6. Gestión de Usuarios (Administrador)

Esta función permite al administrador crear y gestionar usuarios.

### Pasos:

1. Inicia sesión como administrador
2. Haz clic en **"Usuarios y permisos"** en el menú lateral
3. Para crear un usuario:
   - Haz clic en "Nuevo usuario"
   - Completa los datos: nombre, correo, contraseña, rol
   - Si es agricultor, selecciona su proveedor
   - Si es cliente, selecciona su cliente
   - Haz clic en "Guardar usuario"

## 7. Gestión de Productos (Administrador/Almacenista)

Esta función permite dar de alta y gestionar productos.

### Pasos:

1. Inicia sesión como administrador o almacenista
2. Haz clic en **"Productos"** en el menú lateral
3. Haz clic en "Nuevo producto"
4. Completa los datos del producto:
   - Nombre, código, categoría, unidad
   - Precios por calidad (compra, venta, mayoreo, restaurante)
   - Stock mínimo
5. Haz clic en "Guardar producto"

## 8. Gestión de Proveedores

Esta función permite dar de alta y gestionar proveedores.

### Pasos:

1. Inicia sesión como administrador
2. Haz clic en **"Proveedores"** en el menú lateral
3. Haz clic en "Nuevo proveedor"
4. Completa los datos del proveedor
5. Haz clic en "Guardar proveedor"
