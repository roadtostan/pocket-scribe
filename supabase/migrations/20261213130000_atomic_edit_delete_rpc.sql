-- Atomic edit/delete for finance transactions (Phase 1.5).
-- All balance changes and row changes happen inside a single database
-- transaction, and balances are adjusted by difference so manual balance
-- corrections made from the Wallet page are preserved.

-- =========================================================
-- Atomic update transaction (income/expense)
-- =========================================================
create or replace function public.update_transaction(
  p_book_id uuid,
  p_transaction_id uuid,
  p_amount integer,
  p_type text,
  p_category_id uuid,
  p_account_id uuid,
  p_member_id uuid,
  p_date date,
  p_description text default ''
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_old public.transactions%rowtype;
  v_category_type text;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be greater than zero';
  end if;

  if p_type is null or p_type not in ('income', 'expense') then
    raise exception 'Invalid transaction type';
  end if;

  if p_date is null then
    raise exception 'Date is required';
  end if;

  select *
    into v_old
    from public.transactions
   where id = p_transaction_id
     and book_id = p_book_id
   for update;

  if v_old.id is null then
    raise exception 'Transaction not found for this book';
  end if;

  select type
    into v_category_type
    from public.categories
   where id = p_category_id;

  if v_category_type is null then
    raise exception 'Category not found';
  end if;

  if v_category_type not in (p_type, 'both') then
    raise exception 'Category does not match the transaction type';
  end if;

  if not exists (
    select 1
      from public.accounts
     where id = p_account_id
       and book_id = p_book_id
  ) then
    raise exception 'Account not found for this book';
  end if;

  if not exists (
    select 1
      from public.members
     where id = p_member_id
       and book_id = p_book_id
  ) then
    raise exception 'Member not found for this book';
  end if;

  -- Lock every affected account in a stable order.
  perform 1
    from public.accounts
   where id in (v_old.account_id, p_account_id)
   order by id
   for update;

  -- Reverse the old effect, then apply the new one.
  update public.accounts
     set balance = balance + case
       when v_old.type = 'income' then -v_old.amount
       else v_old.amount
     end
   where id = v_old.account_id;

  update public.accounts
     set balance = balance + case
       when p_type = 'income' then p_amount
       else -p_amount
     end
   where id = p_account_id;

  update public.transactions
     set amount = p_amount,
         type = p_type,
         category_id = p_category_id,
         account_id = p_account_id,
         member_id = p_member_id,
         date = p_date,
         description = coalesce(p_description, '')
   where id = p_transaction_id;

  return p_transaction_id;
end;
$$;

-- =========================================================
-- Atomic update transfer
-- =========================================================
create or replace function public.update_transfer(
  p_book_id uuid,
  p_transfer_id uuid,
  p_amount integer,
  p_from_account_id uuid,
  p_to_account_id uuid,
  p_member_id uuid,
  p_date date,
  p_description text default ''
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_old public.transfer_transactions%rowtype;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be greater than zero';
  end if;

  if p_from_account_id is null
     or p_to_account_id is null
     or p_from_account_id = p_to_account_id then
    raise exception 'Source and destination accounts must be different';
  end if;

  if p_date is null then
    raise exception 'Date is required';
  end if;

  select *
    into v_old
    from public.transfer_transactions
   where id = p_transfer_id
     and book_id = p_book_id
   for update;

  if v_old.id is null then
    raise exception 'Transfer not found for this book';
  end if;

  if not exists (
    select 1
      from public.accounts
     where id = p_from_account_id
       and book_id = p_book_id
  ) then
    raise exception 'Source account not found for this book';
  end if;

  if not exists (
    select 1
      from public.accounts
     where id = p_to_account_id
       and book_id = p_book_id
  ) then
    raise exception 'Destination account not found for this book';
  end if;

  if not exists (
    select 1
      from public.members
     where id = p_member_id
       and book_id = p_book_id
  ) then
    raise exception 'Member not found for this book';
  end if;

  perform 1
    from public.accounts
   where id in (
     v_old.from_account_id,
     v_old.to_account_id,
     p_from_account_id,
     p_to_account_id
   )
   order by id
   for update;

  -- Reverse the old transfer.
  update public.accounts
     set balance = balance + v_old.amount
   where id = v_old.from_account_id;

  update public.accounts
     set balance = balance - v_old.amount
   where id = v_old.to_account_id;

  -- Apply the new transfer.
  update public.accounts
     set balance = balance - p_amount
   where id = p_from_account_id;

  update public.accounts
     set balance = balance + p_amount
   where id = p_to_account_id;

  update public.transfer_transactions
     set from_account_id = p_from_account_id,
         to_account_id = p_to_account_id,
         amount = p_amount,
         date = p_date,
         description = coalesce(p_description, ''),
         member_id = p_member_id
   where id = p_transfer_id;

  return p_transfer_id;
end;
$$;

-- =========================================================
-- Atomic delete transaction (income/expense)
-- =========================================================
create or replace function public.delete_transaction(
  p_book_id uuid,
  p_transaction_id uuid
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_old public.transactions%rowtype;
begin
  select *
    into v_old
    from public.transactions
   where id = p_transaction_id
     and book_id = p_book_id
   for update;

  if v_old.id is null then
    raise exception 'Transaction not found for this book';
  end if;

  perform 1
    from public.accounts
   where id = v_old.account_id
   for update;

  update public.accounts
     set balance = balance + case
       when v_old.type = 'income' then -v_old.amount
       else v_old.amount
     end
   where id = v_old.account_id;

  delete from public.transactions where id = p_transaction_id;

  return p_transaction_id;
end;
$$;

-- =========================================================
-- Atomic delete transfer
-- =========================================================
create or replace function public.delete_transfer(
  p_book_id uuid,
  p_transfer_id uuid
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_old public.transfer_transactions%rowtype;
begin
  select *
    into v_old
    from public.transfer_transactions
   where id = p_transfer_id
     and book_id = p_book_id
   for update;

  if v_old.id is null then
    raise exception 'Transfer not found for this book';
  end if;

  perform 1
    from public.accounts
   where id in (v_old.from_account_id, v_old.to_account_id)
   order by id
   for update;

  update public.accounts
     set balance = balance + v_old.amount
   where id = v_old.from_account_id;

  update public.accounts
     set balance = balance - v_old.amount
   where id = v_old.to_account_id;

  delete from public.transfer_transactions where id = p_transfer_id;

  return p_transfer_id;
end;
$$;

-- =========================================================
-- Permissions
-- =========================================================
revoke all on function public.update_transaction(
  uuid, uuid, integer, text, uuid, uuid, uuid, date, text
) from public, anon;

grant execute on function public.update_transaction(
  uuid, uuid, integer, text, uuid, uuid, uuid, date, text
) to authenticated, service_role;

revoke all on function public.update_transfer(
  uuid, uuid, integer, uuid, uuid, uuid, date, text
) from public, anon;

grant execute on function public.update_transfer(
  uuid, uuid, integer, uuid, uuid, uuid, date, text
) to authenticated, service_role;

revoke all on function public.delete_transaction(
  uuid, uuid
) from public, anon;

grant execute on function public.delete_transaction(
  uuid, uuid
) to authenticated, service_role;

revoke all on function public.delete_transfer(
  uuid, uuid
) from public, anon;

grant execute on function public.delete_transfer(
  uuid, uuid
) to authenticated, service_role;
