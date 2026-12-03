# INFORME TÉCNICO FINAL — Mi Negocio

Fecha: 3 de diciembre de 2026  
Repositorio: `https://github.com/cristopher43/Negocio-de-Barrio` (rama `Desarrollo`)  
Proyecto Supabase: `rcfdqzofabfxxllnbomb` (`us-east-1`)

---

## 1. Estado inicial
- **Backend / Base de datos:** RLS activado en las 12 tablas de `public` y aislamiento por `id_negocio`, pero el repositorio no contenía el esquema base ni varias migraciones aplicadas en Supabase, y un trabajador podía modificar saldos de `cliente_fiado`, crear productos activos con precio o insertar ajustes de stock (auditado en Fase 1, `INFORME_FASE_1.md`).
- **Cuentas y sesión:** Login básico sin mensajes en español, enlace `"¿Olvidó su clave?"` con `href="#"`, sin pantalla de cambio de clave con sesión activa, sin página `/terminos`, sin registro de aceptación de documentos (`aceptacion_documentos`) y con casilla donde el dueño aceptaba privacidad por el trabajador.
- **PWA y pruebas:** `vercel.json` configurado para SPA, pero sin `manifest.webmanifest`, sin ícono PWA, sin service worker, y con `app.spec.ts` fallando en el test por defecto de Angular CLI.

---

## 2. Problemas encontrados
1. **Seguridad BD (Fase 1):** Permisos excesivos de `UPDATE` en `cliente_fiado`, `INSERT` en `producto` y `INSERT` en `movimiento_stock` para trabajadores; `TRUNCATE`/`REFERENCES`/`TRIGGER` y funciones `mi_negocio()`/`rls_auto_enable()` expuestas a `anon`; `resumen_ventas_dia` sin excepción cuando `auth.uid()` es `NULL` o inactivo.
2. **Sesión y legal (Fase 2):** Falta de flujo de recuperación y cambio de clave; `privacidad.ts` no incluía `RouterLink` en `imports`; falta de aceptación individual por trabajador en su primer ingreso; falta de desactivación lógica (`activo = false`) de trabajadores desde la UI y BD.
3. **PWA, pruebas y limpieza (Fase 3):**
   - Ausencia de `manifest.webmanifest` e ícono PWA en `mi-negocio/public/`.
   - Ausencia de Service Worker (sin soporte offline).
   - `src/app/app.spec.ts` fallaba al buscar `<h1>Hello, mi-negocio</h1>` en un componente raíz con `<router-outlet>`.
   - `ventas.ts` imprimía `console.error` con `error.code` hacia el usuario.

---

## 3. Cambios implementados (Resumen Fases 1, 2 y 3)

### Fase 1 — Seguridad y base de datos *(ver [INFORME_FASE_1.md](INFORME_FASE_1.md))*
- Respaldo en el repo de migraciones históricas (`20261202100000`, `20261202120000`, `20261202233000`) y código de `crear-trabajador`.
- Migración propuesta `20261203100000_fase1_seguridad_permisos.sql` (`es_dueno_actual()`, restricción de `cliente_fiado` a `nombre, telefono`, restricciones `INSERT` en `producto` y `movimiento_stock`, `REVOKE` a `anon`/`public`).

### Fase 2 — Cuentas, sesión y documentos *(ver [INFORME_FASE_2.md](INFORME_FASE_2.md))*
- Configuración centralizada en `config-documentos.ts` (versiones `1.0` y marcadores `[PENDIENTE]`).
- Mensajes de Auth en español, validación `activo = true` en `obtenerSesion()`, detección de sesión vencida/cierre en `sesion-guard.ts` y `app.ts`.
- Recuperación de clave (`resetPasswordForEmail` → `/actualizar-clave`) y cambio de clave autenticado (`/cambiar-clave`).
- Páginas `/terminos` y `/antes-de-empezar`; eliminación de aceptación por terceros en `trabajadores.ts/.html` y `crear-trabajador/index.ts`; botón Desactivar/Reactivar trabajador.
- Migración propuesta `20261203110000_fase2_aceptaciones_roles_y_trabajadores.sql` (tabla `aceptacion_documentos` con RLS, `cambiar_estado_trabajador`, eliminación previa de las 3 políticas antiguas `"dueno edita productos"`, `"dueno edita marcas"` y `"dueno registra historial de precios"` para que un dueño desactivado no siga editando por combinación `OR`, nuevas políticas con `es_dueno_actual()`, y corrección de `resumen_ventas_dia`).

