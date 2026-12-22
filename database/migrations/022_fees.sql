-- 022: fees inside Zivora (admin portal part two, item 6; owner's choice
-- "Zivora only for now": no Odoo link yet, no online payment).
-- An owner or finance admin adds a fee for a family (what it is for, amount,
-- due date), then marks it paid (date and how) or cancels it. The family's
-- guardians read their own family's fees. Children, teachers and academic
-- admins read none. Nothing existing changes.
create or replace function public.zivora_manages_fees()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles p
                where p.id = auth.uid() and p.role = 'admin' and p.admin_level in ('owner', 'finance'));
$$;
revoke execute on function public.zivora_manages_fees() from anon;

create table public.fee_invoices (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.family_groups(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 120),
  amount numeric(12, 2) not null check (amount > 0 and amount < 100000000),
  currency text not null default 'PKR' check (currency ~ '^[A-Z]{3}$'),
  due_on date not null,
  status text not null default 'due' check (status in ('due', 'paid', 'cancelled')),
  paid_on date,
  paid_how text check (length(paid_how) <= 120),
  note text check (length(note) <= 500),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'paid') = (paid_on is not null))
);
create index fee_invoices_family_idx on public.fee_invoices(family_id, due_on);

create or replace function public.zivora_touch_fee()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
create trigger zivora_touch_fee before update on public.fee_invoices
  for each row execute function public.zivora_touch_fee();

alter table public.fee_invoices enable row level security;
create policy "fee manager all" on public.fee_invoices for all
  using (public.zivora_manages_fees()) with check (public.zivora_manages_fees());
create policy "fee guardian read" on public.fee_invoices for select
  using (exists(select 1 from public.family_members m
                where m.family_id = fee_invoices.family_id and m.profile_id = auth.uid() and m.member_role = 'guardian'));

-- A finance admin needs the families' names to bill them, and nothing else
-- about the family: no members, learners or records.
create policy "fee manager reads family names" on public.family_groups for select
  using (public.zivora_manages_fees());

-- Who added, paid or cancelled a fee goes in the change log (migration 012).
create trigger zivora_audit after insert or update or delete on public.fee_invoices
  for each row execute function public.zivora_audit();
