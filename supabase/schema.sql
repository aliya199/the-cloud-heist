-- The Cloud Heist: run this entire file once in the Supabase SQL Editor.
-- Before running, replace both CHANGE_ME placeholders in the final setup
-- section. Keep this file's real values out of Git.

create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;

revoke all on schema private from public, anon, authenticated;

create table private.game_settings (
  singleton boolean primary key default true check (singleton),
  stage text not null default 'lobby'
    check (stage in ('lobby', 'story', 'agents', 'clans', 'squad_hunt', 'vault', 'court', 'awards')),
  stage_changed_at timestamptz not null default now(),
  max_players integer not null default 100 check (max_players = 100),
  vault_code text,
  host_pin_hash text,
  host_pin_failures integer not null default 0,
  host_pin_locked_until timestamptz,
  check (vault_code is null or vault_code ~ '^[0-9]{4}$')
);

insert into private.game_settings (singleton)
values (true)
on conflict (singleton) do nothing;

create table private.agent_cards (
  agent text primary key check (agent in ('NOVA', 'PIXEL', 'MISCHIEF', 'LUNA')),
  puzzle text not null,
  secret_line text not null,
  catchphrase text not null
);

create table private.agent_counters (
  agent text primary key check (agent in ('NOVA', 'PIXEL', 'MISCHIEF', 'LUNA')),
  last_number integer not null default 0 check (last_number >= 0)
);

insert into private.agent_counters (agent)
values ('NOVA'), ('PIXEL'), ('MISCHIEF'), ('LUNA')
on conflict (agent) do nothing;

create table private.players (
  id uuid primary key default gen_random_uuid(),
  player_code text not null unique
    check (player_code ~ '^(NOVA|PIXEL|MISCHIEF|LUNA)-[0-9]{3,}$'),
  token_hash text not null unique,
  display_name text not null check (char_length(display_name) between 1 and 30),
  agent text not null references private.agent_cards(agent),
  joined_at timestamptz not null default now(),
  is_test boolean not null default false,
  test_run_id uuid,
  check (
    (is_test and test_run_id is not null)
    or (not is_test and test_run_id is null)
  )
);

create index players_agent_joined_idx on private.players (agent, joined_at);
create index players_test_run_idx on private.players (test_run_id)
  where is_test;

create table private.squads (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{4}$'),
  created_by uuid not null references private.players(id),
  created_at timestamptz not null default now(),
  tries_used integer not null default 0 check (tries_used between 0 and 3),
  frozen_until timestamptz,
  solved_at timestamptz,
  points integer not null default 0 check (points in (0, 40, 60, 80, 100))
);

