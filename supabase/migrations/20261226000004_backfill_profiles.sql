-- Backfill profiles for any auth.users created before the handle_new_user trigger was applied
insert into public.profiles (id, full_name, email, designation, is_admin)
select
  u.id,
  coalesce(u.raw_user_meta_data->>'full_name', split_part(u.email, '@', 1)),
  u.email,
  case when lower(u.email) = 'gargihoh@gmail.com' then 'Admin' else coalesce(u.raw_user_meta_data->>'designation', 'Coordinator') end,
  lower(u.email) = 'gargihoh@gmail.com'
from auth.users u
where not exists (
  select 1 from public.profiles p where p.id = u.id
);

-- Ensure gargihoh@gmail.com is marked as Admin
update public.profiles
set is_admin = true,
    designation = 'Admin'
where lower(email) = 'gargihoh@gmail.com';

notify pgrst, 'reload schema';
