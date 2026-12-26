-- Add admin flag to profiles and designate gargihoh@gmail.com as initial Admin
alter table public.profiles
  add column if not exists is_admin boolean not null default false;

update public.profiles
set is_admin = true,
    designation = 'Admin'
where lower(email) = 'gargihoh@gmail.com';

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_admin boolean := lower(new.email) = 'gargihoh@gmail.com';
begin
  insert into public.profiles (id, full_name, email, designation, is_admin)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    case when v_is_admin then 'Admin' else coalesce(new.raw_user_meta_data->>'designation', 'Coordinator') end,
    v_is_admin
  )
  on conflict (id) do update
    set email = excluded.email,
        is_admin = public.profiles.is_admin or excluded.is_admin;
  return new;
end;
$$;

-- Allow admins to manage employee profiles (e.g. activate/deactivate, designation)
create policy "Admins can update any profile"
  on public.profiles for update to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin = true
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.is_admin = true
    )
  );
