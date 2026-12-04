-- MEDUCATORS App · esquema inicial
-- Carreras, perfiles (leads), banco de preguntas, simulacros e intentos.

-- ============ Carreras ============
create table public.careers (
  code text primary key,
  name text not null,
  color text not null default '#034c8c',
  sort int not null default 0,
  active boolean not null default true
);

insert into public.careers (code, name, color, sort) values
  ('med', 'Medicina', '#1d7a52', 1),
  ('enf', 'Enfermería', '#6b3fa8', 2),
  ('odo', 'Odontología', '#c2551f', 3),
  ('psi', 'Psicología', '#0f7c8c', 4),
  ('psc', 'Psicología Clínica', '#b0306a', 5);

-- ============ Perfiles ============
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  nombres text not null default '',
  apellidos text not null default '',
  correo text not null default '',
  whatsapp text not null default '',
  carrera text references public.careers(code),
  universidad text not null default '',
  semestre text not null default '',
  ciudad text not null default '',
  caces_fecha text not null default 'Aún no sé',
  consentimiento boolean not null default false,
  role text not null default 'student' check (role in ('student', 'docente', 'admin')),
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create index profiles_carrera_idx on public.profiles (carrera);
create index profiles_created_idx on public.profiles (created_at desc);

-- Rol del usuario actual (security definer para no chocar con RLS de profiles)
create or replace function public.my_role() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'anon')
$$;
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.my_role() in ('docente', 'admin')
$$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.my_role() = 'admin'
$$;

-- Crear el perfil automáticamente al registrarse, con los datos del formulario
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, nombres, apellidos, correo, whatsapp, carrera, universidad, semestre, ciudad, caces_fecha, consentimiento)
  values (
    new.id,
    coalesce(m->>'nombres', ''), coalesce(m->>'apellidos', ''), coalesce(new.email, ''),
    coalesce(m->>'whatsapp', ''),
    case when m->>'carrera' in (select code from public.careers) then m->>'carrera' else null end,
    coalesce(m->>'universidad', ''), coalesce(m->>'semestre', ''), coalesce(m->>'ciudad', ''),
    coalesce(nullif(m->>'caces_fecha', ''), 'Aún no sé'),
    coalesce((m->>'consentimiento')::boolean, false)
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Un estudiante no puede cambiarse el rol a sí mismo
create or replace function public.protect_role() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    new.role := old.role;
  end if;
  return new;
end $$;
create trigger profiles_protect_role before update on public.profiles
  for each row execute function public.protect_role();

-- ============ Preguntas ============
create table public.questions (
  id text primary key,
  career text not null references public.careers(code),
  component text not null,
  stem text not null,
  options jsonb not null,
  answer int not null,
  feedback text not null default '',
  no_shuffle boolean not null default false,
  status text not null default 'published' check (status in ('draft', 'published', 'archived')),
  source text not null default 'banco',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index questions_career_idx on public.questions (career, status);

-- ============ Simulacros ============
create table public.simulacros (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  career text not null references public.careers(code),
  kind text not null check (kind in ('general', 'mini', 'feria')),
  name text not null,
  component text,
  time_seconds int not null,
  hard boolean not null default false,
  question_ids text[] not null,
  sort int not null default 0,
  published boolean not null default true,
  created_at timestamptz not null default now()
);
create index simulacros_career_idx on public.simulacros (career, kind, sort);

-- ============ Intentos ============
create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  simulacro_id uuid not null references public.simulacros(id) on delete cascade,
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  finished_at timestamptz,
  state jsonb not null default '{}'::jsonb,
  score numeric(4, 2),
  correct int,
  total int,
  by_component jsonb,
  minutes int
);
create index attempts_user_idx on public.attempts (user_id, simulacro_id);
create index attempts_sim_idx on public.attempts (simulacro_id);
create index attempts_finished_idx on public.attempts (finished_at desc);

-- ============ RLS ============
alter table public.careers enable row level security;
alter table public.profiles enable row level security;
alter table public.questions enable row level security;
alter table public.simulacros enable row level security;
alter table public.attempts enable row level security;

create policy "careers visibles" on public.careers for select to anon, authenticated using (true);
create policy "careers admin" on public.careers for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create policy "perfil propio o staff" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff()));
create policy "editar perfil propio" on public.profiles for update to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()))
  with check (id = (select auth.uid()) or (select public.is_admin()));

