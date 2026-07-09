-- =====================================================================
-- BILIARDINO TRACKER — schema del database
-- Incolla tutto in Supabase → SQL Editor → Run. Una volta sola.
-- =====================================================================

create table if not exists public.matches (
  id         uuid primary key,
  room       text not null default 'casa',
  winner     text not null,
  loser      text not null,
  ts         bigint not null,
  created_at timestamptz not null default now()
);

-- Le query filtrano sempre per stanza e ordinano per ts.
create index if not exists matches_room_ts_idx on public.matches (room, ts);

alter table public.matches enable row level security;

-- ATTENZIONE, leggi prima di eseguire.
-- Queste regole lasciano leggere e scrivere a chiunque conosca URL e chiave
-- anon del progetto. Per un biliardino fra quattro persone va benissimo:
-- il rischio massimo è che qualcuno ti falsi la classifica.
-- Se un giorno il progetto ti serve per qualcosa di serio, sostituiscile
-- con policy basate su auth.uid().

drop policy if exists "chiunque legge" on public.matches;
create policy "chiunque legge" on public.matches
  for select to anon, authenticated using (true);

drop policy if exists "chiunque inserisce" on public.matches;
create policy "chiunque inserisce" on public.matches
  for insert to anon, authenticated with check (true);

drop policy if exists "chiunque cancella" on public.matches;
create policy "chiunque cancella" on public.matches
  for delete to anon, authenticated using (true);

-- Senza questa riga il telefono non riceve gli aggiornamenti in tempo reale.
alter publication supabase_realtime add table public.matches;
