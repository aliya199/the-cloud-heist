-- Run this once in Supabase SQL Editor after schema.sql has been installed.
-- Adds the live squad, vault, and host RPCs. No table access is granted to clients.

create or replace function private.verify_host_pin(p_host_pin text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings private.game_settings%rowtype;
begin
  if p_host_pin is null or p_host_pin = '' then
    return false;
  end if;

  select *
    into v_settings
    from private.game_settings
   where singleton
   for update;
  if not found or v_settings.host_pin_hash is null then
    return false;
  end if;
  if v_settings.host_pin_locked_until is not null
     and v_settings.host_pin_locked_until > pg_catalog.clock_timestamp() then
    return false;
  end if;

  if extensions.crypt(p_host_pin, v_settings.host_pin_hash) <> v_settings.host_pin_hash then
    update private.game_settings
       set host_pin_failures = case
             when host_pin_failures + 1 >= 5 then 0
             else host_pin_failures + 1
           end,
           host_pin_locked_until = case
             when host_pin_failures + 1 >= 5
               then pg_catalog.clock_timestamp() + interval '5 minutes'
             else host_pin_locked_until
           end
     where singleton;
    return false;
  end if;

  update private.game_settings
     set host_pin_failures = 0,
         host_pin_locked_until = null
   where singleton;
  return true;
end;
$$;

create or replace function private.squad_payload(
  p_player_id uuid,
  p_with_vault boolean default false,
  p_outcome text default 'idle'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_squad private.squads%rowtype;
  v_player private.players%rowtype;
  v_card private.agent_cards%rowtype;
  v_result jsonb;
begin
  select s.*
    into v_squad
    from private.squads as s
    join private.squad_members as sm on sm.squad_id = s.id
   where sm.player_id = p_player_id;
  if not found then
    return null;
  end if;

  v_result := pg_catalog.jsonb_build_object(
    'code', v_squad.code,
    'teammates', coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'playerId', p.player_code,
            'displayName', p.display_name,
            'agent', p.agent,
            'isFake', false
          )
          order by sm.joined_at, p.player_code
        )
        from private.squad_members as sm
        join private.players as p on p.id = sm.player_id
        where sm.squad_id = v_squad.id
      ),
      '[]'::jsonb
    ),
    'memberCount', (
      select pg_catalog.count(*)::integer
      from private.squad_members as sm
      where sm.squad_id = v_squad.id
    ),
    'neededAgents', coalesce(
      (
        select pg_catalog.jsonb_agg(known.agent order by known.ordinality)
        from pg_catalog.unnest(array['NOVA', 'PIXEL', 'MISCHIEF', 'LUNA'])
          with ordinality as known(agent, ordinality)
        where not exists (
          select 1
          from private.squad_members as sm
          join private.players as p on p.id = sm.player_id
          where sm.squad_id = v_squad.id
            and p.agent = known.agent
        )
      ),
      '[]'::jsonb
    )
  );

  if not p_with_vault then
    return v_result;
  end if;

  select *
    into v_player
    from private.players
   where id = p_player_id;
  select *
    into v_card
    from private.agent_cards
   where agent = v_player.agent;
  if not found then
    raise exception using errcode = '55000', message = 'Agent card content is not configured.';
  end if;

  return v_result || pg_catalog.jsonb_build_object(
    'puzzle', v_card.puzzle,
    'secretLine', v_card.secret_line,
    'triesLeft', greatest(0, 3 - v_squad.tries_used),
    'frozenUntil', case
      when v_squad.frozen_until > pg_catalog.clock_timestamp()
        then v_squad.frozen_until
      else null
    end,
    'solved', v_squad.solved_at is not null,
    'points', v_squad.points,
    'outcome', case
      when v_squad.solved_at is not null then 'solved'
      when v_squad.frozen_until > pg_catalog.clock_timestamp() then 'frozen'
      when v_squad.tries_used >= 3 then 'exhausted'
      when p_outcome in ('wrong', 'frozen') then p_outcome
      else 'idle'
    end
  );