### Fase 3 — Operación, PWA, limpieza y pruebas
- **PWA:** Creados `mi-negocio/public/manifest.webmanifest` (`name: "Mi Negocio"`, `display: "standalone"`, íconos PNG de `192x192` y `512x512` además de `icon.svg`), `mi-negocio/public/icon-192.png`, `mi-negocio/public/icon-512.png` y `mi-negocio/public/icon.svg`; enlazado el manifest y `theme-color` en `mi-negocio/src/index.html`. Verificado `mi-negocio/vercel.json` con rewrite SPA `/(.*) -> /index.html`.
- **Limpieza:** Eliminado `console.error` de `mi-negocio/src/app/ventas/ventas.ts`; verificado `tsc --noEmit` con 0 errores y búsqueda de secretos/credenciales sin hallazgos.
- **Pruebas unitarias:** Actualizado `mi-negocio/src/app/app.spec.ts` con 6 pruebas unitarias reales (`App`, `formatoMiles`, `soloNumero`, `traducirErrorAuth`, `CONFIG_DOCUMENTOS`).

---

## 4. Archivos modificados en Fase 3
- `mi-negocio/public/manifest.webmanifest` *(nuevo)*
- `mi-negocio/public/icon-192.png` *(nuevo)*
- `mi-negocio/public/icon-512.png` *(nuevo)*
- `mi-negocio/public/icon.svg` *(nuevo)*
- `mi-negocio/src/index.html` *(modificado)*
- `mi-negocio/src/app/ventas/ventas.ts` *(modificado)*
- `mi-negocio/src/app/app.spec.ts` *(modificado)*
- `INFORME_TECNICO_FINAL.md` *(nuevo)*

---

## 5. Estado de migraciones SQL
| Archivo | Estado |
| --- | --- |
| `20261130150000_registrar_venta.sql` | Aplicada en BD |
| `20261130170000_pagos_stock_ventas_y_devoluciones.sql` | **Fallida — NO ejecutar** |
| `20261201120000_corregir_solicitudes_devolucion.sql` | Aplicada en BD |
| `20261201150000_desactivar_producto.sql` | Aplicada en BD |
| `20261202100000_funcion_mi_negocio.sql` | Historial (ya en BD) |
| `20261202120000_permisos_lectura_ventas_y_devoluciones.sql` | Aplicada en BD |
| `20261202233000_endurecer_permisos_publicos.sql` | Aplicada en BD |
| `20261203100000_fase1_seguridad_permisos.sql` | **Pendiente de autorización/aplicación** |
| `20261203110000_fase2_aceptaciones_roles_y_trabajadores.sql` | **Pendiente de autorización/aplicación** *(ejecutar después de `20261203100000`)* |

---

## 6. Funcionalidades verificadas y clasificación

| Funcionalidad / Área | Estado | Detalle |
| --- | --- | --- |
| Productos (`producto-nuevo.ts`, `pendientes.ts`, `precios.ts`, `desactivar_producto`) | **REVISADO (código)** / **PENDIENTE (E2E en vivo)** | Revisado en código: creación con/sin código de barra, valor manual (`tipo_venta = 'valor'`), `stock_minimo` y desactivación lógica (`activo = false`) sin borrar detalles históricos. |
| Venta (`venta.ts` + `registrar_venta` + trigger `descontar_stock_de_venta`) | **REVISADO (código)** / **PENDIENTE (E2E en vivo)** | Revisado en código: escáner/búsqueda, carrito, cantidades, monto manual, medio de pago (solo registro). El stock se descuenta una sola vez en el trigger `AFTER INSERT` sobre `detalle_venta` (`registrar_venta` probado en BD en Fase 1). |
| Fiados (`fiados.ts` + `registrar_venta` + `registrar_pago_fiado`) | **REVISADO (código)** / **PENDIENTE (E2E en vivo)** | Revisado en código: consentimiento obligatorio (`consentimiento_privacidad = true`), validación de `p_monto > 0` y `p_monto <= v_saldo` en BD (sin saldos negativos). |
| Devoluciones y anulaciones (`ventas.ts` + RPCs en `20261201120000`) | **REVISADO (código)** / **PENDIENTE (E2E en vivo)** | Revisado en código: validación en BD contra suma ya solicitada/aprobada; solo `dueno` aprueba/rechaza; guarda `id_usuario` y `autorizado_por`; la venta anulada se conserva con `estado = 'anulada'`. |
| Historial ("Mis ventas", `ventas.ts` + `resumen_ventas_dia`) | **REVISADO (código)** / **PENDIENTE (E2E en vivo)** | Revisado en código: listado últimos 30 días (límite 100), detalle por producto, filtros `hoy`/`ayer`/`semana` y texto, resumen por medio de pago, devoluciones y anulaciones. |
| PWA (`manifest.webmanifest`, `vercel.json`) | **PARCIAL** / **REVISADO (código)** | `manifest.webmanifest` con nombre `"Mi Negocio"` e íconos PNG (`192x192`, `512x512`) + `icon.svg`, y `vercel.json` con rewrite SPA. **Limitación:** no existe Service Worker ni soporte offline, por lo que navegadores como Chrome pueden no ofrecer el aviso automático de instalación. |
| Limpieza de código y secretos | **COMPLETADO Y VERIFICADO (local)** | Sin `.env`, sin `service_role` ni JWTs en el código o historial Git; `tsc --noEmit` sin errores; `console.error` removido de `ventas.ts`. |
| Build y pruebas unitarias | **COMPLETADO Y VERIFICADO (en este equipo)** / **PENDIENTE (en entorno de revisión/CI)** | `npm test -- --watch=false`: 6/6 pasan en este equipo (`app.spec.ts`); `npm run build`: 0 errores (3 advertencias de presupuesto CSS). |
| Flujos E2E en vivo de Fase 2 y trabajador desactivado | **PENDIENTE** | Requiere aplicar `20261203100000` y `20261203110000`, redesplegar `crear-trabajador` y ejecutar pruebas en transacción `ROLLBACK` / E2E. |

