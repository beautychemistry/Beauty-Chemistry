-- Sprint A operational RPC assertion suite.
-- Run with: psql -X -v ON_ERROR_STOP=1 -f test/sprint-a-operational-rpc-regression.sql
-- The outer transaction is rolled back after the assertions complete.

begin;

insert into auth.users(id)
values
  ('b7100000-0000-4000-8000-000000000001'),
  ('b7100000-0000-4000-8000-000000000002')
on conflict(id) do update set id = excluded.id;

insert into public.shelf_products(id, user_id, name, deleted_at, version)
values
  ('c7100000-0000-4000-8000-000000000001','b7100000-0000-4000-8000-000000000001','Shelf One',null,1),
  ('c7100000-0000-4000-8000-000000000002','b7100000-0000-4000-8000-000000000001','Shelf Two',null,1),
  ('c7100000-0000-4000-8000-000000000003','b7100000-0000-4000-8000-000000000002','Other Shelf',null,1),
  ('c7100000-0000-4000-8000-000000000004','b7100000-0000-4000-8000-000000000001','Deleted Shelf',now(),1),
  ('c7100000-0000-4000-8000-000000000005','b7100000-0000-4000-8000-000000000001','Replace Shelf',null,1);

insert into public.routines(id, user_id, client_id, name, time, version, deleted_at)
values
  ('d7100000-0000-4000-8000-000000000001','b7100000-0000-4000-8000-000000000001','delete-routine','Delete Routine','Morning',1,null),
  ('d7100000-0000-4000-8000-000000000002','b7100000-0000-4000-8000-000000000001','replace-routine','Replace Routine','Anytime',1,null),
  ('d7100000-0000-4000-8000-000000000003','b7100000-0000-4000-8000-000000000002','other-routine','Other Routine','Evening',1,null),
  ('d7100000-0000-4000-8000-000000000005','b7100000-0000-4000-8000-000000000001','routine-delete-independent','Routine Delete Independent','Evening',1,null),
  ('d7100000-0000-4000-8000-000000000006','b7100000-0000-4000-8000-000000000001','replace-routine-independent','Replace Routine Independent','Anytime',1,null);

insert into public.routine_products(routine_id, shelf_product_id, user_id, position, version, deleted_at)
values
  ('d7100000-0000-4000-8000-000000000001','c7100000-0000-4000-8000-000000000001','b7100000-0000-4000-8000-000000000001',1,1,null),
  ('d7100000-0000-4000-8000-000000000002','c7100000-0000-4000-8000-000000000002','b7100000-0000-4000-8000-000000000001',1,1,null),
  ('d7100000-0000-4000-8000-000000000006','c7100000-0000-4000-8000-000000000002','b7100000-0000-4000-8000-000000000001',1,1,null),
  ('d7100000-0000-4000-8000-000000000006','c7100000-0000-4000-8000-000000000005','b7100000-0000-4000-8000-000000000001',2,1,null),
  ('d7100000-0000-4000-8000-000000000003','c7100000-0000-4000-8000-000000000003','b7100000-0000-4000-8000-000000000002',1,1,null);

\echo 'TEST shelf_delete_success_replay'
set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7100000-0000-4000-8000-000000000001', true);
do $assert$
declare
  v_first jsonb;
  v_second jsonb;
begin
  v_first := public.soft_delete_shelf_product(
    'c7100000-0000-4000-8000-000000000001',
    1,
    'e7100000-0000-4000-8000-000000000001',
    null
  );
  v_second := public.soft_delete_shelf_product(
    'c7100000-0000-4000-8000-000000000001',
    1,
    'e7100000-0000-4000-8000-000000000001',
    null
  );
  if v_first <> v_second then
    raise exception 'shelf replay result mismatch';
  end if;
end;
$assert$;
reset role;

