-- Función auxiliar usada por las políticas RLS de cliente_fiado, usuario y otras.
-- Ya existe en la base (creada antes de este historial). Se deja aquí para que el repo la documente.
-- Es idempotente: aplicarla de nuevo no cambia nada.
create or replace function public.mi_negocio()
returns uuid
language sql
stable
security definer
set search_path = public
as $function$
  select id_negocio from public.usuario where id = auth.uid();
$function$;
