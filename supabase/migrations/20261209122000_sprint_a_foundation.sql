create extension if not exists pgcrypto with schema extensions;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  locale text,
  time_zone text,
  onboarding_completed boolean not null default false,
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  deleted_at timestamptz
);

create table public.shelf_products (
  id uuid primary key,
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  client_id text,
  name text not null,
  brand text,
  category text,
  product_type text,
  quantity text,
  barcode text,
  image_url text,
  identification_method text not null default 'manual',
  identification_origins jsonb not null default '{}'::jsonb,
  product_verification_status text not null default 'manual',
  product_source text,
  product_source_url text,
  product_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  deleted_at timestamptz,
  constraint shelf_product_name_ck check (name <> '')
);

create unique index shelf_products_id_user_uq
  on public.shelf_products(id, user_id);

create unique index shelf_products_user_client_uq
  on public.shelf_products(user_id, client_id)
  where client_id is not null;

create index shelf_products_user_sync_idx
  on public.shelf_products(user_id, updated_at);

create index shelf_products_user_barcode_idx
  on public.shelf_products(user_id, barcode)
  where deleted_at is null;

create table public.shelf_product_ingredients (
  id uuid primary key,
  shelf_product_id uuid not null,
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  ingredient_text text,
  ingredient_status text not null default 'incomplete',
  ingredient_source text,
  ingredient_source_checked_at timestamptz,
  capture_json jsonb,
  capture_status text not null default 'not_recorded',
  completeness_status text not null default 'not_assessed',
  captured_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  constraint shelf_ingredient_owner_fk
    foreign key (shelf_product_id, user_id)
    references public.shelf_products(id, user_id)
    on delete cascade,
  constraint shelf_ingredient_status_ck
    check (ingredient_status in ('verified','unverified','incomplete'))
);

create unique index shelf_ingredient_product_uq
  on public.shelf_product_ingredients(shelf_product_id);

create table public.routines (
  id uuid primary key,
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  client_id text,
  name text not null,
  time text not null default 'Anytime',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  deleted_at timestamptz,
  constraint routines_name_ck check (name <> ''),
  constraint routines_time_ck check (time in ('Morning','Evening','Anytime'))
);

create unique index routines_id_user_uq
  on public.routines(id, user_id);

create unique index routines_user_client_uq
  on public.routines(user_id, client_id)
  where client_id is not null;

create table public.routine_products (
  routine_id uuid not null,
  shelf_product_id uuid not null,
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  position integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  deleted_at timestamptz,

  primary key (routine_id, shelf_product_id),

  constraint routine_owner_fk
    foreign key (routine_id, user_id)
    references public.routines(id, user_id)
    on delete cascade,

  constraint shelf_product_owner_fk
    foreign key (shelf_product_id, user_id)
    references public.shelf_products(id, user_id)
    on delete cascade,

  constraint routine_position_ck
    check (
      (deleted_at is not null and position is null)
      or
      (deleted_at is null and position is not null and position >= 1)
    ),

  constraint routine_position_uq
    unique (routine_id, position)
    deferrable initially deferred
);

create index routine_active_order_idx
  on public.routine_products(routine_id, position)
  where deleted_at is null;

create table public.beauty_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  ritual_pace text,
  texture text,
  beauty_mood text,
  discovery_style text,
  routine_style text,
  preferred_edit_type text,
  free_text_preferences text,
  onboarding_completed boolean not null default false,
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  deleted_at timestamptz,
  unique (user_id)
);

create table public.club_bingo_completions (
  id uuid primary key,
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  challenge_id text not null,
  week text not null,
  completed_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  deleted_at timestamptz,
  unique (user_id, challenge_id, week)
);

create table public.club_quiz_drafts (
  id uuid primary key,
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  quiz_id text not null,
  client_id text,
  answers jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  deleted_at timestamptz,
  unique (user_id, quiz_id)
);

create table public.club_quiz_results (
  id uuid primary key,
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  client_id text,
  quiz_id text not null,
  result_id text not null,
  answers jsonb not null default '{}'::jsonb,
  completed_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  deleted_at timestamptz
);

create unique index club_quiz_results_user_client_uq
  on public.club_quiz_results(user_id, client_id)
  where client_id is not null;

create table public.beauty_diary_entries (
  id uuid primary key,
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  client_id text,
  kind text not null,
  title text not null,
  notes text,
  shelf_product_id uuid
    references public.shelf_products(id) on delete set null,
  product_name_snapshot text,
  rating integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  deleted_at timestamptz,
  constraint beauty_diary_kind_ck
    check (kind in ('favourite','look','experience','review')),
  constraint beauty_diary_rating_ck
    check (rating is null or rating between 1 and 5)
);

create unique index beauty_diary_entries_user_client_uq
  on public.beauty_diary_entries(user_id, client_id)
  where client_id is not null;

create table public.sync_devices (
  id uuid primary key,
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  device_id text not null,
  platform text,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, device_id)
);

create table public.sync_state (
  id uuid primary key,
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  device_id text not null,
  entity_type text not null,
  cursor text,
  last_successful_sync_at timestamptz,
  last_attempt_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now(),
  unique (user_id, device_id, entity_type)
);

create table public.sync_operations (
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  operation_id uuid not null,
  operation_type text not null,
  entity_type text not null,
  entity_id uuid,
  payload_hash text not null
    check (payload_hash ~ '^[0-9a-f]{64}$'),
  payload_json jsonb not null,
  status text not null default 'processing'
    check (status in ('processing','completed')),
  result_json jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (user_id, operation_id)
);

create table public.migration_runs (
  id uuid primary key,
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  migration_id uuid not null,
  source_key text not null,
  source_schema_version text,
  source_origin text not null,
  export_hash text not null,
  status text not null,
  local_record_count integer,
  confirmed_record_count integer,
  started_at timestamptz not null default now(),
  confirmed_at timestamptz,
  failed_at timestamptz,
  error_summary text,
  constraint migration_status_ck
    check (status in (
      'started','validating','uploading','awaiting_confirmation',
      'completed','failed','conflict'
    )),
  constraint migration_run_owner_uq
    unique (id, user_id),
  constraint migration_run_identity_uq
    unique (user_id, migration_id),
  constraint migration_export_uq
    unique (user_id, source_key, export_hash)
);

create table public.migration_items (
  id uuid primary key,
  migration_run_id uuid not null,
  user_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  entity_type text not null,
  source_entity_key text not null,
  cloud_entity_id uuid,
  idempotency_key text not null,
  payload_hash text not null,
  status text not null,
  attempt_count integer not null default 0,
  last_error text,
  uploaded_at timestamptz,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint migration_item_run_owner_fk
    foreign key (migration_run_id, user_id)
    references public.migration_runs(id, user_id)
    on delete cascade,
  constraint migration_item_status_ck
    check (status in (
      'pending','processing','confirmed','failed','conflict'
    ))
);

create unique index migration_items_entity_uq
  on public.migration_items(
    migration_run_id,
    entity_type,
    source_entity_key
  );

create unique index migration_items_idempotency_uq
  on public.migration_items(
    migration_run_id,
    idempotency_key
  );

create or replace function public.validate_beauty_diary_product()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.shelf_product_id is null then
    return new;
  end if;

  if not exists (
    select 1
    from public.shelf_products sp
    where sp.id = new.shelf_product_id
      and sp.user_id = new.user_id
      and sp.deleted_at is null
    for share
  ) then
    raise exception using
      errcode = '23503',
      message = 'diary_product_owner_mismatch';
  end if;

  return new;
