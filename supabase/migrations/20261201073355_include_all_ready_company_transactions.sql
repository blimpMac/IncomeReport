-- Include every ready QuickBooks upload in company-scoped reports.
-- The deduplicated view already removes repeated overlapping rows across batches.
create or replace view public.income_all_transactions
with (security_invoker = true) as
select
  t.id,t.upload_id,t.source_row,t.division,t.project_group,t.sof_label,t.sof_key,t.sof_base,
  t.type,t.transaction_date,t.num,t.name,t.memo,t.account,t.debit,t.credit,t.balance,t.category,
  u.company
from public.income_transactions_ready t
join public.income_qb_uploads u on u.id = t.upload_id;

revoke all on table public.income_all_transactions from public;
grant select on table public.income_all_transactions to anon, authenticated;
notify pgrst, 'reload schema';
