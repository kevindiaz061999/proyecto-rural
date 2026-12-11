-- Cada estudiante lee solo los avisos de su carrera y su cohorte (o los generales).
drop policy if exists "leer avisos" on public.avisos;
create policy "leer avisos" on public.avisos for select to authenticated using (
  (select public.es_admin())
  or exists (select 1 from public.perfiles p where p.id = (select auth.uid())
    and (avisos.carrera is null or avisos.carrera = p.carrera)
    and (avisos.cohorte_id is null or avisos.cohorte_id = p.cohorte_id))
);
