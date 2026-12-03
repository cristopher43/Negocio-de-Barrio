-- Fase 2 de seguridad: aceptaciones de documentos, roles de dueño y desactivación de trabajadores.
-- ESTADO: preparada para revisión. NO aplicar en producción sin autorización.
-- ORDEN DE EJECUCIÓN: aplicar DESPUÉS de 20261203100000_fase1_seguridad_permisos.sql
-- (depende de public.es_dueno_actual() definida en esa migración).

-- 1. Tabla de aceptaciones de Términos de Uso y Aviso de Privacidad.
create table if not exists public.aceptacion_documentos (
  id uuid primary key default gen_random_uuid(),
  id_usuario uuid not null references public.usuario(id) on delete cascade,
  version_terminos text not null check (length(trim(version_terminos)) > 0),
  version_privacidad text not null check (length(trim(version_privacidad)) > 0),
  fecha_aceptacion timestamptz not null default now()
);

create unique index if not exists idx_aceptacion_documentos_usuario_version
  on public.aceptacion_documentos (id_usuario, version_terminos, version_privacidad);

alter table public.aceptacion_documentos enable row level security;

revoke all on table public.aceptacion_documentos from public, anon;
grant select, insert on table public.aceptacion_documentos to authenticated;

drop policy if exists aceptacion_documentos_select_propia on public.aceptacion_documentos;
create policy aceptacion_documentos_select_propia
  on public.aceptacion_documentos
  for select
  to authenticated
  using (id_usuario = (select auth.uid()));

drop policy if exists aceptacion_documentos_insert_propia on public.aceptacion_documentos;
create policy aceptacion_documentos_insert_propia
  on public.aceptacion_documentos
  for insert
  to authenticated
  with check (
    id_usuario = (select auth.uid())
    and exists (
      select 1
        from public.usuario u
       where u.id = (select auth.uid())
         and u.activo = true
    )
  );