end;
$$;

create or replace function public.create_squad(p_player_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player private.players%rowtype;
  v_squad_id uuid;
  v_code text;
  v_random bytea;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_attempt integer;
  v_index integer;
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
   )
   for update;
  if not found then
    raise exception using errcode = '28000', message = 'Player session was not found.';
  end if;

  select squad_id
    into v_squad_id
    from private.squad_members
   where player_id = v_player.id;
  if found then
    return private.squad_payload(v_player.id);
  end if;

  for v_attempt in 1..20 loop
    v_random := extensions.gen_random_bytes(4);
    v_code := '';
    for v_index in 0..3 loop
      v_code := v_code || pg_catalog.substr(
        v_alphabet,
        (get_byte(v_random, v_index) % pg_catalog.length(v_alphabet)) + 1,
        1
      );
    end loop;

    insert into private.squads (code, created_by)
    values (v_code, v_player.id)
    on conflict (code) do nothing
    returning id into v_squad_id;
    exit when v_squad_id is not null;
  end loop;

  if v_squad_id is null then
    raise exception using errcode = '55000', message = 'Could not allocate a unique squad code. Please try again.';
  end if;

  insert into private.squad_members (squad_id, player_id)
  values (v_squad_id, v_player.id);

  return private.squad_payload(v_player.id);
end;
$$;

create or replace function public.get_my_squad(p_player_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player_id uuid;
begin
  if p_player_token is null then
    raise exception using errcode = '22023', message = 'A player token is required.';
  end if;

  select id
    into v_player_id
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

  return private.squad_payload(v_player_id);
end;
$$;

create or replace function public.join_squad(
  p_player_token uuid,
  p_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player private.players%rowtype;
  v_squad private.squads%rowtype;
  v_current_squad_id uuid;
  v_member_count integer;
begin
  if p_player_token is null then
    raise exception using errcode = '22023', message = 'A player token is required.';
  end if;
  if p_code is null or p_code !~ '^[A-Za-z0-9]{4}$' then
    raise exception using errcode = '22023', message = 'Enter a valid 4-character squad code.';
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
   )
   for update;
  if not found then
    raise exception using errcode = '28000', message = 'Player session was not found.';
  end if;

  select squad_id
    into v_current_squad_id
    from private.squad_members
   where player_id = v_player.id;
  if found then
    if v_current_squad_id = (
      select id from private.squads where code = pg_catalog.upper(p_code)
    ) then
      return private.squad_payload(v_player.id);
    end if;
    raise exception using errcode = '23505', message = 'You are already in a squad.';
  end if;

  select *
    into v_squad
    from private.squads
   where code = pg_catalog.upper(p_code)
   for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'No squad exists with that code.';
  end if;
  if v_squad.solved_at is not null then
    raise exception using errcode = '55000', message = 'This squad has already solved the vault.';
  end if;
  if v_squad.tries_used >= 3 then
    raise exception using errcode = '55000', message = 'This squad has no tries left. Ask the host to reset it.';
  end if;

  select pg_catalog.count(*)::integer
    into v_member_count
    from private.squad_members
   where squad_id = v_squad.id;

  if v_member_count < 4 and exists (
    select 1
    from private.squad_members as sm
    join private.players as p on p.id = sm.player_id
    where sm.squad_id = v_squad.id
      and p.agent = v_player.agent
  ) then
    raise exception using errcode = '23505', message = 'This squad needs a different agent before extra players can join.';
  end if;

  insert into private.squad_members (squad_id, player_id)
  values (v_squad.id, v_player.id);

  return private.squad_payload(v_player.id);
end;
$$;

create or replace function public.get_vault_state(p_player_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player_id uuid;
begin
  if p_player_token is null then
    raise exception using errcode = '22023', message = 'A player token is required.';
  end if;

  select id
    into v_player_id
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

  if not exists (
    select 1 from private.squad_members where player_id = v_player_id
  ) then
    raise exception using errcode = 'P0002', message = 'Join a squad before entering the vault.';
  end if;

  return private.squad_payload(v_player_id, true);
end;
$$;

create or replace function private.host_snapshot()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_settings private.game_settings%rowtype;
begin
  select *
    into v_settings
    from private.game_settings
   where singleton;

  return pg_catalog.jsonb_build_object(
    'stage', v_settings.stage,
    'stageChangedAt', v_settings.stage_changed_at,
    'playerCount', (select pg_catalog.count(*)::integer from private.players where not is_test),
    'squads', (select pg_catalog.count(*)::integer from private.squads),
    'solvedSquads', (select pg_catalog.count(*)::integer from private.solves),
    'leaderboard', coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'code', s.code,
            'points', s.points,
            'solvedAt', s.solved_at
          )
          order by s.solved_at, s.code
        )
        from private.squads as s
        where s.solved_at is not null
      ),
      '[]'::jsonb
    ),
    'squadList', coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'code', s.code,
            'memberCount', member_counts.member_count,
            'triesLeft', greatest(0, 3 - s.tries_used),
            'frozenUntil', case
              when s.frozen_until > pg_catalog.clock_timestamp() then s.frozen_until
              else null
            end,
            'solved', s.solved_at is not null
          )
          order by s.created_at, s.code
        )
        from private.squads as s
        cross join lateral (
          select pg_catalog.count(*)::integer as member_count
          from private.squad_members as sm
          where sm.squad_id = s.id
        ) as member_counts
      ),
      '[]'::jsonb
    )
  );
