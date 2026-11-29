create or replace function private.write_stocktake_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_old jsonb;
  v_new jsonb;
  v_row jsonb;
  v_session_id uuid;
  v_hotel_code text;
begin
  if tg_op = 'INSERT' then
    v_new := to_jsonb(new);
    v_row := v_new;
  elsif tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    v_row := v_new;
  else
    v_old := to_jsonb(old);
    v_row := v_old;
  end if;

  v_session_id := nullif(v_row->>'session_id','')::uuid;
  select s.hotel_code into v_hotel_code
  from public.stocktake_sessions s
  where s.id = v_session_id;

  insert into public.admin_audit_log
    (hotel_code, actor_id, actor_email, operation, table_name, entity_id, old_data, new_data)
  values
    (v_hotel_code, auth.uid(), auth.jwt()->>'email', tg_op, tg_table_name,
     coalesce(v_row->>'id', v_row->>'item_id'), v_old, v_new);

  if tg_op = 'DELETE' then return old; else return new; end if;
end
$function$;

revoke all on function private.write_stocktake_audit_log() from public, anon, authenticated;

drop trigger if exists audit_hotel_price_overrides on public.hotel_price_overrides;
create trigger audit_hotel_price_overrides
after insert or update or delete on public.hotel_price_overrides
for each row execute function public.write_admin_audit_log();

drop trigger if exists audit_stocktake_sessions on public.stocktake_sessions;
create trigger audit_stocktake_sessions
after insert or update or delete on public.stocktake_sessions
for each row execute function public.write_admin_audit_log();

drop trigger if exists audit_stocktake_lines on public.stocktake_lines;
create trigger audit_stocktake_lines
after insert or update or delete on public.stocktake_lines
for each row execute function private.write_stocktake_audit_log();

drop trigger if exists audit_receipt_approvals on public.receipt_approvals;
create trigger audit_receipt_approvals
after insert or update or delete on public.receipt_approvals
for each row execute function public.write_admin_audit_log();
