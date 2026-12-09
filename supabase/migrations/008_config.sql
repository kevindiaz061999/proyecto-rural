-- Ajustes públicos de la app que edita el docente (p. ej. datos para el depósito y valor del curso).
create table public.config (
  clave text primary key,
  valor jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.config enable row level security;
create policy "leer config" on public.config for select to anon, authenticated using (true);
create policy "docente crea config" on public.config for insert to authenticated with check ((select public.es_admin()));
create policy "docente edita config" on public.config for update to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));
