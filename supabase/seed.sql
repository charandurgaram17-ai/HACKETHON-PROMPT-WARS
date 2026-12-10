-- ============================================================================
-- CAMPUS FIND - Clearly Labelled Sample Demonstration Data
-- ============================================================================
-- PURPOSE: Populates clearly labelled sample data (ID Card, Backpack, Mobile
-- Phone) to demonstrate the explainable matching and multi-agent workflow.
-- NOTE: All sample records are marked with `is_sample = true` and "[SAMPLE]"
-- prefixes. They do NOT represent real users or real recovery events.
-- To remove all sample records at any time, run: supabase/cleanup_seed.sql
-- ============================================================================

do $$
declare
  v_sample_student_a uuid := '00000000-0000-4000-8000-000000000101';
  v_sample_student_b uuid := '00000000-0000-4000-8000-000000000102';

  v_lost_backpack_id uuid := '00000000-0000-4000-8000-000000000201';
  v_found_backpack_id uuid := '00000000-0000-4000-8000-000000000202';
  v_lost_idcard_id uuid := '00000000-0000-4000-8000-000000000203';
  v_found_idcard_id uuid := '00000000-0000-4000-8000-000000000204';
  v_lost_phone_id uuid := '00000000-0000-4000-8000-000000000205';

  v_match_backpack_id uuid := '00000000-0000-4000-8000-000000000301';
  v_match_idcard_id uuid := '00000000-0000-4000-8000-000000000302';
