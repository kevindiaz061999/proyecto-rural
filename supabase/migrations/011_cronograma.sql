-- Cronograma de clases en vivo (Meet / Zoom), avisos automáticos y calendario suscribible.

alter table public.avisos add column if not exists ruta text;

create table public.clases_sesiones (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  temas text,
  inicio timestamptz not null,
  duracion_min int not null default 60 check (duracion_min between 5 and 600),
  carreras text[],                                   -- null = todas
  enlace text check (enlace is null or enlace ~* '^https://[^ ]+$'),
  clase_id uuid references public.clases(id) on delete set null,   -- grabación
  publicada boolean not null default true,
  cancelada boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index clases_sesiones_inicio_idx on public.clases_sesiones(inicio);
create trigger t_clases_sesiones_upd before update on public.clases_sesiones for each row execute function public.tocar_updated_at();

alter table public.clases_sesiones enable row level security;
create policy "ver sesiones" on public.clases_sesiones for select to authenticated
  using ((select public.es_admin()) or (publicada and (select public.cuenta_activa()) and (carreras is null or (select public.mi_carrera()) = any(carreras))));
create policy "admin sesiones ins" on public.clases_sesiones for insert to authenticated with check ((select public.es_admin()));
create policy "admin sesiones upd" on public.clases_sesiones for update to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));
create policy "admin sesiones del" on public.clases_sesiones for delete to authenticated using ((select public.es_admin()));

-- Fecha legible en hora de Ecuador: "Lunes 15/12 · 19:00"
create or replace function public.fecha_ec(t timestamptz) returns text
language sql stable set search_path = public as $$
  select (array['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'])[extract(dow from t at time zone 'America/Guayaquil')::int + 1]
    || ' ' || to_char(t at time zone 'America/Guayaquil', 'DD/MM · HH24:MI');
$$;

-- Un aviso por carrera (o uno para todas)
create or replace function public.avisar(p_titulo text, p_cuerpo text, p_carreras text[], p_ruta text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_carreras is null or cardinality(p_carreras) = 0 then
    insert into avisos (titulo, cuerpo, carrera, ruta) values (p_titulo, p_cuerpo, null, p_ruta);
  else
    insert into avisos (titulo, cuerpo, carrera, ruta) select p_titulo, p_cuerpo, c, p_ruta from unnest(p_carreras) c;
  end if;
end $$;
revoke execute on function public.avisar(text, text, text[], text) from public, anon, authenticated;

-- Sesión nueva, reprogramada o cancelada → aviso
create or replace function public.t_aviso_sesion() returns trigger
language plpgsql security definer set search_path = public as $$
declare cuerpo text;
begin
  if not new.publicada or new.inicio < now() - interval '1 hour' then return new; end if;
  cuerpo := fecha_ec(new.inicio) || coalesce(' · ' || nullif(left(new.temas, 160), ''), '');
  if tg_op = 'INSERT' or (not old.publicada) then
    if not new.cancelada then perform avisar('📅 Clase en vivo: ' || new.titulo, cuerpo, new.carreras, '#/cronograma'); end if;
  elsif new.cancelada and not old.cancelada then
    perform avisar('❌ Clase cancelada: ' || new.titulo, 'Era el ' || fecha_ec(new.inicio), new.carreras, '#/cronograma');
  elsif not new.cancelada and (new.inicio <> old.inicio or old.cancelada) then
    perform avisar('🔁 Nuevo horario: ' || new.titulo, cuerpo, new.carreras, '#/cronograma');
  end if;
  return new;
end $$;
create trigger t_sesiones_aviso after insert or update on public.clases_sesiones for each row execute function public.t_aviso_sesion();

-- Clases grabadas nuevas → un aviso por módulo
create or replace function public.t_aviso_clases() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    select m.titulo as modulo, m.carreras, count(*) as n, min(n.titulo) as una, min(n.id::text) as id
    from nuevas n join clases_modulos m on m.id = n.modulo_id
    where n.publicada and m.publicado
    group by m.id, m.titulo, m.carreras
  loop
    perform avisar(
      case when r.n = 1 then '🎬 Nueva clase: ' || r.una else '🎬 ' || r.n || ' clases nuevas' end,
      'Ya está disponible en ' || r.modulo || '.', r.carreras,
      case when r.n = 1 then '#/clase?id=' || r.id else '#/clases' end);
  end loop;
  return null;
end $$;

create trigger t_clases_aviso_ins after insert on public.clases referencing new table as nuevas
  for each statement execute function public.t_aviso_clases();
create or replace function public.t_aviso_clases_upd() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in
    select m.titulo as modulo, m.carreras, count(*) as n, min(n.titulo) as una, min(n.id::text) as id
    from nuevas n join viejas o on o.id = n.id join clases_modulos m on m.id = n.modulo_id
    where n.publicada and not o.publicada and m.publicado
    group by m.id, m.titulo, m.carreras
  loop
    perform avisar(
      case when r.n = 1 then '🎬 Nueva clase: ' || r.una else '🎬 ' || r.n || ' clases nuevas' end,
      'Ya está disponible en ' || r.modulo || '.', r.carreras,
      case when r.n = 1 then '#/clase?id=' || r.id else '#/clases' end);
  end loop;
  return null;
end $$;
create trigger t_clases_aviso_upd after update on public.clases referencing old table as viejas new table as nuevas
  for each statement execute function public.t_aviso_clases_upd();

-- Calendario suscribible (Google Calendar / iPhone): enlace secreto por estudiante
create table public.calendario_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);
alter table public.calendario_tokens enable row level security;
create policy "ver mi token" on public.calendario_tokens for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.mi_token_calendario(p_nuevo boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'Sin sesión'; end if;
  if p_nuevo then delete from calendario_tokens where user_id = auth.uid(); end if;
  insert into calendario_tokens (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select token into t from calendario_tokens where user_id = auth.uid();
  return t;
end $$;
revoke execute on function public.mi_token_calendario(boolean) from public, anon;
grant execute on function public.mi_token_calendario(boolean) to authenticated;

-- Lo que lee el calendario suscrito (lo llama la función "calendario" con la clave de servicio)
create or replace function public.sesiones_por_token(p_token uuid)
returns setof public.clases_sesiones
language sql stable security definer set search_path = public as $$
  select s.* from calendario_tokens t
  join perfiles p on p.id = t.user_id
  join clases_sesiones s on s.publicada
    and (s.carreras is null or p.carrera = any(s.carreras) or p.rol = 'admin')
  where t.token = p_token
    and (p.rol = 'admin' or (p.activo and (p.vence is null or p.vence >= current_date)))
    and s.inicio > now() - interval '120 days'
  order by s.inicio;
$$;
revoke execute on function public.sesiones_por_token(uuid) from public, anon, authenticated;
grant execute on function public.sesiones_por_token(uuid) to service_role;

-- Las funciones de trigger no deben poder llamarse como RPC
revoke execute on function public.t_aviso_sesion() from public, anon, authenticated;
revoke execute on function public.t_aviso_clases() from public, anon, authenticated;
revoke execute on function public.t_aviso_clases_upd() from public, anon, authenticated;
