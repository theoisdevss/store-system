-- Tighten direct Data API privileges for hotel-isolated operational tables.
-- All normal application access remains through authenticated RLS policies or
-- service-role Edge Functions. RLS does not protect TRUNCATE, so remove it.

revoke all privileges on all tables in schema public from anon;
revoke all privileges on all sequences in schema public from anon;

revoke truncate, references, trigger
on all tables in schema public
from anon, authenticated;

-- Explicit deny policy documents and preserves the no-direct-access boundary.
drop policy if exists receipt_approvals_explicit_deny_direct_access
on public.receipt_approvals;

create policy receipt_approvals_explicit_deny_direct_access
on public.receipt_approvals
for all
to anon, authenticated
using (false)
with check (false);
