-- Restore authenticated API access to CPL role verification.
-- Row-level security remains enabled; users can only read their own verified assignment.
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT ON TABLE public.cpl_role_assignments TO authenticated;
NOTIFY pgrst, 'reload schema';
