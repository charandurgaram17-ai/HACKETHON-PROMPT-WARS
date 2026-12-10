-- ============================================================================
-- CAMPUS FIND - Promote First Administrator (Run Manually in Supabase SQL Editor)
-- ============================================================================
-- 1. First, sign up normally in the Campus Find web app using your admin email.
-- 2. Replace 'admin@your-campus.edu' below with your registered account email.
-- 3. Execute this script in the Supabase Dashboard -> SQL Editor (privileged role).
--
-- Regular users CANNOT promote themselves because the `prevent_role_escalation`
-- trigger blocks role changes from non-service-role clients.
-- ============================================================================

update public.profiles
set role = 'ADMIN'
where email = 'admin@your-campus.edu';

-- Verify the promotion:
select id, full_name, email, role, created_at
from public.profiles
where email = 'admin@your-campus.edu';
