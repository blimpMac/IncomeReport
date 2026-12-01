
create or replace function public.income_dashboard_filtered_by_company(p_month date default null,p_sof_base text default null,p_company text default 'Greenlight Power Inc.')
returns jsonb language sql stable set search_path='' as $$
with f as (
 select t.* from public.income_all_transactions t where t.company=p_company
 and (p_month is null or (t.transaction_date>=date_trunc('month',p_month)::date and t.transaction_date<(date_trunc('month',p_month)+interval '1 month')::date))
 and (p_sof_base is null or nullif(trim(t.sof_base),'')=p_sof_base)
), a as (
 select count(*)::bigint transaction_count,count(distinct nullif(trim(sof_base),''))::bigint unique_sof,
 count(*) filter(where sof_base is null or trim(sof_base)='')::bigint unassigned_count,
 round(coalesce(sum(case when category='Revenue' then credit-debit else 0 end),0),2) revenue,
 round(coalesce(sum(case when category='Materials' then debit-credit else 0 end),0),2) materials,
 round(coalesce(sum(case when category='Labor' then debit-credit else 0 end),0),2) labor,
 round(coalesce(sum(case when category='Overhead' then debit-credit else 0 end),0),2) overhead,
 round(coalesce(sum(case when category='Other' then debit-credit else 0 end),0),2) other_cost from f
), ac as (
 select coalesce(account,'Unspecified') account,round(sum(debit-credit),2) net_cost from f
 where category<>'Revenue' group by coalesce(account,'Unspecified') order by abs(sum(debit-credit)) desc limit 5
), sg as (
 select coalesce(nullif(trim(sof_base),''),'UNASSIGNED') sof_base,coalesce(max(nullif(sof_label,'')),'Unassigned') sof_label,
 count(*)::bigint transaction_count,
 round(sum(case when category='Revenue' then credit-debit else 0 end),2) revenue,
 round(sum(case when category='Materials' then debit-credit else 0 end),2) materials,
 round(sum(case when category='Labor' then debit-credit else 0 end),2) labor,
 round(sum(case when category='Overhead' then debit-credit else 0 end),2) overhead,
 round(sum(case when category='Other' then debit-credit else 0 end),2) other_cost from f
 group by coalesce(nullif(trim(sof_base),''),'UNASSIGNED')
), sr as (
 select sof_base,sof_label,transaction_count,revenue,materials,labor,overhead,other_cost,
 round(materials+labor+overhead+other_cost,2) total_cost,
 round(revenue-(materials+labor+overhead+other_cost),2) gross_profit,
 case when revenue<>0 then round((revenue-(materials+labor+overhead+other_cost))/revenue*100,2) end margin_pct from sg
), m as (
 select distinct to_char(transaction_date,'YYYY-MM') month_value from public.income_all_transactions
 where company=p_company and transaction_date is not null
), s as (
 select nullif(trim(sof_base),'') sof_base,max(nullif(sof_label,'')) sof_label
 from public.income_all_transactions where company=p_company and nullif(trim(sof_base),'') is not null
 group by nullif(trim(sof_base),'')
)
select jsonb_build_object('report',jsonb_build_object(
 'transaction_count',a.transaction_count,'unique_sof',a.unique_sof,'unassigned_count',a.unassigned_count,
 'revenue',a.revenue,'materials',a.materials,'labor',a.labor,'overhead',a.overhead,'other_cost',a.other_cost,
 'total_cost',round(a.materials+a.labor+a.overhead+a.other_cost,2),
 'gross_profit',round(a.revenue-(a.materials+a.labor+a.overhead+a.other_cost),2),
 'margin_pct',case when a.revenue<>0 then round((a.revenue-(a.materials+a.labor+a.overhead+a.other_cost))/a.revenue*100,2) end,
 'top_cost_accounts',coalesce((select jsonb_agg(jsonb_build_object('account',account,'net_cost',net_cost)) from ac),'[]'::jsonb)),
 'sof_rows',coalesce((select jsonb_agg(to_jsonb(sr) order by abs(sr.revenue)+abs(sr.total_cost)) from sr),'[]'::jsonb),
 'months',coalesce((select jsonb_agg(month_value order by month_value desc) from m),'[]'::jsonb),
 'sofs',coalesce((select jsonb_agg(jsonb_build_object('sof_base',sof_base,'sof_label',coalesce(sof_label,'')) order by case when sof_base~'^\\d+$' then sof_base::int else 2147483647 end,sof_base) from s),'[]'::jsonb)
) from a;
$$;

