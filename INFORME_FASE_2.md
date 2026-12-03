# INFORME FASE 2 — Cuentas, sesión y aceptación de documentos

Proyecto: **Mi Negocio** (`cristopher43/Negocio-de-Barrio`, rama `Desarrollo`)  
Base de datos objetivo: Supabase `rcfdqzofabfxxllnbomb` (`us-east-1`)

---

## 1. Resumen de estado por tarea

| Tarea | Estado | Observación / Evidencia |
| --- | --- | --- |
| Inicio, cierre y persistencia de sesión; carga de perfil y negocio; sesión vencida; mensajes en español | **IMPLEMENTADO PERO NO VERIFICADO** (en vivo) | Implementado en `sesion.ts`, `sesion-guard.ts`, `app.ts` y `login.ts`. Falta prueba E2E contra Supabase en vivo. |
| Recuperación de clave (`¿Olvidó su clave?`) con Supabase Auth | **IMPLEMENTADO PERO NO VERIFICADO** | Reemplazado `href="#"` por `resetPasswordForEmail(..., { redirectTo: origin + '/actualizar-clave' })` y pantalla `/actualizar-clave`. Requiere configurar Redirect URLs en Supabase Auth. |
| Cambio de clave para usuario con sesión activa | **IMPLEMENTADO PERO NO VERIFICADO** | Ruta `/cambiar-clave` (con `requiereAceptacion`) y enlace desde `/menu` usando `supabase.auth.updateUser({ password })`. |
| Protección de rutas y validación de rol `dueno` en BD | **IMPLEMENTADO PERO NO VERIFICADO** | `requiereAceptacion` y `requiereDueno` solo ocultan pantallas en Angular; la protección real vive en RLS (`es_dueno_actual()`) y RPCs `SECURITY DEFINER` en SQL. |
| Pantalla "Antes de empezar" + tabla `aceptacion_documentos` + config centralizada | **IMPLEMENTADO PERO NO VERIFICADO** | Config única en `config-documentos.ts`, componente `/antes-de-empezar`, guard `requiereAceptacion` y tabla con RLS en `20261203110000` (no ejecutada). |
| Trabajadores aceptan con su propia cuenta en el primer ingreso | **IMPLEMENTADO PERO NO VERIFICADO** | Eliminada la casilla en `trabajadores.html` y removida la exigencia de `aceptaPrivacidad === true` en `supabase/functions/crear-trabajador/index.ts` (falta redesplegar la Edge Function). |
| Página `/terminos` con texto de ejemplo y marcadores `[PENDIENTE]` | **COMPLETADO (código)** / **PENDIENTE: revisión jurídica** | Creada en `mi-negocio/src/app/terminos/` con texto de ejemplo, marcadores `[PENDIENTE]`, Ley 19.628 vigente y Ley 21.719 (15/10/2027, Ley 21.855). Corregido `RouterLink` en `privacidad.ts`. |
| Desactivar trabajador (`activo = false` sin borrar cuenta, validado en BD) | **IMPLEMENTADO PERO NO VERIFICADO** | Botón Desactivar/Reactivar en `trabajadores.ts/.html` + RPC `cambiar_estado_trabajador` en `20261203110000` (no ejecutada). `obtenerSesion()` filtra `activo = true`. |
| Confirmar que creación de dueño no genere negocios duplicados | **BLOQUEADO POR ACCESO (en BD)** | En el repo (`mi-negocio/src/`) se verificó que no hay registro público de dueños; falta consultar en BD si existen negocios duplicados o cómo opera el alta del equipo. |

---

## 2. Orden de migraciones SQL (NO ejecutadas en producción)

Se unificaron las migraciones pendientes en una secuencia explícita y sin duplicar helpers (eliminada `20261203010000` y eliminado el helper duplicado `es_dueno_activo()`):

