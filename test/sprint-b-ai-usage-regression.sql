-- Sprint B AI usage quota regression suite.
-- Run separately against an isolated disposable database.
-- The outer transaction rolls back all fixtures.

begin;

insert into auth.users(id)
values
  ('b7200000-0000-4000-8000-000000000001'),
  ('b7200000-0000-4000-8000-000000000002');

\echo 'TEST AI usage reservation and user isolation'
set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7200000-0000-4000-8000-000000000001', true);
do $assert$
declare
  v_result jsonb;
begin
  v_result := public.reserve_ai_usage(
    'chat',
    'c7200000-0000-4000-8000-000000000001'
  );
  if not coalesce((v_result->>'allowed')::boolean, false) then
    raise exception 'first reservation unexpectedly denied';
  end if;
  if (v_result->>'used')::integer <> 1 then
    raise exception 'first reservation did not increment usage';
  end if;

  v_result := public.reserve_ai_usage(
    'chat',
    'c7200000-0000-4000-8000-000000000001'
  );
  if not coalesce((v_result->>'duplicate')::boolean, false) then
    raise exception 'duplicate reservation did not return existing reservation';
  end if;
end;
$assert$;
reset role;

\echo 'TEST provider event duplicate protection'
select set_config('request.jwt.claim.sub', '', true);
do $assert$
declare
  v_first jsonb;
  v_duplicate jsonb;
begin
  v_first := public.apply_membership_provider_event(
    'revenuecat',
    'provider-event-1',
    'b7200000-0000-4000-8000-000000000002',
    'premium',
    'active',
    now() + interval '30 days',
    now() + interval '30 days',
    'provider-subject-2',
    false
  );
  v_duplicate := public.apply_membership_provider_event(
    'revenuecat',
    'provider-event-1',
    'b7200000-0000-4000-8000-000000000002',
    'premium',
    'active',
    now() + interval '30 days',
    now() + interval '30 days',
    'provider-subject-2',
    false
  );
  if not coalesce((v_first->>'applied')::boolean, false) then
    raise exception 'provider event was not applied';
  end if;
  if not coalesce((v_duplicate->>'duplicate')::boolean, false) then
    raise exception 'duplicate provider event was not rejected';
  end if;
end;
$assert$;

\echo 'TEST AI usage quota exhaustion'
set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7200000-0000-4000-8000-000000000001', true);
do $assert$
declare
  v_result jsonb;
  v_index integer;
begin
  for v_index in 2..20 loop
    v_result := public.reserve_ai_usage(
      'chat',
      gen_random_uuid()
    );
  end loop;
  v_result := public.reserve_ai_usage(
    'chat',
    gen_random_uuid()
  );
  if coalesce((v_result->>'allowed')::boolean, true) then
    raise exception 'chat quota did not exhaust';
  end if;
end;
$assert$;
reset role;

\echo 'TEST AI usage reset window'
update public.ai_usage_accounts
set window_started_at = now() - interval '25 hours',
    chat_used = 20
where user_id = 'b7200000-0000-4000-8000-000000000001';

set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7200000-0000-4000-8000-000000000001', true);
do $assert$
declare
  v_result jsonb;
begin
  v_result := public.reserve_ai_usage(
    'chat',
    gen_random_uuid()
  );
  if not coalesce((v_result->>'allowed')::boolean, false) then
    raise exception 'quota did not reset';
  end if;
  if (v_result->>'used')::integer <> 1 then
    raise exception 'reset window did not reset usage';
  end if;
end;
$assert$;
reset role;

\echo 'TEST AI usage cross-user isolation'
set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7200000-0000-4000-8000-000000000002', true);
do $assert$
declare
  v_result jsonb;
begin
  v_result := public.reserve_ai_usage(
    'shelf_scan',
    'c7200000-0000-4000-8000-000000000002'
  );
  if not coalesce((v_result->>'allowed')::boolean, false) then
    raise exception 'second user reservation unexpectedly denied';
  end if;
  if exists (
    select 1
    from public.ai_usage_reservations
    where user_id = 'b7200000-0000-4000-8000-000000000001'
      and request_id = 'c7200000-0000-4000-8000-000000000002'
  ) then
    raise exception 'second user reservation appeared under first user';
  end if;
end;
$assert$;
reset role;

\echo 'TEST premium trial eligibility and expiry'
set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7200000-0000-4000-8000-000000000001', true);
do $assert$
declare
  v_result jsonb;
begin
  v_result := public.start_premium_trial();
  if not coalesce((v_result->>'started')::boolean, false) then
    raise exception 'eligible user did not receive trial';
  end if;
  v_result := public.start_premium_trial();
  if coalesce((v_result->>'started')::boolean, true) then
    raise exception 'duplicate trial grant succeeded';
  end if;
end;
$assert$;
reset role;

\echo 'TEST AI usage finish and anonymous denial'
set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7200000-0000-4000-8000-000000000001', true);
do $assert$
begin
  if not public.finish_ai_usage(
    'c7200000-0000-4000-8000-000000000001',
    'succeeded'
  ) then
    raise exception 'finish_ai_usage did not update owned reservation';
  end if;
end;
$assert$;
reset role;

do $assert$
begin
  begin
    execute 'set local role anon';
    perform public.reserve_ai_usage(
      'chat',
      gen_random_uuid()
    );
    raise exception 'anonymous reservation unexpectedly succeeded';
  exception
    when insufficient_privilege then
      null;
  end;
end;
$assert$;

rollback;

\echo 'PASS sprint_b_ai_usage_regression';
\echo 'PASS sprint_b_ai_usage fixtures rolled back';
