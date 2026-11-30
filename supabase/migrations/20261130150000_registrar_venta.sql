create or replace function public.registrar_venta(
  p_id_negocio uuid,
  p_medio_pago text,
  p_items jsonb,
  p_id_cliente uuid default null,
  p_nombre_cliente text default null,
  p_telefono_cliente text default null,
  p_acepta_privacidad boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_usuario_negocio uuid;
  v_cliente_id uuid;
  v_venta_id uuid;
  v_producto record;
  v_item jsonb;
  v_producto_id uuid;
  v_cantidad numeric;
  v_precio numeric;
  v_subtotal numeric;
  v_total numeric := 0;
  v_es_por_monto boolean;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión para registrar una venta.';
  end if;

  select u.id_negocio
    into v_usuario_negocio
    from public.usuario u
   where u.id = auth.uid()
     and u.activo = true;

  if p_id_negocio is null or v_usuario_negocio is null or v_usuario_negocio <> p_id_negocio then
    raise exception 'No tienes permiso para vender en este negocio.';
  end if;

  if p_medio_pago is null or p_medio_pago not in ('efectivo', 'tarjeta', 'transferencia', 'fiado') then
    raise exception 'La forma de pago no es válida.';
  end if;
  if coalesce(jsonb_typeof(p_items), '') <> 'array' then
    raise exception 'La venta debe incluir una lista de productos.';
  end if;
  if jsonb_array_length(p_items) = 0 then
    raise exception 'Agrega al menos un producto a la venta.';
  end if;

  if p_medio_pago = 'fiado' then
    if p_id_cliente is null then
      if coalesce(trim(p_nombre_cliente), '') = '' or p_acepta_privacidad is distinct from true then
        raise exception 'Para crear un fiado nuevo necesitas el nombre y el consentimiento del cliente.';
      end if;
      insert into public.cliente_fiado (
        id_negocio, nombre, telefono, consentimiento_privacidad, fecha_consentimiento
      ) values (
        p_id_negocio, trim(p_nombre_cliente), nullif(trim(p_telefono_cliente), ''), true, now()
      ) returning id into v_cliente_id;
    else
      select c.id into v_cliente_id
        from public.cliente_fiado c
       where c.id = p_id_cliente
         and c.id_negocio = p_id_negocio
         and c.activo = true
         and c.consentimiento_privacidad = true;
      if v_cliente_id is null then
        raise exception 'El cliente no existe o no puede recibir un fiado.';
      end if;
    end if;
  elsif p_id_cliente is not null or p_nombre_cliente is not null then
    raise exception 'Solo una venta fiada puede asociarse a un cliente.';
  end if;

  insert into public.venta (id_negocio, id_usuario, id_cliente, medio_pago, total)
  values (p_id_negocio, auth.uid(), v_cliente_id, p_medio_pago, 0)
  returning id into v_venta_id;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_producto_id := (v_item ->> 'id_producto')::uuid;
    v_cantidad := (v_item ->> 'cantidad')::numeric;

    select p.tipo_venta, p.precio
      into v_producto
      from public.producto p
     where p.id = v_producto_id
       and p.id_negocio = p_id_negocio
       and p.activo = true
       and p.estado_precio = 'activo'
     for share;

    if not found then
      raise exception 'Uno de los productos ya no está activo o pertenece a otro negocio.';
    end if;

    v_es_por_monto := v_producto.tipo_venta = 'valor';
    if v_es_por_monto then
      v_precio := (v_item ->> 'monto')::numeric;
      if v_precio is null or v_precio <= 0 then
        raise exception 'Ingresa un monto válido para cada producto por peso.';
      end if;
      v_cantidad := 1;
      v_subtotal := round(v_precio);
    else
      if v_cantidad is null or v_cantidad <= 0 or v_cantidad <> trunc(v_cantidad) then
        raise exception 'La cantidad de productos debe ser un entero mayor que cero.';
      end if;
      if v_producto.precio is null or v_producto.precio <= 0 then
        raise exception 'Uno de los productos no tiene un precio válido.';
      end if;
      v_precio := v_producto.precio;
      v_subtotal := round(v_precio * v_cantidad);
    end if;

    insert into public.detalle_venta (id_venta, id_producto, cantidad, precio_unitario, subtotal)
    values (v_venta_id, v_producto_id, v_cantidad, v_precio, v_subtotal);
    v_total := v_total + v_subtotal;
  end loop;

  update public.venta set total = v_total where id = v_venta_id;
  if p_medio_pago = 'fiado' then
    update public.cliente_fiado set saldo = saldo + v_total where id = v_cliente_id;
  end if;

  return v_venta_id;
end;
$function$;

revoke all on function public.registrar_venta(uuid, text, jsonb, uuid, text, text, boolean) from public;
revoke all on function public.registrar_venta(uuid, text, jsonb, uuid, text, text, boolean) from anon;
grant execute on function public.registrar_venta(uuid, text, jsonb, uuid, text, text, boolean) to authenticated;
