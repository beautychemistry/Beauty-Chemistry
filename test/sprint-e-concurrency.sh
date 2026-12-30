#!/usr/bin/env bash
set -euo pipefail

container="${1:-}"
if [[ -z "$container" ]]; then
  echo "usage: test/sprint-e-concurrency.sh <disposable-container-name>" >&2
  exit 2
fi

user_id='b7310000-0000-4000-8000-000000000001'
request_a='d7310000-0000-4000-8000-000000000001'
request_b='d7310000-0000-4000-8000-000000000002'

docker exec -i "$container" psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 <<SQL
begin;
insert into auth.users(id) values ('$user_id') on conflict do nothing;
delete from public.ai_usage_reservations where user_id='$user_id';
delete from public.ai_usage_accounts where user_id='$user_id';
insert into public.ai_usage_limits(
  membership_tier,
  chat_limit,
  shelf_scan_limit,
  ingredient_extraction_limit,
  reset_hours
) values ('free',1,1,1,24)
on conflict (membership_tier) do update
set chat_limit=1,
    shelf_scan_limit=1,
    ingredient_extraction_limit=1,
    reset_hours=24;
insert into public.ai_usage_accounts(
  user_id,
  membership_tier,
  window_started_at,
  chat_used,
  shelf_scan_used,
  ingredient_extraction_used
) values ('$user_id','free',now(),0,0,0)
on conflict (user_id) do update
set membership_tier='free',
    window_started_at=now(),
    chat_used=0,
    shelf_scan_used=0,
    ingredient_extraction_used=0;
commit;
SQL

run_reservation() {
  local request_id="$1"
  docker exec "$container" psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 -At \
    -c "begin; set role authenticated; select set_config('request.jwt.claim.sub','$user_id',true); select public.reserve_ai_usage('chat','$request_id'); reset role; commit;"
}

output_a_file="$(mktemp)"
output_b_file="$(mktemp)"
run_reservation "$request_a" >"$output_a_file" &
pid_a=$!
run_reservation "$request_b" >"$output_b_file" &
pid_b=$!

wait "$pid_a"
wait "$pid_b"
output_a="$(cat "$output_a_file")"
output_b="$(cat "$output_b_file")"
rm -f "$output_a_file" "$output_b_file"

echo "reservation_a=$output_a"
echo "reservation_b=$output_b"

allowed_count="$(
  docker exec -i "$container" psql -X -U postgres -d postgres -At <<SQL
select count(*)
from public.ai_usage_reservations
where user_id='$user_id'
  and service='chat';
SQL
)"

echo "reservation_rows=$allowed_count"
if [[ "$allowed_count" != "1" ]]; then
  echo "FAIL: simultaneous final-unit reservations created $allowed_count rows" >&2
  exit 1
fi

echo "PASS genuine two-session final-unit quota reservation"

echo "TEST concurrent routine reorder"
docker exec -i "$container" psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 <<SQL
insert into auth.users(id) values ('$user_id') on conflict do nothing;
delete from public.routine_products
where routine_id in (
  'e7310000-0000-4000-8000-000000000010',
  'e7310000-0000-4000-8000-000000000020'
);
delete from public.routines
where id in (
  'e7310000-0000-4000-8000-000000000010',
  'e7310000-0000-4000-8000-000000000020'
);
delete from public.sync_operations
where operation_id in (
  'f7310000-0000-4000-8000-000000000001',
  'f7310000-0000-4000-8000-000000000002',
  'f7310000-0000-4000-8000-000000000020',
  'f7310000-0000-4000-8000-000000000021'
);
insert into public.shelf_products(id,user_id,name,deleted_at,version)
values
  ('e7310000-0000-4000-8000-000000000001','$user_id','Routine Product 1',null,1),
  ('e7310000-0000-4000-8000-000000000002','$user_id','Routine Product 2',null,1)
on conflict do nothing;
insert into public.routines(id,user_id,client_id,name,time,version,deleted_at)
values ('e7310000-0000-4000-8000-000000000010','$user_id','race-routine','Race Routine','Morning',1,null)
on conflict do nothing;
SQL

run_reorder() {
  local operation_id="$1"
  docker exec -i "$container" psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 -At <<SQL
begin;
set role authenticated;
select set_config('request.jwt.claim.sub','$user_id',true);
select public.replace_routine_product_order(
  'e7310000-0000-4000-8000-000000000010',
  'Race Routine',
  'Morning',
  1,
  array[
    'e7310000-0000-4000-8000-000000000001',
    'e7310000-0000-4000-8000-000000000002'
  ]::uuid[],
  '$operation_id',
  'race-routine'
);
reset role;
commit;
SQL
}