begin
  -- Sample placeholder auth users (non-routable .invalid domain, cannot sign in)
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values
  (
    v_sample_student_a,
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'sample.reporter.a@example.invalid',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"[SAMPLE] Demo Student A"}'::jsonb,
    now(),
    now()
  ),
  (
    v_sample_student_b,
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'sample.finder.b@example.invalid',
    '',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"[SAMPLE] Demo Finder B"}'::jsonb,
    now(),
    now()
  )
  on conflict (id) do nothing;

  update public.profiles
    set is_sample = true, full_name = '[SAMPLE] Demo Student A'
    where id = v_sample_student_a;

  update public.profiles
    set is_sample = true, full_name = '[SAMPLE] Demo Finder B'
    where id = v_sample_student_b;

  -- Sample Reports: 1) Backpack pair, 2) ID Card pair, 3) Open Mobile Phone
  insert into public.item_reports (
    id, reporter_id, report_type, title, category, public_description,
    brand, colour, visible_features, location_zone, additional_location,
    occurred_at, image_paths, ai_attributes, ai_processing_status, status, is_sample
  ) values
  (
    v_lost_backpack_id,
    v_sample_student_a,
    'LOST',
    '[SAMPLE] Black Laptop Backpack',
    'Bag',
    'Black padded laptop backpack with front zip pocket, two shoulder straps, and side mesh bottle holder.',
    'Wildcraft',
    'Black',
    'Front zip pocket, small grey fabric patch near top handle',
    'Library',
    'Second floor quiet study tables near window',
    now() - interval '6 hours',
    '{}',
    '{"itemCategory":"Bag","itemType":"Backpack","primaryColor":"Black","secondaryColor":"Grey","visibleFeatures":["Two shoulder straps","Front zip pocket","Side mesh holder"],"material":"Fabric","confidence":0.91}'::jsonb,
    'COMPLETED',
    'MATCHED',
    true
  ),
  (
    v_found_backpack_id,
    v_sample_student_b,
    'FOUND',
    '[SAMPLE] Black Backpack Found in Library',
    'Bag',
    'Found an unattended black fabric backpack with front zippered pocket and side water bottle mesh.',
    'Wildcraft',
    'Black',
    'Grey patch near top handle, dual padded straps',
    'Library',
    'Reading room desk row 4',
    now() - interval '5 hours',
    '{}',
    '{"itemCategory":"Bag","itemType":"Backpack","primaryColor":"Black","secondaryColor":"Grey","visibleFeatures":["Front zip pocket","Padded shoulder straps","Mesh side pocket"],"material":"Fabric","confidence":0.89}'::jsonb,
    'COMPLETED',
    'MATCHED',
    true
  ),
  (
    v_lost_idcard_id,
    v_sample_student_a,
    'LOST',
    '[SAMPLE] University Student ID Card in Blue Lanyard',
    'ID Card',
    'Campus student identification card attached to a navy blue fabric lanyard with silver clasp.',
    null,
    'Blue',
    'Navy lanyard with metallic swivel hook and clear plastic sleeve',
    'Main Block',
    'Near Ground Floor Seminar Hall entrance',
    now() - interval '10 hours',
    '{}',
    '{"itemCategory":"ID Card","itemType":"Student ID Card Holder","primaryColor":"Blue","secondaryColor":"Clear","visibleFeatures":["Fabric lanyard","Clear plastic card sleeve","Metal clasp"],"material":"Plastic and Fabric","confidence":0.87}'::jsonb,
    'COMPLETED',
    'MATCHED',
    true
  ),
  (
    v_found_idcard_id,
    v_sample_student_b,
    'FOUND',
    '[SAMPLE] Campus ID Card with Blue Lanyard',
    'ID Card',
    'Found a campus ID card inside a clear sleeve with a dark blue lanyard near Main Block stairs.',
    null,
    'Blue',
    'Clear sleeve, metal clasp, dark blue strap',
    'Main Block',
    'Main Block staircase landing',
    now() - interval '9 hours',
    '{}',
    '{"itemCategory":"ID Card","itemType":"ID Card Lanyard","primaryColor":"Blue","secondaryColor":"Silver","visibleFeatures":["Clear plastic holder","Metal clasp","Navy strap"],"material":"Plastic and Fabric","confidence":0.88}'::jsonb,
    'COMPLETED',
    'MATCHED',
    true
  ),
  (
    v_lost_phone_id,
    v_sample_student_a,
    'LOST',
    '[SAMPLE] Midnight Blue Smartphone in Matte Case',
    'Mobile Phone',
    'Android smartphone in a matte dark blue silicone case with a raised camera ring.',
    'Samsung',
    'Blue',
    'Matte silicone bumper case, slight corner wear',
    'Canteen',
    'Outdoor seating bench near coffee counter',
    now() - interval '2 hours',
    '{}',
    '{"itemCategory":"Mobile Phone","itemType":"Smartphone","primaryColor":"Blue","secondaryColor":"Black","visibleFeatures":["Matte silicone case","Raised camera bezel"],"material":"Glass and Silicone","confidence":0.85}'::jsonb,
    'COMPLETED',
    'OPEN',
    true
  )
  on conflict (id) do nothing;

  -- Private verification notes (strictly hidden from public listings)
  insert into public.report_private_details (report_id, owner_id, private_verification_notes) values
  (v_lost_backpack_id, v_sample_student_a, '[SAMPLE] Contains a green spiral notebook and a silver USB-C hub inside the inner sleeve.'),
  (v_found_backpack_id, v_sample_student_b, '[SAMPLE] Inner sleeve has a green spiral notebook and a metallic USB-C dongle.'),
  (v_lost_idcard_id, v_sample_student_a, '[SAMPLE] Small yellow smiley sticker on the back of the clear sleeve.'),
  (v_found_idcard_id, v_sample_student_b, '[SAMPLE] Clear sleeve has a small yellow smiley sticker affixed to the reverse side.'),
  (v_lost_phone_id, v_sample_student_a, '[SAMPLE] Lock screen wallpaper shows mountain stars; tiny scuff on bottom-left corner.')
  on conflict (report_id) do nothing;

  -- Sample Matches with explainable score breakdown
  insert into public.matches (
    id, lost_report_id, found_report_id, total_score, score_breakdown,
    explanation, ai_processing_status, status, is_sample
  ) values
  (
    v_match_backpack_id,
    v_lost_backpack_id,
    v_found_backpack_id,
    89.50,
    '{"visual": 90, "description": 86, "category": 100, "time": 92, "location": 100, "weightsUsed": {"visual": 0.25, "description": 0.25, "category": 0.15, "time": 0.15, "location": 0.20}}'::jsonb,
    'Strong potential match detected because both reports describe a black Wildcraft backpack with a front zip pocket and grey top patch, reported in the Library within 1 hour of each other.',
    'COMPLETED',
    'POTENTIAL_MATCH',
    true
  ),
  (
    v_match_idcard_id,
    v_lost_idcard_id,
    v_found_idcard_id,
    91.00,
    '{"visual": 88, "description": 89, "category": 100, "time": 93, "location": 100, "weightsUsed": {"visual": 0.25, "description": 0.25, "category": 0.15, "time": 0.15, "location": 0.20}}'::jsonb,
    'Strong potential match detected because both reports describe an ID card in a clear plastic sleeve with a blue lanyard and metal clasp, reported in the Main Block within 1 hour.',
    'COMPLETED',
    'POTENTIAL_MATCH',
    true
  )
  on conflict (lost_report_id, found_report_id) do nothing;

  -- Sample real agent timeline events for demonstration
  insert into public.agent_events (report_id, match_id, agent_name, stage, status, summary, metadata) values
  (v_found_backpack_id, null, 'IntakeAgent', 'INTAKE', 'COMPLETED', '[SAMPLE] Validated found backpack report and persisted private verification notes separately.', '{"category":"Bag"}'::jsonb),
  (v_found_backpack_id, null, 'ImageAnalysisAgent', 'IMAGE_ANALYSIS', 'COMPLETED', '[SAMPLE] Extracted structured visual attributes for black fabric backpack.', '{"confidence":0.89}'::jsonb),
  (v_found_backpack_id, v_match_backpack_id, 'MatchingAgent', 'MATCHING', 'COMPLETED', '[SAMPLE] Computed weighted match score (89.50%) against open lost Bag reports.', '{"totalScore":89.5}'::jsonb),
  (v_found_backpack_id, v_match_backpack_id, 'NotificationAgent', 'NOTIFICATION', 'COMPLETED', '[SAMPLE] Prepared match notification without exposing private verification notes.', '{}'::jsonb);
end $$;
