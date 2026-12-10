-- Beauty Chemistry Sprint A v3 foundation regression suite.
-- Run with: psql -X -v ON_ERROR_STOP=1 -f test/sprint-a-foundation-regression.sql
-- The script owns an outer transaction and rolls it back at the end.

begin;

insert into auth.users(id)
values
  ('b7000000-0000-4000-8000-000000000001'),
  ('b7000000-0000-4000-8000-000000000002')
on conflict(id) do update set id = excluded.id;

\echo 'TEST profile ownership and isolation'
set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7000000-0000-4000-8000-000000000001', true);
insert into public.profiles(id, display_name)
values ('b7000000-0000-4000-8000-000000000001', 'User One');
reset role;

do $assert$
begin
  if not exists (
    select 1
    from public.profiles
    where id = 'b7000000-0000-4000-8000-000000000001'
  ) then
    raise exception 'profile fixture missing';
  end if;
end;
$assert$;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7000000-0000-4000-8000-000000000001', true);
select id, display_name
from public.profiles
where id = 'b7000000-0000-4000-8000-000000000001';
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7000000-0000-4000-8000-000000000002', true);
do $assert$
begin
  if exists (
    select 1
    from public.profiles
    where id = 'b7000000-0000-4000-8000-000000000001'
  ) then
    raise exception 'cross-user profile visibility';
  end if;
end;
$assert$;
reset role;

\echo 'TEST profile cross-user insert denied'
do $assert$
begin
  execute 'set local role authenticated';
  perform set_config(
    'request.jwt.claim.sub',
    'b7000000-0000-4000-8000-000000000002',
    true
  );
  begin
    execute $sql$
      insert into public.profiles(id, display_name)
      values ('b7000000-0000-4000-8000-000000000001', 'Unauthorized')
    $sql$;
    raise exception 'cross-user profile insert unexpectedly succeeded';
  exception
    when insufficient_privilege or sqlstate '42501' then
      null;
  end;
  execute 'reset role';
end;
$assert$;

\echo 'TEST profile metadata behavior'
select set_config('request.jwt.claim.sub', 'b7000000-0000-4000-8000-000000000001', true);
update public.profiles
set display_name = 'User One Updated'
where id = 'b7000000-0000-4000-8000-000000000001';

do $assert$
declare
  v_version integer;
  v_updated_at timestamptz;
begin
  select version, updated_at
  into v_version, v_updated_at
  from public.profiles
  where id = 'b7000000-0000-4000-8000-000000000001';

  if v_version <> 2 then
    raise exception 'profile mutable update did not increment version';
  end if;
  if v_updated_at is null then
    raise exception 'profile mutable update did not set updated_at';
  end if;
end;
$assert$;

savepoint profile_explicit_version;
update public.profiles
set version = version + 1
where id = 'b7000000-0000-4000-8000-000000000001';
do $assert$
begin
  if (select version
      from public.profiles
      where id = 'b7000000-0000-4000-8000-000000000001') <> 3
  then
    raise exception 'profile explicit version increment was not preserved';
  end if;
end;
$assert$;
rollback to savepoint profile_explicit_version;

savepoint profile_noop;
do $assert$
declare
  v_version integer;
  v_updated_at timestamptz;
begin
  select version, updated_at
  into v_version, v_updated_at
  from public.profiles
  where id = 'b7000000-0000-4000-8000-000000000001';

  update public.profiles
  set display_name = display_name
  where id = 'b7000000-0000-4000-8000-000000000001';

  if (select version
      from public.profiles
      where id = 'b7000000-0000-4000-8000-000000000001') <> v_version
  then
    raise exception 'profile no-op changed version';
  end if;
  if (select updated_at
      from public.profiles
      where id = 'b7000000-0000-4000-8000-000000000001') is distinct from v_updated_at
  then
    raise exception 'profile no-op changed updated_at';
  end if;
end;
$assert$;
rollback to savepoint profile_noop;

