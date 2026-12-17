-- 015: (1) copiar una clase (con su examen) a otros módulos en un paso;
--      (2) biblioteca de documentos: diapositivas y documentos de clases/académicos y plantillas descargables.

-- ───────── Copiar clase a otros módulos ─────────
create or replace function public.copiar_clase(p_clase uuid, p_modulos uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare c record; m uuid; nueva uuid; ex record; nex uuid; n int := 0;
begin
  if not public.es_admin() then raise exception 'Solo el docente puede copiar clases'; end if;
  select * into c from clases where id = p_clase;
  if c.id is null then raise exception 'La clase no existe'; end if;
  foreach m in array coalesce(p_modulos, '{}') loop
    continue when m = c.modulo_id;
    -- si ya está ese mismo video en ese módulo, no se duplica
    continue when exists (select 1 from clases where modulo_id = m and youtube_id = c.youtube_id);
    insert into clases (modulo_id, titulo, descripcion, youtube_id, duracion_min, orden, publicada)
      values (m, c.titulo, c.descripcion, c.youtube_id, c.duracion_min,
              coalesce((select max(orden) from clases where modulo_id = m), 0) + 1, c.publicada)
      returning id into nueva;
    select * into ex from examenes where clase_id = c.id;
    if ex.id is not null then
      insert into examenes (clase_id, titulo, instrucciones, preguntas, publicado)
        values (nueva, ex.titulo, ex.instrucciones, ex.preguntas, ex.publicado) returning id into nex;
      insert into examenes_clave (examen_id, respuestas) select nex, respuestas from examenes_clave where examen_id = ex.id;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.copiar_clase(uuid, uuid[]) from public, anon;
grant execute on function public.copiar_clase(uuid, uuid[]) to authenticated;

-- ───────── Biblioteca de documentos ─────────
-- seccion: 'clases' (diapositivas/documentos de una clase), 'academicos' (guías, normas, lecturas), 'plantillas' (descargables para llenar)
-- clase_video: el video de YouTube de la clase a la que pertenece; así aparece en esa clase en todos los módulos donde esté copiada.
create table if not exists public.biblioteca (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  descripcion text,
  seccion text not null default 'academicos' check (seccion in ('clases', 'academicos', 'plantillas')),
  carreras text[],                       -- null = todas
  clase_video text,
  archivo text not null unique,          -- ruta en el bucket "biblioteca"
  nombre_archivo text not null,
  tipo text not null check (tipo in ('pdf', 'docx', 'doc', 'pptx', 'ppt', 'xlsx', 'xls')),
  tamano bigint,
  publicado boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists biblioteca_seccion_idx on public.biblioteca(seccion, created_at desc);
create trigger t_biblioteca_upd before update on public.biblioteca for each row execute function public.tocar_updated_at();
alter table public.biblioteca enable row level security;

create policy "ver biblioteca" on public.biblioteca for select to authenticated
  using ((select public.es_admin()) or (publicado and (select public.cuenta_activa())
    and (carreras is null or (select public.mi_carrera()) = any(carreras))));
create policy "admin biblioteca ins" on public.biblioteca for insert to authenticated with check ((select public.es_admin()));
create policy "admin biblioteca upd" on public.biblioteca for update to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));
create policy "admin biblioteca del" on public.biblioteca for delete to authenticated using ((select public.es_admin()));

-- Archivos privados: solo los baja quien puede ver la fila (misma regla de arriba, vía RLS de la tabla)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('biblioteca', 'biblioteca', false, 52428800, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types, public = false;

create policy "ver archivos biblioteca" on storage.objects for select to authenticated
  using (bucket_id = 'biblioteca' and ((select public.es_admin()) or exists (select 1 from public.biblioteca b where b.archivo = objects.name)));
create policy "docente sube biblioteca" on storage.objects for insert to authenticated
  with check (bucket_id = 'biblioteca' and (select public.es_admin()));
create policy "docente cambia biblioteca" on storage.objects for update to authenticated
  using (bucket_id = 'biblioteca' and (select public.es_admin())) with check (bucket_id = 'biblioteca' and (select public.es_admin()));
create policy "docente borra biblioteca" on storage.objects for delete to authenticated
  using (bucket_id = 'biblioteca' and (select public.es_admin()));

-- Documento nuevo publicado → aviso a su(s) carrera(s)
create or replace function public.t_aviso_biblioteca() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not new.publicado or (tg_op = 'UPDATE' and old.publicado) then return new; end if;
  perform avisar(
    case new.seccion when 'plantillas' then '📄 Nueva plantilla: ' else '📚 Nuevo documento: ' end || new.titulo,
    'Ya está en la Biblioteca (' || upper(new.tipo) || ').', new.carreras,
    '#/biblioteca?s=' || case new.seccion when 'plantillas' then 'plantillas' else 'docs' end);
  return new;
end $$;
create trigger t_biblioteca_aviso after insert or update of publicado on public.biblioteca for each row execute function public.t_aviso_biblioteca();
revoke execute on function public.t_aviso_biblioteca() from public, anon, authenticated;
