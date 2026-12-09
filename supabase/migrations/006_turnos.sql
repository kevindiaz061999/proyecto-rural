-- Rural360 · 006: turnos y guardias del estudiante (con recordatorio en el celular).
create table public.turnos (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fecha date not null,
  inicio time,
  fin time,
  tipo text not null default 'turno' check (tipo in ('turno','guardia','extramural','brigada','vacaciones','permiso','capacitacion','otro')),
  lugar text,
  notas text,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.turnos (user_id, updated_at);
alter table public.turnos enable row level security;
create policy "leer propios" on public.turnos for select to authenticated using (user_id = (select auth.uid()));
create policy "crear propios" on public.turnos for insert to authenticated with check (user_id = (select auth.uid()) and (select public.cuenta_activa()));
create policy "editar propios" on public.turnos for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and (select public.cuenta_activa()));