\echo 'TEST profile protected identifiers'
do $assert$
begin
  begin
    update public.profiles
    set id = 'b7000000-0000-4000-8000-000000000003'
    where id = 'b7000000-0000-4000-8000-000000000001';
    raise exception 'profile id update unexpectedly succeeded';
  exception
    when sqlstate '42501' then
      if sqlerrm <> 'protected_id_update' then raise; end if;
  end;

  begin
    update public.profiles
    set created_at = '2001-01-01 00:00:00+00'
    where id = 'b7000000-0000-4000-8000-000000000001';
    raise exception 'profile created_at update unexpectedly succeeded';
  exception
    when sqlstate '42501' then
      if sqlerrm <> 'protected_created_at_update' then raise; end if;
  end;
end;
$assert$;

\echo 'TEST anonymous profile access denied'
do $assert$
begin
  execute 'set local role anon';
  perform set_config('request.jwt.claim.sub', '', true);
  begin
    perform count(*) from public.profiles;
    raise exception 'anonymous profile access unexpectedly succeeded';
  exception
    when insufficient_privilege then
      null;
  end;
  execute 'reset role';
end;
$assert$;

\echo 'TEST sync-state metadata'
insert into public.sync_state(id, user_id, device_id, entity_type, cursor)
values (
  'b7000000-0000-4000-8000-000000000011',
  'b7000000-0000-4000-8000-000000000001',
  'test-device',
  'routine',
  'cursor-1'
);

update public.sync_state
set updated_at = '2000-01-01 00:00:00+00'
where id = 'b7000000-0000-4000-8000-000000000011';

update public.sync_state
set cursor = 'cursor-2'
where id = 'b7000000-0000-4000-8000-000000000011';

do $assert$
begin
  if (select cursor
      from public.sync_state
      where id = 'b7000000-0000-4000-8000-000000000011') <> 'cursor-2'
  then
    raise exception 'sync-state mutable update did not persist';
  end if;
  if (select updated_at
      from public.sync_state
      where id = 'b7000000-0000-4000-8000-000000000011') <= '2000-01-02 00:00:00+00'
  then
    raise exception 'sync-state updated_at did not advance';
  end if;
end;
$assert$;

savepoint sync_state_noop;
do $assert$
declare
  v_updated_at timestamptz;
begin
  select updated_at
  into v_updated_at
  from public.sync_state
  where id = 'b7000000-0000-4000-8000-000000000011';

  update public.sync_state
  set cursor = cursor
  where id = 'b7000000-0000-4000-8000-000000000011';

  if (select updated_at
      from public.sync_state
      where id = 'b7000000-0000-4000-8000-000000000011') is distinct from v_updated_at
  then
    raise exception 'sync-state no-op changed updated_at';
  end if;
end;
$assert$;
rollback to savepoint sync_state_noop;

do $assert$
begin
  begin
    update public.sync_state
    set id = 'b7000000-0000-4000-8000-000000000012'
    where id = 'b7000000-0000-4000-8000-000000000011';
    raise exception 'sync-state id update unexpectedly succeeded';
  exception
    when sqlstate '42501' then
      if sqlerrm <> 'protected_id_update' then raise; end if;
  end;

  begin
    update public.sync_state
    set user_id = 'b7000000-0000-4000-8000-000000000002'
    where id = 'b7000000-0000-4000-8000-000000000011';
    raise exception 'sync-state user_id update unexpectedly succeeded';
  exception
    when sqlstate '42501' then
      if sqlerrm <> 'protected_user_id_update' then raise; end if;
  end;
end;
$assert$;

\echo 'TEST shared mutable shelf trigger'
insert into public.shelf_products(id, user_id, name)
values (
  'b7000000-0000-4000-8000-000000000021',
  'b7000000-0000-4000-8000-000000000001',
  'Shared Trigger Shelf'
);
update public.shelf_products
set name = 'Shared Trigger Shelf Updated'
where id = 'b7000000-0000-4000-8000-000000000021';
do $assert$
begin
  if (select version
      from public.shelf_products
      where id = 'b7000000-0000-4000-8000-000000000021') <> 2
  then
    raise exception 'shared mutable shelf trigger did not increment version';
  end if;
