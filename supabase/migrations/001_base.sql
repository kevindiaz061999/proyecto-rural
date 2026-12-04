-- Rural360 Meducators · Fase 1: base, acceso por código, pacientes, agenda, bitácora, panel docente
-- Aplicar en un proyecto Supabase nuevo.


-- ───────────── Cohortes y códigos de acceso ─────────────
create table public.cohortes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,                 -- ej. "Rural sept 2026 – ago 2027"
  inicio date,
  fin date,
  created_at timestamptz not null default now()
);

create table public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null default '',
  correo text,
  carrera text check (carrera in ('medicina','enfermeria','odontologia')),
  rol text not null default 'estudiante' check (rol in ('estudiante','admin')),
  cohorte_id uuid references public.cohortes(id),
  activo boolean not null default false,
  vence date,
  cedula text,
  registro_profesional text,
  telefono text,
  unidad_salud text,
  distrito text,
  provincia text,
  canton text,
  fecha_inicio date,
  fecha_fin date,
  ajustes jsonb not null default '{}'::jsonb,
  ultimo_acceso timestamptz,
  version_app text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.codigos_acceso (
  codigo text primary key,
  carrera text check (carrera in ('medicina','enfermeria','odontologia')),
  cohorte_id uuid references public.cohortes(id),
  correo text,                          -- opcional: el código solo sirve para este correo
  vence date,                           -- fecha en que vence la cuenta
  usado_por uuid references auth.users(id),
  usado_en timestamptz,
  nota text,
  created_at timestamptz not null default now()
);

-- ───────────── Helpers ─────────────
create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from perfiles where id = auth.uid() and rol = 'admin');
$$;

create or replace function public.cuenta_activa() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from perfiles
    where id = auth.uid()
      and (rol = 'admin' or (activo and (vence is null or vence >= current_date)))
  );
$$;

create or replace function public.tocar_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Canjear un código: activa la cuenta del usuario autenticado.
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

  insert into perfiles (id, nombre, correo, carrera, cohorte_id, activo, vence)
  values (auth.uid(), coalesce(p_nombre,''), correo_usuario, coalesce(c.carrera, p_carrera), c.cohorte_id, true, c.vence)
  on conflict (id) do update set
    nombre = coalesce(nullif(excluded.nombre,''), perfiles.nombre),
    carrera = coalesce(excluded.carrera, perfiles.carrera),
    cohorte_id = coalesce(excluded.cohorte_id, perfiles.cohorte_id),
    activo = true,
    vence = excluded.vence
  returning * into p;
  return p;
end $$;

