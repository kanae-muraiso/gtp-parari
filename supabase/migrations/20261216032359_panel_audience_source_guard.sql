-- Preserve the existing work-level permissions; restrict direct source access
-- whenever a body panel declares an audience. Authors and actual editors
-- retain access to the saved manuscript. Readers use the compiled API.
CREATE POLICY "panel_audience_source_author_only" ON public.parari_books
 AS RESTRICTIVE FOR SELECT TO anon, authenticated
 USING (
   NOT (COALESCE("content",'') ~* $re$(?n)^[[:blank:]]*\[[A-Za-z][^]]*[[:blank:]]audience[[:blank:]]*=$re$)
   OR owner = (SELECT auth.uid())
   OR EXISTS (SELECT 1 FROM public.parari_work_collaborators c
     WHERE c.work_id=parari_books.id AND c.user_id=(SELECT auth.uid()) AND c.role='editor')
 );
-- The card view is deliberately metadata-only. Its historical image/title
-- fallbacks scan the entire source, so do not use those fallbacks on marked works.
CREATE OR REPLACE VIEW "public"."parari_public_work_cards" WITH ("security_barrier"='true') AS
 SELECT "id",
    "owner",
    "title",
    "visibility",
    "is_public",
    "created_at",
    "updated_at",
    "published_at",
    "stable_slug",
    "custom_slug",
    "slug",
    "entry_mode",
    "show_in_profile_works",
    "profile_works_order",
    "is_deleted",
    "expires_at",
        CASE
            WHEN (("left"("upper"("ltrim"("content")), 6) = '[BOOK]'::"text") OR ("left"("upper"("ltrim"("content")), 10) = '[BOOKINFO]'::"text")) THEN 'book'::"text"
            WHEN (("left"("upper"("ltrim"("content")), 6) = '[PAGE]'::"text") OR ("left"("upper"("ltrim"("content")), 10) = '[PAGEINFO]'::"text")) THEN 'page'::"text"
            WHEN (("left"("upper"("ltrim"("content")), 5) = '[WEB]'::"text") OR ("left"("upper"("ltrim"("content")), 9) = '[WEBINFO]'::"text")) THEN 'web'::"text"
            ELSE 'unknown'::"text"
        END AS "work_kind",
    CASE WHEN COALESCE("content",'') ~* $re$(?n)^[[:blank:]]*\[[A-Za-z][^]]*[[:blank:]]audience[[:blank:]]*=$re$ THEN ''::text ELSE COALESCE(("regexp_match"("content", '(?m)^\\s*coverImage:\\s*(https?://[^\\s]+)'::"text"))[1], ("regexp_match"("content", '(?m)^\\s*mainImage:\\s*(https?://[^\\s]+)'::"text"))[1], ("regexp_match"("content", '(?m)^\\s*\\[IMAGE\\]\\s*(https?://[^\\s]+)'::"text"))[1], ''::"text") END AS "cover_image",
    CASE WHEN COALESCE("content",'') ~* $re$(?n)^[[:blank:]]*\[[A-Za-z][^]]*[[:blank:]]audience[[:blank:]]*=$re$ THEN COALESCE(NULLIF("title",''),'Untitled') ELSE COALESCE(NULLIF("title", ''::"text"), ("regexp_match"("content", '(?m)^\\s*title:\\s*(.+)$'::"text"))[1], 'Untitled'::"text") END AS "display_title"
   FROM "public"."parari_books" "b"
  WHERE (("visibility" = 'public'::"text") AND ("is_deleted" IS NOT TRUE) AND (("expires_at" IS NULL) OR ("expires_at" > "now"())) AND (NOT (EXISTS ( SELECT 1
           FROM "public"."commerce_products" "p"
          WHERE (("p"."work_id" = "b"."id") AND ("p"."product_type" = 'work'::"text") AND ("p"."active" = true))))));
