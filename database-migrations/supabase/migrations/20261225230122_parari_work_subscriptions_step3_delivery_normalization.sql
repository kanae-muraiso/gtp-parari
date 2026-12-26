-- STEP 3 hardening: match APPLICATION's trimmed workId, including
-- PostgreSQL-compatible UUID spellings. No existing data is changed.
BEGIN;
CREATE OR REPLACE FUNCTION public.parari_subscription_delivery_ids(p_definition jsonb)
RETURNS SETOF uuid LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE b jsonb; target uuid;
BEGIN
 FOR b IN SELECT value FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_definition->'blocks')='array' THEN p_definition->'blocks' ELSE '[]'::jsonb END)
 LOOP
  IF b->>'type'='delivery' AND b->>'targetType'='work' AND jsonb_typeof(b->'workId')='string' THEN
   BEGIN
    target:=btrim(b->>'workId', U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')::uuid;
   EXCEPTION WHEN invalid_text_representation THEN CONTINUE;
   END;
   RETURN NEXT target;
  END IF;
 END LOOP;
 RETURN;
END $$;
COMMIT;
