-- Rural360 · 005: registro de temperatura de la cadena de frío (refrigerador de vacunas), mañana y tarde.
create table public.frio (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fecha date not null,
  turno text not null check (turno in ('am','pm')),
  equipo text not null default 'Refrigerador 1',
  temp numeric(4,1) not null,
  minima numeric(4,1),
  maxima numeric(4,1),
  notas text,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.frio (user_id, updated_at);
alter table public.frio enable row level security;
create policy "leer propios" on public.frio for select to authenticated using (user_id = (select auth.uid()));
create policy "crear propios" on public.frio for insert to authenticated with check (user_id = (select auth.uid()) and (select public.cuenta_activa()));
create policy "editar propios" on public.frio for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and (select public.cuenta_activa()));
