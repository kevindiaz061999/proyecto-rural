#!/usr/bin/env python3
"""Genera el SQL para cargar exámenes de casos clínicos (contenido/examenes/*.json).

Uso:  python3 scripts/examenes_sql.py [--borrador] archivo.json [...] > carga.sql

- Cada examen se asocia a TODAS las clases cuyo youtube_id está en "videos".
- Las opciones se barajan de forma determinista (misma semilla = mismo orden),
  para que la respuesta correcta no quede siempre en la misma letra.
- Si la clase ya tiene examen, se reemplazan preguntas y clave (upsert).
- Publicar envía un aviso a los estudiantes de la carrera (trigger t_aviso_examen).
"""
import hashlib, json, random, sys

def objetivos(titulo, n):
    """Letra correcta de cada pregunta: repartida en partes iguales y en orden aleatorio fijo."""
    pos = [i % 4 for i in range(n)]
    random.Random(int(hashlib.sha256(titulo.encode()).hexdigest()[:12], 16)).shuffle(pos)
    return pos

def barajar(titulo, i, p, objetivo):
    semilla = int(hashlib.sha256(f"{titulo}|{i}".encode()).hexdigest()[:12], 16)
    otras = [o for k, o in enumerate(p["opciones"]) if k != p["correcta"]]
    random.Random(semilla).shuffle(otras)
    otras.insert(objetivo, p["opciones"][p["correcta"]])
    return otras, objetivo

def q(s):
    tag = "$x$"
    assert tag not in s
    return f"{tag}{s}{tag}"

def sql(ruta, publicado):
    d = json.load(open(ruta, encoding="utf-8"))
    preg, clave = [], []
    obj = objetivos(d["titulo"], len(d["preguntas"]))
    for i, p in enumerate(d["preguntas"]):
        assert len(p["opciones"]) == 4 and 0 <= p["correcta"] < 4, (ruta, i)
        ops, c = barajar(d["titulo"], i, p, obj[i])
        assert ops[c] == p["opciones"][p["correcta"]]
        preg.append({"tema": p["tema"], "caso": p["caso"], "pregunta": p["pregunta"], "opciones": ops})
        clave.append({"correcta": c, "explicacion": p["explicacion"], "fuente": p.get("fuente", "")})
    assert 10 <= len(preg) <= 20, ruta
    instrucciones = d.get("instrucciones", "") + (f"\n\nFuente: {d['fuente']}" if d.get("fuente") else "")
    vids = ",".join(q(v) for v in d["videos"])
    return f"""
with ex as (
  insert into public.examenes (clase_id, titulo, instrucciones, preguntas, publicado)
  select c.id, {q(d['titulo'])}, {q(instrucciones)}, {q(json.dumps(preg, ensure_ascii=False))}::jsonb, {str(publicado).lower()}
  from public.clases c where c.youtube_id in ({vids})
  on conflict (clase_id) do update set titulo = excluded.titulo, instrucciones = excluded.instrucciones,
    preguntas = excluded.preguntas, updated_at = now()
  returning id
)
insert into public.examenes_clave (examen_id, respuestas)
select id, {q(json.dumps(clave, ensure_ascii=False))}::jsonb from ex
on conflict (examen_id) do update set respuestas = excluded.respuestas;
"""

if __name__ == "__main__":
    args = sys.argv[1:]
    publicado = "--borrador" not in args
    for a in [a for a in args if not a.startswith("--")]:
        sys.stdout.write(sql(a, publicado))
