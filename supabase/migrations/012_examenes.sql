-- Examen de casos clínicos por clase grabada. Las respuestas viven en una tabla que solo ve el docente;
-- el estudiante envía sus respuestas a enviar_examen(), que califica en el servidor.

create table public.examenes (
  id uuid primary key default gen_random_uuid(),
  clase_id uuid not null unique references public.clases(id) on delete cascade,
  titulo text not null,
  instrucciones text,
  preguntas jsonb not null,          -- [{ caso, pregunta, opciones: [..4], tema }]
  publicado boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (jsonb_typeof(preguntas) = 'array')
);
create trigger t_examenes_upd before update on public.examenes for each row execute function public.tocar_updated_at();

create table public.examenes_clave (
  examen_id uuid primary key references public.examenes(id) on delete cascade,
  respuestas jsonb not null          -- [{ correcta: 0..3, explicacion, fuente }]
);

create table public.examenes_intentos (
  id uuid primary key default gen_random_uuid(),
  examen_id uuid not null references public.examenes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  respuestas int[] not null,
  correctas int not null,
  total int not null,
  created_at timestamptz not null default now()
);
create index examenes_intentos_idx on public.examenes_intentos(examen_id, user_id, created_at);

alter table public.examenes enable row level security;
alter table public.examenes_clave enable row level security;
alter table public.examenes_intentos enable row level security;

-- Se ve el examen si se ve la clase (publicada, módulo de su carrera, cuenta activa)
create policy "ver examenes" on public.examenes for select to authenticated
  using ((select public.es_admin()) or (publicado and exists (
    select 1 from public.clases c join public.clases_modulos m on m.id = c.modulo_id
    where c.id = clase_id and c.publicada and m.publicado and (select public.cuenta_activa())
      and (m.carreras is null or (select public.mi_carrera()) = any(m.carreras)))));
create policy "admin examenes ins" on public.examenes for insert to authenticated with check ((select public.es_admin()));
create policy "admin examenes upd" on public.examenes for update to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));
create policy "admin examenes del" on public.examenes for delete to authenticated using ((select public.es_admin()));

create policy "admin clave" on public.examenes_clave for all to authenticated using ((select public.es_admin())) with check ((select public.es_admin()));

create policy "ver mis intentos" on public.examenes_intentos for select to authenticated
  using (user_id = (select auth.uid()) or (select public.es_admin()));
-- sin políticas de insert/update: solo se escribe por enviar_examen()

create or replace function public.enviar_examen(p_examen uuid, p_respuestas int[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ex record; cl jsonb; n int; ok int := 0; det jsonb := '[]'::jsonb; i int; c int;
begin
  if auth.uid() is null then raise exception 'Sin sesión'; end if;
  -- misma regla que la política "ver examenes", evaluada como el usuario
  select e.* into ex from examenes e
    join clases c2 on c2.id = e.clase_id join clases_modulos m on m.id = c2.modulo_id
    where e.id = p_examen and (es_admin() or (e.publicado and c2.publicada and m.publicado and cuenta_activa()
      and (m.carreras is null or mi_carrera() = any(m.carreras))));
  if not found then raise exception 'Examen no disponible'; end if;
  select respuestas into cl from examenes_clave where examen_id = p_examen;
  n := jsonb_array_length(ex.preguntas);
  if cl is null or jsonb_array_length(cl) <> n then raise exception 'Examen sin clave'; end if;
  if coalesce(array_length(p_respuestas, 1), 0) <> n then raise exception 'Faltan respuestas'; end if;
  for i in 0 .. n - 1 loop
    c := (cl -> i ->> 'correcta')::int;
    if p_respuestas[i + 1] = c then ok := ok + 1; end if;
    det := det || jsonb_build_object('correcta', c, 'ok', p_respuestas[i + 1] = c,
      'explicacion', cl -> i ->> 'explicacion', 'fuente', cl -> i ->> 'fuente');
  end loop;
  insert into examenes_intentos (examen_id, user_id, respuestas, correctas, total) values (p_examen, auth.uid(), p_respuestas, ok, n);
  return jsonb_build_object('correctas', ok, 'total', n, 'detalle', det);
end $$;
revoke execute on function public.enviar_examen(uuid, int[]) from public, anon;
grant execute on function public.enviar_examen(uuid, int[]) to authenticated;

-- Revisar un intento anterior (respuestas + explicaciones) solo si es del propio usuario
create or replace function public.revisar_intento(p_intento uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare it record; cl jsonb; det jsonb := '[]'::jsonb; i int; c int;
begin
  select * into it from examenes_intentos where id = p_intento and (user_id = auth.uid() or es_admin());
  if not found then raise exception 'No encontrado'; end if;
  select respuestas into cl from examenes_clave where examen_id = it.examen_id;
  for i in 0 .. jsonb_array_length(cl) - 1 loop
    c := (cl -> i ->> 'correcta')::int;
    det := det || jsonb_build_object('correcta', c, 'ok', it.respuestas[i + 1] = c, 'explicacion', cl -> i ->> 'explicacion', 'fuente', cl -> i ->> 'fuente');
  end loop;
  return jsonb_build_object('correctas', it.correctas, 'total', it.total, 'respuestas', to_jsonb(it.respuestas), 'detalle', det);
end $$;
revoke execute on function public.revisar_intento(uuid) from public, anon;
grant execute on function public.revisar_intento(uuid) to authenticated;

-- Examen publicado → aviso a la(s) carrera(s) del módulo
create or replace function public.t_aviso_examen() returns trigger
language plpgsql security definer set search_path = public as $$
declare car text[]; tit text;
begin
  if not new.publicado or (tg_op = 'UPDATE' and old.publicado) then return new; end if;
  select m.carreras, c.titulo into car, tit from clases c join clases_modulos m on m.id = c.modulo_id
    where c.id = new.clase_id and c.publicada and m.publicado;
  if tit is null then return new; end if;
  perform avisar('📝 Nuevo examen: ' || tit, jsonb_array_length(new.preguntas) || ' casos clínicos de la clase. ¿Cuánto entendiste?', car, '#/examen?id=' || new.id);
  return new;
end $$;
create trigger t_examenes_aviso after insert or update of publicado on public.examenes for each row execute function public.t_aviso_examen();
revoke execute on function public.t_aviso_examen() from public, anon, authenticated;
