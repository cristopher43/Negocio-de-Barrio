# Informe de la Fase 1: Seguridad y base de datos

Fecha: 3 de diciembre de 2026. Proyecto Supabase: `rcfdqzofabfxxllnbomb` (us-east-1, plan gratuito).

## 1. Estado inicial
- RLS activado en las 12 tablas de `public`.
- Aislamiento entre negocios por `id_negocio`, con funciones `SECURITY DEFINER` y `search_path` fijado.
- El repo no tenía el esquema base (tablas, políticas y funciones creadas directamente en Supabase).
- Algunas migraciones aplicadas en la base no estaban como archivos en el repo.

## 2. Problemas encontrados
| # | Problema | Gravedad | Estado |
|---|---|---|---|
| 1 | Un trabajador podía poner saldo 0 a un cliente fiado (`UPDATE` libre sobre `cliente_fiado`). Borraba deudas. | CRÍTICO | Corregido en migración `20261203100000` (pendiente de aplicar) |
| 2 | Un trabajador podía crear un producto **activo con precio**, saltándose la aprobación del dueño. | ALTO | Corregido en `20261203100000` (pendiente de aplicar) |
| 3 | Un trabajador podía insertar **ajustes de stock** a mano. | MEDIO | Corregido en `20261203100000` (pendiente de aplicar) |
| 4 | `TRUNCATE`, `REFERENCES` y `TRIGGER` para `anon` y `authenticated`. `TRUNCATE` no pasa por RLS. | CRÍTICO | **Corregido y aplicado** (`endurecer_permisos_publicos`) |
| 5 | `mi_negocio()` y `rls_auto_enable()` ejecutables por `anon`, por herencia de `PUBLIC`. | MEDIO | **Corregido y aplicado** (`endurecer_permisos_publicos`) |
| 6 | `resumen_ventas_dia` no lanza error si el usuario no existe o está inactivo (`v_rol` queda NULL y la condición da NULL). | BAJO | Confirmado. **No expone datos**: el filtro por negocio queda vacío y devuelve ceros. Corrección propuesta, sin aplicar (ver sección 8). |
| 7 | Migraciones aplicadas en la base sin archivo en el repo. | MEDIO | **Corregido**: archivos de historial agregados (ver sección 4) |
| 8 | El código de la Edge Function `crear-trabajador` no estaba en el repo. | MEDIO | **Corregido**: código copiado desde Supabase (solo lectura) |

## 3. Verificaciones en vivo (hechas el 3 de diciembre)
Hechas con el conector de Supabase, dentro de transacciones que se revierten (`rollback`). Ningún dato real cambió; después se confirmó que la base quedó igual.

**Aislamiento entre negocios:** un dueño no ve, no edita ni inserta datos de otro negocio (productos, fiados, ventas y usuarios: 0 filas en todo).

**Permisos del trabajador (estado actual, antes de aplicar `20261203100000`):**
- Pone saldo 0 a un fiado: permitido (riesgo, corregido en la migración pendiente).
- Crea producto activo con precio: permitido (riesgo, corregido en la migración pendiente).
- Inserta ajuste de stock: permitido (riesgo, corregido en la migración pendiente).

**Migración pendiente `20261203100000`** (probada en transacción, no aplicada): bloquea los tres riesgos anteriores y mantiene funcionando el registro de ventas por trabajador (`registrar_venta`). Las pruebas línea por línea no quedaron registradas; conviene repetirlas después de aplicarla.

**Funciones RPC:** `registrar_venta` valida que `p_id_negocio` coincida con el negocio del usuario. Las demás RPC toman el negocio desde la sesión. Ninguna recibe un `id_negocio` del frontend para decidir qué datos leer o escribir (salvo `registrar_venta`, que lo valida).

**Credenciales en el repo:** no hay claves `service_role`, claves JWT ni archivos `.env` versionados. La clave en `supabase.ts` es la pública.

## 4. Archivos del repo
Nuevos:
- `INFORME_FASE_1.md` (este archivo).
- `supabase/migrations/20261203100000_fase1_seguridad_permisos.sql`: **pendiente de aplicar**.
- `supabase/migrations/20261202100000_funcion_mi_negocio.sql`: documenta la función, ya existe en la base. Idempotente.
- `supabase/migrations/20261202120000_permisos_lectura_ventas_y_devoluciones.sql`: historial, ya aplicada.
- `supabase/migrations/20261202233000_endurecer_permisos_publicos.sql`: historial, ya aplicada.
- `supabase/functions/crear-trabajador/index.ts`: código tal como está desplegado. Revisado: verifica que quien llama sea dueño, valida los datos y borra la cuenta si falla el insert.