---

## 7. Plan de pruebas, ejecuciones y resultados

### Pruebas ejecutadas en esta fase
1. **Búsqueda de credenciales en repo e historial Git (`git log --all --stat`, `git grep`):** **APROBADA** — 0 secretos expuestos; solo `sb_publishable_...` en `supabase.ts` y `Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')` en `crear-trabajador/index.ts`.
2. **Chequeo de tipos TypeScript (`npx tsc --noEmit -p tsconfig.app.json`):** **APROBADA** — código de salida `0`, 0 errores.
3. **Pruebas unitarias (`npx ng test --watch=false` con Vitest):** **APROBADA** — 1 archivo, **6/6 pruebas exitosas** (`App`, `formatoMiles`, `soloNumero`, `traducirErrorAuth`, `CONFIG_DOCUMENTOS`).
4. **Build de producción (`npm run build`):** **APROBADA** — código de salida `0` (`4.960 s`). Advertencias no bloqueantes de presupuesto CSS (> 4.00 kB):
   - `src/app/precios/precios.css`: `4.67 kB` (+669 bytes)
   - `src/app/venta/venta.css`: `5.40 kB` (+1.40 kB)
   - `src/app/ventas/ventas.css`: `6.08 kB` (+2.08 kB)

### Pruebas no ejecutadas en este equipo (y motivo)
- **Pruebas en vivo en Supabase con transacción `ROLLBACK` para Fase 2 y Fase 3** (trabajador desactivado `activo = false`, tabla `aceptacion_documentos`, `cambiar_estado_trabajador`, flujo completo de devolución/anulación/fiado con datos ficticios): **PENDIENTE** porque las migraciones `20261203100000` y `20261203110000` aún no están aplicadas en producción (pendientes de autorización). La sesión con acceso de lectura a Supabase puede validar `pg_policies` y ejecutar las pruebas en transacción `ROLLBACK` una vez revisado el SQL.
- **Pruebas E2E manuales en navegador** (escáner de cámara, refresco de rutas en Vercel, recuperación de clave por correo, primer ingreso de trabajador): **PENDIENTE** hasta desplegar frontend, Edge Function y migraciones.

---

## 8. Problemas no resueltos
- El esquema base inicial de las 11 tablas originales de Supabase no está versionado en `supabase/migrations/`.
- No existe Service Worker (`@angular/pwa`); la app requiere conexión a internet para operar.
- Las 3 advertencias de presupuesto CSS en `precios.css`, `venta.css` y `ventas.css` superan levemente el límite de `4 kB` de `angular.json`.

---

## 9. Configuraciones manuales requeridas
1. **Aplicar migraciones en Supabase** (en orden estricto):
   1. `supabase/migrations/20261203100000_fase1_seguridad_permisos.sql`
   2. `supabase/migrations/20261203110000_fase2_aceptaciones_roles_y_trabajadores.sql`
2. **Redesplegar Edge Function** `crear-trabajador` (`supabase/functions/crear-trabajador/index.ts`).
3. **Configurar Redirect URLs** en Supabase Dashboard → *Authentication → URL Configuration* agregando `/actualizar-clave` para local y producción.
4. **Completar datos legales `[PENDIENTE]`** en `mi-negocio/src/app/config-documentos.ts` tras revisión jurídica.
5. **Verificar respaldos** en el proyecto Supabase (el plan gratuito no incluye respaldos automáticos diarios).
6. **Autorizar commit y push** de los cambios de Fase 3 a `origin/Desarrollo` y despliegue en Vercel.

---

## 10. Riesgos técnicos pendientes
- Mientras no se apliquen `20261203100000` y `20261203110000`, persisten en producción los riesgos de permisos de trabajador descritos en `INFORME_FASE_1.md` y la ausencia de la tabla `aceptacion_documentos` / RPC `cambiar_estado_trabajador`.
- Sin Service Worker, cortes de red durante una venta impiden registrar la operación hasta recuperar conexión (el usuario debe reintentar manualmente).
- Sin datos reales del responsable en `config-documentos.ts`, los textos legales muestran marcadores `[PENDIENTE]` hasta su revisión jurídica.
