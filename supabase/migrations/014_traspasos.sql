-- 014: traspaso de datos locales al cambiar de dominio (rural360.meducators.study → .pro)
-- Cada usuario guarda una sola fila con lo que tenía solo en su celular; el nuevo dominio la lee una vez.
create table if not exists public.traspasos (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  datos jsonb not null,
  aplicado boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.traspasos enable row level security;
drop policy if exists "traspaso propio leer" on public.traspasos;
drop policy if exists "traspaso propio crear" on public.traspasos;
drop policy if exists "traspaso propio cambiar" on public.traspasos;
create policy "traspaso propio leer" on public.traspasos for select to authenticated
  using (user_id = (select auth.uid()));
create policy "traspaso propio crear" on public.traspasos for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "traspaso propio cambiar" on public.traspasos for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update on public.traspasos to authenticated;
