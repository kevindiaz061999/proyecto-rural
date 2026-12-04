-- Restringe funciones internas y agrega códigos de docente + renovación de cuentas.
revoke execute on function public.es_admin() from public, anon;
revoke execute on function public.cuenta_activa() from public, anon;
grant execute on function public.es_admin() to authenticated;
grant execute on function public.cuenta_activa() to authenticated;
revoke execute on function public.tocar_updated_at() from public, anon, authenticated;

alter table public.codigos_acceso add column rol text not null default 'estudiante' check (rol in ('estudiante','admin'));

-- canjear_codigo puede renovar vence/activo/rol aunque el trigger de protección esté activo
create or replace function public.proteger_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() and coalesce(current_setting('rural360.canje', true), '') <> '1' then
    new.rol := old.rol; new.activo := old.activo; new.vence := old.vence; new.cohorte_id := old.cohorte_id;
  end if;
  return new;
end $$;
revoke execute on function public.proteger_perfil() from public, anon, authenticated;

create or replace function public.canjear_codigo(p_codigo text, p_nombre text, p_carrera text default null)
returns public.perfiles
language plpgsql security definer set search_path = public as $$
declare
  c codigos_acceso;
  correo_usuario text;
  p perfiles;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  select email into correo_usuario from auth.users where id = auth.uid();

  select * into c from codigos_acceso where upper(codigo) = upper(trim(p_codigo)) for update;
  if not found then raise exception 'Código no válido'; end if;
  if c.usado_por is not null and c.usado_por <> auth.uid() then raise exception 'Este código ya fue usado'; end if;
  if c.correo is not null and lower(c.correo) <> lower(correo_usuario) then
    raise exception 'Este código pertenece a otro correo';
  end if;

  update codigos_acceso set usado_por = auth.uid(), usado_en = coalesce(usado_en, now()) where codigo = c.codigo;

  perform set_config('rural360.canje', '1', true);
  insert into perfiles (id, nombre, correo, carrera, cohorte_id, activo, vence, rol)
  values (auth.uid(), coalesce(p_nombre,''), correo_usuario, coalesce(c.carrera, p_carrera), c.cohorte_id, true, c.vence, c.rol)
  on conflict (id) do update set
    nombre = coalesce(nullif(excluded.nombre,''), perfiles.nombre),
    carrera = coalesce(excluded.carrera, perfiles.carrera),
    cohorte_id = coalesce(excluded.cohorte_id, perfiles.cohorte_id),
    activo = true,
    vence = excluded.vence,
    rol = case when excluded.rol = 'admin' then 'admin' else perfiles.rol end
  returning * into p;
  perform set_config('rural360.canje', '', true);
  return p;
end $$;
revoke execute on function public.canjear_codigo(text,text,text) from public, anon;
grant execute on function public.canjear_codigo(text,text,text) to authenticated;