end;
$assert$;

\echo 'TEST sync-device metadata'
insert into public.sync_devices(id, user_id, device_id, platform)
values (
  'b7000000-0000-4000-8000-000000000031',
  'b7000000-0000-4000-8000-000000000001',
  'shared-device',
  'ios'
);
update public.sync_devices
set platform = 'android'
where id = 'b7000000-0000-4000-8000-000000000031';
do $assert$
begin
  if (select platform
      from public.sync_devices
      where id = 'b7000000-0000-4000-8000-000000000031') <> 'android'
  then
    raise exception 'sync-device update did not persist';
  end if;
end;
$assert$;

\echo 'TEST migration RPC execute permissions'
do $assert$
begin
  if has_function_privilege(
       'authenticated',
       'public.start_migration(uuid,text,text,text,text,integer)',
       'EXECUTE'
     )
     or has_function_privilege(
       'anon',
       'public.start_migration(uuid,text,text,text,text,integer)',
       'EXECUTE'
     )
  then
    raise exception 'start_migration execute permission unexpectedly granted';
  end if;

  if has_function_privilege(
       'authenticated',
       'public.confirm_migration_item(uuid,text,text,uuid,text,text,text)',
       'EXECUTE'
     )
     or has_function_privilege(
       'anon',
       'public.confirm_migration_item(uuid,text,text,uuid,text,text,text)',
       'EXECUTE'
     )
  then
    raise exception 'confirm_migration_item execute permission unexpectedly granted';
  end if;

  if has_function_privilege(
       'authenticated',
       'public.complete_migration(uuid,integer)',
       'EXECUTE'
     )
     or has_function_privilege(
       'anon',
       'public.complete_migration(uuid,integer)',
       'EXECUTE'
     )
  then
    raise exception 'complete_migration execute permission unexpectedly granted';
  end if;
end;
$assert$;

\echo 'TEST four security-definer execute grants'
do $assert$
begin
  if not has_function_privilege(
       'authenticated',
       'public.soft_delete_shelf_product(uuid,integer,uuid,text)',
       'EXECUTE'
     )
     or not has_function_privilege(
       'authenticated',
       'public.soft_delete_club_record(text,uuid,integer,uuid,text)',
       'EXECUTE'
     )
     or not has_function_privilege(
       'authenticated',
       'public.soft_delete_routine(uuid,integer,uuid,text)',
       'EXECUTE'
     )
     or not has_function_privilege(
       'authenticated',
       'public.replace_routine_product_order(uuid,text,text,integer,uuid[],uuid,text)',
       'EXECUTE'
     )
  then
    raise exception 'expected authenticated security-definer grants missing';
  end if;

  if has_function_privilege(
       'anon',
       'public.soft_delete_shelf_product(uuid,integer,uuid,text)',
       'EXECUTE'
     )
     or has_function_privilege(
       'anon',
       'public.soft_delete_club_record(text,uuid,integer,uuid,text)',
       'EXECUTE'
     )
     or has_function_privilege(
       'anon',
       'public.soft_delete_routine(uuid,integer,uuid,text)',
       'EXECUTE'
     )
     or has_function_privilege(
       'anon',
       'public.replace_routine_product_order(uuid,text,text,integer,uuid[],uuid,text)',
       'EXECUTE'
     )
  then
    raise exception 'anonymous security-definer execute permission unexpectedly granted';
  end if;
end;
$assert$;

\echo 'TEST operational shelf delete'
insert into public.shelf_products(id, user_id, name)
values (
  'b7000000-0000-4000-8000-000000000041',
  'b7000000-0000-4000-8000-000000000001',
  'Soft Delete Shelf'
);

insert into public.routines(id, user_id, client_id, name, time)
values (
  'b7000000-0000-4000-8000-000000000051',
  'b7000000-0000-4000-8000-000000000001',
  'soft-delete-routine',
  'Soft Delete Routine',
  'Morning'
);

