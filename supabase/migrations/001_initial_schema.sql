-- ============================================================================
-- CAMPUS FIND - Initial Database Schema, Indexes, Triggers & RLS Policies
-- ============================================================================
-- Run this migration in Supabase SQL Editor or via Supabase CLI.
-- Creates all core tables, private storage bucket, indexes, and RLS policies.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PROFILES
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null,
  role text not null default 'USER' check (role in ('USER', 'ADMIN')),
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_email on public.profiles(email);

-- Security helper: checks if current authenticated user is an ADMIN.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'ADMIN'
  );
$$;

-- Prevent non-privileged users from escalating their role to ADMIN.
create or replace function public.prevent_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role then
    if coalesce(current_setting('request.jwt.claim.role', true), '') <> 'service_role'
       and current_user not in ('postgres', 'supabase_admin') then
      raise exception 'Permission denied: cannot modify user role';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_prevent_role_escalation on public.profiles;
create trigger trg_prevent_role_escalation
  before update on public.profiles
  for each row
  execute function public.prevent_role_escalation();

-- Automatically create a USER profile when a new auth user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.email, ''),
    'USER'
  )
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id or public.is_admin());

create policy "Users can update own profile name"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id or public.is_admin())
  with check (auth.uid() = id or public.is_admin());

-- ----------------------------------------------------------------------------
-- 2. ITEM REPORTS
-- ----------------------------------------------------------------------------
create table if not exists public.item_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  report_type text not null check (report_type in ('LOST', 'FOUND')),
  title text not null,
  category text not null check (
    category in (
      'ID Card',
      'Mobile Phone',
      'Laptop',
      'Electronics',
      'Wallet',
      'Books',
      'Water Bottle',
      'Keys',
      'Bag',
      'Accessories',
      'Other'
    )
  ),
  public_description text not null,
  brand text,
  colour text,
  visible_features text,
  location_zone text not null check (
    location_zone in (
      'Main Block',
      'Library',
      'Laboratory',
      'Canteen',
      'Auditorium',
      'Sports Area',
      'Parking Area',
      'Hostel Common Area',
      'Other'
    )
  ),
  additional_location text,
  occurred_at timestamptz not null,
  image_paths text[] not null default '{}',
  ai_attributes jsonb,
  ai_processing_status text not null default 'PENDING' check (
    ai_processing_status in ('PENDING', 'PROCESSING', 'COMPLETED', 'FALLBACK', 'FAILED')
  ),
  status text not null default 'OPEN' check (
    status in ('OPEN', 'MATCHED', 'CLAIMED', 'READY_FOR_PICKUP', 'RETURNED', 'CLOSED', 'REMOVED')
  ),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_item_reports_type on public.item_reports(report_type);
create index if not exists idx_item_reports_category on public.item_reports(category);
create index if not exists idx_item_reports_status on public.item_reports(status);
create index if not exists idx_item_reports_location on public.item_reports(location_zone);
create index if not exists idx_item_reports_occurred_at on public.item_reports(occurred_at desc);
create index if not exists idx_item_reports_reporter_id on public.item_reports(reporter_id);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_item_reports_updated_at on public.item_reports;
create trigger trg_item_reports_updated_at
  before update on public.item_reports
  for each row
  execute function public.touch_updated_at();

alter table public.item_reports enable row level security;

create policy "Authenticated users can view active reports"
  on public.item_reports for select
  to authenticated
  using (status <> 'REMOVED' or reporter_id = auth.uid() or public.is_admin());

create policy "Authenticated users can insert own reports"
  on public.item_reports for insert
  to authenticated
  with check (auth.uid() = reporter_id);

create policy "Reporters and admins can update reports"
  on public.item_reports for update
  to authenticated
  using (auth.uid() = reporter_id or public.is_admin())
  with check (auth.uid() = reporter_id or public.is_admin());

create policy "Admins can delete reports"
  on public.item_reports for delete
  to authenticated
  using (public.is_admin());

