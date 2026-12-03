-- Quitar un producto del catálogo sin borrar su historial ni las ventas asociadas.
-- Solo el dueño autenticado del negocio puede hacerlo.
create or replace function public.desactivar_producto(p_id_producto uuid)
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
    raise exception 'Inicia sesión para quitar un producto.';
  end if;

  select u.id_negocio, u.rol
    into v_negocio, v_rol
    from public.usuario u
   where u.id = auth.uid()
     and u.activo = true;

  if v_negocio is null then
    raise exception 'No encontré un negocio activo para tu usuario.';
  end if;
  if v_rol <> 'dueno' then
    raise exception 'Solo el dueño puede quitar productos del catálogo.';
  end if;

  update public.producto
     set activo = false
   where id = p_id_producto
     and id_negocio = v_negocio
     and activo = true;

  get diagnostics v_filas = row_count;
  if v_filas = 0 then
    raise exception 'No encontré ese producto activo en tu negocio.';
  end if;
end;
$function$;

revoke all on function public.desactivar_producto(uuid) from public, anon;
grant execute on function public.desactivar_producto(uuid) to authenticated;
