create index if not exists ai_usage_reservations_status_created_idx
  on public.ai_usage_reservations(status, created_at);

create index if not exists ai_usage_reservations_user_status_idx
  on public.ai_usage_reservations(user_id, status, created_at);

create index if not exists ai_usage_accounts_tier_window_idx
  on public.ai_usage_accounts(membership_tier, window_started_at);

create index if not exists membership_entitlements_status_expiry_idx
  on public.membership_entitlements(subscription_status, subscription_expires_at);

create index if not exists membership_entitlements_trial_expiry_idx
  on public.membership_entitlements(trial_expires_at)
  where trial_expires_at is not null;

create index if not exists membership_audit_provider_event_idx
  on public.membership_audit(provider, event_id);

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
  v_effective_tier text := 'free';
  v_limits public.ai_usage_limits%rowtype;
  v_used integer;
  v_limit integer;
  v_reset_at timestamptz;
  v_existing public.ai_usage_reservations%rowtype;
  v_stale public.ai_usage_reservations%rowtype;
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
  into v_entitlement
  from public.membership_entitlements
  where user_id = v_user_id;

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
  into v_limits
  from public.ai_usage_limits
  where membership_tier = v_effective_tier;
  if not found then
    raise exception using errcode = 'P0002', message = 'membership_limit_missing';
  end if;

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

  for v_stale in
    select *
    from public.ai_usage_reservations
    where user_id = v_user_id
      and status = 'processing'
      and created_at < now() - interval '15 minutes'
    for update
  loop
    if v_stale.service = 'chat' then
      v_account.chat_used := greatest(v_account.chat_used - 1, 0);
    elsif v_stale.service = 'shelf_scan' then
      v_account.shelf_scan_used :=
        greatest(v_account.shelf_scan_used - 1, 0);
    else
      v_account.ingredient_extraction_used :=
        greatest(v_account.ingredient_extraction_used - 1, 0);
    end if;
    update public.ai_usage_reservations
    set status = 'failed'
    where user_id = v_user_id
      and request_id = v_stale.request_id;
  end loop;

  select *
  into v_existing
  from public.ai_usage_reservations
  where user_id = v_user_id
    and request_id = p_request_id
  for update;

  if found then
    if v_existing.status = 'processing'
      or v_existing.status = 'succeeded' then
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
      update public.ai_usage_accounts
      set membership_tier = v_effective_tier,
          updated_at = now()
      where user_id = v_user_id;
      return jsonb_build_object(
        'allowed', true,
        'duplicate', true,
        'used', v_used,
        'limit', v_limit,
        'reset_at', v_reset_at,
        'membership_tier', v_effective_tier
      );
    end if;

    if v_existing.status = 'failed' then
      update public.ai_usage_reservations
      set status = 'processing'
      where user_id = v_user_id
        and request_id = p_request_id;
      v_existing.status := 'processing';
    end if;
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
      membership_tier = v_effective_tier,
      window_started_at = v_account.window_started_at,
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
      'membership_tier', v_effective_tier
    );
  end if;

  if v_existing.request_id is null then
    insert into public.ai_usage_reservations (
      user_id,
      request_id,
      service,
      status
    )
    values (v_user_id, p_request_id, p_service, 'processing');
  end if;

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
    membership_tier = v_effective_tier,
    window_started_at = v_account.window_started_at,
    chat_used = v_account.chat_used,
    shelf_scan_used = v_account.shelf_scan_used,
    ingredient_extraction_used = v_account.ingredient_extraction_used,
    updated_at = now()
  where user_id = v_user_id;

  return jsonb_build_object(
    'allowed', true,
    'duplicate', v_existing.request_id is not null,
    'used', v_used + 1,
    'limit', v_limit,
    'reset_at', v_reset_at,
    'membership_tier', v_effective_tier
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
  v_reservation public.ai_usage_reservations%rowtype;
begin
  if v_user_id is null then
    return false;
  end if;
  if p_status not in ('succeeded','failed') then
    return false;
  end if;

  select *
  into v_reservation
  from public.ai_usage_reservations
  where user_id = v_user_id
    and request_id = p_request_id
  for update;
  if not found or v_reservation.status <> 'processing' then
    return false;
  end if;

  update public.ai_usage_reservations
  set status = p_status
  where user_id = v_user_id
    and request_id = p_request_id;

  if p_status = 'failed' then
    update public.ai_usage_accounts
    set chat_used = case
          when v_reservation.service = 'chat'
          then greatest(chat_used - 1, 0)
          else chat_used
        end,
        shelf_scan_used = case
          when v_reservation.service = 'shelf_scan'
          then greatest(shelf_scan_used - 1, 0)
          else shelf_scan_used
        end,
        ingredient_extraction_used = case
          when v_reservation.service = 'ingredient_extraction'
          then greatest(ingredient_extraction_used - 1, 0)
          else ingredient_extraction_used
        end,
        updated_at = now()
    where user_id = v_user_id;
  end if;
  return true;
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
  v_allowed_transition boolean := false;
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
  where user_id = p_user_id
  for update;

  if exists (
    select 1
    from public.membership_audit
    where provider = p_provider
      and event_id = p_event_id
  ) then
    return jsonb_build_object('applied', false, 'duplicate', true);
  end if;

  v_allowed_transition :=
    v_previous is null
    or (
      v_previous = 'none'
      and p_subscription_status in ('trialing','active')
    )
    or (
      v_previous = 'trialing'
      and p_subscription_status in ('active','cancelled','expired','revoked','past_due','grace')
    )
    or (
      v_previous = 'active'
      and p_subscription_status in ('active','cancelled','expired','past_due','grace','revoked')
    )
    or (
      v_previous = 'cancelled'
      and p_subscription_status in ('cancelled','expired','revoked','active')
    )
    or (
      v_previous = 'past_due'
      and p_subscription_status in ('active','grace','expired','revoked')
    )
    or (
      v_previous = 'grace'
      and p_subscription_status in ('active','expired','revoked')
    )
    or (
      v_previous = 'expired'
      and p_subscription_status in ('active','trialing','revoked')
    )
    or (
      v_previous = 'revoked'
      and p_subscription_status in ('revoked','active')
    );

  if not v_allowed_transition then
    raise exception using errcode = '23514', message = 'invalid_membership_transition';
  end if;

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
  )
  on conflict do nothing;

  return jsonb_build_object('applied', true, 'duplicate', false);
end;
$$;

revoke execute on function public.reserve_ai_usage(text, uuid)
  from public, anon;
revoke execute on function public.finish_ai_usage(uuid, text)
  from public, anon;
revoke execute on function public.apply_membership_provider_event(
  text,text,uuid,text,text,timestamptz,timestamptz,text,boolean
) from public, anon, authenticated;

grant execute on function public.reserve_ai_usage(text, uuid)
  to authenticated;
grant execute on function public.finish_ai_usage(uuid, text)
  to authenticated;

alter function public.reserve_ai_usage(text, uuid) owner to postgres;
alter function public.finish_ai_usage(uuid, text) owner to postgres;
alter function public.apply_membership_provider_event(
  text,text,uuid,text,text,timestamptz,timestamptz,text,boolean
) owner to postgres;
