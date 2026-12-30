\echo TEST Sprint E2 local database integration

begin;

insert into auth.users(id) values
  ('c8000000-0000-4000-8000-000000000001'),
  ('c8000000-0000-4000-8000-000000000002')
on conflict do nothing;

set role authenticated;
select set_config('request.jwt.claim.sub','c8000000-0000-4000-8000-000000000001',true);

insert into public.shelf_products(id,name,quantity,category,client_id)
values
  ('c8010000-0000-4000-8000-000000000001','E2 Cream','1','Skincare','e2-cream');

select public.replace_routine_product_order(
  'c8020000-0000-4000-8000-000000000001',
  'E2 Morning',
  'Morning',
  null,
  array['c8010000-0000-4000-8000-000000000001']::uuid[],
  'c8070000-0000-4000-8000-000000000001',
  'e2-routine'
);

insert into public.beauty_profiles(ritual_pace,texture,onboarding_completed)
values
  ('slow','rich',true);

insert into public.club_bingo_completions(id,challenge_id,week,completed_at)
values
  ('c8030000-0000-4000-8000-000000000001','shelf-ritual','2026-12-28',now());

insert into public.club_quiz_drafts(id,quiz_id,answers)
values
  ('c8040000-0000-4000-8000-000000000001','ritual-style','{"ideal-moment":"unhurried"}');

insert into public.club_quiz_results(id,client_id,quiz_id,result_id,answers,completed_at)
values
  ('c8050000-0000-4000-8000-000000000001','e2-quiz-result','ritual-style','slow-ritual','{"ideal-moment":"unhurried"}',now());

insert into public.beauty_diary_entries(id,client_id,kind,title,notes,shelf_product_id,rating)
values
  ('c8060000-0000-4000-8000-000000000001','e2-diary','experience','E2 Diary','A local integration entry','c8010000-0000-4000-8000-000000000001',5);

do $$
declare
  v_shelf_count integer;
  v_club_count integer;
  v_diary_count integer;
begin
  select count(*) into v_shelf_count
  from public.shelf_products
  where user_id='c8000000-0000-4000-8000-000000000001';

  select count(*) into v_club_count
  from public.club_bingo_completions
  where user_id='c8000000-0000-4000-8000-000000000001';

  select count(*) into v_diary_count
  from public.beauty_diary_entries
  where user_id='c8000000-0000-4000-8000-000000000001';

  if v_shelf_count <> 1 or v_club_count <> 1 or v_diary_count <> 1 then
    raise exception 'Sprint E2 local creation assertion failed';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub','c8000000-0000-4000-8000-000000000002',true);

do $$
declare
  v_cross_shelf integer;
  v_cross_club integer;
  v_cross_diary integer;
begin
  select count(*) into v_cross_shelf
  from public.shelf_products
  where user_id='c8000000-0000-4000-8000-000000000001';

  select count(*) into v_cross_club
  from public.club_bingo_completions
  where user_id='c8000000-0000-4000-8000-000000000001';

  select count(*) into v_cross_diary
  from public.beauty_diary_entries
  where user_id='c8000000-0000-4000-8000-000000000001';

  if v_cross_shelf <> 0 or v_cross_club <> 0 or v_cross_diary <> 0 then
    raise exception 'Sprint E2 cross-user RLS assertion failed';
  end if;
end;
$$;

reset role;
rollback;

\echo PASS sprint_e2_local_database_integration