create table private.squad_members (
  squad_id uuid not null references private.squads(id) on delete cascade,
  player_id uuid not null unique references private.players(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (squad_id, player_id)
);

create table private.vault_attempts (
  id bigint generated always as identity primary key,
  squad_id uuid not null references private.squads(id) on delete cascade,
  was_correct boolean not null,
  attempted_at timestamptz not null default now()
);

create table private.solves (
  squad_id uuid primary key references private.squads(id) on delete cascade,
  solved_at timestamptz not null unique,
  points integer not null check (points in (40, 60, 80, 100))
);

alter table private.game_settings enable row level security;
alter table private.agent_cards enable row level security;
alter table private.agent_counters enable row level security;
alter table private.players enable row level security;
alter table private.squads enable row level security;
alter table private.squad_members enable row level security;
alter table private.vault_attempts enable row level security;
alter table private.solves enable row level security;

revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all sequences in schema private from public, anon, authenticated;

create or replace function private.create_player_internal(
  p_display_name text,
  p_player_token uuid,
  p_is_test boolean,
  p_test_run_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing private.players%rowtype;
  v_settings private.game_settings%rowtype;
  v_agent text;
  v_number integer;
  v_player_code text;
  v_name text;
  v_token_hash text;
  v_player_id uuid;
begin
  v_name := btrim(p_display_name);
  if v_name is null or char_length(v_name) not between 1 and 30 then
    raise exception using errcode = '22023', message = 'Name must be 1 to 30 characters.';
  end if;
  if p_player_token is null then
    raise exception using errcode = '22023', message = 'A player token is required.';
  end if;
  if p_is_test is distinct from (p_test_run_id is not null) then
    raise exception using errcode = '22023', message = 'Test player run ID is invalid.';
  end if;
  if p_is_test
     and exists (select 1 from private.players where not is_test) then
    raise exception using errcode = '55000', message = 'Load tests require an isolated, empty event database.';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(6847721, 20261227);
  v_token_hash := pg_catalog.encode(
    extensions.digest(
      pg_catalog.convert_to(p_player_token::text, 'UTF8'),
      'sha256'
    ),
    'hex'
  );

  select *
    into v_existing
    from private.players
   where token_hash = v_token_hash;
  if found then
    return pg_catalog.jsonb_build_object(
      'playerId', v_existing.player_code,
      'displayName', v_existing.display_name,
      'agent', v_existing.agent
    );
  end if;

  select *
    into v_settings
    from private.game_settings
   where singleton;
  if not found then
    raise exception using errcode = '55000', message = 'Game settings are missing.';
  end if;
  if (select pg_catalog.count(*) from private.players) >= v_settings.max_players then
    raise exception using errcode = '54000', message = 'The game is full.';
  end if;

  select candidate.agent
    into v_agent
    from pg_catalog.unnest(array['NOVA', 'PIXEL', 'MISCHIEF', 'LUNA']) as candidate(agent)
    left join private.players as assigned on assigned.agent = candidate.agent
   group by candidate.agent
   order by pg_catalog.count(assigned.id),
            pg_catalog.md5(p_player_token::text || candidate.agent)
   limit 1;

  insert into private.agent_counters (agent, last_number)
  values (v_agent, 1)
  on conflict (agent) do update
    set last_number = private.agent_counters.last_number + 1
  returning last_number into v_number;

  v_player_code := v_agent || '-' || pg_catalog.lpad(v_number::text, 3, '0');
  insert into private.players (
    player_code,
    token_hash,
    display_name,
    agent,
    is_test,
    test_run_id
  )
  values (
    v_player_code,
    v_token_hash,
    v_name,
    v_agent,
    p_is_test,
    p_test_run_id
  )
  returning id into v_player_id;

  return pg_catalog.jsonb_build_object(
    'playerId', v_player_code,
    'displayName', v_name,
    'agent', v_agent
  );
end;
$$;

revoke all on function private.create_player_internal(text, uuid, boolean, uuid)
  from public, anon, authenticated, service_role;

create or replace function public.join_game(
  p_display_name text,
  p_player_token uuid
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.create_player_internal(p_display_name, p_player_token, false, null);
$$;

create or replace function public.create_test_player(
  p_display_name text,
  p_player_token uuid,
  p_test_run_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception using errcode = '42501', message = 'Service role required for load-test players.';
  end if;
  return private.create_player_internal(p_display_name, p_player_token, true, p_test_run_id);
end;
$$;

create or replace function public.get_my_player(p_player_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player private.players%rowtype;
  v_card private.agent_cards%rowtype;
begin
  if p_player_token is null then
    raise exception using errcode = '22023', message = 'A player token is required.';
  end if;

  select *
    into v_player
    from private.players
   where token_hash = pg_catalog.encode(
     extensions.digest(
       pg_catalog.convert_to(p_player_token::text, 'UTF8'),
       'sha256'
     ),
     'hex'
   );
  if not found then
    raise exception using errcode = '28000', message = 'Player session was not found.';
  end if;

  select *
    into v_card
    from private.agent_cards
   where agent = v_player.agent;
  if not found then
    raise exception using errcode = '55000', message = 'Agent card content is not configured.';
  end if;

  return pg_catalog.jsonb_build_object(
    'playerId', v_player.player_code,
    'displayName', v_player.display_name,
    'agent', v_player.agent,
    'puzzle', v_card.puzzle,
    'secretLine', v_card.secret_line,
    'catchphrase', v_card.catchphrase
  );
end;
$$;

create or replace function public.get_event_stage()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'stage', stage,
    'stageChangedAt', stage_changed_at
  )
  from private.game_settings
  where singleton;
$$;

create or replace function public.reset_test_data(
  p_host_pin text,
  p_test_run_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings private.game_settings%rowtype;
  v_deleted integer;
begin
  if p_test_run_id is null or p_host_pin is null or p_host_pin = '' then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'PIN and test run ID are required.');
  end if;

  select *
    into v_settings
    from private.game_settings
   where singleton
   for update;
  if not found or v_settings.host_pin_hash is null then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'Host PIN is not configured.');
  end if;

  if v_settings.host_pin_locked_until is not null
     and v_settings.host_pin_locked_until > pg_catalog.now() then
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'PIN attempts are temporarily locked.');
  end if;
  if extensions.crypt(p_host_pin, v_settings.host_pin_hash) <> v_settings.host_pin_hash then
    update private.game_settings
       set host_pin_locked_until = case
             when host_pin_failures + 1 >= 5 then pg_catalog.now() + interval '5 minutes'
             else host_pin_locked_until
           end,
           host_pin_failures = case
             when host_pin_failures + 1 >= 5 then 0
             else host_pin_failures + 1
           end
     where singleton;
    return pg_catalog.jsonb_build_object('ok', false, 'error', 'Invalid host PIN.');
  end if;

  update private.game_settings
     set host_pin_failures = 0,
         host_pin_locked_until = null
   where singleton;

  delete from private.players
   where is_test
     and test_run_id = p_test_run_id;
  get diagnostics v_deleted = row_count;

  return pg_catalog.jsonb_build_object('ok', true, 'deleted', v_deleted);
end;
$$;

revoke all on function public.join_game(text, uuid) from public;
revoke all on function public.create_test_player(text, uuid, uuid) from public;
revoke all on function public.get_my_player(uuid) from public;
revoke all on function public.get_event_stage() from public;
revoke all on function public.reset_test_data(text, uuid) from public;

grant execute on function public.join_game(text, uuid) to anon, authenticated;
grant execute on function public.create_test_player(text, uuid, uuid) to service_role;
grant execute on function public.get_my_player(uuid) to anon, authenticated;
grant execute on function public.get_event_stage() to anon, authenticated;
grant execute on function public.reset_test_data(text, uuid) to anon, authenticated;

-- One-time event configuration.
-- Replace the two placeholder values here before running this file.
do $setup$
declare
  event_vault_code text := 'CHANGE_ME_VAULT_CODE';
  event_host_pin text := 'CHANGE_ME_HOST_PIN';
begin
  if event_vault_code = 'CHANGE_ME_VAULT_CODE'
     or event_host_pin = 'CHANGE_ME_HOST_PIN' then
    raise exception 'Replace both event setup placeholders before running schema.sql.';
  end if;

  update private.game_settings
     set vault_code = event_vault_code,
         host_pin_hash = extensions.crypt(event_host_pin, extensions.gen_salt('bf'))
   where singleton;
end;
$setup$;

insert into private.agent_cards (agent, puzzle, secret_line, catchphrase)
values
  ('NOVA', 'How many vowels are in the word CLOUD?', 'The 2 goes in slot 2.',
   'Follow me. I have a plan. Mostly.'),
  ('PIXEL', '0111 is 4 + 2 + 1. What number is that?',
   'The 7 goes first.',
   'It works on my machine.'),
  ('MISCHIEF', 'How many words in "Simple Storage Service" start with S?',
   'The vowel digit (2) goes last.', 'Would I ever lie? (Yes.)'),
  ('LUNA', 'What is the middle digit in 404?',
   'The 0 comes right after the 3.',
   'Someone here is acting sus.')
on conflict (agent) do update
set puzzle = excluded.puzzle,
    secret_line = excluded.secret_line,
    catchphrase = excluded.catchphrase;