-- ----------------------------------------------------------------------------
-- 3. REPORT PRIVATE DETAILS (NEVER EXPOSED PUBLICLY OR TO CLAIMANTS)
-- ----------------------------------------------------------------------------
create table if not exists public.report_private_details (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null unique references public.item_reports(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  private_verification_notes text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_private_details_report_id on public.report_private_details(report_id);
create index if not exists idx_private_details_owner_id on public.report_private_details(owner_id);

alter table public.report_private_details enable row level security;

create policy "Only owners and admins can view private verification notes"
  on public.report_private_details for select
  to authenticated
  using (auth.uid() = owner_id or public.is_admin());

create policy "Owners can insert their own private verification notes"
  on public.report_private_details for insert
  to authenticated
  with check (auth.uid() = owner_id);

create policy "Owners and admins can update private verification notes"
  on public.report_private_details for update
  to authenticated
  using (auth.uid() = owner_id or public.is_admin())
  with check (auth.uid() = owner_id or public.is_admin());

-- ----------------------------------------------------------------------------
-- 4. MATCHES
-- ----------------------------------------------------------------------------
create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  lost_report_id uuid not null references public.item_reports(id) on delete cascade,
  found_report_id uuid not null references public.item_reports(id) on delete cascade,
  total_score numeric(5, 2) not null check (total_score >= 0 and total_score <= 100),
  score_breakdown jsonb not null default '{}'::jsonb,
  explanation text not null,
  ai_processing_status text not null default 'COMPLETED',
  status text not null default 'POTENTIAL_MATCH' check (
    status in (
      'POTENTIAL_MATCH',
      'CLAIM_SUBMITTED',
      'UNDER_REVIEW',
      'VERIFICATION_APPROVED',
      'VERIFICATION_REJECTED',
      'READY_FOR_PICKUP',
      'RETURNED',
      'CLOSED'
    )
  ),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  unique (lost_report_id, found_report_id)
);

create index if not exists idx_matches_score on public.matches(total_score desc);
create index if not exists idx_matches_status on public.matches(status);
create index if not exists idx_matches_lost_report on public.matches(lost_report_id);
create index if not exists idx_matches_found_report on public.matches(found_report_id);

alter table public.matches enable row level security;

create policy "Participants and admins can view matches"
  on public.matches for select
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.item_reports r
      where (r.id = lost_report_id or r.id = found_report_id)
        and r.reporter_id = auth.uid()
    )
  );

create policy "Admins can update matches"
  on public.matches for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 5. OWNERSHIP CLAIMS
-- ----------------------------------------------------------------------------
create table if not exists public.ownership_claims (
  id uuid primary key default gen_random_uuid(),
  match_id uuid references public.matches(id) on delete cascade,
  found_report_id uuid references public.item_reports(id) on delete cascade,
  claimant_id uuid not null references public.profiles(id) on delete cascade,
  verification_answers jsonb not null default '{}'::jsonb,
  review_status text not null default 'CLAIM_SUBMITTED' check (
    review_status in (
      'CLAIM_SUBMITTED',
      'UNDER_REVIEW',
      'VERIFICATION_APPROVED',
      'VERIFICATION_REJECTED'
    )
  ),
  review_notes text,
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  constraint chk_claim_target check (match_id is not null or found_report_id is not null)
);

create index if not exists idx_claims_match_id on public.ownership_claims(match_id);
create index if not exists idx_claims_found_report_id on public.ownership_claims(found_report_id);
create index if not exists idx_claims_claimant_id on public.ownership_claims(claimant_id);
create index if not exists idx_claims_review_status on public.ownership_claims(review_status);

alter table public.ownership_claims enable row level security;

create policy "Claimants, finders, and admins can view claims"
  on public.ownership_claims for select
  to authenticated
  using (
    auth.uid() = claimant_id
    or public.is_admin()
    or exists (
      select 1 from public.item_reports r
      where r.id = found_report_id
        and r.reporter_id = auth.uid()
    )
    or exists (
      select 1 from public.matches m
      join public.item_reports r on r.id = m.found_report_id
      where m.id = match_id
        and r.reporter_id = auth.uid()
    )
  );

create policy "Authenticated users can submit claims for themselves"
  on public.ownership_claims for insert
  to authenticated
  with check (auth.uid() = claimant_id);

