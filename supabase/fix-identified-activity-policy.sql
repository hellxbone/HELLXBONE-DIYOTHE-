-- Use referential integrity to validate member IDs without reading the private member table as anon.
ALTER TABLE public.hellx_activity_events
 ADD CONSTRAINT hellx_activity_events_member_id_fkey FOREIGN KEY (member_id)
 REFERENCES public.hellx_club_members(member_id) ON DELETE SET NULL;
ALTER POLICY "Activity submissions, optional member attribution"
 ON public.hellx_activity_events TO anon, authenticated
 WITH CHECK (
 category = ANY (ARRAY['page'::text,'game'::text,'radio'::text,'action'::text])
 AND duration_seconds BETWEEN 0 AND 86400
 AND length(event_name) BETWEEN 1 AND 80
 AND length(detail) <= 100
 );
