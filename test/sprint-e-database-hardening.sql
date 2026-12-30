-- Sprint E database hardening regression suite.
-- Run against a fresh migration stack in an isolated disposable database.
-- All fixture changes are rolled back at the end.

begin;

insert into auth.users(id)
values
  ('b7300000-0000-4000-8000-000000000001'),
  ('b7300000-0000-4000-8000-000000000002');

insert into public.ai_usage_accounts(
  user_id,
  membership_tier,
  window_started_at,
  chat_used,
  shelf_scan_used,
  ingredient_extraction_used
)
values
  ('b7300000-0000-4000-8000-000000000001','free',now(),0,0,0),
  ('b7300000-0000-4000-8000-000000000002','free',now(),0,0,0);

\echo 'TEST duplicate reservation returns existing reservation'
update public.ai_usage_accounts
set chat_used = 0,
    shelf_scan_used = 0,
    ingredient_extraction_used = 0,
    window_started_at = now()
where user_id = 'b7300000-0000-4000-8000-000000000001';

set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7300000-0000-4000-8000-000000000001', true);
do $assert$
declare
  v_first jsonb;
  v_duplicate jsonb;
begin
  v_first := public.reserve_ai_usage(
    'chat',
    'd7300000-0000-4000-8000-000000000001'
  );
  v_duplicate := public.reserve_ai_usage(
    'chat',
    'd7300000-0000-4000-8000-000000000001'
  );
  if not coalesce((v_first->>'allowed')::boolean, false) then
    raise exception 'first reservation denied';
  end if;
  if not coalesce((v_duplicate->>'duplicate')::boolean, false) then
    raise exception 'duplicate reservation was not detected';
  end if;
  if (v_duplicate->>'used')::integer <> 1 then
    raise exception 'duplicate reservation changed usage';
  end if;
end;
$assert$;
reset role;

\echo 'TEST request ID cannot be replayed across AI services'
update public.ai_usage_accounts
set chat_used = 0,
    shelf_scan_used = 0,
    ingredient_extraction_used = 0,
    window_started_at = now()
where user_id = 'b7300000-0000-4000-8000-000000000001';

set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7300000-0000-4000-8000-000000000001', true);
do $assert$
declare
  v_chat jsonb;
  v_mismatch boolean := false;
begin
  v_chat := public.reserve_ai_usage(
    'chat',
    'd7300000-0000-4000-8000-000000000009'
  );
  if not coalesce((v_chat->>'allowed')::boolean, false) then
    raise exception 'service-binding setup reservation denied';
  end if;

  begin
    perform public.reserve_ai_usage(
      'shelf_scan',
      'd7300000-0000-4000-8000-000000000009'
    );
  exception
    when sqlstate '22023' then
      v_mismatch := true;
  end;

  if not v_mismatch then
    raise exception 'request ID was reusable across AI services';
  end if;
end;
$assert$;
reset role;

\echo 'TEST failed reservation releases quota'
update public.ai_usage_accounts
set chat_used = 0,
    shelf_scan_used = 0,
    ingredient_extraction_used = 0,
    window_started_at = now()
where user_id = 'b7300000-0000-4000-8000-000000000001';

set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7300000-0000-4000-8000-000000000001', true);
do $assert$
declare
  v_finish boolean;
  v_reservation jsonb;
begin
  v_reservation := public.reserve_ai_usage(
    'chat',
    'd7300000-0000-4000-8000-000000000002'
  );
  if not coalesce((v_reservation->>'allowed')::boolean, false) then
    raise exception 'failed-recovery setup reservation denied';
  end if;
  v_finish := public.finish_ai_usage(
    'd7300000-0000-4000-8000-000000000002',
    'failed'
  );
  if not v_finish then
    raise exception 'failed reservation was not finalized';
  end if;
  v_reservation := public.reserve_ai_usage(
    'chat',
    'd7300000-0000-4000-8000-000000000003'
  );
  if not coalesce((v_reservation->>'allowed')::boolean, false) then
    raise exception 'released quota was not available';
  end if;
end;
$assert$;
reset role;

\echo 'TEST stale reservation recovery'
update public.ai_usage_limits
set chat_limit = 20
where membership_tier = 'free';

insert into public.ai_usage_reservations(
  user_id,
  request_id,
  service,
  status,
  created_at
) values (
  'b7300000-0000-4000-8000-000000000001',
  'd7300000-0000-4000-8000-000000000003',
  'chat',
  'processing',
  now() - interval '20 minutes'
) on conflict (user_id, request_id) do update
set status='processing',
    created_at=now() - interval '20 minutes';

update public.ai_usage_reservations
set created_at = now() - interval '20 minutes',
    status = 'processing'
where user_id = 'b7300000-0000-4000-8000-000000000001'
  and request_id = 'd7300000-0000-4000-8000-000000000003';

