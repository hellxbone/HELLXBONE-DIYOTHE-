-- Deployed HELL CANNON schema snapshot. Execute in Supabase SQL editor for fresh installations.
create table if not exists public.hell_cannon_duels (
 id bigint generated always as identity primary key,
 challenger uuid not null references public.hellx_club_members(member_id) on delete cascade,
 opponent uuid references public.hellx_club_members(member_id) on delete cascade,
 bot boolean not null default false,
 status text not null default 'pending' check(status in ('pending','active','done','declined')),
 turn smallint not null default 1 check(turn in (1,2)),
 winner smallint not null default 0 check(winner between 0 and 3),
 shots jsonb not null default '[]'::jsonb,
 conditions jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint hc_distinct_players check(bot or opponent is distinct from challenger),
 constraint hc_bot_opponent check((bot and opponent is null) or (not bot and opponent is not null))
);
create index if not exists hc_challenger_recent on public.hell_cannon_duels(challenger,updated_at desc);
create index if not exists hc_opponent_recent on public.hell_cannon_duels(opponent,updated_at desc);
alter table public.hell_cannon_duels enable row level security;
revoke all on public.hell_cannon_duels from public,anon,authenticated;
CREATE OR REPLACE FUNCTION public.hell_cannon_weather()
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select jsonb_build_object(
 'wind',floor(random()*21-10)::int,
 'temp',floor(random()*29+4)::int,
 'pressure',floor(random()*55+985)::int,
 'humidity',floor(random()*73+20)::int,
 'turbulence',floor(random()*23)::int
 );
$function$

CREATE OR REPLACE FUNCTION public.hell_cannon_score(px numeric, py numeric)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
 select case
  when sqrt(px*px+py*py)<0.12 then 10
  when sqrt(px*px+py*py)<0.22 then 9
  when sqrt(px*px+py*py)<0.32 then 8
  when sqrt(px*px+py*py)<0.42 then 7
  when sqrt(px*px+py*py)<0.52 then 6
  when sqrt(px*px+py*py)<0.62 then 5
  when sqrt(px*px+py*py)<0.72 then 4
  when sqrt(px*px+py*py)<0.82 then 3
  when sqrt(px*px+py*py)<0.92 then 2
  when sqrt(px*px+py*py)<1.02 then 1
  else 0 end;
$function$

