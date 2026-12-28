-- Server-only RPC: persist discovery metadata into private Library tables.
-- SECURITY INVOKER preserves the service_role's existing table grants and RLS policies.
create or replace function public.library_ingest_discovery_results(
  p_source_key text,
  p_query text,
  p_items jsonb
) returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public, private
as $$
declare
  v_source_id uuid;
  v_item jsonb;
  v_url text;
  v_host text;
  v_title text;
  v_external_id text;
  v_document_id uuid;
  v_source_verified boolean;
  v_inserted integer := 0;
  v_updated integer := 0;
  v_review_added integer := 0;
begin
  if current_user <> 'service_role' then
    raise exception 'service_role required' using errcode = '42501';
  end if;
  if p_source_key not in ('chuka_library_wordpress','chuka_university_dspace','ddgs_public_web') then
    raise exception 'Unsupported source key' using errcode = '22023';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 50 then
    raise exception 'p_items must be an array containing 1 to 50 results' using errcode = '22023';
  end if;

  select id into v_source_id
  from private.library_sources
  where source_key = p_source_key and is_active = true;
  if v_source_id is null then
    raise exception 'Source is not active' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_url := btrim(coalesce(v_item->>'url',''));
    v_title := left(btrim(coalesce(v_item->>'title','')),500);
    v_external_id := nullif(left(btrim(coalesce(v_item->>'external_id', v_item->>'uuid', v_item->>'id','')),200),'');
    if v_url !~* '^https://' or v_title = '' then continue; end if;
    v_host := lower(substring(v_url from '^https://([^/:?#]+)'));
    if p_source_key = 'chuka_library_wordpress' and v_host <> 'library.chuka.ac.ke' then continue;
    elsif p_source_key = 'chuka_university_dspace' and v_host <> 'repository.chuka.ac.ke' then continue;
    end if;

    v_source_verified := p_source_key in ('chuka_library_wordpress','chuka_university_dspace');
    select id into v_document_id
    from private.library_documents
    where source_id = v_source_id
      and ((v_external_id is not null and external_id = v_external_id)
        or lower(canonical_url) = lower(v_url))
    order by created_at asc limit 1;

    if v_document_id is null then
      insert into private.library_documents (
        source_id, external_id, canonical_url, title, description, authors,
        document_status, rights_status, source_verified, content_verified, metadata
      ) values (
        v_source_id, v_external_id, v_url, v_title,
        left(coalesce(v_item->>'snippet',''),2000),
        case when jsonb_typeof(v_item->'authors') = 'array'
          then array(select jsonb_array_elements_text(v_item->'authors')) else '{}'::text[] end,
        'discovered','unknown',v_source_verified,false,
        jsonb_build_object('provider',p_source_key,'query',left(coalesce(p_query,''),240),
          'discovery',v_item - 'title' - 'url' - 'snippet' - 'authors','content_verified',false)
      ) returning id into v_document_id;
      v_inserted := v_inserted + 1;
    else
      update private.library_documents
      set title=v_title, description=left(coalesce(v_item->>'snippet',description),2000),
          last_seen_at=now(), source_verified=source_verified or v_source_verified,
          metadata=metadata || jsonb_build_object('last_discovery_query',left(coalesce(p_query,''),240)),
          updated_at=now()
      where id=v_document_id;
      v_updated := v_updated + 1;
    end if;

    if not exists (select 1 from private.library_review_queue where document_id=v_document_id
      and review_type='document_metadata' and review_status in ('pending','in_review','changes_requested')) then
      insert into private.library_review_queue(source_id,document_id,review_type,review_payload)
      values(v_source_id,v_document_id,'document_metadata',
        jsonb_build_object('reason','New discovery result; verify title, authors, date and relevance.'));
      v_review_added := v_review_added + 1;
    end if;
    if not exists (select 1 from private.library_review_queue where document_id=v_document_id
      and review_type='copyright_rights' and review_status in ('pending','in_review','changes_requested')) then
      insert into private.library_review_queue(source_id,document_id,review_type,review_payload)
      values(v_source_id,v_document_id,'copyright_rights',
        jsonb_build_object('reason','Confirm access and reuse permissions before downloading or publishing.'));
      v_review_added := v_review_added + 1;
    end if;
    insert into private.library_processing_events(source_id,document_id,event_type,actor_type,details)
    values(v_source_id,v_document_id,'discovery_result_persisted','system',
      jsonb_build_object('provider',p_source_key,'query',left(coalesce(p_query,''),240)));
  end loop;

  update private.library_sources
  set last_discovered_at=now(),last_success_at=now(),last_error=null,updated_at=now()
  where id=v_source_id;
  return jsonb_build_object('source_key',p_source_key,'inserted',v_inserted,
    'updated',v_updated,'review_items_added',v_review_added);
end;
$$;

revoke all on function public.library_ingest_discovery_results(text,text,jsonb) from public, anon, authenticated;
grant execute on function public.library_ingest_discovery_results(text,text,jsonb) to service_role;
