# Limitaciones Conocidas - CampoBodega

Este documento describe las limitaciones conocidas del sistema CampoBodega en su versión actual.

## 1. Limitaciones de Funcionalidad

### 1.1 Facturación CFDI (Facturama)

- **Estado**: No implementada completamente
- **Descripción**: La interfaz muestra un botón "Generar factura CFDI (no disponible)" que está deshabilitado
- **Impacto**: Los usuarios no pueden generar facturas CFDI desde el sistema
- **Alternativa**: Los usuarios deben generar facturas manualmente utilizando el sistema de Facturama por separado

### 1.2 Pagos a Proveedores (Mercado Pago)

- **Estado**: Integración parcial
- **Descripción**: La integración con Mercado Pago para pagos a proveedores no está completamente implementada
- **Impacto**: Los pagos a proveedores deben registrarse manualmente en el sistema
- **Alternativa**: Registrar pagos manualmente y procesar el pago real por separado

### 1.3 Reportes Avanzados

- **Estado**: Limitado
- **Descripción**: Los reportes disponibles son limitados y no incluyen análisis avanzados
- **Impacto**: Los usuarios no pueden generar reportes personalizados o avanzados
- **Alternativa**: Exportar datos y generar reportes externos

## 2. Limitaciones de Rendimiento

### 2.1 Volumen de Datos

- **Estado**: No probado con grandes volúmenes
- **Descripción**: El sistema no ha sido probado con grandes volúmenes de datos (miles de productos, lotes, ventas)
- **Impacto**: Posible degradación del rendimiento con grandes volúmenes de datos
- **Recomendación**: Realizar pruebas de carga antes de implementar en producción con grandes volúmenes

### 2.2 Concurrent Users

- **Estado**: No probado con múltiples usuarios concurrentes
- **Descripción**: El sistema no ha sido probado con múltiples usuarios accediendo simultáneamente
- **Impacto**: Posibles problemas de concurrencia bajo carga alta
- **Recomendación**: Realizar pruebas de concurrencia antes de implementar en producción

## 3. Limitaciones de Seguridad

### 3.1 Almacenamiento de Contraseñas

- **Estado**: Implementado con bcrypt
- **Descripción**: Las contraseñas se almacenan como hash bcrypt con 10 rondas
- **Recomendación**: Implementar política de rotación de contraseñas

### 3.2 Tokens de Sesión

- **Estado**: JWT con expiración de 8 horas
- **Descripción**: Los tokens JWT expiran después de 8 horas
- **Recomendación**: Implementar refresh tokens para sesiones más largas sin interrupción

## 4. Limitaciones de Integración

### 4.1 Integración con Sistemas Externos

- **Estado**: Limitada
- **Descripción**: No hay integración automática con sistemas externos (ERP, contabilidad, etc.)
- **Impacto**: Los datos deben ser exportados/importados manualmente
- **Alternativa**: Exportar datos en formato CSV y importar manualmente

### 4.2 Notificaciones

- **Estado**: No implementado
- **Descripción**: No hay sistema de notificaciones automáticas (email, SMS, push)
- **Impacto**: Los usuarios deben revisar manualmente el sistema para nuevas notificaciones
- **Alternativa**: Implementar sistema de notificaciones por email

## 5. Limitaciones de Interfaz de Usuario

### 5.1 Diseño Responsivo

- **Estado**: Limitado
- **Descripción**: La interfaz no está completamente optimizada para dispositivos móviles
- **Impacto**: Experiencia de usuario limitada en dispositivos móviles
- **Recomendación**: Mejorar el diseño responsivo para dispositivos móviles

### 5.2 Idioma

- **Estado**: Solo español
- **Descripción**: La interfaz solo está disponible en español
- **Impacto**: No accesible para usuarios que no hablan español
- **Recomendación**: Implementar internacionalización (i18n)

## 6. Limitaciones de Backup y Recuperación

### 6.1 Respaldos Automáticos

