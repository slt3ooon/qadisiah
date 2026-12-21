
-- Create rate_limits table for tracking failed attempts
CREATE TABLE IF NOT EXISTS public.rate_limits (
  key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  blocked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for efficient cleanup of expired blocks
CREATE INDEX idx_rate_limits_blocked ON public.rate_limits(blocked_until) 
  WHERE blocked_until IS NOT NULL;

-- Enable RLS
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

-- No public access policies - this table is only accessed via service role key in edge functions
