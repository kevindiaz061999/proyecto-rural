-- Rural360 · Registro con comprobante de pago (reemplaza los códigos para estudiantes nuevos)
-- El estudiante crea su cuenta, sube el comprobante y el monto; el docente lo revisa y habilita la cuenta.
-- Los códigos de acceso siguen funcionando para quien ya los tenga.

create table public.pagos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  monto numeric(10,2) not null check (monto > 0 and monto < 100000),
  fecha_pago date not null,
  medio text,                     -- transferencia, depósito, efectivo…
  banco text,
  referencia text,                -- n.º de comprobante
  comprobante text,               -- ruta en el bucket "comprobantes"
  estado text not null default 'pendiente' check (estado in ('pendiente','aprobado','rechazado')),
  nota text,                      -- motivo del rechazo u observación del docente
  revisado_por uuid references auth.users(id),
  revisado_en timestamptz,
  created_at timestamptz not null default now()
);
create index on public.pagos (user_id, created_at desc);
create index on public.pagos (estado, created_at desc);
create index on public.pagos (revisado_por);
alter table public.pagos enable row level security;

create policy "ver mis pagos" on public.pagos for select to authenticated
  using (user_id = (select auth.uid()) or (select public.es_admin()));
create policy "subir mi pago" on public.pagos for insert to authenticated
  with check (user_id = (select auth.uid()) and estado = 'pendiente' and revisado_por is null);
-- Solo el docente cambia el estado (vía las funciones de abajo o el panel)
create policy "docente edita pagos" on public.pagos for update to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

-- Crea el perfil (inactivo) del estudiante que se registra solo
create or replace function public.solicitar_acceso(p_nombre text, p_carrera text, p_cedula text default null, p_telefono text default null)
returns public.perfiles
language plpgsql security definer set search_path = public as $$
declare p perfiles; correo_usuario text;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión'; end if;
  if p_carrera not in ('medicina','enfermeria','odontologia') then raise exception 'Carrera no válida'; end if;
  select email into correo_usuario from auth.users where id = auth.uid();
  insert into perfiles (id, nombre, correo, carrera, cedula, telefono, activo)
  values (auth.uid(), coalesce(trim(p_nombre), ''), correo_usuario, p_carrera, nullif(trim(p_cedula), ''), nullif(trim(p_telefono), ''), false)
  on conflict (id) do update set
    nombre = coalesce(nullif(excluded.nombre, ''), perfiles.nombre),
    carrera = coalesce(perfiles.carrera, excluded.carrera),
    cedula = coalesce(perfiles.cedula, excluded.cedula),
    telefono = coalesce(perfiles.telefono, excluded.telefono)
  returning * into p;
  return p;
end $$;
revoke execute on function public.solicitar_acceso(text,text,text,text) from public, anon;
grant execute on function public.solicitar_acceso(text,text,text,text) to authenticated;

-- Docente: aprobar un pago y habilitar (o renovar) la cuenta hasta p_vence
create or replace function public.aprobar_pago(p_pago uuid, p_vence date, p_monto numeric default null)
returns void
language plpgsql security definer set search_path = public as $$
declare pg pagos;
begin
  if not public.es_admin() then raise exception 'Solo el docente puede aprobar pagos'; end if;
  select * into pg from pagos where id = p_pago for update;
  if not found then raise exception 'Pago no encontrado'; end if;
  update pagos set estado = 'aprobado', monto = coalesce(p_monto, monto), nota = null, revisado_por = auth.uid(), revisado_en = now() where id = p_pago;
  update perfiles set activo = true, vence = greatest(coalesce(vence, p_vence), p_vence) where id = pg.user_id;
end $$;
revoke execute on function public.aprobar_pago(uuid,date,numeric) from public, anon;
grant execute on function public.aprobar_pago(uuid,date,numeric) to authenticated;

create or replace function public.rechazar_pago(p_pago uuid, p_nota text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo el docente puede rechazar pagos'; end if;
  update pagos set estado = 'rechazado', nota = nullif(trim(p_nota), ''), revisado_por = auth.uid(), revisado_en = now() where id = p_pago;
  if not found then raise exception 'Pago no encontrado'; end if;
end $$;
revoke execute on function public.rechazar_pago(uuid,text) from public, anon;
grant execute on function public.rechazar_pago(uuid,text) to authenticated;

-- Comprobantes: bucket privado, cada estudiante sube a su carpeta <user_id>/…; el docente ve todos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('comprobantes', 'comprobantes', false, 8388608, array['image/jpeg','image/png','image/webp','image/heic','application/pdf'])
on conflict (id) do nothing;

create policy "subir mi comprobante" on storage.objects for insert to authenticated
  with check (bucket_id = 'comprobantes' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "ver comprobantes" on storage.objects for select to authenticated
  using (bucket_id = 'comprobantes' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.es_admin())));
