-- Fase 1 de seguridad: permisos de trabajadores y funciones públicas.
-- ESTADO: preparada para revisión. NO aplicar en producción sin autorización del dueño del proyecto.
-- Probada previamente dentro de una transacción con rollback (ver INFORME_FASE_1.md).

-- 1. Función auxiliar: indica si el usuario con sesión es dueño activo.
create or replace function public.es_dueno_actual()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $function$
  select exists (
    select 1
      from public.usuario u
     where u.id = auth.uid()
       and u.activo = true
       and u.rol = 'dueno'
  );
$function$;

revoke all on function public.es_dueno_actual() from public, anon;
grant execute on function public.es_dueno_actual() to authenticated;

-- 2. cliente_fiado: nadie cambia el saldo ni el consentimiento directamente.
--    El saldo solo cambia desde registrar_venta y registrar_pago_fiado (funciones seguras).
--    La app no actualiza saldos desde el frontend (revisado en fiados.ts y venta.ts).
revoke update on public.cliente_fiado from authenticated;
grant update (nombre, telefono) on public.cliente_fiado to authenticated;

-- 3. producto: un trabajador solo crea productos pendientes (sin precio)
--    o productos por valor (sin precio fijo). El dueño puede crear cualquiera.
drop policy if exists "crear productos del negocio" on public.producto;
create policy "crear productos del negocio" on public.producto
  for insert to authenticated
  with check (
    id_negocio = public.id_negocio_usuario_actual()
    and (
      public.es_dueno_actual()
      or (precio is null and (estado_precio = 'pendiente' or tipo_venta = 'valor'))
    )
  );

-- 4. movimiento_stock: el trabajador solo registra entradas de mercadería, a su propio nombre.
--    Ajustes y mermas: solo el dueño.
drop policy if exists "registrar stock del negocio" on public.movimiento_stock;
create policy "registrar stock del negocio" on public.movimiento_stock
  for insert to authenticated
  with check (
    id_usuario = auth.uid()
    and exists (
      select 1
        from public.producto p
       where p.id = movimiento_stock.id_producto
         and p.id_negocio = public.id_negocio_usuario_actual()
    )
    and (movimiento_stock.tipo = 'entrada' or public.es_dueno_actual())
  );

-- 5. Funciones que no deben ejecutarse sin sesión (PUBLIC hereda el permiso a anon).
revoke execute on function public.mi_negocio() from public, anon;
grant execute on function public.mi_negocio() to authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