create policy "Finders and admins can review claims"
  on public.ownership_claims for update
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.item_reports r
      where r.id = found_report_id
        and r.reporter_id = auth.uid()
    )
    or exists (
      select 1 from public.matches m
      join public.item_reports r on r.id = m.found_report_id
      where m.id = match_id
        and r.reporter_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- 6. NOTIFICATIONS
-- ----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  type text not null,
  related_report_id uuid references public.item_reports(id) on delete set null,
  related_match_id uuid references public.matches(id) on delete set null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user_id on public.notifications(user_id, is_read, created_at desc);

alter table public.notifications enable row level security;

create policy "Users can view their own notifications"
  on public.notifications for select
  to authenticated
  using (auth.uid() = user_id or public.is_admin());

create policy "Users can mark their own notifications read"
  on public.notifications for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 7. RECOVERY RECORDS
-- ----------------------------------------------------------------------------
create table if not exists public.recovery_records (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null unique references public.matches(id) on delete cascade,
  pickup_location text not null,
  pickup_instructions text,
  recovery_status text not null default 'SCHEDULED' check (
    recovery_status in ('SCHEDULED', 'READY_FOR_PICKUP', 'RETURNED', 'CANCELLED')
  ),
  confirmed_by uuid references public.profiles(id) on delete set null,
  completed_at timestamptz,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_recovery_match_id on public.recovery_records(match_id);
create index if not exists idx_recovery_status on public.recovery_records(recovery_status);

alter table public.recovery_records enable row level security;

create policy "Match participants and admins can view recovery records"
  on public.recovery_records for select
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.matches m
      join public.item_reports r on (r.id = m.lost_report_id or r.id = m.found_report_id)
      where m.id = match_id
        and r.reporter_id = auth.uid()
    )
    or exists (
      select 1 from public.ownership_claims c
      where c.match_id = recovery_records.match_id
        and c.claimant_id = auth.uid()
    )
  );

create policy "Admins can manage recovery records"
  on public.recovery_records for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 8. AUDIT LOGS
-- ----------------------------------------------------------------------------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_audit_logs_created_at on public.audit_logs(created_at desc);
create index if not exists idx_audit_logs_actor_id on public.audit_logs(actor_id);

alter table public.audit_logs enable row level security;

create policy "Admins can view audit logs"
  on public.audit_logs for select
  to authenticated
  using (public.is_admin());

create policy "Authenticated users can record their own audit events"
  on public.audit_logs for insert
  to authenticated
  with check (auth.uid() = actor_id or public.is_admin());

-- ----------------------------------------------------------------------------
-- 9. REAL MULTI-AGENT EXECUTION TIMELINE EVENTS
-- ----------------------------------------------------------------------------
create table if not exists public.agent_events (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references public.item_reports(id) on delete cascade,
  match_id uuid references public.matches(id) on delete cascade,
  agent_name text not null check (
    agent_name in (
      'IntakeAgent',
      'ImageAnalysisAgent',
      'MatchingAgent',
      'VerificationAgent',
      'NotificationAgent',
      'RecoveryAgent',
      'Orchestrator'
    )
  ),
  stage text not null check (
    stage in ('INTAKE', 'IMAGE_ANALYSIS', 'MATCHING', 'VERIFICATION', 'NOTIFICATION', 'RECOVERY')
  ),
  status text not null check (status in ('STARTED', 'COMPLETED', 'FALLBACK', 'SKIPPED', 'FAILED')),
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_agent_events_report_id on public.agent_events(report_id, created_at asc);
create index if not exists idx_agent_events_match_id on public.agent_events(match_id, created_at asc);

alter table public.agent_events enable row level security;

create policy "Authorized participants and admins can view agent events"
  on public.agent_events for select
  to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.item_reports r
      where r.id = report_id
        and (r.reporter_id = auth.uid() or r.status <> 'REMOVED')
    )
    or exists (
      select 1 from public.matches m
      join public.item_reports r on (r.id = m.lost_report_id or r.id = m.found_report_id)
      where m.id = match_id
        and r.reporter_id = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- 10. PUBLIC AGGREGATE STATISTICS FUNCTION (ZERO PII)
-- ----------------------------------------------------------------------------
create or replace function public.get_public_stats()
returns table (
  total_lost bigint,
  total_found bigint,
  potential_matches bigint,
  returned_items bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    (select count(*) from public.item_reports where report_type = 'LOST' and status <> 'REMOVED'),
    (select count(*) from public.item_reports where report_type = 'FOUND' and status <> 'REMOVED'),
    (select count(*) from public.matches where status <> 'CLOSED'),
    (select count(*) from public.item_reports where status = 'RETURNED');
$$;

grant execute on function public.get_public_stats() to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 11. PRIVATE STORAGE BUCKET: item-images
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'item-images',
  'item-images',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- Users can upload images only inside their own user-ID folder: <user_id>/<filename>
create policy "Users can upload own item images"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'item-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Owners and admins can view own item images directly"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'item-images'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

create policy "Owners and admins can delete own item images"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'item-images'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );
