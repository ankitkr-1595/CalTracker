-- rls_auto_enable() is the project's event trigger that turns on RLS for new public tables.
-- It only needs to fire on DDL; no API role should be able to call it.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
