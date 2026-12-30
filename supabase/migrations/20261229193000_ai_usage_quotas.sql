create table public.ai_usage_limits (
  membership_tier text primary key,
  chat_limit integer not null check (chat_limit >= 0),
  shelf_scan_limit integer not null check (shelf_scan_limit >= 0),
  ingredient_extraction_limit integer not null check (ingredient_extraction_limit >= 0),
  reset_hours integer not null check (reset_hours > 0)
);

insert into public.ai_usage_limits (
  membership_tier,
  chat_limit,
  shelf_scan_limit,
  ingredient_extraction_limit,
  reset_hours
) values
  ('free', 20, 5, 5, 24),
  ('premium', 100, 50, 50, 24);

create table public.ai_usage_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  membership_tier text not null default 'free'
    references public.ai_usage_limits(membership_tier),
  window_started_at timestamptz not null default now(),
  chat_used integer not null default 0 check (chat_used >= 0),
  shelf_scan_used integer not
    null default 0 check (shelf_scan_used >= 0),
  ingredient_extraction_used integer not null default 0
    check (ingredient_extraction_used >= 0),
  updated_at timestamptz not null default now()
);

create table public.membership_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  membership_tier text not null
    check (membership_tier in ('free','trial','premium')),
  subscription_status text not null
    check (subscription_status in (
      'none',
      'trialing',
      'active',
      'cancelled',
      'expired',
      'past_due',
      'grace',
      'revoked'
    )),
  trial_started_at timestamptz,
  trial_expires_at timestamptz,
  subscription_started_at timestamptz,
  subscription_expires_at timestamptz,
  renewal_at timestamptz,
  provider text,
  provider_subject text,
  provider_customer_id text,
  provider_event_id text,
  cancellation_pending boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint membership_trial_dates_ck
    check (
      (trial_started_at is null and trial_expires_at is null)
      or (trial_started_at is not null and trial_expires_at is not null)
    )
);

create table public.membership_audit (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  provider text,
  event_id text,
  event_type text not null,
  previous_status text,
  next_status text,
  received_at timestamptz not null default now()
);

create unique index membership_audit_provider_event_uq
  on public.membership_audit(provider, event_id)
  where provider is not null and event_id is not null;

create table public.ai_usage_reservations (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  service text not null
    check (service in ('chat','shelf_scan','ingredient_extraction')),
  status text not null default 'processing'
    check (status in ('processing','succeeded','failed')),
  created_at timestamptz not null default now(),
  primary key (user_id, request_id)
);

alter table public.ai_usage_limits enable row level security;
alter table public.ai_usage_accounts enable row level security;
alter table public.ai_usage_reservations enable row level security;
alter table public.membership_entitlements enable row level security;
alter table public.membership_audit enable row level security;

revoke all on table public.ai_usage_limits from anon, authenticated;
revoke all on table public.ai_usage_accounts from anon, authenticated;
revoke all on table public.ai_usage_reservations from anon, authenticated;
revoke all on table public.membership_entitlements from anon, authenticated;
revoke all on table public.membership_audit from anon, authenticated;

create policy ai_usage_accounts_select_own
on public.ai_usage_accounts for select
using (auth.uid() = user_id);

create policy ai_usage_reservations_select_own
on public.ai_usage_reservations for select
using (auth.uid() = user_id);

create policy membership_entitlements_select_own
on public.membership_entitlements for select
using (auth.uid() = user_id);

grant select on public.ai_usage_limits to authenticated;
grant select on public.ai_usage_accounts to authenticated;
grant select on public.ai_usage_reservations to authenticated;
grant select on public.membership_entitlements to authenticated;