CREATE OR REPLACE FUNCTION public.hell_cannon_api(p_member_id uuid, p_action text DEFAULT 'lobby'::text, p_game_id bigint DEFAULT NULL::bigint, p_opponent text DEFAULT NULL::text, p_horizontal numeric DEFAULT NULL::numeric, p_vertical numeric DEFAULT NULL::numeric, p_power numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_me text;v_opp uuid;v_bot boolean;v_game public.hell_cannon_duels%rowtype;
 v_side integer;v_x numeric;v_y numeric;v_pts integer;
 v_shots jsonb;v_weather jsonb;v_next integer;v_c1 integer;v_c2 integer;
 v_sc1 integer;v_sc2 integer;v_random numeric;v_first boolean;
 v_members jsonb;v_games jsonb;v_ranks jsonb;v_invitations integer;
begin
 if p_member_id is null then raise exception 'MEMBRE_INCONNU' using errcode='22023';end if;
 select pseudo into v_me from public.hellx_club_members where member_id=p_member_id;
 if v_me is null then raise exception 'MEMBRE_INCONNU' using errcode='22023';end if;
 insert into public.hell_four_presence(member_id,seen_at) values(p_member_id,now())
 on conflict(member_id) do update set seen_at=excluded.seen_at;

 if p_action='presence' then
  select count(*) into v_invitations from public.hell_cannon_duels
   where opponent=p_member_id and status='pending';
  return jsonb_build_object('ok',true,'invitations',v_invitations);
 elsif p_action='new' then
  if (select count(*) from public.hell_cannon_duels where challenger=p_member_id and status in('pending','active'))>=12
    then raise exception 'TROP_DE_DEFIS' using errcode='22023';end if;
  v_bot:=p_opponent='__HELLX__';
  if not v_bot then
    select member_id into v_opp from public.hellx_club_members
      where lower(pseudo)=lower(btrim(coalesce(p_opponent,''))) limit 1;
    if v_opp is null or v_opp=p_member_id or not exists(
      select 1 from public.hell_four_presence where member_id=v_opp and seen_at>now()-interval '35 seconds')
      then raise exception 'ADVERSAIRE_INVALIDE' using errcode='22023';end if;
  end if;
  insert into public.hell_cannon_duels(challenger,opponent,bot,status,conditions)
    values(p_member_id,v_opp,v_bot,case when v_bot then 'active' else 'pending' end,public.hell_cannon_weather())
    returning * into v_game;
  p_game_id:=v_game.id;
 elsif p_action in('accept','decline','shot') then
  if p_game_id is null then raise exception 'PARTIE_INTROUVABLE' using errcode='22023';end if;
  select * into v_game from public.hell_cannon_duels where id=p_game_id for update;
  if v_game.id is null or not(v_game.challenger=p_member_id or v_game.opponent=p_member_id)
    then raise exception 'PARTIE_INTROUVABLE' using errcode='22023';end if;
  v_side:=case when v_game.challenger=p_member_id then 1 else 2 end;
  if p_action in('accept','decline') then
   if v_game.status<>'pending' or v_side<>2 then raise exception 'DEFI_NON_DISPONIBLE' using errcode='22023';end if;
   if p_action='accept' and not exists(select 1 from public.hell_four_presence where member_id=v_game.challenger and seen_at>now()-interval '35 seconds')
      then raise exception 'ADVERSAIRE_INVALIDE' using errcode='22023';end if;
   update public.hell_cannon_duels set status=case when p_action='accept' then 'active' else 'declined' end,updated_at=now() where id=v_game.id;
  else
   if v_game.status<>'active' or v_game.turn<>v_side then raise exception 'PAS_TON_TOUR' using errcode='22023';end if;
   if p_horizontal is null or p_vertical is null or p_power is null
      or p_horizontal < -12 or p_horizontal > 12
      or p_vertical < -12 or p_vertical > 12
      or p_power < 0 or p_power > 100
      then raise exception 'VISEE_INVALIDE' using errcode='22023';end if;
   v_shots:=v_game.shots;v_weather:=v_game.conditions;
   select count(*) filter(where (s->>'side')::int=1),
          count(*) filter(where (s->>'side')::int=2),
          coalesce(sum((s->>'score')::int) filter(where (s->>'side')::int=1),0),
          coalesce(sum((s->>'score')::int) filter(where (s->>'side')::int=2),0)
    into v_c1,v_c2,v_sc1,v_sc2 from jsonb_array_elements(v_shots) as s;
   if (v_side=1 and v_c1>=5) or (v_side=2 and v_c2>=5) then raise exception 'FIN_DE_PARTIE' using errcode='22023';end if;
   -- Server-controlled physics. One fixed target. Conditions shared across both players in the round.
   v_x:=round((p_horizontal*0.065+(v_weather->>'wind')::numeric*0.055+
     (random()-0.5)*(v_weather->>'turbulence')::numeric*0.025)::numeric,3);
   v_y:=round((p_vertical*0.065+(p_power-50)*0.024+
     ((v_weather->>'temp')::numeric-18)*0.012+
     ((v_weather->>'pressure')::numeric-1013)*0.002+
     ((v_weather->>'humidity')::numeric-50)*0.001+
     (random()-0.5)*(v_weather->>'turbulence')::numeric*0.025)::numeric,3);
   v_pts:=public.hell_cannon_score(v_x,v_y);
   v_shots:=v_shots||jsonb_build_array(jsonb_build_object(
     'side',v_side,'horizontal',p_horizontal,'vertical',p_vertical,'power',p_power,
     'x',v_x,'y',v_y,'score',v_pts,'weather',v_weather));
   if v_side=1 then v_c1:=v_c1+1;v_sc1:=v_sc1+v_pts;
   else v_c2:=v_c2+1;v_sc2:=v_sc2+v_pts;end if;
   if v_game.bot then
     -- HELLX varies its accuracy. It does not receive additional turns or modify human scores.
     v_random:=random();
     v_x:=round(((random()+random()+random()-1.5)*
       case when v_random<0.58 then 0.30 else 0.68 end)::numeric,3);
     v_y:=round(((random()+random()+random()-1.5)*
       case when v_random<0.58 then 0.30 else 0.68 end)::numeric,3);
     v_pts:=public.hell_cannon_score(v_x,v_y);
     v_shots:=v_shots||jsonb_build_array(jsonb_build_object(
       'side',2,'horizontal',round((v_x-(v_weather->>'wind')::numeric*0.055)/0.065,1),
       'vertical',0,'power',50,'x',v_x,'y',v_y,'score',v_pts,'weather',v_weather));
     v_c2:=v_c2+1;v_sc2:=v_sc2+v_pts;
   end if;
   if v_c1>=5 and v_c2>=5 then
     update public.hell_cannon_duels set shots=v_shots,status='done',
     winner=case when v_sc1>v_sc2 then 1 when v_sc2>v_sc1 then 2 else 3 end,
     updated_at=now() where id=v_game.id;
   else
     -- Condition advances only after both participants have fired for this round.
     v_first:=(v_c1=v_c2);
     update public.hell_cannon_duels set shots=v_shots,
       turn=case when v_game.bot then 1 else 3-v_side end,
       conditions=case when v_first then public.hell_cannon_weather() else v_weather end,
       updated_at=now() where id=v_game.id;
   end if;
  end if;
 elsif p_action not in('lobby','game') then
  raise exception 'ACTION_INVALIDE' using errcode='22023';
 end if;

 if p_action='game' and p_game_id is not null and not exists(
   select 1 from public.hell_cannon_duels where id=p_game_id and (challenger=p_member_id or opponent=p_member_id))
   then raise exception 'PARTIE_INTROUVABLE' using errcode='22023';end if;
 select coalesce(jsonb_agg(to_jsonb(t) order by t.pseudo),'[]'::jsonb) into v_members
 from (select m.pseudo from public.hellx_club_members m
   join public.hell_four_presence p on p.member_id=m.member_id
   where m.member_id<>p_member_id and p.seen_at>now()-interval '35 seconds') t;
 select coalesce(jsonb_agg(to_jsonb(g) order by g.updated_at desc),'[]'::jsonb) into v_games
 from (
  select d.id,d.shots,d.conditions,d.status,d.bot,d.turn,d.winner,d.updated_at,
  case when d.challenger=p_member_id then 1 else 2 end as me_side,
  case when d.bot then 'HELLX' when d.challenger=p_member_id then b.pseudo else a.pseudo end as opponent,
  a.pseudo as challenger_name,
  case when d.bot then 'HELLX' else b.pseudo end as opponent_name
  from public.hell_cannon_duels d
  join public.hellx_club_members a on a.member_id=d.challenger
  left join public.hellx_club_members b on b.member_id=d.opponent
  where d.challenger=p_member_id or d.opponent=p_member_id
  order by d.updated_at desc limit 35
 ) g;
 select coalesce(jsonb_agg(to_jsonb(r) order by r.wins desc,r.points desc,r.pseudo),'[]'::jsonb) into v_ranks
 from (
  select m.pseudo,
   count(*) filter(where d.status='done' and d.winner=case when d.challenger=m.member_id then 1 else 2 end)::int as wins,
   count(*) filter(where d.status='done' and d.winner in(1,2) and d.winner<>case when d.challenger=m.member_id then 1 else 2 end)::int as losses,
   coalesce(sum((select sum((shot->>'score')::int) from jsonb_array_elements(d.shots) shot
     where (shot->>'side')::int=case when d.challenger=m.member_id then 1 else 2 end)),0)::int as points
  from public.hellx_club_members m join public.hell_cannon_duels d on (d.challenger=m.member_id or d.opponent=m.member_id)
  group by m.member_id,m.pseudo order by wins desc,points desc,m.pseudo limit 100
 ) r;
 return jsonb_build_object('me',v_me,'members',v_members,'games',v_games,
   'ranking',v_ranks,'selected_game_id',p_game_id);
end;
$function$

revoke all on function public.hell_cannon_weather() from public,anon,authenticated;
revoke all on function public.hell_cannon_score(numeric,numeric) from public,anon,authenticated;
revoke all on function public.hell_cannon_api(uuid,text,bigint,text,numeric,numeric,numeric) from public;
grant execute on function public.hell_cannon_api(uuid,text,bigint,text,numeric,numeric,numeric) to anon,authenticated;
