-- Private, server-only match book. No grants on public or auth schemas.
create schema if not exists arcade_private;
revoke all on schema arcade_private from public;
create table if not exists arcade_private.players (
  id text primary key,
  nickname text not null,
  updated_at timestamptz not null default now()
);
create table if not exists arcade_private.orbit_duels (
  id uuid primary key,
  finished_at timestamptz not null,
  player_a text not null,
  player_b text not null,
  winner smallint not null check (winner between 1 and 3),
  details jsonb not null,
  replay text,
  check (player_a <> player_b)
);
create index if not exists orbit_a_time on arcade_private.orbit_duels (player_a, finished_at desc);
create index if not exists orbit_b_time on arcade_private.orbit_duels (player_b, finished_at desc);
create table if not exists arcade_private.orbit_cpu (
  player text not null,
  kind smallint not null,
  games integer not null check (games >= 0),
  wins integer not null check (wins between 0 and games),
  primary key (player, kind)
);
alter table arcade_private.players enable row level security;
alter table arcade_private.orbit_duels enable row level security;
alter table arcade_private.orbit_cpu enable row level security;
revoke all on arcade_private.players, arcade_private.orbit_duels, arcade_private.orbit_cpu from public;
