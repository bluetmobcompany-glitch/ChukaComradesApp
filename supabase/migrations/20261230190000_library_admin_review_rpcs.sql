-- Secure backend-only RPCs for the Academic Library review queue.
-- The private schema remains unexposed to browser clients and PostgREST.
create or replace function public.library_admin_list_reviews(
  p_status text default 'pending',
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  result jsonb;
begin
  if coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')) <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if p_status not in ('pending','in_review','approved','rejected','changes_requested','all')
     or p_limit < 1 or p_limit > 100 or p_offset < 0 then
    raise exception 'invalid review query' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(item order by item->>'priority', item->>'created_at'), '[]'::jsonb)
    into result
  from (
    select jsonb_build_object(
      'id', q.id, 'document_id', q.document_id, 'source_id', q.source_id,
      'review_type', q.review_type, 'review_status', q.review_status,
      'priority', q.priority, 'review_payload', q.review_payload,
      'reviewer_notes', q.reviewer_notes, 'created_at', q.created_at,
      'updated_at', q.updated_at,
      'library_documents', case when d.id is null then null else jsonb_build_object(
        'id', d.id, 'title', d.title, 'canonical_url', d.canonical_url,
        'description', d.description, 'document_status', d.document_status,
        'rights_status', d.rights_status, 'source_verified', d.source_verified,
        'content_verified', d.content_verified
      ) end
    ) as item
    from private.library_review_queue q
    left join private.library_documents d on d.id = q.document_id
    where p_status = 'all' or q.review_status = p_status
    order by q.priority asc, q.created_at asc
    limit p_limit offset p_offset
  ) rows;

  return jsonb_build_object('items', result, 'count', jsonb_array_length(result),
    'limit', p_limit, 'offset', p_offset);
end;
$$;

create or replace function public.library_admin_update_review(
  p_review_id uuid,
  p_review_status text,
  p_reviewer_notes text,
  p_reviewed_by text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  result jsonb;
begin
  if coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')) <> 'service_role' then
    raise exception 'service role required' using errcode = '42501';
  end if;
  if p_review_status not in ('in_review','approved','rejected','changes_requested')
     or length(coalesce(p_reviewer_notes,'')) > 4000
     or lower(coalesce(p_reviewed_by,'')) <> 'bluetmobcompany@gmail.com' then
    raise exception 'invalid review update' using errcode = '22023';
  end if;

  update private.library_review_queue
  set review_status = p_review_status,
      reviewer_notes = nullif(btrim(p_reviewer_notes),''),
      reviewed_by = p_reviewed_by,
      reviewed_at = now(),
      updated_at = now()
  where id = p_review_id
  returning jsonb_build_object(
    'id', id, 'document_id', document_id, 'review_type', review_type,
    'review_status', review_status, 'reviewer_notes', reviewer_notes,
    'reviewed_by', reviewed_by, 'reviewed_at', reviewed_at
  ) into result;

  if result is null then
    raise exception 'review item not found' using errcode = 'P0002';
  end if;
  return result;
end;
$$;

revoke all on function public.library_admin_list_reviews(text,integer,integer) from public, anon, authenticated;
revoke all on function public.library_admin_update_review(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.library_admin_list_reviews(text,integer,integer) to service_role;
grant execute on function public.library_admin_update_review(uuid,text,text,text) to service_role;
