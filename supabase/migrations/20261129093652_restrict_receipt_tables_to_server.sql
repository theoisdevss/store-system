-- Receipt signatures and approval snapshots are exposed only through
-- authenticated Edge Function workflows using the service role.
-- Browser clients must not query or mutate these tables directly.
REVOKE ALL PRIVILEGES ON TABLE public.receipt_approvals, public.receipt_confirmations
FROM anon, authenticated;
