-- PostgreSQL requires recreating the function when its result columns change.
DROP FUNCTION IF EXISTS public.consume_rate_limit(text, integer, integer, integer, boolean);
CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_key text,
  p_max_attempts integer,
  p_window_seconds integer,
  p_block_seconds integer,
  p_reset boolean DEFAULT false
)
RETURNS TABLE(allowed boolean, retry_after integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  rec public.rate_limits%ROWTYPE;
  now_ts timestamptz := now();
BEGIN
  IF p_reset THEN
    DELETE FROM public.rate_limits WHERE key = p_key;
    RETURN QUERY SELECT true, 0;
    RETURN;
  END IF;

  SELECT * INTO rec FROM public.rate_limits WHERE key = p_key FOR UPDATE;

  IF rec.key IS NULL THEN
    INSERT INTO public.rate_limits(key, attempts, blocked_until, created_at, updated_at)
    VALUES (p_key, 1, NULL, now_ts, now_ts);
    RETURN QUERY SELECT true, 0;
    RETURN;
  END IF;

  IF rec.blocked_until IS NOT NULL AND rec.blocked_until > now_ts THEN
    RETURN QUERY SELECT false, GREATEST(1, CEIL(EXTRACT(EPOCH FROM (rec.blocked_until - now_ts)))::int);
    RETURN;
  END IF;

  IF rec.updated_at < now_ts - make_interval(secs => p_window_seconds) THEN
    UPDATE public.rate_limits
      SET attempts = 1, blocked_until = NULL, updated_at = now_ts
      WHERE key = p_key;
    RETURN QUERY SELECT true, 0;
    RETURN;
  END IF;

  IF rec.attempts + 1 > p_max_attempts THEN
    UPDATE public.rate_limits
      SET attempts = rec.attempts + 1,
          blocked_until = now_ts + make_interval(secs => p_block_seconds),
          updated_at = now_ts
      WHERE key = p_key;
    RETURN QUERY SELECT false, p_block_seconds;
    RETURN;
  END IF;

  UPDATE public.rate_limits
    SET attempts = rec.attempts + 1, updated_at = now_ts
    WHERE key = p_key;
  RETURN QUERY SELECT true, 0;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_rate_limit(text, integer, integer, integer, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(text, integer, integer, integer, boolean) TO service_role;