1. **Primero:** `supabase/migrations/20261203100000_fase1_seguridad_permisos.sql` *(Fase 1 — define `public.es_dueno_actual()`, políticas de `producto`, `movimiento_stock` y permisos de `cliente_fiado`)*.
2. **Segundo:** `supabase/migrations/20261203110000_fase2_aceptaciones_roles_y_trabajadores.sql` *(Fase 2 — depende de `public.es_dueno_actual()`, incluye reversión comentada)*:
   - Tabla `public.aceptacion_documentos` (`id_usuario`, `version_terminos`, `version_privacidad`, `fecha_aceptacion`) con RLS (`SELECT` e `INSERT` propios para `authenticated`).
   - RPC `public.cambiar_estado_trabajador(p_id_trabajador uuid, p_activo boolean)` (`SECURITY DEFINER`, `search_path = pg_catalog, public, auth`).
   - Políticas RLS `UPDATE` en `producto` y `marca`, e `INSERT` en `historial_precio`, usando `public.es_dueno_actual()`.
   - Endurecimiento de `public.resumen_ventas_dia(date)` (hallazgo #6 de `INFORME_FASE_1.md`).

---

## 3. Archivos creados o modificados

### Frontend (`mi-negocio/src/app/`)
- `config-documentos.ts` *(nuevo)*: versiones únicas (`versionTerminos: '1.0'`, `versionPrivacidad: '1.0'`) y datos del responsable con marcadores `[PENDIENTE: ...]`.
- `sesion.ts` *(modificado)*: `traducirErrorAuth()`, validación de `activo = true` en `obtenerSesion()`, y `tieneAceptacionVigente()`.
- `sesion-guard.ts` *(modificado)*: guards de interfaz (`requiereSesion`, `requiereAceptacion`, `requiereDueno`) con comentario explícito de que la seguridad real está en RLS y RPCs de Supabase.
- `app.ts` *(modificado)*: suscripción a `onAuthStateChange` para redirigir en `PASSWORD_RECOVERY` y `SIGNED_OUT`.
- `login/login.ts` y `login/login.html` *(modificados)*: mensajes de error en español, aviso de sesión vencida/clave actualizada, recuperación de clave sin `href="#"` y enlaces a `/terminos` y `/privacidad`.
- `cambiar-clave/` (`cambiar-clave.ts`, `.html`, `.css`) *(nuevo)*: cambio de clave para usuario autenticado (`/cambiar-clave`) y creación de nueva clave tras recuperación (`/actualizar-clave`).
- `terminos/` (`terminos.ts`, `.html`, `.css`) *(nuevo)*: página `/terminos` con texto de ejemplo, marcadores `[PENDIENTE]` y referencias a Ley 19.628, Ley 21.719 y Ley 21.855. *(Requiere revisión jurídica).*
- `privacidad/privacidad.ts` y `privacidad/privacidad.html` *(modificados)*: agregado `RouterLink` a `imports` y uso de `CONFIG_DOCUMENTOS`.
- `antes-de-empezar/` (`antes-de-empezar.ts`, `.html`, `.css`) *(nuevo)*: pantalla bloqueante con casilla obligatoria y registro en `aceptacion_documentos`.
- `menu/menu.html` *(modificado)*: oculta opciones de dueño a trabajadores y agrega enlaces a `/cambiar-clave` y `/terminos`.
- `trabajadores/trabajadores.ts` y `trabajadores/trabajadores.html` *(modificados)*: eliminada la aceptación por terceros, agregada acción de desactivar/reactivar vía `cambiar_estado_trabajador`.
- `app.routes.ts` *(modificado)*: nuevas rutas y aplicación de `requiereAceptacion` y `requiereDueno`.

### Backend / Edge Functions (`supabase/`)
- `supabase/functions/crear-trabajador/index.ts` *(modificado)*: eliminada la exigencia de `aceptaPrivacidad === true` en el body y agregada validación `dueno.activo === true`. *(Requiere redespliegue en Supabase).*
- `supabase/migrations/20261203110000_fase2_aceptaciones_roles_y_trabajadores.sql` *(nuevo, **NO ejecutado**)*.

---

## 4. Pruebas realizadas y pruebas pendientes

### Lo que sí se verificó
- **Build de desarrollo (`npx ng build --configuration development`):** **EXITOSO** (`4.304 s`, código de salida `0`).
- **Build de producción (`npm run build` con red):** **EXITOSO** (`5.592 s`, código de salida `0`; únicamente advertencias de presupuesto CSS preexistentes en `ventas.css`, `precios.css` y `venta.css`).

### Relación con pruebas de Fase 1 vs. Fase 2 en Supabase
- En la **Fase 1** (`INFORME_FASE_1.md`) sí se ejecutaron pruebas en vivo sobre `rcfdqzofabfxxllnbomb` dentro de transacciones con `rollback` mediante el conector de Supabase (aislamiento entre negocios, permisos de trabajador y `registrar_venta`).
- En esta **Fase 2**, en esta sesión **no** se ejecutaron pruebas en vivo contra Supabase porque el acceso vía `supabase_mcp` no estuvo habilitado aquí y las migraciones `20261203100000` y `20261203110000` aún no se aplican en producción.

### Pruebas pendientes antes de dar por cerrada la Fase 2 en producción
1. **Trabajador desactivado en vivo:** probar que, tras marcar `usuario.activo = false` con `cambiar_estado_trabajador`, el trabajador no pueda leer ni escribir datos vía RLS ni RPCs aunque su JWT/token siga vigente.
2. **Redirect URLs en Supabase Auth:** confirmar que `/actualizar-clave` está registrado en *Authentication → URL Configuration → Redirect URLs* tanto para local (`http://localhost:4200/actualizar-clave`) como para producción.
3. **Flujo E2E de cuentas:** probar en vivo login, persistencia tras recarga, logout, recuperación de clave, cambio de clave con sesión activa, pantalla `/antes-de-empezar` con trabajador nuevo y permisos de dueño vs. trabajador tras aplicar `20261203100000` y `20261203110000` y redesplegar `crear-trabajador`.
4. **Revisión jurídica:** revisar el texto de `/terminos` y `/privacidad` y reemplazar los marcadores `[PENDIENTE]`.
5. **Auditoría de negocios duplicados en BD:** verificar directamente en Supabase que no existan filas duplicadas en `negocio` por dueño.