-- ───────────── Datos del estudiante (sincronizables) ─────────────
-- Todas tienen: id generado en el celular, user_id, updated_at, deleted (borrado lógico).
create table public.pacientes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nombres text not null,
  apellidos text,
  cedula text,
  fecha_nac date,
  sexo text check (sexo in ('F','M')),
  telefono text,
  comunidad text,
  direccion text,
  grupos text[] not null default '{}',   -- embarazada, nino_menor_2, nino_menor_5, adulto_mayor, ecnt, discapacidad, tb, salud_mental
  lat double precision,
  lng double precision,
  notas text,
  datos jsonb not null default '{}'::jsonb,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.citas (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  paciente_id uuid references public.pacientes(id) on delete cascade,
  tipo text not null,                    -- control_prenatal, nino_sano, vacuna, ecnt, odontologia, visita, otro
  fecha timestamptz not null,
  estado text not null default 'pendiente' check (estado in ('pendiente','cumplido','no_asistio','cancelado')),
  notas text,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.bitacora (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fecha date not null,
  tipo text not null,                    -- atencion, extramural, charla, reunion, turno, vacunacion, otro
  descripcion text,
  cantidad integer not null default 1,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index on public.pacientes (user_id, updated_at);
create index on public.citas (user_id, updated_at);
create index on public.citas (user_id, fecha);
create index on public.citas (paciente_id);
create index on public.bitacora (user_id, updated_at);

-- ───────────── Panel docente: errores, sugerencias, uso, versiones, avisos ─────────────
create table public.errores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  origen text not null default 'auto' check (origen in ('auto','reporte')),
  mensaje text not null,
  detalle text,
  pantalla text,
  dispositivo text,
  version_app text,
  estado text not null default 'nuevo' check (estado in ('nuevo','revision','resuelto')),
  respuesta text,
  created_at timestamptz not null default now()
);

create table public.sugerencias (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users(id) on delete set null,
  texto text not null,
  estado text not null default 'nueva' check (estado in ('nueva','planificada','hecha','descartada')),
  created_at timestamptz not null default now()
);

create table public.uso_eventos (
  id bigserial primary key,
  user_id uuid default auth.uid() references auth.users(id) on delete cascade,
  herramienta text not null,
  created_at timestamptz not null default now()
);
create index on public.uso_eventos (created_at);

create table public.versiones (
  version text primary key,
  notas text not null,
  obligatoria boolean not null default false,
  publicada_en timestamptz not null default now()
);

create table public.avisos (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  cuerpo text,
  carrera text,
  cohorte_id uuid references public.cohortes(id),
  created_at timestamptz not null default now()
);

create table public.herramientas_config (
  herramienta text primary key,
  activa boolean not null default true,
  carreras text[]                         -- null = todas
);

-- ───────────── Triggers ─────────────
create trigger t_perfiles_upd before update on public.perfiles for each row execute function public.tocar_updated_at();

-- Para tablas sincronizables, respetar el updated_at que manda el celular (último en escribir gana).

-- Un estudiante no puede cambiarse rol, activo, vence ni cohorte.
create or replace function public.proteger_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then
    new.rol := old.rol; new.activo := old.activo; new.vence := old.vence; new.cohorte_id := old.cohorte_id;
  end if;
  return new;
end $$;
create trigger t_perfiles_proteger before update on public.perfiles for each row execute function public.proteger_perfil();

-- ───────────── RLS ─────────────
alter table public.cohortes enable row level security;
alter table public.perfiles enable row level security;
alter table public.codigos_acceso enable row level security;
alter table public.pacientes enable row level security;
alter table public.citas enable row level security;
alter table public.bitacora enable row level security;
alter table public.errores enable row level security;
alter table public.sugerencias enable row level security;
alter table public.uso_eventos enable row level security;
alter table public.versiones enable row level security;
alter table public.avisos enable row level security;
alter table public.herramientas_config enable row level security;

-- Cohortes / versiones / avisos / config: todos leen, admin escribe
create policy "leer cohortes" on public.cohortes for select to authenticated using (true);
create policy "admin cohortes" on public.cohortes for all to authenticated using (public.es_admin()) with check (public.es_admin());
create policy "leer versiones" on public.versiones for select to anon, authenticated using (true);
create policy "admin versiones" on public.versiones for all to authenticated using (public.es_admin()) with check (public.es_admin());
create policy "leer avisos" on public.avisos for select to authenticated using (true);
create policy "admin avisos" on public.avisos for all to authenticated using (public.es_admin()) with check (public.es_admin());
create policy "leer config" on public.herramientas_config for select to authenticated using (true);
create policy "admin config" on public.herramientas_config for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Perfiles: cada uno el suyo; admin todos
create policy "ver mi perfil" on public.perfiles for select to authenticated using (id = auth.uid() or public.es_admin());
create policy "editar mi perfil" on public.perfiles for update to authenticated using (id = auth.uid() or public.es_admin()) with check (id = auth.uid() or public.es_admin());

-- Códigos: solo admin (el canje va por la función canjear_codigo)
create policy "admin codigos" on public.codigos_acceso for all to authenticated using (public.es_admin()) with check (public.es_admin());

-- Datos clínicos: SOLO el dueño. Leer siempre (para exportar aunque venza); escribir si la cuenta está activa.
-- El docente NO ve pacientes: solo cifras vía la función resumen_estudiantes().
do $$
declare t text;
begin
  foreach t in array array['pacientes','citas','bitacora'] loop
    execute format('create policy "leer propios" on public.%I for select to authenticated using (user_id = auth.uid())', t);
    execute format('create policy "crear propios" on public.%I for insert to authenticated with check (user_id = auth.uid() and public.cuenta_activa())', t);
    execute format('create policy "editar propios" on public.%I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and public.cuenta_activa())', t);
  end loop;
end $$;

-- Errores, sugerencias, uso: cualquiera autenticado inserta lo suyo; admin lee y gestiona
create policy "reportar error" on public.errores for insert to authenticated with check (user_id = auth.uid());
create policy "ver mis errores" on public.errores for select to authenticated using (user_id = auth.uid() or public.es_admin());
create policy "admin errores" on public.errores for update to authenticated using (public.es_admin()) with check (public.es_admin());
create policy "sugerir" on public.sugerencias for insert to authenticated with check (user_id = auth.uid());
create policy "ver sugerencias" on public.sugerencias for select to authenticated using (user_id = auth.uid() or public.es_admin());
create policy "admin sugerencias" on public.sugerencias for update to authenticated using (public.es_admin()) with check (public.es_admin());
create policy "registrar uso" on public.uso_eventos for insert to authenticated with check (user_id = auth.uid());
create policy "admin uso" on public.uso_eventos for select to authenticated using (public.es_admin());

-- ───────────── Resumen para el docente (cifras, sin datos de pacientes) ─────────────
create or replace function public.resumen_estudiantes()
returns table (
  id uuid, nombre text, correo text, carrera text, cohorte text, activo boolean, vence date,
  unidad_salud text, ultimo_acceso timestamptz, version_app text,
  pacientes bigint, citas_mes bigint, cumplidas_mes bigint, no_asistio_mes bigint, bitacora_mes bigint
)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo docentes'; end if;
  return query
  select p.id, p.nombre, p.correo, p.carrera, c.nombre, p.activo, p.vence, p.unidad_salud, p.ultimo_acceso, p.version_app,
    (select count(*) from pacientes x where x.user_id = p.id and not x.deleted),
    (select count(*) from citas x where x.user_id = p.id and not x.deleted and x.fecha >= date_trunc('month', now())),
    (select count(*) from citas x where x.user_id = p.id and not x.deleted and x.estado = 'cumplido' and x.fecha >= date_trunc('month', now())),
    (select count(*) from citas x where x.user_id = p.id and not x.deleted and x.estado = 'no_asistio' and x.fecha >= date_trunc('month', now())),
    (select coalesce(sum(x.cantidad),0) from bitacora x where x.user_id = p.id and not x.deleted and x.fecha >= date_trunc('month', now())::date)
  from perfiles p left join cohortes c on c.id = p.cohorte_id
  where p.rol = 'estudiante'
  order by p.nombre;
end $$;

revoke execute on function public.resumen_estudiantes() from public, anon;
revoke execute on function public.canjear_codigo(text,text,text) from public, anon;
grant execute on function public.resumen_estudiantes() to authenticated;
grant execute on function public.canjear_codigo(text,text,text) to authenticated;

insert into public.versiones (version, notas) values ('0.1.0', 'Primera versión: portada, acceso con código, perfil y plaza rural, pacientes, agenda, bitácora y menú de herramientas.');