do $assert$
begin
  if not exists (
    select 1
    from public.shelf_products
    where id = 'c7100000-0000-4000-8000-000000000001'
      and deleted_at is not null
      and version = 2
  ) then
    raise exception 'shelf delete state mismatch';
  end if;
  if not exists (
    select 1
    from public.routine_products
    where shelf_product_id = 'c7100000-0000-4000-8000-000000000001'
      and deleted_at is not null
      and position is null
      and version = 2
  ) then
    raise exception 'routine link delete state mismatch';
  end if;
  if not exists (
    select 1
    from public.routines
    where id = 'd7100000-0000-4000-8000-000000000001'
      and version = 2
  ) then
    raise exception 'affected routine version mismatch';
  end if;
end;
$assert$;

\echo 'TEST shelf_delete_payload_mismatch'
set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7100000-0000-4000-8000-000000000001', true);
do $assert$
begin
  begin
    perform public.soft_delete_shelf_product(
      'c7100000-0000-4000-8000-000000000001',
      1,
      'e7100000-0000-4000-8000-000000000001',
      'different'
    );
    raise exception 'shelf payload mismatch unexpectedly succeeded';
  exception
    when sqlstate 'P0001' then
      if sqlerrm <> 'idempotency_payload_conflict' then raise; end if;
  end;
end;
$assert$;
reset role;

\echo 'TEST shelf_delete_cross_wrong_missing_deleted'
set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7100000-0000-4000-8000-000000000001', true);
do $assert$
begin
  begin
    perform public.soft_delete_shelf_product(
      'c7100000-0000-4000-8000-000000000003',
      1,
      'e7100000-0000-4000-8000-000000000002',
      null
    );
    raise exception 'cross-user shelf delete unexpectedly succeeded';
  exception
    when sqlstate 'P0001' then
      if sqlerrm <> 'shelf_product_not_found' then raise; end if;
  end;

  begin
    perform public.soft_delete_shelf_product(
      'c7100000-0000-4000-8000-000000000002',
      99,
      'e7100000-0000-4000-8000-000000000003',
      null
    );
    raise exception 'stale shelf delete unexpectedly succeeded';
  exception
    when sqlstate 'P0001' then
      if sqlerrm <> 'shelf_product_version_conflict' then raise; end if;
  end;

  begin
    perform public.soft_delete_shelf_product(
      'c7100000-0000-4000-8000-000000000099',
      1,
      'e7100000-0000-4000-8000-000000000004',
      null
    );
    raise exception 'missing shelf delete unexpectedly succeeded';
  exception
    when sqlstate 'P0001' then
      if sqlerrm <> 'shelf_product_not_found' then raise; end if;
  end;

  begin
    perform public.soft_delete_shelf_product(
      'c7100000-0000-4000-8000-000000000001',
      2,
      'e7100000-0000-4000-8000-000000000005',
      null
    );
    raise exception 'already-deleted shelf operation unexpectedly succeeded';
  exception
    when sqlstate 'P0001' then
      if sqlerrm <> 'shelf_product_not_found' then raise; end if;
  end;
end;
$assert$;
reset role;

\echo 'TEST shelf_delete_anonymous_denied'
do $assert$
begin
  execute 'set local role anon';
  perform set_config('request.jwt.claim.sub', '', true);
  begin
    perform public.soft_delete_shelf_product(
      'c7100000-0000-4000-8000-000000000002',
      1,
      'e7100000-0000-4000-8000-000000000006',
      null
    );
    raise exception 'anonymous shelf delete unexpectedly succeeded';
  exception
    when insufficient_privilege then
      null;
  end;
  execute 'reset role';
end;
$assert$;

