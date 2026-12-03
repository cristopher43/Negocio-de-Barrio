-- HISTORIAL: esta migración ya fue aplicada en la base (2 de diciembre de 2026)
-- con el nombre "permisos_lectura_ventas_y_devoluciones".
-- Da permiso de lectura a la app sobre tablas de ventas y devoluciones.
-- Las políticas RLS limitan las filas a cada negocio.
grant select on public.venta to authenticated;
grant select on public.detalle_venta to authenticated;
grant select on public.pago_fiado to authenticated;
grant select on public.devolucion to authenticated;
grant select on public.solicitud_devolucion to authenticated;
grant select on public.movimiento_stock to authenticated;
