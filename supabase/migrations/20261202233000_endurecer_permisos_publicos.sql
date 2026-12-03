-- HISTORIAL: esta migración ya fue aplicada en la base (2 de diciembre de 2026)
-- con el nombre "endurecer_permisos_publicos".
-- TRUNCATE no pasa por las políticas RLS: se quita a los roles públicos.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;

-- Funciones que un visitante no debe poder ejecutar.
-- PUBLIC hereda el permiso: hay que revocarlo de PUBLIC y dárselo solo a authenticated.
revoke execute on function public.mi_negocio() from public, anon;
grant execute on function public.mi_negocio() to authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