\echo 'TEST club soft deletes'
insert into public.club_bingo_completions(id, user_id, challenge_id, week, completed_at)
values ('f7100000-0000-4000-8000-000000000001','b7100000-0000-4000-8000-000000000001','challenge','2026-01',now());
insert into public.club_quiz_drafts(id, user_id, quiz_id, client_id, answers)
values ('f7100000-0000-4000-8000-000000000002','b7100000-0000-4000-8000-000000000001','quiz','draft','{}');
insert into public.club_quiz_results(id, user_id, client_id, quiz_id, result_id, answers, completed_at)
values ('f7100000-0000-4000-8000-000000000003','b7100000-0000-4000-8000-000000000001','client','quiz','result','{}',now());
insert into public.beauty_diary_entries(id, user_id, client_id, kind, title, rating)
values ('f7100000-0000-4000-8000-000000000004','b7100000-0000-4000-8000-000000000001','client','review','Review',5);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7100000-0000-4000-8000-000000000001', true);
do $assert$
declare
  v_result jsonb;
begin
  v_result := public.soft_delete_club_record(
    'bingo_completion',
    'f7100000-0000-4000-8000-000000000001',
    1,
    'f7100000-0000-4000-8000-000000000011',
    null
  );
  if v_result->>'deleted' <> 'true' then
    raise exception 'bingo soft-delete result mismatch';
  end if;
  v_result := public.soft_delete_club_record(
    'quiz_draft',
    'f7100000-0000-4000-8000-000000000002',
    1,
    'f7100000-0000-4000-8000-000000000012',
    null
  );
  if v_result->>'deleted' <> 'true' then
    raise exception 'quiz-draft soft-delete result mismatch';
  end if;
  v_result := public.soft_delete_club_record(
    'quiz_result',
    'f7100000-0000-4000-8000-000000000003',
    1,
    'f7100000-0000-4000-8000-000000000013',
    null
  );
  if v_result->>'deleted' <> 'true' then
    raise exception 'quiz-result soft-delete result mismatch';
  end if;
  v_result := public.soft_delete_club_record(
    'diary_entry',
    'f7100000-0000-4000-8000-000000000004',
    1,
    'f7100000-0000-4000-8000-000000000014',
    null
  );
  if v_result->>'deleted' <> 'true' then
    raise exception 'diary soft-delete result mismatch';
  end if;
end;
$assert$;
reset role;

do $assert$
begin
  if exists (
    select 1
    from public.club_bingo_completions
    where id = 'f7100000-0000-4000-8000-000000000001'
      and (deleted_at is null or version <> 2)
  ) then
    raise exception 'bingo soft-delete state mismatch';
  end if;
  if exists (
    select 1
    from public.club_quiz_drafts
    where id = 'f7100000-0000-4000-8000-000000000002'
      and (deleted_at is null or version <> 2)
  ) then
    raise exception 'quiz-draft soft-delete state mismatch';
  end if;
  if exists (
    select 1
    from public.club_quiz_results
    where id = 'f7100000-0000-4000-8000-000000000003'
      and (deleted_at is null or version <> 2)
  ) then
    raise exception 'quiz-result soft-delete state mismatch';
  end if;
  if exists (
    select 1
    from public.beauty_diary_entries
    where id = 'f7100000-0000-4000-8000-000000000004'
      and (deleted_at is null or version <> 2)
  ) then
    raise exception 'diary soft-delete state mismatch';
  end if;
end;
$assert$;

\echo 'TEST routine soft delete'
set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7100000-0000-4000-8000-000000000001', true);
do $assert$
begin
  begin
    perform public.soft_delete_routine(
      'd7100000-0000-4000-8000-000000000005',
      1,
      'f7100000-0000-4000-8000-000000000021',
      null
    );
  exception
    when others then
      raise exception 'routine soft-delete failed: % %', sqlstate, sqlerrm;
  end;
end;
$assert$;
reset role;

do $assert$
begin
  if not exists (
    select 1
    from public.routines
    where id = 'd7100000-0000-4000-8000-000000000005'
      and deleted_at is not null
      and version = 2
  ) then
    raise exception 'routine soft-delete state mismatch';
  end if;
end;
$assert$;

\echo 'TEST routine replacement'
set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7100000-0000-4000-8000-000000000001', true);
do $assert$
declare
  v_result jsonb;
