-- Rural360 · 003: registros clínicos (controles, vacunas, suplementos, laboratorio, medidas)
-- Un registro = un hecho clínico con fecha, ligado a un paciente. El detalle va en "datos" (jsonb).
-- tipo: control_prenatal | control_nino | vacuna | suplemento | laboratorio | antropometria | consejeria | otro

create table public.registros (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  paciente_id uuid not null references public.pacientes(id) on delete cascade,
  tipo text not null,
  fecha date not null,
  datos jsonb not null default '{}'::jsonb,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.registros (user_id, updated_at);
create index on public.registros (paciente_id);

alter table public.registros enable row level security;
create policy "leer propios" on public.registros for select to authenticated using (user_id = auth.uid());
create policy "crear propios" on public.registros for insert to authenticated with check (user_id = auth.uid() and public.cuenta_activa());
create policy "editar propios" on public.registros for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and public.cuenta_activa());

-- Panel docente: agrega cifras PELDI (solo conteos, nunca datos de pacientes)
drop function if exists public.resumen_estudiantes();
create function public.resumen_estudiantes()
returns table (
  id uuid, nombre text, correo text, carrera text, cohorte text, activo boolean, vence date,
  unidad_salud text, ultimo_acceso timestamptz, version_app text,
  pacientes bigint, citas_mes bigint, cumplidas_mes bigint, no_asistio_mes bigint, bitacora_mes bigint,
  peldi bigint, registros_mes bigint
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
    (select coalesce(sum(x.cantidad),0) from bitacora x where x.user_id = p.id and not x.deleted and x.fecha >= date_trunc('month', now())::date),
    (select count(*) from pacientes x where x.user_id = p.id and not x.deleted and x.grupos && array['embarazada','nino_menor_2']),
    (select count(*) from registros x where x.user_id = p.id and not x.deleted and x.fecha >= date_trunc('month', now())::date)
  from perfiles p left join cohortes c on c.id = p.cohorte_id
  where p.rol = 'estudiante'
  order by p.nombre;
end $$;
revoke execute on function public.resumen_estudiantes() from public, anon;
grant execute on function public.resumen_estudiantes() to authenticated;
