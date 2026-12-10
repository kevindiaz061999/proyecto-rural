-- Rural360 · Gestión del docente: corregir o eliminar pagos y eliminar cuentas de estudiantes.
-- Todo pasa por funciones que verifican que quien llama es docente (admin).

-- Corregir un pago ya revisado (o pendiente): estado, monto, datos del comprobante.
-- Si queda aprobado y se da p_vence, la cuenta se habilita hasta esa fecha.
-- Si deja de estar aprobado y p_suspender = true, la cuenta se suspende cuando el estudiante
-- ya no tiene ningún otro pago aprobado.
create or replace function public.editar_pago(
  p_pago uuid, p_estado text, p_monto numeric, p_fecha_pago date,
  p_medio text default null, p_banco text default null, p_referencia text default null,
  p_nota text default null, p_vence date default null, p_suspender boolean default false
) returns void
language plpgsql security definer set search_path = public as $$
declare pg pagos;
begin
  if not public.es_admin() then raise exception 'Solo el docente puede editar pagos'; end if;
  if p_estado not in ('pendiente','aprobado','rechazado') then raise exception 'Estado no válido'; end if;
  if not (p_monto > 0 and p_monto < 100000) then raise exception 'Monto no válido'; end if;
  select * into pg from pagos where id = p_pago for update;
  if not found then raise exception 'Pago no encontrado'; end if;
  update pagos set
    estado = p_estado, monto = p_monto, fecha_pago = coalesce(p_fecha_pago, fecha_pago),
    medio = nullif(trim(p_medio), ''), banco = nullif(trim(p_banco), ''), referencia = nullif(trim(p_referencia), ''),
    nota = nullif(trim(p_nota), ''),
    revisado_por = case when p_estado = 'pendiente' then null else auth.uid() end,
    revisado_en = case when p_estado = 'pendiente' then null else now() end
  where id = p_pago;
  if p_estado = 'aprobado' and p_vence is not null then
    update perfiles set activo = true, vence = p_vence where id = pg.user_id;
  elsif p_estado <> 'aprobado' and p_suspender
    and not exists (select 1 from pagos where user_id = pg.user_id and estado = 'aprobado' and id <> p_pago) then
    update perfiles set activo = false where id = pg.user_id and rol <> 'admin';
  end if;
end $$;
revoke execute on function public.editar_pago(uuid,text,numeric,date,text,text,text,text,date,boolean) from public, anon;
grant execute on function public.editar_pago(uuid,text,numeric,date,text,text,text,text,date,boolean) to authenticated;

-- Eliminar un pago (p. ej. duplicado o de prueba). Devuelve la ruta del comprobante para borrar el archivo.
create or replace function public.eliminar_pago(p_pago uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare ruta text;
begin
  if not public.es_admin() then raise exception 'Solo el docente puede eliminar pagos'; end if;
  delete from pagos where id = p_pago returning comprobante into ruta;
  if not found then raise exception 'Pago no encontrado'; end if;
  return ruta;
end $$;
revoke execute on function public.eliminar_pago(uuid) from public, anon;
grant execute on function public.eliminar_pago(uuid) to authenticated;

-- Eliminar la cuenta de un estudiante: borra su usuario y, en cascada, su perfil, pagos y datos
-- respaldados en la nube. No se puede eliminar a un docente ni a uno mismo.
create or replace function public.eliminar_cuenta(p_user uuid)
returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.es_admin() then raise exception 'Solo el docente puede eliminar cuentas'; end if;
  if p_user = auth.uid() then raise exception 'No puedes eliminar tu propia cuenta'; end if;
  if exists (select 1 from public.perfiles where id = p_user and rol = 'admin') then raise exception 'No se puede eliminar a un docente'; end if;
  update public.codigos_acceso set usado_por = null where usado_por = p_user;
  delete from auth.users where id = p_user;
  if not found then delete from public.perfiles where id = p_user; end if;
end $$;
revoke execute on function public.eliminar_cuenta(uuid) from public, anon;
grant execute on function public.eliminar_cuenta(uuid) to authenticated;

-- El docente puede borrar comprobantes (al eliminar un pago o una cuenta)
create policy "docente borra comprobantes" on storage.objects for delete to authenticated
  using (bucket_id = 'comprobantes' and (select public.es_admin()));