-- 2. Desactivar o reactivar trabajador sin borrar su cuenta ni su historial.
create or replace function public.cambiar_estado_trabajador(
  p_id_trabajador uuid,
  p_activo boolean
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_negocio uuid;
  v_rol text;
  v_filas integer;
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión para gestionar trabajadores.';
  end if;

  select u.id_negocio, u.rol
    into v_negocio, v_rol
    from public.usuario u
   where u.id = auth.uid()
     and u.activo = true;

  if v_negocio is null or v_rol is distinct from 'dueno' then
    raise exception 'Solo el dueño puede activar o desactivar trabajadores.';
  end if;

  if p_id_trabajador is null or p_id_trabajador = auth.uid() then
    raise exception 'Selecciona un trabajador válido.';
  end if;

  update public.usuario
     set activo = coalesce(p_activo, false)
   where id = p_id_trabajador
     and id_negocio = v_negocio
     and rol = 'trabajador';

  get diagnostics v_filas = row_count;
  if v_filas = 0 then
    raise exception 'No encontré ese trabajador en tu negocio.';
  end if;
end;
$function$;

revoke all on function public.cambiar_estado_trabajador(uuid, boolean) from public, anon;
grant execute on function public.cambiar_estado_trabajador(uuid, boolean) to authenticated;

-- 3. Políticas RLS de actualización de precios, productos y marcas restringidas a dueño activo
--    (usa public.es_dueno_actual() de 20261203100000_fase1_seguridad_permisos.sql).
--    Antes se eliminan las políticas antiguas que solo revisaban rol = 'dueno' y no 'activo'.
--    Las políticas de Postgres se combinan con OR: si quedaran, un dueño desactivado seguiría editando.
drop policy if exists "dueno edita productos" on public.producto;
drop policy if exists "dueno edita marcas" on public.marca;
drop policy if exists "dueno registra historial de precios" on public.historial_precio;

drop policy if exists producto_update_dueno on public.producto;
create policy producto_update_dueno
  on public.producto
  for update
  to authenticated
  using (
    id_negocio = public.id_negocio_usuario_actual()
    and public.es_dueno_actual()
  )
  with check (
    id_negocio = public.id_negocio_usuario_actual()
    and public.es_dueno_actual()
  );

drop policy if exists marca_update_dueno on public.marca;
create policy marca_update_dueno
  on public.marca
  for update
  to authenticated
  using (
    id_negocio = public.id_negocio_usuario_actual()
    and public.es_dueno_actual()
  )
  with check (
    id_negocio = public.id_negocio_usuario_actual()
    and public.es_dueno_actual()
  );

drop policy if exists historial_precio_insert_dueno on public.historial_precio;
create policy historial_precio_insert_dueno
  on public.historial_precio
  for insert
  to authenticated
  with check (
    public.es_dueno_actual()
    and id_usuario = (select auth.uid())
    and exists (
      select 1
        from public.producto p
       where p.id = id_producto
         and p.id_negocio = public.id_negocio_usuario_actual()
    )
  );

-- 4. Endurecimiento de resumen_ventas_dia (hallazgo #6 de INFORME_FASE_1.md):
--    si auth.uid() es NULL o el usuario está inactivo, lanzar excepción explícita.
create or replace function public.resumen_ventas_dia(p_fecha date default current_date)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_negocio uuid;
  v_rol text;
  v_inicio timestamptz;
  v_fin timestamptz;
  v_resultado jsonb;
begin
  if auth.uid() is null then
    raise exception 'Inicia sesión para ver el resumen del día.';
  end if;

  select u.id_negocio, u.rol into v_negocio, v_rol
    from public.usuario u where u.id = auth.uid() and u.activo = true;

  if v_negocio is null or v_rol is distinct from 'dueno' then
    raise exception 'Solo el dueño puede ver el resumen del día.';
  end if;

  v_inicio := p_fecha::timestamp at time zone 'America/Santiago';
  v_fin := (p_fecha + 1)::timestamp at time zone 'America/Santiago';
  select jsonb_build_object(
    'fecha', p_fecha,
    'cantidad_ventas', (select count(*) from public.venta v where v.id_negocio=v_negocio and v.fecha>=v_inicio and v.fecha<v_fin and v.estado='confirmada'),
    'ventas_brutas', coalesce((select sum(v.total) from public.venta v where v.id_negocio=v_negocio and v.fecha>=v_inicio and v.fecha<v_fin and v.estado='confirmada'),0),
    'devoluciones', coalesce((select sum(s.monto) from public.solicitud_devolucion s where s.id_negocio=v_negocio and s.estado='aprobada' and s.fecha_resolucion>=v_inicio and s.fecha_resolucion<v_fin),0),
    'total', coalesce((select sum(v.total) from public.venta v where v.id_negocio=v_negocio and v.fecha>=v_inicio and v.fecha<v_fin and v.estado='confirmada'),0)
      - coalesce((select sum(s.monto) from public.solicitud_devolucion s where s.id_negocio=v_negocio and s.estado='aprobada' and s.fecha_resolucion>=v_inicio and s.fecha_resolucion<v_fin),0),
    'por_medio', coalesce((select jsonb_object_agg(medio_pago,monto) from (
      select v.medio_pago, sum(v.total) as monto from public.venta v
       where v.id_negocio=v_negocio and v.fecha>=v_inicio and v.fecha<v_fin and v.estado='confirmada'
       group by v.medio_pago
    ) x), '{}'::jsonb)
  ) into v_resultado;
  return coalesce(v_resultado, '{}'::jsonb);
end;
$function$;

revoke all on function public.resumen_ventas_dia(date) from public, anon;
grant execute on function public.resumen_ventas_dia(date) to authenticated;

-- Reversión:
-- drop policy if exists historial_precio_insert_dueno on public.historial_precio;
-- drop policy if exists marca_update_dueno on public.marca;
-- drop policy if exists producto_update_dueno on public.producto;
-- drop function if exists public.cambiar_estado_trabajador(uuid, boolean);
-- drop table if exists public.aceptacion_documentos;
-- (y restaurar resumen_ventas_dia desde 20261201120000_corregir_solicitudes_devolucion.sql si es necesario)
