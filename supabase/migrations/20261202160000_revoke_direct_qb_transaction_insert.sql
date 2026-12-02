-- QB transactions must be written through the authenticated batch RPC, which
-- calculates the indexed signature and per-upload occurrence used for reads.
revoke insert on table public.income_qb_transactions from anon, authenticated;
grant select on table public.income_qb_transactions to authenticated;
