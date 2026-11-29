-- Include completed games against HELLX and all members in HELL FOUR ranking.
CREATE OR REPLACE FUNCTION public.hell_four_api(p_member_id uuid, p_action text DEFAULT 'lobby'::text, p_game_id bigint DEFAULT NULL::bigint, p_opponent text DEFAULT NULL::text, p_col integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_me text; v_opp uuid; v_bot boolean; v_game public.hell_four_duels%rowtype;
 v_board jsonb; v_side integer; v_other integer; v_turn integer; v_winner integer; v_status text;
 v_candidate jsonb; v_chosen integer; v_c integer; v_c2 integer; v_unsafe boolean;
 v_games jsonb; v_members jsonb; v_rank jsonb;
begin
 if p_member_id is null then raise exception 'MEMBRE_INCONNU' using errcode='22023'; end if;
 select pseudo into v_me from public.hellx_club_members where member_id=p_member_id;
 if v_me is null then raise exception 'MEMBRE_INCONNU' using errcode='22023'; end if;
 insert into public.hell_four_presence(member_id,seen_at) values(p_member_id,now()) on conflict(member_id) do update set seen_at=excluded.seen_at;
 if p_action='new' then
   if (select count(*) from public.hell_four_duels where challenger=p_member_id and status in ('pending','active'))>=20
   then raise exception 'TROP_DE_DEFIS' using errcode='22023'; end if;
   v_bot:=coalesce(p_opponent,'')='__HELLX__';
   if not v_bot then
     select member_id into v_opp from public.hellx_club_members
       where lower(pseudo)=lower(trim(coalesce(p_opponent,''))) limit 1;
     if v_opp is null or v_opp=p_member_id or not exists(select 1 from public.hell_four_presence where member_id=v_opp and seen_at>now()-interval '35 seconds') then raise exception 'ADVERSAIRE_INVALIDE' using errcode='22023'; end if;
   end if;
   insert into public.hell_four_duels(challenger,opponent,bot,status)
     values (p_member_id,v_opp,v_bot,case when v_bot then 'active' else 'pending' end)
     returning * into v_game;
   p_game_id:=v_game.id;
 elsif p_action in ('accept','decline','move') then
   if p_game_id is null then raise exception 'PARTIE_INTROUVABLE' using errcode='22023'; end if;
   select * into v_game from public.hell_four_duels where id=p_game_id for update;
   if v_game.id is null or not (v_game.challenger=p_member_id or v_game.opponent=p_member_id)
     then raise exception 'PARTIE_INTROUVABLE' using errcode='22023'; end if;
   v_side:=case when v_game.challenger=p_member_id then 1 else 2 end;
   if p_action in ('accept','decline') then
     if v_game.status<>'pending' or v_side<>2 or (p_action='accept' and not exists(select 1 from public.hell_four_presence where member_id=v_game.challenger and seen_at>now()-interval '35 seconds')) then raise exception 'DEFI_NON_DISPONIBLE' using errcode='22023'; end if;
     update public.hell_four_duels set status=case when p_action='accept' then 'active' else 'declined' end,updated_at=now()
       where id=v_game.id;
   else
     if v_game.status<>'active' or v_game.turn<>v_side then raise exception 'PAS_TON_TOUR' using errcode='22023'; end if;
     v_board:=public.hell_four_drop(v_game.board,p_col,v_side);
     if v_board is null then raise exception 'COLONNE_PLEINE_OU_INVALIDE' using errcode='22023'; end if;
     v_turn:=3-v_side; v_winner:=0; v_status:='active';
     if public.hell_four_won(v_board,v_side) then v_winner:=v_side; v_status:='done';
     elsif not (v_board @> '[0]'::jsonb) then v_winner:=3; v_status:='done';
     elsif v_game.bot then
       -- Variantes de jeu : gagne si possible, bloque les menaces puis diversifie les coups viables.
       v_chosen:=null;
       foreach v_c in array array[3,2,4,1,5,0,6] loop
         v_candidate:=public.hell_four_drop(v_board,v_c,2);
         if v_candidate is not null and public.hell_four_won(v_candidate,2) then v_chosen:=v_c; exit; end if;
       end loop;
       if v_chosen is null then
         foreach v_c in array array[3,2,4,1,5,0,6] loop
           v_candidate:=public.hell_four_drop(v_board,v_c,1);
           if v_candidate is not null and public.hell_four_won(v_candidate,1) then v_chosen:=v_c; exit; end if;
         end loop;
       end if;
       if v_chosen is null then
         -- Parmi les colonnes jouables, éviter de permettre une victoire immédiate.
         -- Le degré d'aléa change à chaque décision et rompt les ouvertures répétitives.
         select choices.col into v_chosen from (
           select candidate.col, candidate.safe,
             (random() + case when candidate.col between 2 and 4 then 0.12 else 0 end) as priority
           from (
             select col,
               not exists (
                 select 1 from generate_series(0,6) as response_col
                 where public.hell_four_won(
                   public.hell_four_drop(public.hell_four_drop(v_board,col,2),response_col,1),1)
               ) as safe
             from generate_series(0,6) as col
             where public.hell_four_drop(v_board,col,2) is not null
           ) candidate
         ) choices
         order by choices.safe desc, choices.priority desc
         limit 1;
       end if;
       if v_chosen is not null then
         v_board:=public.hell_four_drop(v_board,v_chosen,2);
         if public.hell_four_won(v_board,2) then v_winner:=2; v_status:='done';
         elsif not (v_board @> '[0]'::jsonb) then v_winner:=3; v_status:='done';
         end if;
       end if;
       v_turn:=1;
     end if;
     update public.hell_four_duels set board=v_board,turn=v_turn,winner=v_winner,status=v_status,updated_at=now() where id=v_game.id;
   end if;
 elsif p_action not in ('lobby','game') then
   raise exception 'ACTION_INVALIDE' using errcode='22023';
 end if;
 if p_action='game' and p_game_id is not null and not exists (
   select 1 from public.hell_four_duels where id=p_game_id and (challenger=p_member_id or opponent=p_member_id)
 ) then raise exception 'PARTIE_INTROUVABLE' using errcode='22023'; end if;

 select coalesce(jsonb_agg(to_jsonb(t) order by t.pseudo),'[]'::jsonb) into v_members
 from (select m.pseudo from public.hellx_club_members m join public.hell_four_presence p on p.member_id=m.member_id where m.member_id<>p_member_id and p.seen_at>now()-interval '35 seconds') t;
 select coalesce(jsonb_agg(to_jsonb(g) order by g.updated_at desc),'[]'::jsonb) into v_games
 from (
   select d.id,d.board,d.status,d.bot,d.turn,d.winner,d.updated_at,
     case when d.challenger=p_member_id then 1 else 2 end as me_side,
     case when d.bot then 'HELLX' when d.challenger=p_member_id then b.pseudo else a.pseudo end as opponent,
     a.pseudo as challenger_name,case when d.bot then 'HELLX' else b.pseudo end as opponent_name
   from public.hell_four_duels d
   join public.hellx_club_members a on a.member_id=d.challenger
   left join public.hellx_club_members b on b.member_id=d.opponent
   where d.challenger=p_member_id or d.opponent=p_member_id
   order by d.updated_at desc limit 40
 ) g;
 select coalesce(jsonb_agg(to_jsonb(r) order by r.wins desc,r.pseudo),'[]'::jsonb) into v_rank
 from (
   select m.pseudo,
     count(*) filter (where d.status='done' and d.winner in (1,2) and
       d.winner=case when d.challenger=m.member_id then 1 else 2 end)::integer as wins,
     count(*) filter (where d.status='done' and d.winner in (1,2) and
       d.winner<>case when d.challenger=m.member_id then 1 else 2 end)::integer as losses
   from public.hellx_club_members m
   join public.hell_four_duels d on (d.challenger=m.member_id or d.opponent=m.member_id)
   group by m.member_id,m.pseudo
   order by wins desc,m.pseudo
 ) r;
 return jsonb_build_object('me',v_me,'members',v_members,'games',v_games,'ranking',v_rank,'selected_game_id',p_game_id);
end;
$function$