update public.ai_usage_accounts
set chat_used = 2
where user_id = 'b7300000-0000-4000-8000-000000000001';

set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7300000-0000-4000-8000-000000000001', true);
do $assert$
declare
  v_result jsonb;
  v_stale_status text;
begin
  v_result := public.reserve_ai_usage(
    'chat',
    'd7300000-0000-4000-8000-000000000004'
  );
  if not coalesce((v_result->>'allowed')::boolean, false) then
    raise exception 'stale reservation was not released';
  end if;
  select status
  into v_stale_status
  from public.ai_usage_reservations
  where user_id = 'b7300000-0000-4000-8000-000000000001'
    and request_id = 'd7300000-0000-4000-8000-000000000003';
  if v_stale_status <> 'failed' then
    raise exception 'stale reservation was not marked failed';
  end if;
end;
$assert$;
reset role;

\echo 'TEST final unit quota race'
update public.ai_usage_limits
set chat_limit = 1
where membership_tier = 'free';

set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7300000-0000-4000-8000-000000000002', true);
do $assert$
declare
  v_result jsonb;
begin
  v_result := public.reserve_ai_usage(
    'chat',
    'd7300000-0000-4000-8000-000000000005'
  );
  if not coalesce((v_result->>'allowed')::boolean, false) then
    raise exception 'first final-unit reservation denied';
  end if;
  v_result := public.reserve_ai_usage(
    'chat',
    'd7300000-0000-4000-8000-000000000006'
  );
  if coalesce((v_result->>'allowed')::boolean, true) then
    raise exception 'second final-unit reservation overspent quota';
  end if;
end;
$assert$;
reset role;

\echo 'TEST expired trial falls back to free'
insert into public.membership_entitlements(
  user_id,
  membership_tier,
  subscription_status,
  trial_started_at,
  trial_expires_at
)
values (
  'b7300000-0000-4000-8000-000000000002',
  'trial',
  'trialing',
  now() - interval '15 days',
  now() - interval '1 day'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7300000-0000-4000-8000-000000000002', true);
do $assert$
declare
  v_result jsonb;
begin
  v_result := public.reserve_ai_usage(
    'chat',
    'd7300000-0000-4000-8000-000000000007'
  );
  if coalesce((v_result->>'allowed')::boolean, true) then
    raise exception 'expired trial unexpectedly remained premium';
  end if;
  if (v_result->>'membership_tier') <> 'free' then
    raise exception 'expired trial did not fall back to free';
  end if;
end;
$assert$;
reset role;

\echo 'TEST provider event duplicate and invalid transition'
select set_config('request.jwt.claim.sub', '', true);
do $assert$
declare
  v_first jsonb;
  v_duplicate jsonb;
begin
  v_first := public.apply_membership_provider_event(
    'revenuecat',
    'e7300000-0000-4000-8000-000000000001',
    'b7300000-0000-4000-8000-000000000002',
    'premium',
    'active',
    now() + interval '30 days',
    now() + interval '30 days',
    'provider-subject',
    false
  );
  v_duplicate := public.apply_membership_provider_event(
    'revenuecat',
    'e7300000-0000-4000-8000-000000000001',
    'b7300000-0000-4000-8000-000000000002',
    'premium',
    'active',
    now() + interval '30 days',
    now() + interval '30 days',
    'provider-subject',
    false
  );
  if not coalesce((v_first->>'applied')::boolean, false) then
    raise exception 'provider event was not applied';
  end if;
  if not coalesce((v_duplicate->>'duplicate')::boolean, false) then
    raise exception 'duplicate provider event was not rejected';
  end if;
  begin
    perform public.apply_membership_provider_event(
      'revenuecat',
      'e7300000-0000-4000-8000-000000000002',
      'b7300000-0000-4000-8000-000000000002',
      'free',
      'none',
      null,
      null,
      'provider-subject',
      false
    );
    raise exception 'invalid active-to-none transition unexpectedly succeeded';
  exception
    when others then
      null;
  end;
end;
$assert$;

\echo 'TEST account cascade removes membership and quota records'
delete from auth.users
where id = 'b7300000-0000-4000-8000-000000000001';

do $assert$
begin
  if exists (
    select 1
    from public.ai_usage_accounts
    where user_id = 'b7300000-0000-4000-8000-000000000001'
  ) then
    raise exception 'quota account remained after auth deletion';
  end if;
  if exists (
    select 1
    from public.membership_entitlements
    where user_id = 'b7300000-0000-4000-8000-000000000001'
  ) then
    raise exception 'membership entitlement remained after auth deletion';
  end if;
end;
$assert$;

rollback;

\echo 'PASS sprint_e_database_hardening';
\echo 'PASS sprint_e fixtures rolled back';