insert into public.routine_products(
  routine_id,
  shelf_product_id,
  user_id,
  position
)
values (
  'b7000000-0000-4000-8000-000000000051',
  'b7000000-0000-4000-8000-000000000041',
  'b7000000-0000-4000-8000-000000000001',
  1
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7000000-0000-4000-8000-000000000001', true);
select public.soft_delete_shelf_product(
  'b7000000-0000-4000-8000-000000000041',
  1,
  'b7000000-0000-4000-8000-000000000061',
  null
);
reset role;

do $assert$
begin
  if not exists (
    select 1
    from public.shelf_products
    where id = 'b7000000-0000-4000-8000-000000000041'
      and deleted_at is not null
      and version = 2
  ) then
    raise exception 'shelf soft-delete state mismatch';
  end if;

  if not exists (
    select 1
    from public.routine_products
    where routine_id = 'b7000000-0000-4000-8000-000000000051'
      and shelf_product_id = 'b7000000-0000-4000-8000-000000000041'
      and deleted_at is not null
      and position is null
      and version = 2
  ) then
    raise exception 'routine-product soft-delete state mismatch';
  end if;
end;
$assert$;

\echo 'TEST routine soft delete'
insert into public.routines(id, user_id, client_id, name, time)
values (
  'b7000000-0000-4000-8000-000000000052',
  'b7000000-0000-4000-8000-000000000001',
  'routine-delete',
  'Routine Delete',
  'Evening'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7000000-0000-4000-8000-000000000001', true);
select public.soft_delete_routine(
  'b7000000-0000-4000-8000-000000000052',
  1,
  'b7000000-0000-4000-8000-000000000062',
  null
);
reset role;

do $assert$
begin
  if not exists (
    select 1
    from public.routines
    where id = 'b7000000-0000-4000-8000-000000000052'
      and deleted_at is not null
      and version = 2
  ) then
    raise exception 'routine soft-delete state mismatch';
  end if;
end;
$assert$;

\echo 'TEST club bingo soft delete'
insert into public.club_bingo_completions(
  id,
  user_id,
  challenge_id,
  week,
  completed_at
)
values (
  'b7000000-0000-4000-8000-000000000071',
  'b7000000-0000-4000-8000-000000000001',
  'challenge',
  '2026-01',
  now()
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7000000-0000-4000-8000-000000000001', true);
select public.soft_delete_club_record(
  'bingo_completion',
  'b7000000-0000-4000-8000-000000000071',
  1,
  'b7000000-0000-4000-8000-000000000073',
  null
);
reset role;

do $assert$
begin
  if not exists (
    select 1
    from public.club_bingo_completions
    where id = 'b7000000-0000-4000-8000-000000000071'
      and deleted_at is not null
      and updated_at is not null
      and version = 2
  ) then
    raise exception 'club bingo soft-delete state mismatch';
  end if;
end;
$assert$;

\echo 'TEST replace routine valid new'
insert into public.shelf_products(id, user_id, name)
values (
  'b7000000-0000-4000-8000-000000000042',
  'b7000000-0000-4000-8000-000000000001',
  'Replace Routine Shelf'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7000000-0000-4000-8000-000000000001', true);
select public.replace_routine_product_order(
  'b7000000-0000-4000-8000-000000000081',
  'New Routine',
  'Evening',
  null,
  array['b7000000-0000-4000-8000-000000000042']::uuid[],
  'b7000000-0000-4000-8000-000000000082',
  'test-client'
);
reset role;

do $assert$
begin
  if not exists (
    select 1
    from public.routines
    where id = 'b7000000-0000-4000-8000-000000000081'
      and version = 1
      and deleted_at is null
  ) then
    raise exception 'new routine state mismatch';
  end if;

  if not exists (
    select 1
    from public.routine_products
    where routine_id = 'b7000000-0000-4000-8000-000000000081'
      and shelf_product_id = 'b7000000-0000-4000-8000-000000000042'
      and position = 1
      and deleted_at is null
  ) then
    raise exception 'new routine link state mismatch';
  end if;
end;
$assert$;

\echo 'PASS foundation_regression';
rollback;
\echo 'PASS foundation fixtures rolled back';
