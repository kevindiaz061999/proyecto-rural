-- Rural360 · El docente pone una contraseña temporal a un estudiante que no puede ingresar.
-- Las contraseñas nunca se pueden ver (se guardan cifradas con bcrypt); solo se pueden reemplazar.
-- Al ingresar con la temporal, la app le pide al estudiante crear la suya.
create or replace function public.clave_temporal(p_user uuid, p_clave text)
returns void
language plpgsql security definer set search_path = public, auth, extensions as $$
begin
  if not public.es_admin() then raise exception 'Solo el docente puede cambiar contraseñas'; end if;
  if length(coalesce(p_clave, '')) < 8 then raise exception 'La contraseña temporal debe tener al menos 8 caracteres'; end if;
  if exists (select 1 from public.perfiles where id = p_user and rol = 'admin') and p_user <> auth.uid() then
    raise exception 'No se puede cambiar la contraseña de otro docente';
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_clave, extensions.gen_salt('bf')), updated_at = now()
  where id = p_user;
  if not found then raise exception 'Usuario no encontrado'; end if;
  update public.perfiles set ajustes = coalesce(ajustes, '{}'::jsonb) || '{"cambiar_clave": true}'::jsonb where id = p_user;
end $$;
revoke execute on function public.clave_temporal(uuid, text) from public, anon;
grant execute on function public.clave_temporal(uuid, text) to authenticated;
