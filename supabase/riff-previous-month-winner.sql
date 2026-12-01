-- Public result only: never expose player identifiers or contact details.
create or replace view public.riff_previous_month_winner with (security_invoker=false) as
select (date_trunc('month',now() at time zone 'Europe/Paris') - interval '1 month')::date as month_start,
player_name, score
from public.riff_scores
where created_at >= ((date_trunc('month',now() at time zone 'Europe/Paris') - interval '1 month') at time zone 'Europe/Paris')
and created_at < (date_trunc('month',now() at time zone 'Europe/Paris') at time zone 'Europe/Paris')
and upper(btrim(normalize(player_name,NFKC))) not in ('HELLX','HELLXBONE')
order by score desc,created_at asc,id asc
limit 1;
revoke all on public.riff_previous_month_winner from public,anon,authenticated;
grant select on public.riff_previous_month_winner to anon,authenticated;