begin
  v_result := public.replace_routine_product_order(
    'd7100000-0000-4000-8000-000000000006',
    'Replacement',
    'Morning',
    1,
    array[
      'c7100000-0000-4000-8000-000000000002',
      'c7100000-0000-4000-8000-000000000005'
    ]::uuid[],
    'f7100000-0000-4000-8000-000000000031',
    null
  );
  if v_result->>'routine_version' <> '2' then
    raise exception 'routine replacement version mismatch';
  end if;
end;
$assert$;
reset role;

do $assert$
begin
  if not exists (
    select 1
    from public.routines
    where id = 'd7100000-0000-4000-8000-000000000006'
      and name = 'Replacement'
      and time = 'Morning'
      and version = 2
  ) then
    raise exception 'routine replacement state mismatch';
  end if;

  if (select count(*)
      from public.routine_products
      where routine_id = 'd7100000-0000-4000-8000-000000000006'
        and deleted_at is null) <> 2
  then
    raise exception 'routine replacement link count mismatch';
  end if;
end;
$assert$;

\echo 'TEST replace invalid duplicate and deleted product'
set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7100000-0000-4000-8000-000000000001', true);
do $assert$
begin
  begin
    perform public.replace_routine_product_order(
      'd7100000-0000-4000-8000-000000000006',
      'Duplicate',
      'Morning',
      2,
      array[
        'c7100000-0000-4000-8000-000000000002',
        'c7100000-0000-4000-8000-000000000002'
      ]::uuid[],
      'f7100000-0000-4000-8000-000000000032',
      null
    );
    raise exception 'duplicate routine products unexpectedly succeeded';
  exception
    when sqlstate '22023' then
      if sqlerrm <> 'duplicate_shelf_product' then raise; end if;
  end;

  begin
    perform public.replace_routine_product_order(
      'd7100000-0000-4000-8000-000000000006',
      'Deleted',
      'Morning',
      2,
      array['c7100000-0000-4000-8000-000000000004']::uuid[],
      'f7100000-0000-4000-8000-000000000033',
      null
    );
    raise exception 'deleted shelf product unexpectedly succeeded';
  exception
    when sqlstate 'P0001' then
      if sqlerrm <> 'cross_user_deleted_or_missing_shelf_product' then raise; end if;
  end;
end;
$assert$;
reset role;

\echo 'TEST replace new routine'
set local role authenticated;
select set_config('request.jwt.claim.sub', 'b7100000-0000-4000-8000-000000000001', true);
do $assert$
declare
  v_result jsonb;
begin
  v_result := public.replace_routine_product_order(
    'd7100000-0000-4000-8000-000000000007',
    'New Replace Routine',
    'Evening',
    null,
    array['c7100000-0000-4000-8000-000000000005']::uuid[],
    'f7100000-0000-4000-8000-000000000034',
    'new-client'
  );
  if v_result->>'routine_version' <> '1' then
    raise exception 'new routine version mismatch';
  end if;
end;
$assert$;
reset role;

\echo 'TEST RPC execute permissions'
do $assert$
begin
  if has_function_privilege('authenticated','public.start_migration(uuid,text,text,text,text,integer)','EXECUTE')
     or has_function_privilege('anon','public.start_migration(uuid,text,text,text,text,integer)','EXECUTE')
     or has_function_privilege('authenticated','public.confirm_migration_item(uuid,text,text,uuid,text,text,text)','EXECUTE')
     or has_function_privilege('anon','public.confirm_migration_item(uuid,text,text,uuid,text,text,text)','EXECUTE')
     or has_function_privilege('authenticated','public.complete_migration(uuid,integer)','EXECUTE')
     or has_function_privilege('anon','public.complete_migration(uuid,integer)','EXECUTE')
  then
    raise exception 'migration RPC unexpectedly executable';
  end if;
end;
$assert$;

\echo 'PASS operational_rpc_regression';
rollback;
\echo 'PASS operational fixtures rolled back';
