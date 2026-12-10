-- ============================================================================
-- CAMPUS FIND - Remove Sample Demonstration Data
-- ============================================================================
-- Safely removes all records inserted by supabase/seed.sql without touching
-- real user accounts, real reports, or real recovery records.
-- ============================================================================

delete from public.agent_events
where report_id in (select id from public.item_reports where is_sample = true)
   or match_id in (select id from public.matches where is_sample = true);

delete from public.recovery_records where is_sample = true;
delete from public.ownership_claims where is_sample = true;
delete from public.matches where is_sample = true;
delete from public.item_reports where is_sample = true;
delete from public.profiles where is_sample = true;

delete from auth.users
where email like 'sample.%@example.invalid';
