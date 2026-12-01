-- Se conserva public.devolucion como tabla de líneas (una fila por producto).
-- La cabecera de cada solicitud vive en public.solicitud_devolucion.

create table if not exists public.solicitud_devolucion (
  id uuid primary key default gen_random_uuid(),
  id_venta uuid not null references public.venta(id),
  id_negocio uuid not null references public.negocio(id) on delete cascade,
  id_usuario uuid not null references public.usuario(id),
  motivo text not null check (length(trim(motivo)) > 0),
  monto numeric not null default 0 check (monto >= 0),
  estado text not null default 'pendiente'
    check (estado in ('pendiente', 'aprobada', 'rechazada')),
  motivo_rechazo text,
  autorizado_por uuid references public.usuario(id),
  fecha timestamptz not null default now(),
  fecha_resolucion timestamptz
);

-- Vincula las filas antiguas de devolución a su cabecera nueva sin borrar datos.
alter table public.devolucion
  add column if not exists id_solicitud uuid
  references public.solicitud_devolucion(id) on delete cascade;

-- El motivo nuevo se guarda una sola vez en la cabecera.
alter table public.devolucion alter column motivo drop not null;

alter table public.solicitud_devolucion enable row level security;
alter table public.devolucion enable row level security;
alter table public.venta enable row level security;
alter table public.detalle_venta enable row level security;
alter table public.pago_fiado enable row level security;

create or replace function public.id_negocio_usuario_actual()
returns uuid
language sql
stable
security definer
set search_path = pg_catalog, public, auth
as $function$
  select u.id_negocio
    from public.usuario u
   where u.id = auth.uid() and u.activo = true
   limit 1;
$function$;

revoke all on function public.id_negocio_usuario_actual() from public, anon;
grant execute on function public.id_negocio_usuario_actual() to authenticated;

-- Descuenta stock al crear cada línea de una venta.
alter table public.producto
  add column if not exists stock_minimo integer not null default 5
  check (stock_minimo >= 0);

create or replace function public.descontar_stock_de_venta()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
declare
  v_controla_stock boolean;
  v_stock numeric;
  v_usuario uuid;
begin
  select p.control_stock,p.stock into v_controla_stock,v_stock
    from public.producto p where p.id=new.id_producto for update;
  if not found or coalesce(v_controla_stock,false)=false then return new; end if;
  if v_stock is null or v_stock < new.cantidad then
    raise exception 'No hay stock suficiente para completar la venta.';
  end if;
  select v.id_usuario into v_usuario from public.venta v where v.id=new.id_venta;
  update public.producto set stock=stock-new.cantidad where id=new.id_producto;
  insert into public.movimiento_stock(id_producto,id_usuario,tipo,cantidad,motivo)
  values(new.id_producto,v_usuario,'venta',new.cantidad,'Venta '||new.id_venta::text);
  return new;
end;
$function$;

drop trigger if exists descontar_stock_al_vender on public.detalle_venta;
create trigger descontar_stock_al_vender after insert on public.detalle_venta
for each row execute function public.descontar_stock_de_venta();

