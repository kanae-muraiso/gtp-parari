-- Keep private work IDs out of all public newsletter projections.
create table public.newsletter_work_links(
 book_id uuid primary key references public.newsletter_books(id) on delete cascade,
 work_id uuid unique not null references public.parari_books(id) on delete cascade
);
alter table public.newsletter_work_links enable row level security;
revoke all on public.newsletter_work_links from public,anon,authenticated;
grant select on public.newsletter_work_links to service_role;

create function public.newsletter_manual(p_actor uuid,p_work uuid,p_page uuid,p_book uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 b public.newsletter_books;
 release_data jsonb;
 result jsonb; locked_count int;
begin
 -- Server validates PAGE_REF and compiles this exact pair of saved revisions.
 perform 1 from public.parari_books where owner=p_actor and not is_deleted
 and visibility='private' and not is_public and (
 (id=p_work and revision=(p_data->>'workRev')::int) or
 (id=p_page and revision=(p_data->>'pageRev')::int)) order by id for share;
 get diagnostics locked_count = row_count;
 if locked_count <> 2 then raise exception 'stale'; end if;
 if p_book is null then
  result:=public.newsletter_action(p_actor,'create',null,null,p_data->'info');
  p_book:=(result->>'id')::uuid;
 end if;
 select * into b from public.newsletter_books where id=p_book and owner_id=p_actor and not customer for update;
 if not found or (p_data->>'revision' is not null and b.revision is distinct from (p_data->>'revision')::int)
 then raise exception 'stale'; end if;
 insert into public.newsletter_work_links values(b.id,p_work) on conflict do nothing;
 if not exists(select from public.newsletter_work_links where book_id=b.id and work_id=p_work) then raise exception 'stale'; end if;
 -- The studio draft is independent of the PAGE and must survive dispatch.
 release_data:=(p_data->'release') || jsonb_build_object('revision',b.revision,'remaining',b.draft,'ack',b.draft_ack);
 if p_data->>'due' is null then
  result:=public.newsletter_action(p_actor,'publish',b.id,null,release_data);
 else
  result:=public.newsletter_action(p_actor,'schedule',b.id,null,jsonb_build_object(
  'draft',jsonb_build_object('source',b.draft,'revision',b.revision,'ack',b.draft_ack,'version','3'),
  'release',release_data,'due',p_data->>'due','destination','general'));
 end if;
 return jsonb_build_object('id',b.id,'due',p_data->>'due');
end $$;
revoke all on function public.newsletter_manual(uuid,uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.newsletter_manual(uuid,uuid,uuid,uuid,jsonb) to service_role;