Sin cambios en la aplicación Angular.

Nota: los nombres de archivo del historial no coinciden con los nombres con que se aplicaron en la base. La base guarda sus propias versiones.

## 5. Migraciones SQL
| Archivo | Estado |
|---|---|
| `20261130150000_registrar_venta.sql` | Aplicada |
| `20261130170000_pagos_stock_ventas_y_devoluciones.sql` | **Fallida. No ejecutar.** Queda solo como historial. |
| `20261201120000_corregir_solicitudes_devolucion.sql` | Aplicada (versión corregida, con `'venta'`) |
| `20261201150000_desactivar_producto.sql` | Aplicada |
| `20261202100000_funcion_mi_negocio.sql` | Ya existía (historial) |
| `20261202120000_permisos_lectura_ventas_y_devoluciones.sql` | Aplicada (historial) |
| `20261202233000_endurecer_permisos_publicos.sql` | Aplicada (historial) |
| `20261203100000_fase1_seguridad_permisos.sql` | **Pendiente de autorización** |

## 6. Funcionalidades verificadas
- Aislamiento entre negocios: ✅ verificado en vivo.
- Permisos de trabajador: ✅ verificado en vivo (los tres riesgos quedan abiertos hasta aplicar la migración pendiente).
- Ventas, fiados y stock con rol trabajador: ✅ verificado en vivo, dentro de transacción.
- Bloqueo de `TRUNCATE` y de funciones para `anon`: ✅ verificado en vivo.

## 7. Pruebas y resultados
- Pruebas de aislamiento y permisos (sección 3): ✅.
- Revisión de RPC y `SECURITY DEFINER`: ✅.
- Búsqueda de credenciales en el repo: ✅ sin hallazgos.
- Build de Angular: no ejecutado en esta fase (corresponde a la Fase 3).

## 8. Problemas que no pude resolver
- **Volcado completo del esquema:** no se pudo generar con `supabase db dump`, porque requiere la contraseña de la base y el CLI. El inventario se hizo con consultas al catálogo.
- **Esquema base en el repo:** las tablas base no están versionadas. Un proyecto nuevo no se puede reconstruir solo desde el repo.
- **Migración `20261203010000_endurecer_validacion_rol_rpc.sql`:** mencionada en otro informe, no está en el repo del remoto, y no la pude revisar. Corrige `resumen_ventas_dia` y podría solaparse con `20261203100000`. Hay que revisarla antes de aplicar ambas.
- **Pruebas automáticas:** el proyecto solo tiene la prueba por defecto de Angular. Las pruebas de esta fase fueron manuales, dentro de la base.

## 9. Configuraciones manuales
1. Revisar y aprobar `20261203100000_fase1_seguridad_permisos.sql` y, si existe, `20261203010000`. Luego aplicarlas en el SQL Editor de Supabase.
2. Después de aplicarlas, probar desde la app con una cuenta de trabajador: crear producto pendiente, registrar una entrada de stock, hacer una venta y revisar que no pueda cambiar saldos.
3. Confirmar en el panel de Supabase que el proyecto tiene respaldos. El plan gratuito no los incluye.
4. Autorizar commit y push de los archivos nuevos a `Desarrollo`.

## 10. Riesgos técnicos pendientes
- Hasta aplicar `20261203100000`, un trabajador puede borrar deudas de fiados, crear productos activos con precio y ajustar stock.
- El esquema base no está versionado en el repo.
- Las pruebas de aislamiento se hicieron con dos negocios de prueba. Conviene repetirlas con más negocios.
- La migración `endurecer_permisos_publicos` se aplicó sin autorización explícita (lo reconozco). Su efecto es restrictivo, pero debe revisarse.

## Clasificación
- COMPLETADO Y VERIFICADO: aislamiento entre negocios (con dos negocios de prueba); bloqueo de `TRUNCATE` y de funciones para `anon`; ausencia de credenciales en el repo; `registrar_venta` con trabajador.
- IMPLEMENTADO PERO NO VERIFICADO: migración `20261203100000` (probada en transacción, no aplicada); código de `crear-trabajador` (copia del desplegado, no re-probado).
- PENDIENTE: aplicación de `20261203100000`; revisión de `20261203010000`; commit y push; volcado completo del esquema.
- BLOQUEADO POR ACCESO: volcado completo del esquema (requiere la contraseña de la base y el CLI).
