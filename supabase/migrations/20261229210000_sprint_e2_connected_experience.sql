-- Sprint E2 connected-experience direct-write support.
-- Historical migrations remain unchanged. These grants extend the existing
-- account-owned tables while preserving RLS and soft-delete semantics.

grant insert (
  identification_method,
  identification_origins,
  product_verification_status,
  product_source,
  product_source_url,
  product_checked_at,
  deleted_at
)
on public.shelf_products
to authenticated;

grant update (
  identification_method,
  identification_origins,
  product_verification_status,
  product_source,
  product_source_url,
  product_checked_at,
  deleted_at
)
on public.shelf_products
to authenticated;

grant insert (
  ingredient_status,
  ingredient_source,
  ingredient_source_checked_at,
  capture_json,
  capture_status,
  completeness_status,
  captured_at
)
on public.shelf_product_ingredients
to authenticated;

grant update (
  ingredient_status,
  ingredient_source,
  ingredient_source_checked_at,
  capture_json,
  capture_status,
  completeness_status,
  captured_at
)
on public.shelf_product_ingredients
to authenticated;

grant update (
  quiz_id,
  result_id,
  answers,
  completed_at,
  deleted_at
)
on public.club_quiz_results
to authenticated;

grant insert (
  deleted_at
)
on public.club_quiz_results
to authenticated;

grant update (
  challenge_id,
  week,
  completed_at,
  deleted_at
)
on public.club_bingo_completions
to authenticated;

grant insert (
  deleted_at
)
on public.club_bingo_completions
to authenticated;

grant update (
  deleted_at
)
on public.club_quiz_drafts
to authenticated;

grant insert (
  deleted_at
)
on public.club_quiz_drafts
to authenticated;

grant insert (
  deleted_at
)
on public.beauty_diary_entries
to authenticated;
