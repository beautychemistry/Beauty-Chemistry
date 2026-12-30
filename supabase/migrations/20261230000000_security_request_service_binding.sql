-- Forward security fix: bind AI quota request replay to the original service.
-- This migration does not modify historical migrations.

do $$
begin
  if to_regprocedure('public.reserve_ai_usage(text,uuid)') is not null
     and to_regprocedure('public.reserve_ai_usage_pre_f7(text,uuid)') is null then
    alter function public.reserve_ai_usage(text, uuid)
      rename to reserve_ai_usage_pre_f7;
  end if;
end;
$$;

revoke execute on function public.reserve_ai_usage_pre_f7(text, uuid)
  from anon, authenticated;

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

  if found and v_existing.service <> p_service then
    raise exception using errcode = '22023',
      message = 'request_id_service_mismatch';
  end if;

  return public.reserve_ai_usage_pre_f7(p_service, p_request_id);
end;
$$;

revoke execute on function public.reserve_ai_usage(text, uuid)
  from public, anon;
grant execute on function public.reserve_ai_usage(text, uuid)
  to authenticated;