create policy "preguntas publicadas" on public.questions for select to authenticated
  using (status = 'published' or (select public.is_staff()));
create policy "preguntas staff" on public.questions for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "simulacros publicados" on public.simulacros for select to anon, authenticated
  using (published or (select public.is_staff()));
create policy "simulacros staff" on public.simulacros for all to authenticated
  using ((select public.is_staff())) with check ((select public.is_staff()));

create policy "intentos propios o staff" on public.attempts for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_staff()));
create policy "crear intento propio" on public.attempts for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "actualizar intento abierto" on public.attempts for update to authenticated
  using (user_id = (select auth.uid()) and finished_at is null)
  with check (user_id = (select auth.uid()));

-- ============ Vista y resumen para el panel ============
create view public.v_estudiantes with (security_invoker = on) as
select p.*,
  coalesce(s.intentos, 0) as intentos,
  coalesce(s.terminados, 0) as terminados,
  s.promedio, s.mejor, s.ultima_actividad
from public.profiles p
left join (
  select user_id,
    count(*) as intentos,
    count(finished_at) as terminados,
    round(avg(score), 2) as promedio,
    max(score) as mejor,
    max(coalesce(finished_at, started_at)) as ultima_actividad
  from public.attempts group by user_id
) s on s.user_id = p.id;

create or replace function public.admin_resumen() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if not public.is_staff() then raise exception 'Solo para administradores'; end if;
  select jsonb_build_object(
    'inscritos', (select count(*) from public.profiles where role = 'student'),
    'nuevos_7d', (select count(*) from public.profiles where role = 'student' and created_at > now() - interval '7 days'),
    'con_consentimiento', (select count(*) from public.profiles where role = 'student' and consentimiento),
    'intentos', (select count(*) from public.attempts),
    'terminados', (select count(*) from public.attempts where finished_at is not null),
    'promedio', (select round(avg(score), 2) from public.attempts where finished_at is not null),
    'por_carrera', (select coalesce(jsonb_agg(x order by x.n desc), '[]') from (select coalesce(c.name, 'Sin carrera') as k, count(*) as n from public.profiles p left join public.careers c on c.code = p.carrera where p.role = 'student' group by 1) x),
    'por_universidad', (select coalesce(jsonb_agg(x order by x.n desc), '[]') from (select coalesce(nullif(universidad, ''), 'Sin dato') as k, count(*) as n from public.profiles where role = 'student' group by 1 order by 2 desc limit 25) x),
    'por_semestre', (select coalesce(jsonb_agg(x order by x.k), '[]') from (select coalesce(nullif(semestre, ''), 'Sin dato') as k, count(*) as n from public.profiles where role = 'student' group by 1) x),
    'por_caces', (select coalesce(jsonb_agg(x order by x.n desc), '[]') from (select caces_fecha as k, count(*) as n from public.profiles where role = 'student' group by 1) x),
    'por_dia', (select coalesce(jsonb_agg(x order by x.k), '[]') from (select to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as k, count(*) as n from public.profiles where role = 'student' and created_at > now() - interval '30 days' group by 1) x),
    'por_simulacro', (select coalesce(jsonb_agg(x order by x.n desc), '[]') from (select s.name as k, s.career, count(a.*) as n, round(avg(a.score), 2) as prom from public.attempts a join public.simulacros s on s.id = a.simulacro_id where a.finished_at is not null group by s.name, s.career order by 3 desc limit 30) x)
  ) into r;
  return r;
end $$;
revoke execute on function public.admin_resumen() from anon;
