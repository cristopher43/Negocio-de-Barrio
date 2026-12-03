-- Script de reversión ejecutable para 20261203110000_fase2_aceptaciones_roles_y_trabajadores.sql
-- Ubicado fuera de supabase/migrations/ para no ejecutarse en migraciones hacia adelante.

drop policy if exists historial_precio_insert_dueno on public.historial_precio;
drop policy if exists marca_update_dueno on public.marca;
drop policy if exists producto_update_dueno on public.producto;

create policy "dueno edita productos" on public.producto
  for update to authenticated
  using (id_negocio in (select u.id_negocio from public.usuario u where u.id = auth.uid() and u.rol = 'dueno'))
  with check (id_negocio in (select u.id_negocio from public.usuario u where u.id = auth.uid() and u.rol = 'dueno'));

create policy "dueno edita marcas" on public.marca
  for update to authenticated
  using (id_negocio in (select u.id_negocio from public.usuario u where u.id = auth.uid() and u.rol = 'dueno'))
  with check (id_negocio in (select u.id_negocio from public.usuario u where u.id = auth.uid() and u.rol = 'dueno'));

create policy "dueno registra historial de precios" on public.historial_precio
  for insert to authenticated
  with check (
    id_producto in (
      select p.id
        from public.producto p
       where p.id_negocio in (
         select u.id_negocio from public.usuario u where u.id = auth.uid() and u.rol = 'dueno'
       )
    )
  );

drop function if exists public.cambiar_estado_trabajador(uuid, boolean);
drop table if exists public.aceptacion_documentos;

-- Nota: si también necesitas revertir resumen_ventas_dia(date), restaura su definición previa
-- desde supabase/migrations/20261201120000_corregir_solicitudes_devolucion.sql.
