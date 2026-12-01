
create or replace function public.income_sof_summary_by_company(p_company text)
returns table (
  sof_key text, sof_label text, sof_base text, transaction_count bigint,
  first_transaction_date date, last_transaction_date date, revenue numeric,
  materials numeric, labor numeric, overhead numeric, other_cost numeric,
  total_cost numeric, gross_profit numeric, margin_pct numeric, project_name text,
  project_status text, contract_value numeric, final_contract_value numeric,
  materials_budget numeric, labor_budget numeric, overhead_budget numeric,
  total_cost_budget numeric, budget_variance numeric
)
language sql stable set search_path = ''
as $function$
  with grouped as (
    select coalesce(nullif(t.sof_key, ''), 'UNASSIGNED') as sof_key,
      coalesce(max(nullif(t.sof_label, '')), 'Unassigned') as sof_label,
      max(nullif(t.sof_base, '')) as sof_base,
      count(*)::bigint as transaction_count,
      min(t.transaction_date) as first_transaction_date,
      max(t.transaction_date) as last_transaction_date,
      round(sum(case when t.category = 'Revenue' then t.credit-t.debit else 0 end), 2) as revenue,
      round(sum(case when t.category = 'Materials' then t.debit-t.credit else 0 end), 2) as materials,
      round(sum(case when t.category = 'Labor' then t.debit-t.credit else 0 end), 2) as labor,
      round(sum(case when t.category = 'Overhead' then t.debit-t.credit else 0 end), 2) as overhead,
      round(sum(case when t.category = 'Other' then t.debit-t.credit else 0 end), 2) as other_cost
    from public.income_all_transactions t
    where t.company = p_company
    group by coalesce(nullif(t.sof_key, ''), 'UNASSIGNED')
  )
  select g.sof_key, g.sof_label, g.sof_base, g.transaction_count,
    g.first_transaction_date, g.last_transaction_date, g.revenue, g.materials,
    g.labor, g.overhead, g.other_cost,
    round(g.materials+g.labor+g.overhead+g.other_cost, 2),
    round(g.revenue-(g.materials+g.labor+g.overhead+g.other_cost), 2),
    case when g.revenue <> 0 then
      round((g.revenue-(g.materials+g.labor+g.overhead+g.other_cost))/g.revenue*100, 2)
      else null end,
    r.project_name, r.project_status, r.contract_value, r.final_contract_value,
    r.materials_budget, r.labor_budget, r.overhead_budget, r.total_cost_budget,
    case when r.total_cost_budget is not null and r.total_cost_budget <> 0 then
      round(r.total_cost_budget-(g.materials+g.labor+g.overhead+g.other_cost), 2)
      else null end
  from grouped g
  left join lateral (
    select rr.project_name, rr.project_status, rr.contract_value, rr.final_contract_value,
      rr.materials_budget, rr.labor_budget, rr.overhead_budget, rr.total_cost_budget
    from public.income_reference_projects rr
    where rr.sof_key = g.sof_key
      or (rr.sof_base is not null and rr.sof_base = g.sof_base)
    order by (rr.sof_key = g.sof_key) desc, rr.source_row
    limit 1
  ) r on true;
$function$;

create or replace function public.income_cost_account_breakdown_by_company(
  p_company text, p_sof_base text default null
)
returns table (
  category text, account text, transaction_count bigint,
  debit numeric, credit numeric, net_cost numeric
)
language sql stable set search_path = ''
as $function$
  select t.category,
    coalesce(nullif(btrim(t.account), ''), 'Unspecified') as account,
    count(*)::bigint as transaction_count,
    round(sum(t.debit), 2) as debit,
    round(sum(t.credit), 2) as credit,
    round(sum(t.debit-t.credit), 2) as net_cost
  from public.income_all_transactions t
  where t.company = p_company
    and t.category <> 'Revenue'
    and (p_sof_base is null or t.sof_base = p_sof_base)
  group by t.category, coalesce(nullif(btrim(t.account), ''), 'Unspecified')
  order by t.category, abs(sum(t.debit-t.credit)) desc,
    coalesce(nullif(btrim(t.account), ''), 'Unspecified');
$function$;

revoke all on function public.income_sof_summary_by_company(text) from public, anon;
grant execute on function public.income_sof_summary_by_company(text) to authenticated;
revoke all on function public.income_cost_account_breakdown_by_company(text,text) from public, anon;
grant execute on function public.income_cost_account_breakdown_by_company(text,text) to authenticated;
