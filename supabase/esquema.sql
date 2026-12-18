-- Espejo del Mus para los móviles (Supabase, plan gratuito, proyecto «cnp-navidad»).
-- DOCUMENTACIÓN: es el esquema que se aplica en el proyecto (migración). Sirve para rehacerlo igual
-- en otro proyecto (SQL Editor del panel de Supabase).
--
-- Qué se guarda: UNA sola fila (id = 'actual') con la vista pública del torneo (parejas con
-- «Nombre PrimerApellido», mesas, rondas, «mejor de» y resultados). Nunca números de socio, segundos
-- apellidos ni la marca de «no socio»: eso lo filtra vistaPublica() en js/nucleo/publica.js antes de enviar nada.
--
-- La tabla public.operadores (usuarios que pueden publicar) YA EXISTE, la creó el bingo y se comparte:
-- no se vuelve a crear aquí. Alta de un operador (a mano):
--   insert into public.operadores (uid) values ('<uuid del usuario en Authentication > Users>');

-- Fila que leen los móviles
create table public.mus_espejo (
  id     text primary key,
  estado jsonb not null,
  latido timestamptz not null default now()
);

alter table public.mus_espejo enable row level security;

-- Cualquiera (también sin sesión) puede leer el espejo: es público y de solo lectura.
create policy "lectura publica" on public.mus_espejo
  for select to anon, authenticated
  using (true);

-- Solo los operadores pueden escribir (upsert = insert + update).
create policy "escritura operador insert" on public.mus_espejo
  for insert to authenticated
  with check (exists (select 1 from public.operadores o where o.uid = (select auth.uid())));

create policy "escritura operador update" on public.mus_espejo
  for update to authenticated
  using      (exists (select 1 from public.operadores o where o.uid = (select auth.uid())))
  with check (exists (select 1 from public.operadores o where o.uid = (select auth.uid())));

-- Sin políticas de delete: nadie borra por la API.

-- Realtime: los móviles reciben los cambios al momento (además consultan cada pocos segundos).
alter publication supabase_realtime add table public.mus_espejo;