create or replace function public.income_monthly_report_by_company(p_month date,p_company text)
returns jsonb language sql stable set search_path='' as $$
with b as (select date_trunc('month',p_month)::date d1,(date_trunc('month',p_month)+interval '1 month')::date d2),
t as (select x.* from public.income_all_transactions x,b where x.company=p_company and x.transaction_date>=b.d1 and x.transaction_date<b.d2),
a as (
 select count(*)::bigint transaction_count,count(distinct nullif(sof_key,''))::bigint unique_sof,
 count(*) filter(where sof_key is null or sof_key='')::bigint unassigned_count,
 round(coalesce(sum(case when category='Revenue' then credit-debit else 0 end),0),2) revenue,
 round(coalesce(sum(case when category='Materials' then debit-credit else 0 end),0),2) materials,
 round(coalesce(sum(case when category='Labor' then debit-credit else 0 end),0),2) labor,
 round(coalesce(sum(case when category='Overhead' then debit-credit else 0 end),0),2) overhead,
 round(coalesce(sum(case when category='Other' then debit-credit else 0 end),0),2) other_cost from t
), ac as (select coalesce(account,'Unspecified') account,round(sum(debit-credit),2) net_cost from t
 where category<>'Revenue' group by coalesce(account,'Unspecified') order by abs(sum(debit-credit)) desc limit 5)
select jsonb_build_object('month',to_char(p_month,'YYYY-MM'),'transaction_count',a.transaction_count,
 'unique_sof',a.unique_sof,'unassigned_count',a.unassigned_count,'revenue',a.revenue,'materials',a.materials,
 'labor',a.labor,'overhead',a.overhead,'other_cost',a.other_cost,
 'total_cost',round(a.materials+a.labor+a.overhead+a.other_cost,2),
 'gross_profit',round(a.revenue-(a.materials+a.labor+a.overhead+a.other_cost),2),
 'margin_pct',case when a.revenue<>0 then round((a.revenue-(a.materials+a.labor+a.overhead+a.other_cost))/a.revenue*100,2) end,
 'top_cost_accounts',coalesce((select jsonb_agg(jsonb_build_object('account',account,'net_cost',net_cost)) from ac),'[]'::jsonb)) from a;
$$;

create or replace function public.income_monthly_sof_summary_by_company(p_month date,p_company text)
returns table(sof_key text,sof_label text,transaction_count bigint,revenue numeric,materials numeric,labor numeric,overhead numeric,other_cost numeric,total_cost numeric,gross_profit numeric,margin_pct numeric)
language sql stable set search_path='' as $$
with b as (select date_trunc('month',p_month)::date d1,(date_trunc('month',p_month)+interval '1 month')::date d2),
g as (select coalesce(nullif(t.sof_key,''),'UNASSIGNED') sof_key,coalesce(max(nullif(t.sof_label,'')),'Unassigned') sof_label,
 count(*)::bigint transaction_count,
 round(sum(case when t.category='Revenue' then t.credit-t.debit else 0 end),2) revenue,
 round(sum(case when t.category='Materials' then t.debit-t.credit else 0 end),2) materials,
 round(sum(case when t.category='Labor' then t.debit-t.credit else 0 end),2) labor,
 round(sum(case when t.category='Overhead' then t.debit-t.credit else 0 end),2) overhead,
 round(sum(case when t.category='Other' then t.debit-t.credit else 0 end),2) other_cost
 from public.income_all_transactions t,b where t.company=p_company and t.transaction_date>=b.d1 and t.transaction_date<b.d2
 group by coalesce(nullif(t.sof_key,''),'UNASSIGNED'))
select g.sof_key,g.sof_label,g.transaction_count,g.revenue,g.materials,g.labor,g.overhead,g.other_cost,
 round(g.materials+g.labor+g.overhead+g.other_cost,2),round(g.revenue-(g.materials+g.labor+g.overhead+g.other_cost),2),
 case when g.revenue<>0 then round((g.revenue-(g.materials+g.labor+g.overhead+g.other_cost))/g.revenue*100,2) end
from g order by abs(g.revenue)+abs(g.materials+g.labor+g.overhead+g.other_cost) desc;
$$;

revoke all on function public.income_dashboard_filtered_by_company(date,text,text) from public,anon;
grant execute on function public.income_dashboard_filtered_by_company(date,text,text) to authenticated;
revoke all on function public.income_monthly_report_by_company(date,text) from public,anon;
grant execute on function public.income_monthly_report_by_company(date,text) to authenticated;
revoke all on function public.income_monthly_sof_summary_by_company(date,text) from public,anon;
grant execute on function public.income_monthly_sof_summary_by_company(date,text) to authenticated;