create or replace function public.reserve_ai_usage(
  p_service text,
  p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_account public.ai_usage_accounts%rowtype;
  v_entitlement public.membership_entitlements%rowtype;
  v_effective_tier text;
  v_limits public.ai_usage_limits%rowtype;
  v_used integer;
  v_limit integer;
  v_reset_at timestamptz;
  v_existing public.ai_usage_reservations%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'not_authenticated';
  end if;
  if p_request_id is null then
    raise exception using errcode = '22023', message = 'request_id_required';
  end if;
  if p_service not in ('chat','shelf_scan','ingredient_extraction') then
    raise exception using errcode = '22023', message = 'invalid_service';
  end if;

  select *
  into v_existing
  from public.ai_usage_reservations
  where user_id = v_user_id
    and request_id = p_request_id
  for update;

  if found then
    select *
    into v_account
    from public.ai_usage_accounts
    where user_id = v_user_id
    for update;

    select *
    into v_entitlement
    from public.membership_entitlements
    where user_id = v_user_id;

    v_effective_tier := 'free';
    if found
      and v_entitlement.membership_tier = 'premium'
      and v_entitlement.subscription_status in ('active','grace','past_due')
      and (
        v_entitlement.subscription_expires_at is null
        or v_entitlement.subscription_expires_at > now()
      ) then
      v_effective_tier := 'premium';
    elsif found
      and v_entitlement.membership_tier = 'trial'
      and v_entitlement.subscription_status = 'trialing'
      and v_entitlement.trial_expires_at is not null
      and v_entitlement.trial_expires_at > now() then
      v_effective_tier := 'premium';
    end if;
    v_account.membership_tier := v_effective_tier;

    select *
    into v_entitlement
    from public.membership_entitlements
    where user_id = v_user_id;

    v_effective_tier := 'free';
    if found
      and v_entitlement.membership_tier = 'premium'
      and v_entitlement.subscription_status in ('active','grace','past_due')
      and (
        v_entitlement.subscription_expires_at is null
        or v_entitlement.subscription_expires_at > now()
      ) then
      v_effective_tier := 'premium';
    elsif found
      and v_entitlement.membership_tier = 'trial'
      and v_entitlement.subscription_status = 'trialing'
      and v_entitlement.trial_expires_at is not null
      and v_entitlement.trial_expires_at > now() then
      v_effective_tier := 'premium';
    end if;
    v_account.membership_tier := v_effective_tier;

    update public.ai_usage_accounts
    set membership_tier = v_effective_tier,
        updated_at = now()
    where user_id = v_user_id;

    select *
    into v_limits
    from public.ai_usage_limits
    where membership_tier = v_account.membership_tier;

    v_reset_at := v_account.window_started_at
      + make_interval(hours => v_limits.reset_hours);
    if p_service = 'chat' then
      v_used := v_account.chat_used;
      v_limit := v_limits.chat_limit;
    elsif p_service = 'shelf_scan' then
      v_used := v_account.shelf_scan_used;
      v_limit := v_limits.shelf_scan_limit;
    else
      v_used := v_account.ingredient_extraction_used;
      v_limit := v_limits.ingredient_extraction_limit;
    end if;

    return jsonb_build_object(
      'allowed', true,
      'duplicate', true,
      'used', v_used,
      'limit', v_limit,
      'reset_at', v_reset_at,
      'membership_tier', v_account.membership_tier
    );
  end if;

  insert into public.ai_usage_accounts (
    user_id,
    membership_tier,
    window_started_at,
    chat_used,
    shelf_scan_used,
    ingredient_extraction_used
  )
  values (v_user_id, 'free', now(), 0, 0, 0)
  on conflict (user_id) do nothing;

  select *
  into v_account
  from public.ai_usage_accounts
  where user_id = v_user_id
  for update;

  select *
  into v_limits
  from public.ai_usage_limits
  where membership_tier = v_account.membership_tier;

  v_reset_at := v_account.window_started_at
    + make_interval(hours => v_limits.reset_hours);
  if now() >= v_reset_at then
    v_account.window_started_at := now();
    v_account.chat_used := 0;
    v_account.shelf_scan_used := 0;
    v_account.ingredient_extraction_used := 0;
    v_reset_at := v_account.window_started_at
      + make_interval(hours => v_limits.reset_hours);
  end if;

  if p_service = 'chat' then
    v_used := v_account.chat_used;
    v_limit := v_limits.chat_limit;
  elsif p_service = 'shelf_scan' then
    v_used := v_account.shelf_scan_used;
    v_limit := v_limits.shelf_scan_limit;
  else
    v_used := v_account.ingredient_extraction_used;
    v_limit := v_limits.ingredient_extraction_limit;
  end if;

  if v_used >= v_limit then
    update public.ai_usage_accounts
    set
      window_started_at = v_account.window_started_at,
      membership_tier = v_account.membership_tier,
      chat_used = v_account.chat_used,
      shelf_scan_used = v_account.shelf_scan_used,
      ingredient_extraction_used = v_account.ingredient_extraction_used,
      updated_at = now()
    where user_id = v_user_id;
    return jsonb_build_object(
      'allowed', false,
      'duplicate', false,
      'used', v_used,
      'limit', v_limit,
      'reset_at', v_reset_at,
      'membership_tier', v_account.membership_tier
    );
  end if;

  insert into public.ai_usage_reservations (
    user_id,
    request_id,
    service,
    status
  )
  values (v_user_id, p_request_id, p_service, 'processing');

  if p_service = 'chat' then
    v_account.chat_used := v_account.chat_used + 1;
  elsif p_service = 'shelf_scan' then
    v_account.shelf_scan_used := v_account.shelf_scan_used + 1;
  else
    v_account.ingredient_extraction_used :=
      v_account.ingredient_extraction_used + 1;
  end if;

  update public.ai_usage_accounts
  set
    window_started_at = v_account.window_started_at,
    membership_tier = v_account.membership_tier,
    chat_used = v_account.chat_used,
    shelf_scan_used = v_account.shelf_scan_used,
    ingredient_extraction_used = v_account.ingredient_extraction_used,
    updated_at = now()
  where user_id = v_user_id;

  return jsonb_build_object(
    'allowed', true,
    'duplicate', false,
    'used', v_used + 1,
    'limit', v_limit,
    'reset_at', v_reset_at,
    'membership_tier', v_account.membership_tier
  );
end;
$$;

create or replace function public.finish_ai_usage(
  p_request_id uuid,
  p_status text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    return false;
  end if;
  if p_status not in ('succeeded','failed') then
    return false;
  end if;
  update public.ai_usage_reservations
  set status = p_status
  where user_id = v_user_id
    and request_id = p_request_id
    and status = 'processing';
  return found;
end;
$$;

revoke execute on function public.reserve_ai_usage(text, uuid)
  from public, anon;
revoke execute on function public.finish_ai_usage(uuid, text)
  from public, anon;

grant execute on function public.reserve_ai_usage(text, uuid)
  to authenticated;
grant execute on function public.finish_ai_usage(uuid, text)
  to authenticated;

create or replace function public.start_premium_trial()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing public.membership_entitlements%rowtype;
  v_started_at timestamptz := now();
  v_expires_at timestamptz := v_started_at + interval '14 days';
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'not_authenticated';
  end if;

  select *
  into v_existing
  from public.membership_entitlements
  where user_id = v_user_id
  for update;

  if found then
    if v_existing.trial_started_at is not null
      or v_existing.subscription_status in ('active','trialing','grace','past_due') then
      return jsonb_build_object(
        'started', false,
        'reason', 'trial_not_eligible'
      );
    end if;
  end if;

  insert into public.membership_entitlements (
    user_id,
    membership_tier,
    subscription_status,
    trial_started_at,
    trial_expires_at,
    cancellation_pending
  )
  values (
    v_user_id,
    'trial',
    'trialing',
    v_started_at,
    v_expires_at,
    false
  )
  on conflict (user_id) do update
  set membership_tier = 'trial',
      subscription_status = 'trialing',
      trial_started_at = v_started_at,
      trial_expires_at = v_expires_at,
      cancellation_pending = false,
      updated_at = now();

  insert into public.ai_usage_accounts (
    user_id,
    membership_tier,
    window_started_at,
    chat_used,
    shelf_scan_used,
    ingredient_extraction_used
  )
  values (v_user_id, 'premium', now(), 0, 0, 0)
  on conflict (user_id) do update
  set membership_tier = 'premium',
      updated_at = now();

  return jsonb_build_object(
    'started', true,
    'trial_expires_at', v_expires_at
  );
end;
$$;

create or replace function public.apply_membership_provider_event(
  p_provider text,
  p_event_id text,
  p_user_id uuid,
  p_membership_tier text,
  p_subscription_status text,
  p_subscription_expires_at timestamptz,
  p_renewal_at timestamptz,
  p_provider_subject text,
  p_cancellation_pending boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous text;
begin
  if auth.uid() is not null then
    raise exception using errcode = '42501', message = 'provider_event_server_only';
  end if;
  if p_provider is null or p_event_id is null or p_user_id is null then
    raise exception using errcode = '22023', message = 'provider_event_fields_required';
  end if;
  if p_membership_tier not in ('free','trial','premium') then
    raise exception using errcode = '22023', message = 'invalid_membership_tier';
  end if;
  if p_subscription_status not in (
    'none','trialing','active','cancelled','expired',
    'past_due','grace','revoked'
  ) then
    raise exception using errcode = '22023', message = 'invalid_subscription_status';
  end if;

  if exists (
    select 1
    from public.membership_audit
    where provider = p_provider
      and event_id = p_event_id
  ) then
    return jsonb_build_object('applied', false, 'duplicate', true);
  end if;

  select subscription_status
  into v_previous
  from public.membership_entitlements
  where user_id = p_user_id;

  insert into public.membership_entitlements (
    user_id,
    membership_tier,
    subscription_status,
    subscription_expires_at,
    renewal_at,
    provider,
    provider_subject,
    provider_customer_id,
    provider_event_id,
    cancellation_pending
  )
  values (
    p_user_id,
    p_membership_tier,
    p_subscription_status,
    p_subscription_expires_at,
    p_renewal_at,
    p_provider,
    p_provider_subject,
    null,
    p_event_id,
    p_cancellation_pending
  )
  on conflict (user_id) do update
  set membership_tier = excluded.membership_tier,
      subscription_status = excluded.subscription_status,
      subscription_expires_at = excluded.subscription_expires_at,
      renewal_at = excluded.renewal_at,
      provider = excluded.provider,
      provider_subject = excluded.provider_subject,
      provider_event_id = excluded.provider_event_id,
      cancellation_pending = excluded.cancellation_pending,
      updated_at = now();

  insert into public.ai_usage_accounts (
    user_id,
    membership_tier,
    window_started_at,
    chat_used,
    shelf_scan_used,
    ingredient_extraction_used
  )
  values (
    p_user_id,
    case when p_membership_tier in ('premium','trial') then 'premium' else 'free' end,
    now(),
    0,
    0,
    0
  )
  on conflict (user_id) do update
  set membership_tier =
    case when p_membership_tier in ('premium','trial') then 'premium' else 'free' end,
      updated_at = now();

  insert into public.membership_audit (
    user_id,
    provider,
    event_id,
    event_type,
    previous_status,
    next_status
  )
  values (
    p_user_id,
    p_provider,
    p_event_id,
    p_subscription_status,
    v_previous,
    p_subscription_status
  );

  return jsonb_build_object('applied', true, 'duplicate', false);
end;
$$;

revoke execute on function public.start_premium_trial()
  from public, anon;
revoke execute on function public.apply_membership_provider_event(
  text,text,uuid,text,text,timestamptz,timestamptz,text,boolean
) from public, anon, authenticated;

grant execute on function public.start_premium_trial() to authenticated;

alter function public.start_premium_trial()
  owner to postgres;
alter function public.apply_membership_provider_event(
  text,text,uuid,text,text,timestamptz,timestamptz,text,boolean
) owner to postgres;