run_reorder_output_a="$(mktemp)"
run_reorder_output_b="$(mktemp)"
run_reorder "f7310000-0000-4000-8000-000000000001" >"$run_reorder_output_a" 2>&1 &
reorder_pid_a=$!
run_reorder "f7310000-0000-4000-8000-000000000002" >"$run_reorder_output_b" 2>&1 &
reorder_pid_b=$!
wait "$reorder_pid_a" || true
wait "$reorder_pid_b" || true
reorder_output_a="$(cat "$run_reorder_output_a")"
reorder_output_b="$(cat "$run_reorder_output_b")"
rm -f "$run_reorder_output_a" "$run_reorder_output_b"
echo "reorder_a=$reorder_output_a"
echo "reorder_b=$reorder_output_b"

routine_position_count="$(
  docker exec -i "$container" psql -X -U postgres -d postgres -At <<SQL
select count(*)
from public.routine_products
where routine_id='e7310000-0000-4000-8000-000000000010'
  and user_id='$user_id';
SQL
)"
echo "routine_position_count=$routine_position_count"
if [[ "$routine_position_count" != "2" ]]; then
  echo "FAIL: concurrent reorder left invalid routine position count" >&2
  exit 1
fi

duplicate_position_count="$(
  docker exec -i "$container" psql -X -U postgres -d postgres -At <<SQL
select count(*)
from (
  select position
  from public.routine_products
  where routine_id='e7310000-0000-4000-8000-000000000010'
    and user_id='$user_id'
    and deleted_at is null
  group by position
  having count(*) > 1
) duplicate_positions;
SQL
)"
echo "duplicate_position_count=$duplicate_position_count"
if [[ "$duplicate_position_count" != "0" ]]; then
  echo "FAIL: concurrent reorder created duplicate positions" >&2
  exit 1
fi

echo "PASS genuine concurrent routine reorder"

echo "TEST simultaneous soft-delete and reorder"
docker exec -i "$container" psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 <<SQL
insert into public.routines(id,user_id,client_id,name,time,version,deleted_at)
values ('e7310000-0000-4000-8000-000000000020','$user_id','delete-race-routine','Delete Race Routine','Evening',1,null)
on conflict do nothing;
insert into public.routine_products(routine_id,shelf_product_id,user_id,position,version,deleted_at)
values ('e7310000-0000-4000-8000-000000000020','e7310000-0000-4000-8000-000000000001','$user_id',1,1,null);
SQL

run_soft_delete() {
  docker exec -i "$container" psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 -At <<SQL
begin;
set role authenticated;
select set_config('request.jwt.claim.sub','$user_id',true);
select public.soft_delete_routine(
  'e7310000-0000-4000-8000-000000000020',
  1,
  'f7310000-0000-4000-8000-000000000020',
  'delete-race-routine'
);
reset role;
commit;
SQL
}

run_reorder_after_delete() {
  docker exec -i "$container" psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 -At <<SQL
begin;
set role authenticated;
select set_config('request.jwt.claim.sub','$user_id',true);
select public.replace_routine_product_order(
  'e7310000-0000-4000-8000-000000000020',
  'Delete Race Routine',
  'Evening',
  1,
  array['e7310000-0000-4000-8000-000000000002']::uuid[],
  'f7310000-0000-4000-8000-000000000021',
  'delete-race-routine'
);
reset role;
commit;
SQL
}

soft_delete_output="$(mktemp)"
reorder_output="$(mktemp)"
run_soft_delete >"$soft_delete_output" 2>&1 &
soft_pid=$!
run_reorder_after_delete >"$reorder_output" 2>&1 &
reorder_pid=$!
wait "$soft_pid" || true
wait "$reorder_pid" || true
soft_output="$(cat "$soft_delete_output")"
reorder_output_text="$(cat "$reorder_output")"
rm -f "$soft_delete_output" "$reorder_output"

echo "soft_delete_output=$soft_output"
echo "reorder_output=$reorder_output_text"

state_count="$(
  docker exec -i "$container" psql -X -U postgres -d postgres -At <<SQL
select count(*)
from public.routines
where id='e7310000-0000-4000-8000-000000000020'
  and user_id='$user_id'
  and (
    deleted_at is not null
    or version in (1,2)
  );
SQL
)"
echo "consistent_routine_state_count=$state_count"
if [[ "$state_count" != "1" ]]; then
  echo "FAIL: soft-delete/reorder race left no consistent routine state" >&2
  exit 1
fi

echo "PASS genuine concurrent soft-delete and reorder"
