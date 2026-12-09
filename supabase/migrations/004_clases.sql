-- Clases grabadas (videos de YouTube) organizadas en módulos, estilo Netflix.
-- Solo las ven cuentas activas; el docente (admin) las administra desde el panel.

create table public.clases_modulos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  descripcion text,
  orden int not null default 0,
  carreras text[],                       -- null = todas las carreras
  publicado boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.clases (
  id uuid primary key default gen_random_uuid(),
  modulo_id uuid not null references public.clases_modulos(id) on delete cascade,
  titulo text not null,
  descripcion text,
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  duracion_min int,
  orden int not null default 0,
  publicada boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index clases_modulo_idx on public.clases(modulo_id, orden);

create table public.clases_progreso (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  clase_id uuid not null references public.clases(id) on delete cascade,
  segundos int not null default 0,
  duracion int,
  visto boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, clase_id)
);
create index clases_progreso_clase_idx on public.clases_progreso(clase_id);

create trigger t_clases_modulos_upd before update on public.clases_modulos for each row execute function public.tocar_updated_at();
create trigger t_clases_upd before update on public.clases for each row execute function public.tocar_updated_at();

create or replace function public.mi_carrera() returns text
language sql stable security definer set search_path = public as $$
  select carrera from perfiles where id = auth.uid();
$$;
revoke execute on function public.mi_carrera() from public, anon;
grant execute on function public.mi_carrera() to authenticated;

alter table public.clases_modulos enable row level security;
alter table public.clases enable row level security;
alter table public.clases_progreso enable row level security;

create policy "ver modulos" on public.clases_modulos for select to authenticated
  using ((select public.es_admin()) or (publicado and (select public.cuenta_activa()) and (carreras is null or (select public.mi_carrera()) = any(carreras))));
create policy "admin modulos ins" on public.clases_modulos for insert to authenticated with check ((select public.es_admin()));
create policy "admin modulos upd" on public.clases_modulos for update to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));
create policy "admin modulos del" on public.clases_modulos for delete to authenticated using ((select public.es_admin()));

create policy "ver clases" on public.clases for select to authenticated
  using ((select public.es_admin()) or (publicada and exists (select 1 from public.clases_modulos m where m.id = modulo_id)));
create policy "admin clases ins" on public.clases for insert to authenticated with check ((select public.es_admin()));
create policy "admin clases upd" on public.clases for update to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));
create policy "admin clases del" on public.clases for delete to authenticated using ((select public.es_admin()));

create policy "ver mi progreso" on public.clases_progreso for select to authenticated
  using (user_id = (select auth.uid()) or (select public.es_admin()));
create policy "guardar mi progreso" on public.clases_progreso for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "actualizar mi progreso" on public.clases_progreso for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
