-- Atomic transaction creation for the Add Transaction form.
-- Replaces the previous client-side "update balance, then insert record" flow,
-- which could leave a balance change behind when the insert failed.

create or replace function public.create_transaction(
  p_book_id uuid,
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
  v_transaction_id uuid;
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

  -- Balance update + transaction insert happen in one database transaction.
  update public.accounts
     set balance = balance + case
       when p_type = 'income' then p_amount
       else -p_amount
     end
   where id = p_account_id;

  insert into public.transactions (
    book_id,
    amount,
    type,
    category_id,
    account_id,
    member_id,
    date,
    description
  )
  values (
    p_book_id,
    p_amount,
    p_type,
    p_category_id,
    p_account_id,
    p_member_id,
    p_date,
    coalesce(p_description, '')
  )
  returning id into v_transaction_id;

  return v_transaction_id;
end;
$$;

create or replace function public.create_transfer(
  p_book_id uuid,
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
  v_transfer_id uuid;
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

  -- Lock both rows in a stable order to avoid deadlocks between opposite transfers.
  perform 1
    from public.accounts
   where id in (p_from_account_id, p_to_account_id)
   order by id
   for update;

  update public.accounts
     set balance = balance - p_amount
   where id = p_from_account_id;

  update public.accounts
     set balance = balance + p_amount
   where id = p_to_account_id;

  insert into public.transfer_transactions (
    book_id,
    from_account_id,
    to_account_id,
    amount,
    date,
    description,
    member_id
  )
  values (
    p_book_id,
    p_from_account_id,
    p_to_account_id,
    p_amount,
    p_date,
    coalesce(p_description, ''),
    p_member_id
  )
  returning id into v_transfer_id;

  return v_transfer_id;
end;
$$;

revoke all on function public.create_transaction(
  uuid, integer, text, uuid, uuid, uuid, date, text
) from public, anon;

grant execute on function public.create_transaction(
  uuid, integer, text, uuid, uuid, uuid, date, text
) to authenticated, service_role;

revoke all on function public.create_transfer(
  uuid, integer, uuid, uuid, uuid, date, text
) from public, anon;

grant execute on function public.create_transfer(
  uuid, integer, uuid, uuid, uuid, date, text
) to authenticated, service_role;
