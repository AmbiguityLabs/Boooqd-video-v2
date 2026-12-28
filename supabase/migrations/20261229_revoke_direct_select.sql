-- =============================================================================
-- 20261229_revoke_direct_select.sql
-- Additive hardening migration (does NOT modify earlier migrations).
-- Revokes direct client-role (PUBLIC, anon, authenticated) table access on
-- public.jobs and public.generations so every read goes exclusively through
-- the backend Worker (service_role) with JWT ownership checks.
-- =============================================================================

DO $$
BEGIN
  IF to_regclass('public.jobs') IS NOT NULL THEN
    ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON TABLE public.jobs FROM PUBLIC, anon, authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.jobs TO service_role;
  END IF;

  IF to_regclass('public.generations') IS NOT NULL THEN
    ALTER TABLE public.generations ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS own_generations ON public.generations;
    REVOKE ALL ON TABLE public.generations FROM PUBLIC, anon, authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.generations TO service_role;
  END IF;
END $$;
