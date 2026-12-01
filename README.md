# Negocio de Barrio

Aplicación web para que un negocio de barrio administre productos, precios, ventas, inventario y fiados. La interfaz está pensada para usarse desde celulares y también se adapta a tablet y computador.

## Funciones actuales

- Inicio y cierre de sesión para dueño y trabajadores.
- Acceso protegido a las pantallas internas.
- Crear productos por unidad o por monto de balanza, con código de barras y stock inicial.
- Marcar productos cuyo precio está pendiente y guardar sus precios.
- Buscar productos o leer su código de barras desde el celular.
- Confirmar con un pitido corto cuando se escanea un producto registrado.
- Abrir el catálogo desde Venta, ver primero los más vendidos y seleccionar productos para el carrito.
- Crear una venta con efectivo, tarjeta, transferencia o fiado.
- Consultar clientes con deuda y registrar abonos.
- Ver el historial de ventas; el dueño puede consultar el resumen diario.
- Solicitar anulaciones y devoluciones; el dueño revisa y autoriza las solicitudes.
- Descontar stock al vender y mostrar avisos de stock bajo.
- Consultar el aviso de privacidad.

## Tecnologías

- Angular y TypeScript.
- CSS propio para estilos adaptables.
- Supabase para autenticación y base de datos PostgreSQL.
- ZXing para lectura de códigos de barras.
- Vercel para publicar la aplicación web.

## Estructura

```text
mi-negocio/
  src/app/             Pantallas y lógica Angular
  src/app/venta/       Carrito y registro de ventas
  src/app/ventas/      Historial, resumen y solicitudes
  src/app/fiados/      Deudas y registro de abonos
  src/app/menu/        Menú principal y alertas de stock
  src/styles.css       Estilos globales y reglas responsive
  vercel.json          Configuración de publicación en Vercel
supabase/
  migrations/          Cambios de estructura y funciones SQL
```

## Preparar y ejecutar en el computador

Abre PowerShell en la carpeta `mi-negocio` y ejecuta:

```powershell
npm ci
npm start
```

La aplicación local se abre normalmente en `http://localhost:4200`.

Para compilar en modo desarrollo:

```powershell
npx ng build --configuration development
```

Para compilar la versión de publicación:

```powershell
npm run build
```

## Supabase

La conexión del navegador está configurada en `mi-negocio/src/app/supabase.ts` mediante la URL del proyecto y una clave pública (`publishable`). Nunca pongas una clave `service_role` en el código del navegador.

Los cambios de base de datos están en `supabase/migrations/` y deben aplicarse en orden en el proyecto Supabase antes de usar las funciones que dependen de ellos:

1. `20261130150000_registrar_venta.sql`: función para guardar ventas y fiados.
2. `20261130170000_pagos_stock_ventas_y_devoluciones.sql`: abonos, descuento de stock, solicitudes, resumen diario y políticas de lectura.

**Pendiente de configuración:** la segunda migración debe aplicarse y verificarse en Supabase antes de usar en la web los abonos, el stock automático, las devoluciones y el resumen. No uses datos reales para hacer pruebas de ventas o abonos.

## Vercel y GitHub

- La carpeta raíz del proyecto Angular es `mi-negocio`.
- `mi-negocio/vercel.json` configura el comando de compilación y las rutas de la aplicación.
- La rama de trabajo es `Desarrollo`; al subir cambios, Vercel puede generar una vista previa.

## Estado del proyecto

La interfaz y el código de las funciones principales están en desarrollo. Antes de considerar la aplicación lista para uso real, falta aplicar y comprobar la migración pendiente en Supabase, probar el flujo completo desde un celular y revisar la configuración de privacidad y la región de almacenamiento del proyecto.
