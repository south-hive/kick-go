-- Optional Supabase Data API transport. Apply after orbit.sql, in one transaction.
-- No table grants to API roles. The only public function runs as its caller.
create schema if not exists orbit_gateway;
revoke all on schema orbit_gateway from public, anon, authenticated;
create table if not exists arcade_private.orbit_access (
  purpose text primary key check (purpose = 'match-server'),
  digest bytea not null check (octet_length(digest) = 32)
);
alter table arcade_private.orbit_access enable row level security;
revoke all on arcade_private.orbit_access from public, anon, authenticated;

create or replace function orbit_gateway.run(op text, args jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $body$
declare
  token text := nullif(current_setting('request.headers',true),'')::jsonb ->> 'x-orbit-token';
  result jsonb;
begin
  if token is null or token !~ '^[a-f0-9]{64}$' or not exists (
    select 1 from arcade_private.orbit_access
    where purpose = 'match-server' and digest = sha256(convert_to(token,'UTF8'))
  ) then
    raise insufficient_privilege using message = 'Orbit server authentication required';
  end if;

  case op
    when 'ready' then
      return '[{"ready":true}]'::jsonb;
    when 'name' then
      insert into arcade_private.players as p (id,nickname) values (args->>0,args->>1)
      on conflict(id) do update set nickname=excluded.nickname,updated_at=now()
      where p.nickname <> excluded.nickname;
    when 'record' then
      insert into arcade_private.orbit_duels(id,finished_at,player_a,player_b,winner,details,replay)
      values ((args->>0)::uuid,(args->>1)::timestamptz,args->>2,args->>3,(args->>4)::smallint,
        (args->>5)::jsonb,args->>6) on conflict(id) do nothing;
    when 'stats' then
      select jsonb_agg(jsonb_build_object('score',s.score,'outcome',s.outcome) order by s.finished_at desc,s.id desc) into result from (
        select id,finished_at,
          case when winner=3 then 'D' when (winner=1)=(player_a=args->>0) then 'W' else 'L' end as outcome,
          details->'scores'->>(case when player_a=args->>0 then 0 else 1 end) as score
        from arcade_private.orbit_duels
        where (player_a=args->>0 or player_b=args->>0)
        and (args->>1 is null or player_a=args->>1 or player_b=args->>1)
      ) s;
    when 'history' then
      select jsonb_agg(to_jsonb(d) order by d.time desc,d.id desc) into result from (
        select id, (extract(epoch from finished_at)*1000)::bigint as time,
          case when player_a=args->>0 then 0 else 1 end as seat,winner,details,replay is not null as playable
        from arcade_private.orbit_duels where player_a=args->>0 or player_b=args->>0
        order by finished_at desc,id desc limit 11 offset (args->>1)::integer
      ) d;
    when 'replay' then
      select jsonb_build_array(jsonb_build_object('details',details,'replay',replay)) into result
      from arcade_private.orbit_duels where id=(args->>1)::uuid and (player_a=args->>0 or player_b=args->>0);
    when 'counter' then
      insert into arcade_private.orbit_cpu as c(player,kind,games,wins)
      values (args->>0,(args->>1)::smallint,(args->>2)::integer,(args->>3)::integer)
      on conflict(player,kind) do update set games=greatest(c.games,excluded.games),
        wins=greatest(c.wins,excluded.wins);
    when 'cpu' then
      select jsonb_agg(jsonb_build_object('kind',kind,'games',games,'wins',wins) order by kind)
      into result from arcade_private.orbit_cpu where player=args->>0;
    else
      raise invalid_parameter_value using message='Unknown Orbit operation';
  end case;
  return coalesce(result,'[]'::jsonb);
end $body$;

revoke all on function orbit_gateway.run(text,jsonb) from public, anon, authenticated;
grant usage on schema orbit_gateway to anon;
grant execute on function orbit_gateway.run(text,jsonb) to anon;

create or replace function public.twin_orbit_v1(op text, args jsonb)
returns jsonb language sql security invoker set search_path = '' as $body$
  select orbit_gateway.run(op,args)
$body$;
revoke all on function public.twin_orbit_v1(text,jsonb) from public, anon, authenticated;
grant execute on function public.twin_orbit_v1(text,jsonb) to anon;
notify pgrst, 'reload schema';