end;
$$;

create or replace function public.maintain_mutable_record_metadata()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_mutable_changed boolean;
begin
  if new.id is distinct from old.id then
    raise exception using errcode = '42501', message = 'protected_id_update';
  end if;

  if new.user_id is distinct from old.user_id then
    raise exception using errcode = '42501', message = 'protected_user_id_update';
  end if;

  if new.created_at is distinct from old.created_at then
    raise exception using errcode = '42501', message = 'protected_created_at_update';
  end if;

  v_mutable_changed :=
    (to_jsonb(new)
      - 'id'
      - 'user_id'
      - 'created_at'
      - 'updated_at')
    is distinct from
    (to_jsonb(old)
      - 'id'
      - 'user_id'
      - 'created_at'
      - 'updated_at');

  if v_mutable_changed then
    new.updated_at := now();

    if new.version is not distinct from old.version then
      new.version := old.version + 1;
    end if;
  else
    new.updated_at := old.updated_at;
    new.version := old.version;
  end if;

  return new;
end;
$$;

create or replace function public.soft_delete_club_record(
  p_entity_type text,
  p_entity_id uuid,
  p_expected_version integer,
  p_operation_id uuid,
  p_client_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing_operation public.sync_operations%rowtype;
  v_claimed_operation_id uuid;
  v_payload_json jsonb;
  v_payload_hash text;
  v_actual_version integer;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'not_authenticated';
  end if;

  if p_entity_type is null
     or p_entity_id is null
     or p_operation_id is null
     or p_expected_version is null
     or p_expected_version < 1 then
    raise exception using errcode = '22023', message = 'invalid_club_delete_arguments';
  end if;

  if p_entity_type not in (
    'bingo_completion',
    'quiz_draft',
    'quiz_result',
    'diary_entry'
  ) then
    raise exception using
      errcode = '22023',
      message = 'invalid_club_entity_type';
  end if;

  v_payload_json := jsonb_build_object(
    'operation_type', 'soft_delete_club_record',
    'entity_type', p_entity_type,
    'entity_id', p_entity_id,
    'expected_version', p_expected_version,
    'client_id', p_client_id
  );

  v_payload_hash :=
    encode(
      extensions.digest(
        convert_to(v_payload_json::text, 'UTF8'),
        'sha256'
      ),
      'hex'
    );

  loop
    v_claimed_operation_id := null;

    insert into public.sync_operations (
      user_id,
      operation_id,
      operation_type,
      entity_type,
      entity_id,
      payload_hash,
      payload_json,
      status,
      created_at,
      updated_at
    )
    values (
      v_user_id,
      p_operation_id,
      'soft_delete_club_record',
      p_entity_type,
      p_entity_id,
      v_payload_hash,
      v_payload_json,
      'processing',
      now(),
      now()
    )
    on conflict (user_id, operation_id) do nothing
    returning operation_id into v_claimed_operation_id;

    if v_claimed_operation_id is not null then
      exit;
    end if;

    select *
    into v_existing_operation
    from public.sync_operations
    where user_id = v_user_id
      and operation_id = p_operation_id
    for update;

    if v_existing_operation.operation_type <> 'soft_delete_club_record' then
      raise exception using
        errcode = 'P0001',
        message = 'idempotency_operation_conflict';
    end if;

    if v_existing_operation.payload_hash <> v_payload_hash
       or v_existing_operation.payload_json <> v_payload_json then
      raise exception using
        errcode = 'P0001',
        message = 'idempotency_payload_conflict';
    end if;

    if v_existing_operation.status = 'completed' then
      return coalesce(
        v_existing_operation.result_json,
        jsonb_build_object('ok', true)
      );
    end if;

    raise exception using
      errcode = 'P0001',
      message = 'operation_already_processing';
  end loop;

  if p_entity_type = 'bingo_completion' then
    select version
    into v_actual_version
    from public.club_bingo_completions
    where id = p_entity_id
      and user_id = v_user_id
      and deleted_at is null
    for update;

    if not found then
      raise exception using
        errcode = 'P0001',
        message = 'club_bingo_record_not_found';
    end if;

    if v_actual_version <> p_expected_version then
      raise exception using
        errcode = 'P0001',
        message = 'club_bingo_version_conflict';
    end if;

    update public.club_bingo_completions
    set
      deleted_at = now(),
      updated_at = now(),
      version = version + 1
    where id = p_entity_id
      and user_id = v_user_id
      and deleted_at is null;

  elsif p_entity_type = 'quiz_draft' then
    select version
    into v_actual_version
    from public.club_quiz_drafts
    where id = p_entity_id
      and user_id = v_user_id
      and deleted_at is null
    for update;

    if not found then
      raise exception using
        errcode = 'P0001',
        message = 'club_quiz_draft_not_found';
    end if;

    if v_actual_version <> p_expected_version then
      raise exception using
        errcode = 'P0001',
        message = 'club_quiz_draft_version_conflict';
    end if;

    update public.club_quiz_drafts
    set
      deleted_at = now(),
      updated_at = now(),
      version = version + 1
    where id = p_entity_id
      and user_id = v_user_id
      and deleted_at is null;

  elsif p_entity_type = 'quiz_result' then
    select version
    into v_actual_version
    from public.club_quiz_results
    where id = p_entity_id
      and user_id = v_user_id
      and deleted_at is null
    for update;

    if not found then
      raise exception using
        errcode = 'P0001',
        message = 'club_quiz_result_not_found';
    end if;

    if v_actual_version <> p_expected_version then
      raise exception using
        errcode = 'P0001',
        message = 'club_quiz_result_version_conflict';
    end if;

    update public.club_quiz_results
    set
      deleted_at = now(),
      updated_at = now(),
      version = version + 1
    where id = p_entity_id
      and user_id = v_user_id
      and deleted_at is null;

  else
    select version
    into v_actual_version
    from public.beauty_diary_entries
    where id = p_entity_id
      and user_id = v_user_id
      and deleted_at is null
    for update;

    if not found then
      raise exception using
        errcode = 'P0001',
        message = 'beauty_diary_entry_not_found';
    end if;

    if v_actual_version <> p_expected_version then
      raise exception using
        errcode = 'P0001',
        message = 'beauty_diary_entry_version_conflict';
    end if;

    update public.beauty_diary_entries
    set
      deleted_at = now(),
      updated_at = now(),
      version = version + 1
    where id = p_entity_id
      and user_id = v_user_id
      and deleted_at is null;
  end if;

  update public.sync_operations
  set
    status = 'completed',
    result_json = jsonb_build_object(
      'ok', true,
      'entity_type', p_entity_type,
      'entity_id', p_entity_id,
      'deleted', true
    ),
    completed_at = now(),
    updated_at = now()
  where user_id = v_user_id
    and operation_id = p_operation_id;

  return jsonb_build_object(
    'ok', true,
    'entity_type', p_entity_type,
    'entity_id', p_entity_id,
    'deleted', true
  );
end;
$$;

create or replace function public.soft_delete_shelf_product(
  p_shelf_product_id uuid,
  p_expected_version integer,
  p_operation_id uuid,
  p_client_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_product public.shelf_products%rowtype;
  v_existing_operation public.sync_operations%rowtype;
  v_claimed_operation_id uuid;
  v_payload_json jsonb;
  v_payload_hash text;
  v_affected_routine_ids uuid[];
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'not_authenticated';
  end if;

  if p_shelf_product_id is null or p_operation_id is null then
    raise exception using errcode = '22023', message = 'invalid_arguments';
  end if;

  if p_expected_version is null or p_expected_version < 1 then
    raise exception using errcode = '22023', message = 'invalid_shelf_product_version';
  end if;

  v_payload_json := jsonb_build_object(
    'operation_type', 'soft_delete_shelf_product',
    'shelf_product_id', p_shelf_product_id,
    'expected_version', p_expected_version,
    'client_id', p_client_id
  );

  v_payload_hash :=
    encode(
      extensions.digest(
        convert_to(v_payload_json::text, 'UTF8'),
        'sha256'
      ),
      'hex'
    );

  loop
    v_claimed_operation_id := null;

    insert into public.sync_operations (
      user_id,
      operation_id,
      operation_type,
      entity_type,
      entity_id,
      payload_hash,
      payload_json,
      status,
      created_at,
      updated_at
    )
    values (
      v_user_id,
      p_operation_id,
      'soft_delete_shelf_product',
      'shelf_product',
      p_shelf_product_id,
      v_payload_hash,
      v_payload_json,
      'processing',
      now(),
      now()
    )
    on conflict (user_id, operation_id) do nothing
    returning operation_id into v_claimed_operation_id;

    if v_claimed_operation_id is not null then
      exit;
    end if;

    select *
    into v_existing_operation
    from public.sync_operations
    where user_id = v_user_id
      and operation_id = p_operation_id
    for update;

    if v_existing_operation.operation_type <> 'soft_delete_shelf_product' then
      raise exception using
        errcode = 'P0001',
        message = 'idempotency_operation_conflict';
    end if;

    if v_existing_operation.payload_hash <> v_payload_hash
       or v_existing_operation.payload_json <> v_payload_json then
      raise exception using
        errcode = 'P0001',
        message = 'idempotency_payload_conflict';
    end if;

    if v_existing_operation.status = 'completed' then
      return coalesce(
        v_existing_operation.result_json,
        jsonb_build_object('ok', true)
      );
    end if;

    raise exception using
      errcode = 'P0001',
      message = 'operation_already_processing';
  end loop;

  select *
  into v_product
  from public.shelf_products
  where id = p_shelf_product_id
    and user_id = v_user_id
  for update;

  if not found or v_product.deleted_at is not null then
    raise exception using
      errcode = 'P0001',
      message = 'shelf_product_not_found';
  end if;

  if v_product.version <> p_expected_version then
    raise exception using
      errcode = 'P0001',
      message = 'shelf_product_version_conflict';
  end if;

  update public.shelf_products
  set
    deleted_at = now(),
    updated_at = now(),
    version = version + 1
  where id = p_shelf_product_id
    and user_id = v_user_id
    and deleted_at is null;

  select coalesce(array_agg(distinct rp.routine_id), '{}'::uuid[])
  into v_affected_routine_ids
  from public.routine_products rp
  where rp.shelf_product_id = p_shelf_product_id
    and rp.user_id = v_user_id
    and rp.deleted_at is null;

  update public.routine_products rp
  set
    deleted_at = now(),
    position = null,
    version = version + 1,
    updated_at = now()
  where rp.shelf_product_id = p_shelf_product_id
    and rp.user_id = v_user_id
    and rp.deleted_at is null;

  update public.routines r
  set
    updated_at = now(),
    version = version + 1
  where r.user_id = v_user_id
    and r.deleted_at is null
    and r.id = any(v_affected_routine_ids);

  update public.sync_operations
  set
    status = 'completed',
    result_json = jsonb_build_object(
      'ok', true,
      'shelf_product_id', p_shelf_product_id,
      'shelf_product_version', p_expected_version + 1,
      'deleted', true
    ),
    completed_at = now(),
    updated_at = now()
  where user_id = v_user_id
    and operation_id = p_operation_id;

  return jsonb_build_object(
    'ok', true,
    'shelf_product_id', p_shelf_product_id,
    'shelf_product_version', p_expected_version + 1,
    'deleted', true
  );
end;
$$;

create or replace function public.maintain_sync_record_metadata()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_mutable_changed boolean;
begin
  if new.id is distinct from old.id then
    raise exception using errcode = '42501', message = 'protected_id_update';
  end if;

  if new.user_id is distinct from old.user_id then
    raise exception using errcode = '42501', message = 'protected_user_id_update';
  end if;

  if new.created_at is distinct from old.created_at then
    raise exception using errcode = '42501', message = 'protected_created_at_update';
  end if;

  v_mutable_changed :=
    (to_jsonb(new)
      - 'id'
      - 'user_id'
      - 'created_at'
      - 'updated_at')
    is distinct from
    (to_jsonb(old)
      - 'id'
      - 'user_id'
      - 'created_at'
      - 'updated_at');

  if v_mutable_changed then
    new.updated_at := now();
  else
    new.updated_at := old.updated_at;
  end if;

  return new;
end;
$$;

create or replace function public.maintain_profile_mutation_metadata()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_mutable_changed boolean;
begin
  if new.id is distinct from old.id then
    raise exception using errcode = '42501', message = 'protected_id_update';
  end if;

  if new.created_at is distinct from old.created_at then
    raise exception using errcode = '42501', message = 'protected_created_at_update';
  end if;

  v_mutable_changed :=
    (to_jsonb(new)
      - 'id'
      - 'created_at'
      - 'updated_at')
    is distinct from
    (to_jsonb(old)
      - 'id'
      - 'created_at'
      - 'updated_at');

  if v_mutable_changed then
    new.updated_at := now();

    if new.version is not distinct from old.version then
      new.version := old.version + 1;
    end if;
  else
    new.updated_at := old.updated_at;
    new.version := old.version;
  end if;

  return new;
end;
$$;

create or replace function public.maintain_sync_state_metadata()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_mutable_changed boolean;
begin
  if new.id is distinct from old.id then
    raise exception using errcode = '42501', message = 'protected_id_update';
  end if;

  if new.user_id is distinct from old.user_id then
    raise exception using errcode = '42501', message = 'protected_user_id_update';
  end if;

  v_mutable_changed :=
    (to_jsonb(new)
      - 'id'
      - 'user_id'
      - 'updated_at')
    is distinct from
    (to_jsonb(old)
      - 'id'
      - 'user_id'
      - 'updated_at');

  if v_mutable_changed then
    new.updated_at := now();
  else
    new.updated_at := old.updated_at;
  end if;

  return new;
end;
$$;

create trigger profiles_mutation_metadata
before update on public.profiles
for each row execute function public.maintain_profile_mutation_metadata();

create trigger shelf_products_mutation_metadata
before update on public.shelf_products
for each row execute function public.maintain_mutable_record_metadata();

create trigger shelf_ingredients_mutation_metadata
before update on public.shelf_product_ingredients
for each row execute function public.maintain_mutable_record_metadata();

create trigger beauty_profiles_mutation_metadata
before update on public.beauty_profiles
for each row execute function public.maintain_mutable_record_metadata();

create trigger bingo_mutation_metadata
before update on public.club_bingo_completions
for each row execute function public.maintain_mutable_record_metadata();

create trigger quiz_drafts_mutation_metadata
before update on public.club_quiz_drafts
for each row execute function public.maintain_mutable_record_metadata();

create trigger quiz_results_mutation_metadata
before update on public.club_quiz_results
for each row execute function public.maintain_mutable_record_metadata();

create trigger diary_mutation_metadata
before update on public.beauty_diary_entries
for each row execute function public.maintain_mutable_record_metadata();

create trigger sync_devices_mutation_metadata
before update on public.sync_devices
for each row execute function public.maintain_sync_record_metadata();

create trigger sync_state_mutation_metadata
before update on public.sync_state
for each row execute function public.maintain_sync_state_metadata();

create or replace function public.start_migration(
  p_migration_id uuid,
  p_source_key text,
  p_source_schema_version text,
  p_source_origin text,
  p_export_hash text,
  p_local_record_count integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_run public.migration_runs%rowtype;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'not_authenticated';
  end if;

  if p_migration_id is null
     or btrim(coalesce(p_source_key,'')) = ''
     or btrim(coalesce(p_source_origin,'')) = ''
     or p_export_hash is null
     or char_length(p_export_hash) <> 64
     or p_export_hash !~ '^[0-9a-f]{64}$' then
    raise exception using errcode = '22023', message = 'invalid_migration_arguments';
  end if;

  select *
  into v_run
  from public.migration_runs
  where user_id = v_user_id
    and migration_id = p_migration_id
  for update;

  if found then
    if v_run.source_key <> p_source_key
       or v_run.export_hash <> p_export_hash
       or v_run.source_schema_version is distinct from p_source_schema_version
       or v_run.source_origin <> p_source_origin
       or v_run.local_record_count is distinct from p_local_record_count then
      raise exception using
        errcode = 'P0001',
        message = 'migration_identity_conflict';
    end if;
    return v_run.id;
  end if;

  insert into public.migration_runs (
    id,
    user_id,
    migration_id,
    source_key,
    source_schema_version,
    source_origin,
    export_hash,
    status,
    local_record_count,
    confirmed_record_count,
    started_at
  )
  values (
    gen_random_uuid(),
    v_user_id,
    p_migration_id,
    p_source_key,
    p_source_schema_version,
    p_source_origin,
    p_export_hash,
    'started',
    p_local_record_count,
    0,
    now()
  )
  returning id into v_run.id;

  return v_run.id;
end;
$$;

create or replace function public.confirm_migration_item(
  p_migration_run_id uuid,
  p_entity_type text,
  p_source_entity_key text,
  p_cloud_entity_id uuid,
  p_payload_hash text,
  p_status text,
  p_error text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_run public.migration_runs%rowtype;
  v_existing_item public.migration_items%rowtype;
  v_item_id uuid;
  v_claimed_item_id uuid;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'not_authenticated';
  end if;

  if p_migration_run_id is null
     or coalesce(btrim(p_entity_type),'') = ''
     or coalesce(btrim(p_source_entity_key),'') = ''
     or p_payload_hash is null
     or char_length(p_payload_hash) <> 64
     or p_payload_hash !~ '^[0-9a-f]{64}$'
     or p_status not in ('pending','processing','confirmed','failed','conflict') then
    raise exception using errcode = '22023', message = 'invalid_migration_item';
  end if;

  select *
  into v_run
  from public.migration_runs
  where id = p_migration_run_id
    and user_id = v_user_id
  for update;

  if not found then
    raise exception using
      errcode = 'P0001',
      message = 'migration_run_not_found';
  end if;

  if p_status = 'confirmed' and p_cloud_entity_id is null then
    raise exception using
      errcode = '22023',
      message = 'cloud_entity_id_required';
  end if;

  if p_status = 'confirmed' then
    if p_entity_type = 'shelf_product'
       and not exists (
         select 1 from public.shelf_products
         where id = p_cloud_entity_id
           and user_id = v_user_id
       ) then
      raise exception using errcode = 'P0001', message = 'shelf_product_readback_failed';
    end if;

    if p_entity_type = 'routine'
       and not exists (
         select 1 from public.routines
         where id = p_cloud_entity_id
           and user_id = v_user_id
       ) then
      raise exception using errcode = 'P0001', message = 'routine_readback_failed';
    end if;

    if p_entity_type = 'beauty_profile'
       and not exists (
         select 1 from public.beauty_profiles
         where id = p_cloud_entity_id
           and user_id = v_user_id
       ) then
      raise exception using errcode = 'P0001', message = 'beauty_profile_readback_failed';
    end if;

    if p_entity_type = 'diary_entry'
       and not exists (
         select 1 from public.beauty_diary_entries
         where id = p_cloud_entity_id
           and user_id = v_user_id
       ) then
      raise exception using errcode = 'P0001', message = 'diary_readback_failed';
    end if;

    if p_entity_type = 'club_bingo'
       and not exists (
         select 1 from public.club_bingo_completions
         where id = p_cloud_entity_id
           and user_id = v_user_id
       ) then
      raise exception using errcode = 'P0001', message = 'club_bingo_readback_failed';
    end if;

    if p_entity_type = 'club_quiz_draft'
       and not exists (
         select 1 from public.club_quiz_drafts
         where id = p_cloud_entity_id
           and user_id = v_user_id
       ) then
      raise exception using errcode = 'P0001', message = 'club_quiz_draft_readback_failed';
    end if;

    if p_entity_type = 'club_quiz_result'
       and not exists (
         select 1 from public.club_quiz_results
         where id = p_cloud_entity_id
           and user_id = v_user_id
       ) then
      raise exception using errcode = 'P0001', message = 'club_quiz_result_readback_failed';
    end if;
  end if;

  select *
  into v_existing_item
  from public.migration_items
  where migration_run_id = p_migration_run_id
    and entity_type = p_entity_type
    and source_entity_key = p_source_entity_key
  for update;

  if found then
    if v_existing_item.payload_hash is distinct from p_payload_hash then
      raise exception using
        errcode = 'P0001',
        message = 'migration_item_payload_conflict';
    end if;

    if v_existing_item.status = 'confirmed' then
      if p_status <> 'confirmed'
         or v_existing_item.cloud_entity_id is distinct from p_cloud_entity_id then
        raise exception using
          errcode = 'P0001',
          message = 'migration_item_confirmed_identity_conflict';
      end if;

      return v_existing_item.id;
    end if;

    if v_existing_item.status = p_status
       and v_existing_item.cloud_entity_id is not distinct from p_cloud_entity_id
       and v_existing_item.last_error is not distinct from p_error then
      return v_existing_item.id;
    end if;

    update public.migration_items
    set
      cloud_entity_id =
        case
          when p_status = 'confirmed' then p_cloud_entity_id
          else public.migration_items.cloud_entity_id
        end,
      status = p_status,
      attempt_count = attempt_count + 1,
      last_error = p_error,
      uploaded_at =
        case
          when p_status in ('confirmed','failed','conflict')
            then coalesce(public.migration_items.uploaded_at, now())
          else public.migration_items.uploaded_at
        end,
      confirmed_at =
        case
          when p_status = 'confirmed'
            then coalesce(public.migration_items.confirmed_at, now())
          else public.migration_items.confirmed_at
        end,
      updated_at = now()
    where id = v_existing_item.id;

    return v_existing_item.id;
  end if;

  insert into public.migration_items (
    id,
    migration_run_id,
    user_id,
    entity_type,
    source_entity_key,
    cloud_entity_id,
    idempotency_key,
    payload_hash,
    status,
    attempt_count,
    last_error,
    uploaded_at,
    confirmed_at,
    created_at,
    updated_at
  )
  values (
    gen_random_uuid(),
    p_migration_run_id,
    v_user_id,
    p_entity_type,
    p_source_entity_key,
    p_cloud_entity_id,
    encode(
      extensions.digest(
        convert_to(
          jsonb_build_object(
            'migration_run_id', p_migration_run_id,
            'entity_type', p_entity_type,
            'source_entity_key', p_source_entity_key
          )::text,
          'UTF8'
        ),
        'sha256'
      ),
      'hex'
    ),
    p_payload_hash,
    p_status,
    1,
    p_error,
    case
      when p_status in ('confirmed','failed','conflict') then now()
      else null
    end,
    case when p_status = 'confirmed' then now() else null end,
    now(),
    now()
  )
  on conflict (migration_run_id, entity_type, source_entity_key)
  do nothing
  returning id into v_claimed_item_id;

  if v_claimed_item_id is not null then
    return v_claimed_item_id;
  end if;

  select *
  into v_existing_item
  from public.migration_items
  where migration_run_id = p_migration_run_id
    and entity_type = p_entity_type
    and source_entity_key = p_source_entity_key
  for update;

  if not found then
    raise exception using
      errcode = 'P0001',
      message = 'migration_item_creation_conflict';
  end if;

  if v_existing_item.payload_hash is distinct from p_payload_hash then
    raise exception using
      errcode = 'P0001',
      message = 'migration_item_payload_conflict';
  end if;

  if v_existing_item.status = 'confirmed' then
    if p_status <> 'confirmed'
       or v_existing_item.cloud_entity_id is distinct from p_cloud_entity_id then
      raise exception using
        errcode = 'P0001',
        message = 'migration_item_confirmed_identity_conflict';
    end if;

    return v_existing_item.id;
  end if;

  if v_existing_item.status = p_status
     and v_existing_item.cloud_entity_id is not distinct from p_cloud_entity_id
     and v_existing_item.last_error is not distinct from p_error then
    return v_existing_item.id;
  end if;

  update public.migration_items
  set
    cloud_entity_id =
      case
        when p_status = 'confirmed' then p_cloud_entity_id
        else public.migration_items.cloud_entity_id
      end,
    status = p_status,
    attempt_count = attempt_count + 1,
    last_error = p_error,
    uploaded_at =
      case
        when p_status in ('confirmed','failed','conflict')
          then coalesce(public.migration_items.uploaded_at, now())
        else public.migration_items.uploaded_at
      end,
    confirmed_at =
      case
        when p_status = 'confirmed'
          then coalesce(public.migration_items.confirmed_at, now())
        else public.migration_items.confirmed_at
      end,
    updated_at = now()
  where id = v_existing_item.id;

  return v_existing_item.id;
end;
$$;

create or replace function public.complete_migration(
  p_migration_run_id uuid,
  p_confirmed_record_count integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_run public.migration_runs%rowtype;
  v_unconfirmed_count integer;
  v_confirmed_count integer;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'not_authenticated';
  end if;

  select *
  into v_run
  from public.migration_runs
  where id = p_migration_run_id
    and user_id = v_user_id
  for update;

  if not found then
    raise exception using
      errcode = 'P0001',
      message = 'migration_run_not_found';
  end if;

  select count(*)
  into v_unconfirmed_count
  from public.migration_items
  where migration_run_id = p_migration_run_id
    and status <> 'confirmed';

  if v_unconfirmed_count > 0 then
    raise exception using
      errcode = 'P0001',
      message = 'migration_items_not_confirmed';
  end if;

  select count(*)
  into v_confirmed_count
  from public.migration_items
  where migration_run_id = p_migration_run_id
    and status = 'confirmed';

  if p_confirmed_record_count is not null
     and p_confirmed_record_count <> v_confirmed_count then
    raise exception using
      errcode = 'P0001',
      message = 'migration_confirmed_count_mismatch';
  end if;

  if v_run.status = 'completed' then
    if v_run.confirmed_record_count is distinct from v_confirmed_count then
      raise exception using
        errcode = 'P0001',
        message = 'migration_completion_conflict';
    end if;

    return p_migration_run_id;
  end if;

  update public.migration_runs
  set
    status = 'completed',
    confirmed_record_count = v_confirmed_count,
    confirmed_at = now()
  where id = p_migration_run_id
    and user_id = v_user_id;

  return p_migration_run_id;
end;
$$;

alter table public.profiles enable row level security;
alter table public.shelf_products enable row level security;
alter table public.shelf_product_ingredients enable row level security;
alter table public.routines enable row level security;
alter table public.routine_products enable row level security;
alter table public.beauty_profiles enable row level security;
alter table public.club_bingo_completions enable row level security;
alter table public.club_quiz_drafts enable row level security;
alter table public.club_quiz_results enable row level security;
alter table public.beauty_diary_entries enable row level security;
alter table public.sync_devices enable row level security;
alter table public.sync_state enable row level security;
alter table public.sync_operations enable row level security;
alter table public.migration_runs enable row level security;
alter table public.migration_items enable row level security;

create policy profiles_select_own
on public.profiles for select
using (auth.uid() = id);

create policy profiles_insert_own
on public.profiles for insert
with check (auth.uid() = id);

create policy profiles_update_own
on public.profiles for update
using (auth.uid() = id)
with check (auth.uid() = id);

create policy shelf_select_own
on public.shelf_products for select
using (auth.uid() = user_id);

create policy shelf_insert_own
on public.shelf_products for insert
with check (auth.uid() = user_id);

create policy shelf_update_own
on public.shelf_products for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy shelf_ingredient_owner
on public.shelf_product_ingredients
for all
using (
  auth.uid() = user_id
  and exists (
    select 1
    from public.shelf_products sp
    where sp.id = shelf_product_id
      and sp.user_id = auth.uid()
  )
)
with check (
  auth.uid() = user_id
  and exists (
    select 1
    from public.shelf_products sp
    where sp.id = shelf_product_id
      and sp.user_id = auth.uid()
  )
);

create policy routines_select_own
on public.routines for select
using (auth.uid() = user_id);

create policy routine_products_select_own
on public.routine_products
for select
using (
  auth.uid() = user_id
  and exists (
    select 1
    from public.routines r
    where r.id = routine_id
      and r.user_id = auth.uid()
  )
  and exists (
    select 1
    from public.shelf_products sp
    where sp.id = shelf_product_id
      and sp.user_id = auth.uid()
  )
);

create policy beauty_profiles_select_own
on public.beauty_profiles for select
using (auth.uid() = user_id);

create policy beauty_profiles_insert_own
on public.beauty_profiles for insert
with check (auth.uid() = user_id);

create policy beauty_profiles_update_own
on public.beauty_profiles for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy bingo_select_own
on public.club_bingo_completions for select
using (auth.uid() = user_id);

create policy bingo_insert_own
on public.club_bingo_completions for insert
with check (auth.uid() = user_id);

create policy bingo_update_own
on public.club_bingo_completions for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy quiz_drafts_select_own
on public.club_quiz_drafts for select
using (auth.uid() = user_id);

create policy quiz_drafts_insert_own
on public.club_quiz_drafts for insert
with check (auth.uid() = user_id);

create policy quiz_drafts_update_own
on public.club_quiz_drafts for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy quiz_results_select_own
on public.club_quiz_results for select
using (auth.uid() = user_id);

create policy quiz_results_insert_own
on public.club_quiz_results for insert
with check (auth.uid() = user_id);

create policy diary_select_own
on public.beauty_diary_entries for select
using (auth.uid() = user_id);

create policy diary_insert_own
on public.beauty_diary_entries for insert
with check (auth.uid() = user_id);

create policy diary_update_own
on public.beauty_diary_entries for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy diary_delete_own
on public.beauty_diary_entries for delete
using (auth.uid() = user_id);

create policy sync_devices_select_own
on public.sync_devices for select
using (auth.uid() = user_id);

create policy sync_devices_insert_own
on public.sync_devices for insert
with check (auth.uid() = user_id);

create policy sync_devices_update_own
on public.sync_devices for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy sync_devices_delete_own
on public.sync_devices for delete
using (auth.uid() = user_id);

create policy sync_state_select_own
on public.sync_state for select
using (auth.uid() = user_id);

create policy sync_state_insert_own
on public.sync_state for insert
with check (auth.uid() = user_id);

create policy sync_state_update_own
on public.sync_state for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy sync_state_delete_own
on public.sync_state for delete
using (auth.uid() = user_id);

create policy migration_runs_select_own
on public.migration_runs for select
using (auth.uid() = user_id);

create policy migration_items_select_own
on public.migration_items
for select
using (
  exists (
    select 1
    from public.migration_runs mr
    where mr.id = migration_run_id
      and mr.user_id = auth.uid()
  )
);

grant usage on schema public to anon, authenticated;

revoke all on table public.profiles from anon, authenticated;
revoke all on table public.shelf_products from anon, authenticated;
revoke all on table public.shelf_product_ingredients from anon, authenticated;
revoke all on table public.routines from anon, authenticated;
revoke all on table public.routine_products from anon, authenticated;
revoke all on table public.beauty_profiles from anon, authenticated;
revoke all on table public.club_bingo_completions from anon, authenticated;
revoke all on table public.club_quiz_drafts from anon, authenticated;
revoke all on table public.club_quiz_results from anon, authenticated;
revoke all on table public.beauty_diary_entries from anon, authenticated;
revoke all on table public.sync_devices from anon, authenticated;
revoke all on table public.sync_state from anon, authenticated;
revoke all on table public.sync_operations from anon, authenticated;
revoke all on table public.migration_runs from anon, authenticated;
revoke all on table public.migration_items from anon, authenticated;

grant select
on public.profiles
to authenticated;

grant insert (
  id, display_name, locale, time_zone,
  onboarding_completed, onboarding_completed_at
) on public.profiles to authenticated;

grant update (
  display_name, locale, time_zone,
  onboarding_completed, onboarding_completed_at
) on public.profiles to authenticated;

grant select
on public.shelf_products
to authenticated;

grant insert (
  id, client_id, name, brand, category, product_type,
  quantity, barcode, image_url
) on public.shelf_products to authenticated;

grant update (
  client_id, name, brand, category, product_type,
  quantity, barcode, image_url
) on public.shelf_products to authenticated;

grant select
on public.shelf_product_ingredients
to authenticated;

grant insert (
  id, shelf_product_id, ingredient_text
) on public.shelf_product_ingredients to authenticated;

grant update (
  ingredient_text
) on public.shelf_product_ingredients to authenticated;

grant select
on public.routines
to authenticated;

grant select
on public.routine_products
to authenticated;

grant select
on public.beauty_profiles
to authenticated;

grant insert (
  id, ritual_pace, texture, beauty_mood, discovery_style,
  routine_style, preferred_edit_type, free_text_preferences,
  onboarding_completed, onboarding_completed_at
) on public.beauty_profiles to authenticated;

grant update (
  ritual_pace, texture, beauty_mood, discovery_style,
  routine_style, preferred_edit_type, free_text_preferences,
  onboarding_completed, onboarding_completed_at
) on public.beauty_profiles to authenticated;

grant select
on public.club_bingo_completions
to authenticated;

grant insert (
  id, challenge_id, week, completed_at
) on public.club_bingo_completions to authenticated;

grant update (
  completed_at
) on public.club_bingo_completions to authenticated;

grant select
on public.club_quiz_drafts
to authenticated;

grant insert (
  id, quiz_id, client_id, answers
) on public.club_quiz_drafts to authenticated;

grant update (
  client_id, answers
) on public.club_quiz_drafts to authenticated;

grant select
on public.club_quiz_results
to authenticated;

grant insert (
  id, client_id, quiz_id, result_id, answers, completed_at
) on public.club_quiz_results to authenticated;

grant select, delete
on public.beauty_diary_entries
to authenticated;

grant insert (
  id, client_id, kind, title, notes, shelf_product_id,
  product_name_snapshot, rating
) on public.beauty_diary_entries to authenticated;

grant update (
  kind, title, notes, shelf_product_id,
  product_name_snapshot, rating
) on public.beauty_diary_entries to authenticated;

grant select, delete
on public.sync_devices
to authenticated;

grant insert (
  id, device_id, platform, last_seen_at
) on public.sync_devices to authenticated;

grant update (
  platform, last_seen_at
) on public.sync_devices to authenticated;

grant select, delete
on public.sync_state
to authenticated;

grant insert (
  id, device_id, entity_type, cursor,
  last_successful_sync_at, last_attempt_at, last_error
) on public.sync_state to authenticated;

grant update (
  cursor, last_successful_sync_at,
  last_attempt_at, last_error
) on public.sync_state to authenticated;

grant select
on public.migration_runs
to authenticated;

grant select
on public.migration_items
to authenticated;

create or replace function public.soft_delete_routine(
  p_routine_id uuid,
  p_expected_version integer,
  p_operation_id uuid,
  p_client_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_routine public.routines%rowtype;
  v_existing_operation public.sync_operations%rowtype;
  v_claimed_operation_id uuid;
  v_payload_json jsonb;
  v_payload_hash text;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'not_authenticated';
  end if;

  if p_routine_id is null or p_operation_id is null then
    raise exception using errcode = '22023', message = 'invalid_arguments';
  end if;

  if p_expected_version is null or p_expected_version < 1 then
    raise exception using errcode = '22023', message = 'invalid_routine_version';
  end if;

  v_payload_json := jsonb_build_object(
    'operation_type', 'soft_delete_routine',
    'routine_id', p_routine_id,
    'expected_version', p_expected_version,
    'client_id', p_client_id
  );

  v_payload_hash :=
    encode(
      extensions.digest(
        convert_to(v_payload_json::text, 'UTF8'),
        'sha256'
      ),
      'hex'
    );

  loop
    v_claimed_operation_id := null;

    insert into public.sync_operations (
      user_id,
      operation_id,
      operation_type,
      entity_type,
      entity_id,
      payload_hash,
      payload_json,
      status,
      created_at,
      updated_at
    )
    values (
      v_user_id,
      p_operation_id,
      'soft_delete_routine',
      'routine',
      p_routine_id,
      v_payload_hash,
      v_payload_json,
      'processing',
      now(),
      now()
    )
    on conflict (user_id, operation_id) do nothing
    returning operation_id into v_claimed_operation_id;

    if v_claimed_operation_id is not null then
      exit;
    end if;

    select *
    into v_existing_operation
    from public.sync_operations
    where user_id = v_user_id
      and operation_id = p_operation_id
    for update;

    if v_existing_operation.operation_id is not null then
      if v_existing_operation.operation_type <> 'soft_delete_routine' then
        raise exception using
          errcode = 'P0001',
          message = 'idempotency_operation_conflict';
      end if;

      if v_existing_operation.payload_hash <> v_payload_hash
         or v_existing_operation.payload_json <> v_payload_json then
        raise exception using
          errcode = 'P0001',
          message = 'idempotency_payload_conflict';
      end if;

      if v_existing_operation.status = 'completed' then
        return coalesce(
          v_existing_operation.result_json,
          jsonb_build_object('ok', true)
        );
      end if;

      raise exception using
        errcode = 'P0001',
        message = 'operation_already_processing';
    end if;
  end loop;

  select *
  into v_routine
  from public.routines
  where id = p_routine_id
    and user_id = v_user_id
  for update;

  if not found or v_routine.deleted_at is not null then
    raise exception using
      errcode = 'P0001',
      message = 'routine_not_found';
  end if;

  if v_routine.version <> p_expected_version then
    raise exception using
      errcode = 'P0001',
      message = 'routine_version_conflict';
  end if;

  update public.routines
  set
    deleted_at = now(),
    updated_at = now(),
    version = version + 1
  where id = p_routine_id
    and user_id = v_user_id
    and deleted_at is null;

  update public.routine_products
  set
    deleted_at = now(),
    position = null,
    version = version + 1,
    updated_at = now()
  where routine_id = p_routine_id
    and user_id = v_user_id
    and deleted_at is null;

  update public.sync_operations
  set
    status = 'completed',
    result_json = jsonb_build_object(
      'ok', true,
      'routine_id', p_routine_id,
      'deleted', true,
      'routine_version', p_expected_version + 1
    ),
    completed_at = now(),
    updated_at = now()
  where user_id = v_user_id
    and operation_id = p_operation_id;

  return jsonb_build_object(
    'ok', true,
    'routine_id', p_routine_id,
    'deleted', true,
    'routine_version', p_expected_version + 1
  );
end;
$$;

create trigger beauty_diary_product_validation
before insert or update of shelf_product_id, user_id
on public.beauty_diary_entries
for each row
execute function public.validate_beauty_diary_product();

create or replace function public.replace_routine_product_order(
  p_routine_id uuid,
  p_name text,
  p_time text,
  p_expected_version integer,
  p_shelf_product_ids uuid[],
  p_operation_id uuid,
  p_client_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_routine public.routines%rowtype;
  v_existing_operation public.sync_operations%rowtype;
  v_claimed_operation_id uuid;
  v_payload_json jsonb;
  v_payload_hash text;
  v_array_count integer;
  v_distinct_count integer;
  v_active_product_count integer;
  v_next_routine_version integer;
  v_result_updated_at timestamptz;
  v_routine_changed boolean := false;
  v_is_new_routine boolean := false;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'not_authenticated';
  end if;

  if p_routine_id is null then
    raise exception using errcode = '22023', message = 'routine_id_required';
  end if;

  if p_operation_id is null then
    raise exception using errcode = '22023', message = 'operation_id_required';
  end if;

  if p_name is null or char_length(btrim(p_name)) = 0 then
    raise exception using errcode = '22023', message = 'routine_name_required';
  end if;

  if p_time is null or p_time not in ('Morning','Evening','Anytime') then
    raise exception using errcode = '22023', message = 'invalid_routine_time';
  end if;

  if p_shelf_product_ids is null then
    raise exception using errcode = '22023', message = 'routine_products_required';
  end if;

  v_array_count := coalesce(cardinality(p_shelf_product_ids), 0);

  if v_array_count > 500 then
    raise exception using errcode = '22023', message = 'routine_too_large';
  end if;

  if exists (
    select 1
    from unnest(p_shelf_product_ids) u(shelf_product_id)
    where u.shelf_product_id is null
  ) then
    raise exception using errcode = '22023', message = 'null_shelf_product';
  end if;

  select count(distinct u.shelf_product_id)
  into v_distinct_count
  from unnest(p_shelf_product_ids) u(shelf_product_id);

  if v_distinct_count <> v_array_count then
    raise exception using errcode = '22023', message = 'duplicate_shelf_product';
  end if;

  v_payload_json := jsonb_build_object(
    'operation_type', 'replace_routine_product_order',
    'routine_id', p_routine_id,
    'name', btrim(p_name),
    'time', p_time,
    'expected_version', p_expected_version,
    'product_ids', to_jsonb(p_shelf_product_ids),
    'client_id', p_client_id
  );

  v_payload_hash :=
    encode(
      extensions.digest(
        convert_to(v_payload_json::text, 'UTF8'),
        'sha256'
      ),
      'hex'
    );

  loop
    v_claimed_operation_id := null;

    insert into public.sync_operations (
      user_id,
      operation_id,
      operation_type,
      entity_type,
      entity_id,
      payload_hash,
      payload_json,
      status,
      created_at,
      updated_at
    )
    values (
      v_user_id,
      p_operation_id,
      'replace_routine_product_order',
      'routine',
      p_routine_id,
      v_payload_hash,
      v_payload_json,
      'processing',
      now(),
      now()
    )
    on conflict (user_id, operation_id) do nothing
    returning operation_id into v_claimed_operation_id;

    if v_claimed_operation_id is not null then
      exit;
    end if;

    select *
    into v_existing_operation
    from public.sync_operations
    where user_id = v_user_id
      and operation_id = p_operation_id
    for update;

    if v_existing_operation.operation_id is not null then
      if v_existing_operation.operation_type <> 'replace_routine_product_order' then
        raise exception using
          errcode = 'P0001',
          message = 'idempotency_operation_conflict';
      end if;

      if v_existing_operation.payload_hash <> v_payload_hash
         or v_existing_operation.payload_json <> v_payload_json then
        raise exception using
          errcode = 'P0001',
          message = 'idempotency_payload_conflict';
      end if;

      if v_existing_operation.status = 'completed' then
        return coalesce(
          v_existing_operation.result_json,
          jsonb_build_object('ok', true)
        );
      end if;

      raise exception using
        errcode = 'P0001',
        message = 'operation_already_processing';
    end if;
  end loop;

  select *
  into v_routine
  from public.routines
  where id = p_routine_id
    and user_id = v_user_id
  for update;

  if found then
    v_is_new_routine := false;

    if v_routine.deleted_at is not null then
      raise exception using
        errcode = 'P0001',
        message = 'routine_deleted';
    end if;

    if p_expected_version is null then
      raise exception using
        errcode = '22023',
        message = 'routine_expected_version_required';
    end if;

    if v_routine.version <> p_expected_version then
      raise exception using
        errcode = 'P0001',
        message = 'routine_version_conflict';
    end if;

  else
    v_is_new_routine := true;

    if p_expected_version is not null then
      raise exception using
        errcode = 'P0001',
        message = 'routine_not_found';
    end if;

    if p_client_id is null or char_length(p_client_id) = 0 then
      raise exception using
        errcode = '22023',
        message = 'routine_client_id_required';
    end if;

    if exists (
      select 1
      from public.routines r
      where r.id = p_routine_id
    ) then
      raise exception using
        errcode = 'P0001',
        message = 'routine_owner_conflict';
    end if;

    insert into public.routines (
      id,
      user_id,
      client_id,
      name,
      time,
      created_at,
      updated_at,
      version,
      deleted_at
    )
    values (
      p_routine_id,
      v_user_id,
      p_client_id,
      btrim(p_name),
      p_time,
      now(),
      now(),
      1,
      null
    );

    select *
    into v_routine
    from public.routines
    where id = p_routine_id
      and user_id = v_user_id;
  end if;

  perform sp.id
  from public.shelf_products sp
  join unnest(p_shelf_product_ids) u(shelf_product_id)
    on u.shelf_product_id = sp.id
  where sp.user_id = v_user_id
  order by sp.id
  for update of sp;

  select count(*)
  into v_active_product_count
  from unnest(p_shelf_product_ids) u(shelf_product_id)
  join public.shelf_products sp
    on sp.id = u.shelf_product_id
   and sp.user_id = v_user_id
   and sp.deleted_at is null;

  if v_active_product_count <> v_array_count then
    raise exception using
      errcode = 'P0001',
      message = 'cross_user_deleted_or_missing_shelf_product';
  end if;

  if not v_is_new_routine then
    v_routine_changed :=
      v_routine.name is distinct from btrim(p_name)
      or v_routine.time is distinct from p_time
      or exists (
        select 1
        from public.routine_products rp
        where rp.routine_id = p_routine_id
          and rp.user_id = v_user_id
          and rp.deleted_at is null
          and rp.shelf_product_id not in (
            select u.shelf_product_id
            from unnest(p_shelf_product_ids) u(shelf_product_id)
          )
      )
      or exists (
        select 1
        from unnest(p_shelf_product_ids) with ordinality
          u(shelf_product_id, ord)
        left join public.routine_products rp
          on rp.routine_id = p_routine_id
         and rp.user_id = v_user_id
         and rp.shelf_product_id = u.shelf_product_id
         and rp.deleted_at is null
        where rp.shelf_product_id is null
           or rp.position is distinct from u.ord::integer
      );
  end if;

  if v_is_new_routine then
    v_next_routine_version := 1;
  elsif v_routine_changed then
    v_next_routine_version := v_routine.version + 1;
  else
    v_next_routine_version := v_routine.version;
  end if;

  if v_routine_changed then
    update public.routines
    set
      name = btrim(p_name),
      time = p_time,
      updated_at = now(),
      version = v_next_routine_version
    where id = p_routine_id
      and user_id = v_user_id
      and deleted_at is null;
  end if;

  update public.routine_products rp
  set
    deleted_at = now(),
    position = null,
    version = rp.version + 1,
    updated_at = now()
  where rp.routine_id = p_routine_id
    and rp.user_id = v_user_id
    and rp.deleted_at is null
    and not exists (
      select 1
      from unnest(p_shelf_product_ids) u(shelf_product_id)
      where u.shelf_product_id = rp.shelf_product_id
    );

  insert into public.routine_products (
    routine_id,
    shelf_product_id,
    user_id,
    position,
    created_at,
    updated_at,
    version,
    deleted_at
  )
  select
    p_routine_id,
    u.shelf_product_id,
    v_user_id,
    u.ord::integer,
    now(),
    now(),
    1,
    null
  from unnest(p_shelf_product_ids) with ordinality
    u(shelf_product_id, ord)
  where not exists (
    select 1
    from public.routine_products rp
    where rp.routine_id = p_routine_id
      and rp.user_id = v_user_id
      and rp.shelf_product_id = u.shelf_product_id
  );

  update public.routine_products rp
  set
    position = u.ord::integer,
    deleted_at = null,
    version =
      case
        when rp.deleted_at is not null
          or rp.position is distinct from u.ord::integer
        then rp.version + 1
        else rp.version
      end,
    updated_at =
      case
        when rp.deleted_at is not null
          or rp.position is distinct from u.ord::integer
        then now()
        else rp.updated_at
      end
  from unnest(p_shelf_product_ids) with ordinality
    u(shelf_product_id, ord)
  where rp.routine_id = p_routine_id
    and rp.user_id = v_user_id
    and rp.shelf_product_id = u.shelf_product_id
    and (
      rp.deleted_at is not null
      or rp.position is distinct from u.ord::integer
    );

  select r.version, r.updated_at
  into v_next_routine_version, v_result_updated_at
  from public.routines r
  where r.id = p_routine_id
    and r.user_id = v_user_id;

  update public.sync_operations
  set
    status = 'completed',
    result_json = jsonb_build_object(
      'ok', true,
      'routine_id', p_routine_id,
      'routine_version', v_next_routine_version,
      'routine_updated_at', v_result_updated_at,
      'position_count', v_array_count
    ),
    completed_at = now(),
    updated_at = now()
  where user_id = v_user_id
    and operation_id = p_operation_id;

  return jsonb_build_object(
    'ok', true,
    'routine_id', p_routine_id,
    'routine_version', v_next_routine_version,
    'routine_updated_at', v_result_updated_at,
    'position_count', v_array_count
  );
end;
$$;

alter function public.validate_beauty_diary_product()
  owner to postgres;

alter function public.maintain_mutable_record_metadata()
  owner to postgres;

alter function public.maintain_sync_record_metadata()
  owner to postgres;

alter function public.start_migration(
  uuid, text, text, text, text, integer
) owner to postgres;

alter function public.confirm_migration_item(
  uuid, text, text, uuid, text, text, text
) owner to postgres;

alter function public.complete_migration(
  uuid, integer
) owner to postgres;

alter function public.soft_delete_shelf_product(
  uuid, integer, uuid, text
) owner to postgres;

alter function public.soft_delete_club_record(
  text, uuid, integer, uuid, text
) owner to postgres;

alter function public.soft_delete_routine(
  uuid, integer, uuid, text
) owner to postgres;

alter function public.replace_routine_product_order(
  uuid, text, text, integer, uuid[], uuid, text
) owner to postgres;

revoke execute
on function public.validate_beauty_diary_product()
from public, anon;

revoke execute
on function public.start_migration(
  uuid, text, text, text, text, integer
)
from public, anon, authenticated;

revoke execute
on function public.confirm_migration_item(
  uuid, text, text, uuid, text, text, text
)
from public, anon, authenticated;

revoke execute
on function public.complete_migration(
  uuid, integer
)
from public, anon, authenticated;

revoke execute
on function public.soft_delete_shelf_product(
  uuid, integer, uuid, text
)
from public, anon;

revoke execute
on function public.soft_delete_club_record(
  text, uuid, integer, uuid, text
)
from public, anon;

revoke execute
on function public.soft_delete_routine(
  uuid, integer, uuid, text
)
from public, anon;

revoke execute
on function public.replace_routine_product_order(
  uuid, text, text, integer, uuid[], uuid, text
)
from public, anon;

grant execute
on function public.soft_delete_shelf_product(
  uuid, integer, uuid, text
)
to authenticated;

grant execute
on function public.soft_delete_club_record(
  text, uuid, integer, uuid, text
)
to authenticated;

grant execute
on function public.soft_delete_routine(
  uuid, integer, uuid, text
)
to authenticated;

grant execute
on function public.replace_routine_product_order(
  uuid, text, text, integer, uuid[], uuid, text
)
to authenticated;