-- Registra el abono y actualiza el saldo del cliente en una sola transacción.
create or replace function public.registrar_pago_fiado(
  p_id_cliente uuid,p_monto numeric,p_observacion text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_negocio uuid;
  v_pago uuid;
  v_saldo numeric;
begin
  if auth.uid() is null or p_monto is null or p_monto <= 0 then
    raise exception 'Inicia sesión e ingresa un monto válido.';
  end if;
  select u.id_negocio into v_negocio from public.usuario u
   where u.id=auth.uid() and u.activo=true;
  if v_negocio is null then raise exception 'Tu usuario no tiene un negocio activo.'; end if;
  select c.saldo into v_saldo from public.cliente_fiado c
   where c.id=p_id_cliente and c.id_negocio=v_negocio and c.activo=true for update;
  if not found then raise exception 'No encontré al cliente en tu negocio.'; end if;
  if p_monto > v_saldo then raise exception 'El pago supera la deuda pendiente.'; end if;
  insert into public.pago_fiado(id_cliente,id_usuario,monto,observacion)
  values(p_id_cliente,auth.uid(),p_monto,nullif(trim(p_observacion),'')) returning id into v_pago;
  update public.cliente_fiado set saldo=saldo-p_monto where id=p_id_cliente;
  return v_pago;
end;
$function$;

drop policy if exists venta_select_mi_negocio on public.venta;
create policy venta_select_mi_negocio on public.venta
  for select to authenticated
  using (id_negocio = public.id_negocio_usuario_actual());

drop policy if exists detalle_venta_select_mi_negocio on public.detalle_venta;
create policy detalle_venta_select_mi_negocio on public.detalle_venta
  for select to authenticated
  using (exists (
    select 1 from public.venta v
     where v.id = id_venta and v.id_negocio = public.id_negocio_usuario_actual()
  ));

drop policy if exists pago_fiado_select_mi_negocio on public.pago_fiado;
create policy pago_fiado_select_mi_negocio on public.pago_fiado
  for select to authenticated
  using (exists (
    select 1 from public.cliente_fiado c
     where c.id = id_cliente and c.id_negocio = public.id_negocio_usuario_actual()
  ));

drop policy if exists solicitud_devolucion_select_mi_negocio on public.solicitud_devolucion;
create policy solicitud_devolucion_select_mi_negocio on public.solicitud_devolucion
  for select to authenticated
  using (id_negocio = public.id_negocio_usuario_actual());

drop policy if exists devolucion_select_mi_negocio on public.devolucion;
create policy devolucion_select_mi_negocio on public.devolucion
  for select to authenticated
  using (exists (
    select 1
      from public.detalle_venta dv
      join public.venta v on v.id = dv.id_venta
     where dv.id = devolucion.id_detalle
       and v.id_negocio = public.id_negocio_usuario_actual()
  ));

create or replace function public.solicitar_devolucion(
  p_id_venta uuid,
  p_items jsonb,
  p_motivo text
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_negocio uuid;
  v_venta public.venta%rowtype;
  v_solicitud uuid;
  v_item jsonb;
  v_id_producto uuid;
  v_pendiente numeric;
  v_vendido numeric;
  v_devuelto numeric;
  v_detalle record;
  v_disponible numeric;
  v_tomar numeric;
  v_total numeric := 0;
begin
  if auth.uid() is null or coalesce(jsonb_typeof(p_items), '') <> 'array'
     or jsonb_array_length(p_items) = 0 or coalesce(trim(p_motivo), '') = '' then
    raise exception 'Inicia sesión, selecciona productos y escribe el motivo.';
  end if;

  select u.id_negocio into v_negocio
    from public.usuario u where u.id = auth.uid() and u.activo = true;
  select * into v_venta from public.venta v
   where v.id = p_id_venta and v.id_negocio = v_negocio for update;
  if not found or v_venta.estado <> 'confirmada' then
    raise exception 'La venta no está disponible para devolución.';
  end if;

  insert into public.solicitud_devolucion (id_venta, id_negocio, id_usuario, motivo)
  values (p_id_venta, v_negocio, auth.uid(), trim(p_motivo))
  returning id into v_solicitud;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_id_producto := (v_item ->> 'id_producto')::uuid;
    v_pendiente := (v_item ->> 'cantidad')::numeric;
    if v_pendiente is null or v_pendiente <= 0 or v_pendiente <> trunc(v_pendiente) then
      raise exception 'La cantidad devuelta debe ser un entero mayor que cero.';
    end if;

    select coalesce(sum(d.cantidad), 0) into v_vendido
      from public.detalle_venta d
     where d.id_venta = p_id_venta and d.id_producto = v_id_producto;
    if v_vendido = 0 then raise exception 'El producto no pertenece a esa venta.'; end if;

    select coalesce(sum(l.cantidad), 0) into v_devuelto
      from public.devolucion l
      join public.solicitud_devolucion s on s.id = l.id_solicitud
     where s.id_venta = p_id_venta and s.estado in ('pendiente', 'aprobada')
       and l.id_detalle in (
         select d.id from public.detalle_venta d
          where d.id_venta = p_id_venta and d.id_producto = v_id_producto
       );
    if v_devuelto + v_pendiente > v_vendido then
      raise exception 'La cantidad devuelta supera lo comprado o ya solicitado.';
    end if;

    for v_detalle in
      select d.id, d.cantidad, d.precio_unitario,
             coalesce((select sum(l.cantidad)
                         from public.devolucion l
                         join public.solicitud_devolucion s on s.id = l.id_solicitud
                        where l.id_detalle = d.id and s.estado in ('pendiente','aprobada')), 0) as devuelto
        from public.detalle_venta d
       where d.id_venta = p_id_venta and d.id_producto = v_id_producto
       order by d.id
    loop
      exit when v_pendiente <= 0;
      v_disponible := v_detalle.cantidad - v_detalle.devuelto;
      if v_disponible > 0 then
        v_tomar := least(v_disponible, v_pendiente);
        insert into public.devolucion (id_detalle, id_usuario, cantidad, monto, motivo, fecha, id_solicitud)
        values (v_detalle.id, auth.uid(), v_tomar,
                round(v_detalle.precio_unitario * v_tomar), null, now(), v_solicitud);
        v_total := v_total + round(v_detalle.precio_unitario * v_tomar);
        v_pendiente := v_pendiente - v_tomar;
      end if;
    end loop;
    if v_pendiente > 0 then raise exception 'No queda cantidad disponible para devolver.'; end if;
  end loop;

  if v_total <= 0 then raise exception 'El monto de la devolución debe ser mayor que cero.'; end if;
  update public.solicitud_devolucion set monto = v_total where id = v_solicitud;
  return v_solicitud;
end;
$function$;

create or replace function public.resolver_devolucion(
  p_id_devolucion uuid,
  p_aprobar boolean,
  p_motivo_rechazo text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_negocio uuid;
  v_rol text;
  v_solicitud public.solicitud_devolucion%rowtype;
  v_venta public.venta%rowtype;
  v_linea record;
begin
  if auth.uid() is null then raise exception 'Inicia sesión para revisar la devolución.'; end if;
  select u.id_negocio, u.rol into v_negocio, v_rol
    from public.usuario u where u.id = auth.uid() and u.activo = true;
  if v_rol <> 'dueno' then raise exception 'Solo el dueño puede autorizar devoluciones.'; end if;

  select * into v_solicitud from public.solicitud_devolucion s
   where s.id = p_id_devolucion and s.id_negocio = v_negocio for update;
  if not found or v_solicitud.estado <> 'pendiente' then
    raise exception 'La solicitud ya fue resuelta o no pertenece a tu negocio.';
  end if;
  select * into v_venta from public.venta v where v.id = v_solicitud.id_venta for update;

  if p_aprobar then
    if v_venta.id_cliente is not null then
      update public.cliente_fiado set saldo = saldo - v_solicitud.monto
       where id = v_venta.id_cliente and id_negocio = v_negocio and saldo >= v_solicitud.monto;
      if not found then
        raise exception 'El monto supera la deuda actual. No se aprobó para proteger los abonos registrados.';
      end if;
    end if;
    for v_linea in
      select l.id_detalle, l.cantidad, d.id_producto, p.control_stock
        from public.devolucion l
        join public.detalle_venta d on d.id = l.id_detalle
        join public.producto p on p.id = d.id_producto
       where l.id_solicitud = p_id_devolucion
    loop
      if coalesce(v_linea.control_stock, false) then
        update public.producto set stock = stock + v_linea.cantidad where id = v_linea.id_producto;
        insert into public.movimiento_stock (id_producto,id_usuario,tipo,cantidad,motivo)
        values (v_linea.id_producto,auth.uid(),'entrada',v_linea.cantidad,
                'Devolución de venta ' || v_venta.id::text);
      end if;
    end loop;
    update public.solicitud_devolucion
       set estado='aprobada', autorizado_por=auth.uid(), fecha_resolucion=now()
     where id=p_id_devolucion;
  else
    if coalesce(trim(p_motivo_rechazo), '') = '' then raise exception 'Escribe el motivo del rechazo.'; end if;
    update public.solicitud_devolucion
       set estado='rechazada', motivo_rechazo=trim(p_motivo_rechazo),
           autorizado_por=auth.uid(), fecha_resolucion=now()
     where id=p_id_devolucion;
  end if;
  return p_id_devolucion;
end;
$function$;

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
  select u.id_negocio, u.rol into v_negocio, v_rol
    from public.usuario u where u.id = auth.uid() and u.activo = true;
  if v_rol <> 'dueno' then raise exception 'Solo el dueño puede ver el resumen del día.'; end if;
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

create or replace function public.solicitar_anulacion(p_id_venta uuid, p_motivo text)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_negocio uuid;
  v_venta public.venta%rowtype;
begin
  if auth.uid() is null or coalesce(trim(p_motivo), '') = '' then
    raise exception 'Inicia sesión e indica el motivo de la solicitud.';
  end if;
  select u.id_negocio into v_negocio from public.usuario u
   where u.id=auth.uid() and u.activo=true;
  select * into v_venta from public.venta v
   where v.id=p_id_venta and v.id_negocio=v_negocio for update;
  if not found then raise exception 'No encontré esa venta.'; end if;
  if v_venta.id_cliente is not null then
    raise exception 'Las ventas fiadas deben corregirse con una devolución.';
  end if;
  if v_venta.estado <> 'confirmada' then
    raise exception 'Solo se puede solicitar anulación de una venta confirmada.';
  end if;
  update public.venta set estado='pendiente_anulacion', motivo_anulacion=trim(p_motivo)
   where id=p_id_venta;
  return p_id_venta;
end;
$function$;

create or replace function public.resolver_anulacion(
  p_id_venta uuid, p_aprobar boolean, p_motivo_rechazo text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $function$
declare
  v_negocio uuid;
  v_rol text;
  v_venta public.venta%rowtype;
  v_linea record;
begin
  if auth.uid() is null then raise exception 'Inicia sesión para revisar la solicitud.'; end if;
  select u.id_negocio,u.rol into v_negocio,v_rol from public.usuario u
   where u.id=auth.uid() and u.activo=true;
  if v_rol <> 'dueno' then raise exception 'Solo el dueño puede aprobar anulaciones.'; end if;
  select * into v_venta from public.venta v
   where v.id=p_id_venta and v.id_negocio=v_negocio for update;
  if not found or v_venta.estado <> 'pendiente_anulacion' then
    raise exception 'La solicitud ya se resolvió o no pertenece a tu negocio.';
  end if;
  if p_aprobar then
    for v_linea in
      select d.id_producto,d.cantidad,p.control_stock
        from public.detalle_venta d join public.producto p on p.id=d.id_producto
       where d.id_venta=p_id_venta
    loop
      if coalesce(v_linea.control_stock,false) then
        update public.producto set stock=stock+v_linea.cantidad where id=v_linea.id_producto;
        insert into public.movimiento_stock(id_producto,id_usuario,tipo,cantidad,motivo)
        values(v_linea.id_producto,auth.uid(),'entrada',v_linea.cantidad,'Anulación de venta '||p_id_venta::text);
      end if;
    end loop;
    update public.venta set estado='anulada',fecha_anulacion=now(),autorizado_por=auth.uid()
     where id=p_id_venta;
  else
    if coalesce(trim(p_motivo_rechazo),'')='' then raise exception 'Escribe el motivo del rechazo.'; end if;
    update public.venta set estado='rechazada',motivo_rechazo=trim(p_motivo_rechazo),autorizado_por=auth.uid()
     where id=p_id_venta;
  end if;
  return p_id_venta;
end;
$function$;

revoke all on function public.solicitar_anulacion(uuid,text) from public, anon;
revoke all on function public.descontar_stock_de_venta() from public, anon, authenticated;
revoke all on function public.registrar_pago_fiado(uuid,numeric,text) from public, anon;
revoke all on function public.resolver_anulacion(uuid,boolean,text) from public, anon;
revoke all on function public.solicitar_devolucion(uuid,jsonb,text) from public, anon;
revoke all on function public.resolver_devolucion(uuid,boolean,text) from public, anon;
revoke all on function public.resumen_ventas_dia(date) from public, anon;
grant execute on function public.solicitar_anulacion(uuid,text) to authenticated;
grant execute on function public.registrar_pago_fiado(uuid,numeric,text) to authenticated;
grant execute on function public.resolver_anulacion(uuid,boolean,text) to authenticated;
grant execute on function public.solicitar_devolucion(uuid,jsonb,text) to authenticated;
grant execute on function public.resolver_devolucion(uuid,boolean,text) to authenticated;
grant execute on function public.resumen_ventas_dia(date) to authenticated;