- **Estado**: No implementado
- **Descripción**: No hay sistema de respaldos automáticos
- **Impacto**: Riesgo de pérdida de datos en caso de falla del sistema
- **Recomendación**: Implementar respaldos automáticos diarios

### 6.2 Plan de Recuperación ante Desastres

- **Estado**: No implementado
- **Descripción**: No hay plan de recuperación ante desastres
- **Impacto**: Tiempo de inactividad prolongado en caso de falla grave
- **Recomendación**: Implementar plan de recuperación ante desastres

## 7. Limitaciones de Monitoreo

### 7.1 Monitoreo de Rendimiento

- **Estado**: Limitado
- **Descripción**: No hay monitoreo en tiempo real del rendimiento del sistema
- **Impacto**: Dificultad para detectar problemas de rendimiento antes de que afecten a los usuarios
- **Recomendación**: Implementar monitoreo de rendimiento

### 7.2 Alertas

- **Estado**: No implementado
- **Descripción**: No hay sistema de alertas para eventos críticos
- **Impacto**: Los problemas pueden no ser detectados hasta que los usuarios los reporten
- **Recomendación**: Implementar sistema de alertas

## 8. Limitaciones de Seguridad

### 8.1 Autenticación de Dos Factores

- **Estado**: No implementado
- **Descripción**: No hay autenticación de dos factores (2FA)
- **Impacto**: Mayor riesgo de acceso no autorizado
- **Recomendación**: Implementar autenticación de dos factores

### 8.2 Auditoría de Acceso

- **Estado**: Parcialmente implementado
- **Descripción**: Se registran algunas acciones en audit_log, pero no todas las acciones están auditadas
- **Impacto**: Falta de trazabilidad completa de acciones del usuario
- **Recomendación**: Implementar auditoría completa de todas las acciones del usuario

## 9. Limitaciones de Escalabilidad

### 8.1 Escalabilidad Horizontal

- **Estado**: No probado
- **Descripción**: El sistema no ha sido probado para escalar horizontalmente
- **Impacto**: Posibles problemas de escalabilidad con aumento de usuarios
- **Recomendación**: Realizar pruebas de escalabilidad

### 8.2 Base de Datos

- **Estado**: PostgreSQL
- **Descripción**: Utiliza PostgreSQL como base de datos
- **Impacto**: Limitaciones inherentes de PostgreSQL para volúmenes masivos de datos
- **Recomendación**: Evaluar opciones de escalado de base de datos para volúmenes masivos

## 9. Limitaciones de Documentación

### 9.1 Documentación de Usuario

- **Estado**: Básica
- **Descripción**: La documentación de usuario es básica y no cubre todos los escenarios
- **Impacto**: Los usuarios pueden tener dificultades para usar algunas funciones
- **Recomendación**: Ampliar la documentación de usuario con más ejemplos y casos de uso

### 9.2 Documentación de API

- **Estado**: Básica
- **Descripción**: La documentación de API es básica y no cubre todos los endpoints
- **Impacto**: Los desarrolladores pueden tener dificultades para integrar con la API
- **Recomendación**: Ampliar la documentación de API con más ejemplos y casos de uso

## 10. Plan de Mejoras Futuras

### 10.1 Próximas Versiones

1. **Versión 1.1**: Implementar facturación CFDI, mejorar interfaz de usuario
2. **Versión 1.2**: Implementar autenticación de dos factores, mejorar reportes
3. **Versión 1.3**: Implementar notificaciones automáticas, mejorar auditoría
4. **Versión 2.0**: Implementar API REST completa, integración con sistemas externos

### 10.2 Roadmap

- Q1 2027: Implementar facturación CFDI y mejorar UX
- Q2 2027: Implementar autenticación de dos factores y notificaciones
- Q3 2027: Implementar API REST completa y mejoras de escalabilidad
- Q4 2027: Implementar integración con sistemas externos y monitoreo avanzado