end;
$$;

create or replace function public.submit_vault_code(
  p_player_token uuid,
  p_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_player_id uuid;
  v_squad private.squads%rowtype;
  v_settings private.game_settings%rowtype;
  v_now timestamptz;
  v_solved_at timestamptz;
  v_points integer;
  v_outcome text;
begin
  if p_player_token is null then
    raise exception using errcode = '22023', message = 'A player token is required.';
  end if;
  if p_code is null or p_code !~ '^[0-9]{4}$' then
    raise exception using errcode = '22023', message = 'Enter a 4-digit code.';
  end if;

  select id
    into v_player_id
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

  select s.*
    into v_squad
    from private.squads as s
    join private.squad_members as sm on sm.squad_id = s.id
   where sm.player_id = v_player_id
   for update of s;
  if not found then
    raise exception using errcode = 'P0002', message = 'Join a squad before entering the vault.';
  end if;
  if (
    select pg_catalog.count(distinct p.agent)
    from private.squad_members as sm
    join private.players as p on p.id = sm.player_id
    where sm.squad_id = (
      select squad_id
      from private.squad_members
      where player_id = v_player_id
    )
  ) < 4 then
    raise exception using errcode = '55000', message = 'All four agents must join before your squad can try the vault.';
  end if;

  v_now := pg_catalog.clock_timestamp();
  if v_squad.solved_at is not null then
    return private.squad_payload(v_player_id, true, 'solved');
  end if;
  if v_squad.frozen_until is not null and v_squad.frozen_until > v_now then
    return private.squad_payload(v_player_id, true, 'frozen');
  end if;
  if v_squad.tries_used >= 3 then
    return private.squad_payload(v_player_id, true, 'exhausted');
  end if;

  select *
    into v_settings
    from private.game_settings
   where singleton;
  if not found or v_settings.vault_code is null then
    raise exception using errcode = '55000', message = 'Vault is not configured.';
  end if;

  if p_code = v_settings.vault_code then
    perform pg_catalog.pg_advisory_xact_lock(6847722, 20261227);
    select coalesce(pg_catalog.max(solved_at), v_now)
      into v_solved_at
      from private.solves;
    v_solved_at := greatest(v_now, v_solved_at + interval '1 microsecond');
    select case pg_catalog.count(*) when 0 then 100 when 1 then 80 when 2 then 60 else 40 end
      into v_points
      from private.solves;

    insert into private.solves (squad_id, solved_at, points)
    values (v_squad.id, v_solved_at, v_points);
    update private.squads
       set solved_at = v_solved_at,
           points = v_points,
           frozen_until = null
     where id = v_squad.id;
    insert into private.vault_attempts (squad_id, was_correct, attempted_at)
    values (v_squad.id, true, v_now);
    v_outcome := 'solved';
  else
    update private.squads
       set tries_used = tries_used + 1,
           frozen_until = v_now + interval '30 seconds'
     where id = v_squad.id
     returning * into v_squad;
    insert into private.vault_attempts (squad_id, was_correct, attempted_at)
    values (v_squad.id, false, v_now);
    v_outcome := case when v_squad.tries_used >= 3 then 'exhausted' else 'frozen' end;
  end if;

  return private.squad_payload(v_player_id, true, v_outcome);
end;
$$;

create or replace function public.get_host_snapshot(p_host_pin text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
begin
  if not private.verify_host_pin(p_host_pin) then
    raise exception using errcode = '28000', message = 'Host PIN is invalid or temporarily locked.';
  end if;
  return private.host_snapshot();
end;
$$;

create or replace function public.set_host_stage(
  p_host_pin text,
  p_stage text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.verify_host_pin(p_host_pin) then
    raise exception using errcode = '28000', message = 'Host PIN is invalid or temporarily locked.';
  end if;
  if p_stage is null or p_stage not in
    ('lobby', 'story', 'agents', 'clans', 'squad_hunt', 'vault', 'court', 'awards') then
    raise exception using errcode = '22023', message = 'Unknown game stage.';
  end if;

  update private.game_settings
     set stage = p_stage,
         stage_changed_at = pg_catalog.clock_timestamp()
   where singleton;

  return private.host_snapshot();
end;
$$;

create or replace function public.reset_squad_vault(
  p_host_pin text,
  p_squad_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_squad_id uuid;
begin
  if not private.verify_host_pin(p_host_pin) then
    raise exception using errcode = '28000', message = 'Host PIN is invalid or temporarily locked.';
  end if;
  if p_squad_code is null or p_squad_code !~ '^[A-Za-z0-9]{4}$' then
    raise exception using errcode = '22023', message = 'Enter a valid 4-character squad code.';
  end if;

  select id
    into v_squad_id
    from private.squads
   where code = pg_catalog.upper(p_squad_code)
   for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'No squad exists with that code.';
  end if;
  if exists (select 1 from private.squads where id = v_squad_id and solved_at is not null) then
    raise exception using errcode = '55000', message = 'A solved squad cannot be reset.';
  end if;

  update private.squads
     set tries_used = 0,
         frozen_until = null
   where id = v_squad_id;

  return private.host_snapshot();
end;
$$;

revoke all on function private.verify_host_pin(text)
  from public, anon, authenticated, service_role;
revoke all on function private.squad_payload(uuid, boolean, text)
  from public, anon, authenticated, service_role;
revoke all on function private.host_snapshot()
  from public, anon, authenticated, service_role;
revoke all on function public.create_squad(uuid) from public;
revoke all on function public.get_my_squad(uuid) from public;
revoke all on function public.join_squad(uuid, text) from public;
revoke all on function public.get_vault_state(uuid) from public;
revoke all on function public.submit_vault_code(uuid, text) from public;
revoke all on function public.get_host_snapshot(text) from public;
revoke all on function public.set_host_stage(text, text) from public;
revoke all on function public.reset_squad_vault(text, text) from public;

grant execute on function public.create_squad(uuid) to anon, authenticated;
grant execute on function public.get_my_squad(uuid) to anon, authenticated;
grant execute on function public.join_squad(uuid, text) to anon, authenticated;
grant execute on function public.get_vault_state(uuid) to anon, authenticated;
grant execute on function public.submit_vault_code(uuid, text) to anon, authenticated;
grant execute on function public.get_host_snapshot(text) to anon, authenticated;
grant execute on function public.set_host_stage(text, text) to anon, authenticated;
grant execute on function public.reset_squad_vault(text, text) to anon, authenticated;
