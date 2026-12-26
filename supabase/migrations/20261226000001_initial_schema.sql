-- JLPL Coordinator Workspace - Initial Schema & Database-Enforced RBAC
-- Enables pgcrypto / uuid generation
create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. PROFILES (Employees)
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null,
  designation text not null default 'Coordinator',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, designation)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email,
    coalesce(new.raw_user_meta_data->>'designation', 'Coordinator')
  )
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 2. APP SETTINGS (Configurable Statuses & Options)
-- ============================================================================
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

insert into public.app_settings (key, value) values
  ('production_statuses', '[
    "Enquiry / Initial",
    "Order Confirmed",
    "Documentation Pending",
    "Documentation Completed",
    "Drawing / GAD Pending",
    "GAD Approved",
    "Material Pending",
    "In Production",
    "Production Completed",
    "Dispatch Pending",
    "Dispatched",
    "Installation Pending",
    "Installation In Progress",
    "Installation Completed",
    "Handover Completed",
    "On Hold",
    "Cancelled"
  ]'::jsonb),
  ('gad_statuses', '[
    "Pending",
    "Submitted",
    "Under Review",
    "Approved",
    "Rejected"
  ]'::jsonb),
  ('is17900_options', '[
    "Applicable",
    "Not Applicable",
    "Pending",
    "To Be Confirmed"
  ]'::jsonb)
on conflict (key) do nothing;

-- ============================================================================
-- 3. BUILDERS
-- ============================================================================
create table if not exists public.builders (
  id uuid primary key default gen_random_uuid(),
  builder_name text not null,
  office_address text,
  contact_number text,
  email text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.builders enable row level security;

-- ============================================================================
-- 4. PROJECTS
-- ============================================================================
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  job_number text not null unique,
  site_name text not null,
  builder_id uuid references public.builders(id) on delete restrict,
  builder_name text not null,
  site_address text,
  site_contact text,
  site_email text,
  jlpl_engineer text,
  customer_code text,
  production_status text not null default 'Enquiry / Initial',
  special_remarks text,
  -- Payment details
  agreement_value numeric(14,2) not null default 0 check (agreement_value >= 0),
  payment_terms text,
  due_percentage numeric(5,2) not null default 0 check (due_percentage >= 0 and due_percentage <= 100),
  -- Lift details
  floor_designation text,
  capacity text,
  stops integer check (stops is null or stops >= 0),
  speed numeric(6,2) check (speed is null or speed >= 0),
  finish text,
  special_inclusion text,
  is17900 text not null default 'To Be Confirmed',
  gad_status text not null default 'Pending',
  -- PWD details
  pwd_contact_number text,
  pwd_email text,
  -- System info
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now(),
  is_archived boolean not null default false,
  constraint projects_job_number_not_empty check (length(trim(job_number)) > 0),
  constraint projects_site_name_not_empty check (length(trim(site_name)) > 0),
  constraint projects_builder_name_not_empty check (length(trim(builder_name)) > 0),
  constraint projects_production_status_not_empty check (length(trim(production_status)) > 0)
);

create index if not exists idx_projects_job_number on public.projects (job_number);
create index if not exists idx_projects_site_name on public.projects (site_name);
create index if not exists idx_projects_builder_name on public.projects (builder_name);
create index if not exists idx_projects_production_status on public.projects (production_status);
create index if not exists idx_projects_created_by on public.projects (created_by);
create index if not exists idx_projects_is_archived on public.projects (is_archived);
create index if not exists idx_projects_updated_at on public.projects (updated_at desc);

alter table public.projects enable row level security;

-- ============================================================================
-- 5. PAYMENTS
-- ============================================================================
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  amount numeric(14,2) not null check (amount >= 0),
  payment_date date not null default current_date,
  reference_number text,
  remarks text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_payments_project_id on public.payments (project_id);
alter table public.payments enable row level security;

-- ============================================================================
-- 6. PWD COMMENTS HISTORY
-- ============================================================================
create table if not exists public.pwd_comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  comment text not null check (length(trim(comment)) > 0),
  comment_date date not null default current_date,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_pwd_comments_project_id on public.pwd_comments (project_id);
alter table public.pwd_comments enable row level security;

-- ============================================================================
-- 7. PROJECT PERMISSIONS & GROUPS
-- ============================================================================
create table if not exists public.project_permissions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  access_type text not null check (access_type in ('full', 'custom')),
  granted_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, user_id)
);

create index if not exists idx_project_permissions_project_user on public.project_permissions (project_id, user_id);
alter table public.project_permissions enable row level security;

create table if not exists public.project_permission_groups (
  id uuid primary key default gen_random_uuid(),
  permission_id uuid not null references public.project_permissions(id) on delete cascade,
  group_name text not null check (group_name in ('basic', 'customer_contact', 'payments', 'lift_details', 'pwd', 'special_remarks')),
  can_read boolean not null default false,
  can_write boolean not null default false,
  unique (permission_id, group_name)
);

create index if not exists idx_project_permission_groups_perm on public.project_permission_groups (permission_id);
alter table public.project_permission_groups enable row level security;

-- ============================================================================
-- 8. AUDIT LOGS (Immutable to ordinary users)
-- ============================================================================
create table if not exists public.project_audit_logs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  action text not null,
  field_name text,
  old_value text,
  new_value text,
  created_at timestamptz not null default now()
);

create index if not exists idx_project_audit_logs_project_id on public.project_audit_logs (project_id, created_at desc);
alter table public.project_audit_logs enable row level security;

-- ============================================================================
-- 9. SAVED VIEWS & IMPORT HISTORY
-- ============================================================================
create table if not exists public.saved_views (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  view_name text not null,
  selected_columns jsonb not null default '[]'::jsonb,
  filters jsonb not null default '{}'::jsonb,
  sorting jsonb not null default '{}'::jsonb,
  grouping text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.saved_views enable row level security;

create table if not exists public.import_history (
  id uuid primary key default gen_random_uuid(),
  uploaded_by uuid not null references public.profiles(id),
  file_name text not null,
  total_rows integer not null default 0,
  successful_rows integer not null default 0,
  failed_rows integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.import_history enable row level security;

-- ============================================================================
-- 10. SECURITY HELPER FUNCTIONS
-- ============================================================================
create or replace function public.is_project_owner(p_project_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.projects
    where id = p_project_id and created_by = p_user_id
  );
$$;

create or replace function public.has_full_access(p_project_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.projects
    where id = p_project_id and created_by = p_user_id
  ) or exists (
    select 1 from public.project_permissions
    where project_id = p_project_id and user_id = p_user_id and access_type = 'full'
  );
$$;

create or replace function public.has_group_permission(
  p_project_id uuid,
  p_group_name text,
  p_mode text default 'read',
  p_user_id uuid default auth.uid()
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.has_full_access(p_project_id, p_user_id)
    or exists (
      select 1
      from public.project_permissions pp
      join public.project_permission_groups ppg on ppg.permission_id = pp.id
      where pp.project_id = p_project_id
        and pp.user_id = p_user_id
        and pp.access_type = 'custom'
        and ppg.group_name = p_group_name
        and (
          (p_mode = 'read' and (ppg.can_read or ppg.can_write))
          or (p_mode = 'write' and ppg.can_write)
        )
    );
$$;

create or replace function public.has_any_project_access(p_project_id uuid, p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.projects where id = p_project_id and created_by = p_user_id
  ) or exists (
    select 1 from public.project_permissions where project_id = p_project_id and user_id = p_user_id
  );
$$;

-- ============================================================================
-- 11. ROW LEVEL SECURITY POLICIES
-- ============================================================================

-- Profiles: authenticated users can read active employee directory & update own name
create policy "Profiles readable by authenticated employees"
  on public.profiles for select to authenticated
  using (true);

create policy "Users can update own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- App settings: readable by all authenticated, updatable by authenticated
create policy "Settings readable by authenticated"
  on public.app_settings for select to authenticated
  using (true);

create policy "Settings updatable by authenticated"
  on public.app_settings for update to authenticated
  using (true)
  with check (true);

-- Builders: readable by authenticated, insertable/updatable by authenticated
create policy "Builders readable by authenticated"
  on public.builders for select to authenticated
  using (true);

create policy "Builders insertable by authenticated"
  on public.builders for insert to authenticated
  with check (created_by = auth.uid() or created_by is null);

create policy "Builders updatable by authenticated"
  on public.builders for update to authenticated
  using (true)
  with check (true);

-- Projects: STRICT! Direct table SELECT only for owner or FULL access.
-- Partial-access users MUST go through get_accessible_projects / get_project_detail RPCs
-- so restricted columns are never leaked via direct REST API calls.
create policy "Projects direct select for owner or full access only"
  on public.projects for select to authenticated
  using (public.has_full_access(id));

create policy "Projects insertable by authenticated owner"
  on public.projects for insert to authenticated
  with check (created_by = auth.uid());

create policy "Projects updatable by owner or full access"
  on public.projects for update to authenticated
  using (public.has_full_access(id))
  with check (public.has_full_access(id));

create policy "Projects deletable only by owner"
  on public.projects for delete to authenticated
  using (created_by = auth.uid());

-- Payments: group 'payments'
create policy "Payments readable with payments read permission"
  on public.payments for select to authenticated
  using (public.has_group_permission(project_id, 'payments', 'read'));

create policy "Payments insertable with payments write permission"
  on public.payments for insert to authenticated
  with check (public.has_group_permission(project_id, 'payments', 'write') and created_by = auth.uid());

create policy "Payments updatable with payments write permission"
  on public.payments for update to authenticated
  using (public.has_group_permission(project_id, 'payments', 'write'));

create policy "Payments deletable with payments write permission"
  on public.payments for delete to authenticated
  using (public.has_group_permission(project_id, 'payments', 'write'));

-- PWD Comments: group 'pwd'
create policy "PWD comments readable with pwd read permission"
  on public.pwd_comments for select to authenticated
  using (public.has_group_permission(project_id, 'pwd', 'read'));

create policy "PWD comments insertable with pwd write permission"
  on public.pwd_comments for insert to authenticated
  with check (public.has_group_permission(project_id, 'pwd', 'write') and created_by = auth.uid());

-- Project Permissions: only owner can manage; recipient can read their own
create policy "Permissions readable by owner or recipient"
  on public.project_permissions for select to authenticated
  using (public.is_project_owner(project_id) or user_id = auth.uid());

create policy "Permissions manageable only by owner"
  on public.project_permissions for insert to authenticated
  with check (public.is_project_owner(project_id) and granted_by = auth.uid());

create policy "Permissions updatable only by owner"
  on public.project_permissions for update to authenticated
  using (public.is_project_owner(project_id))
  with check (public.is_project_owner(project_id));

create policy "Permissions deletable only by owner"
  on public.project_permissions for delete to authenticated
  using (public.is_project_owner(project_id));

-- Permission Groups
create policy "Permission groups readable by owner or recipient"
  on public.project_permission_groups for select to authenticated
  using (
    exists (
      select 1 from public.project_permissions pp
      where pp.id = permission_id
        and (public.is_project_owner(pp.project_id) or pp.user_id = auth.uid())
    )
  );

create policy "Permission groups manageable only by owner"
  on public.project_permission_groups for all to authenticated
  using (
    exists (
      select 1 from public.project_permissions pp
      where pp.id = permission_id and public.is_project_owner(pp.project_id)
    )
  )
  with check (
    exists (
      select 1 from public.project_permissions pp
      where pp.id = permission_id and public.is_project_owner(pp.project_id)
    )
  );

-- Audit logs: readable by anyone with project access; immutable (no update/delete)
create policy "Audit logs readable by project users"
  on public.project_audit_logs for select to authenticated
  using (public.has_any_project_access(project_id));

create policy "Audit logs insertable by project writers"
  on public.project_audit_logs for insert to authenticated
  with check (public.has_any_project_access(project_id) and user_id = auth.uid());

-- Saved views: private to each user
create policy "Saved views private to user"
  on public.saved_views for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Import history: readable and insertable by authenticated user for their own imports
create policy "Import history readable by uploader"
  on public.import_history for select to authenticated
  using (uploaded_by = auth.uid());

create policy "Import history insertable by uploader"
  on public.import_history for insert to authenticated
  with check (uploaded_by = auth.uid());

-- ============================================================================
-- 12. PERMISSION-AWARE SECURE RPCs (Field-Group Enforcement)
-- ============================================================================

-- Returns all accessible projects with restricted fields masked to NULL
create or replace function public.get_accessible_projects(p_include_archived boolean default false)
returns table (
  id uuid,
  job_number text,
  site_name text,
  builder_id uuid,
  builder_name text,
  production_status text,
  -- basic group
  site_address text,
  jlpl_engineer text,
  customer_code text,
  -- special_remarks group
  special_remarks text,
  -- customer_contact group
  builder_office_address text,
  builder_contact_number text,
  builder_email text,
  site_contact text,
  site_email text,
  -- payments group
  agreement_value numeric,
  payment_terms text,
  due_percentage numeric,
  due_amount numeric,
  received_total numeric,
  balance numeric,
  -- lift_details group
  floor_designation text,
  capacity text,
  stops integer,
  speed numeric,
  finish text,
  special_inclusion text,
  is17900 text,
  gad_status text,
  -- pwd group
  pwd_contact_number text,
  pwd_email text,
  -- system & permissions
  created_by uuid,
  owner_name text,
  created_at timestamptz,
  updated_at timestamptz,
  is_archived boolean,
  access_role text,
  permissions jsonb
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  return query
  with user_perms as (
    select
      p.id as proj_id,
      (p.created_by = v_uid) as is_owner,
      coalesce(pp.access_type, case when p.created_by = v_uid then 'owner' else null end) as role_type,
      (p.created_by = v_uid or pp.access_type = 'full') as is_full
    from public.projects p
    left join public.project_permissions pp
      on pp.project_id = p.id and pp.user_id = v_uid
    where (p.created_by = v_uid or pp.user_id is not null)
      and (p_include_archived or p.is_archived = false)
  ),
  group_perms as (
    select
      up.proj_id,
      (up.is_full or coalesce(bool_or(ppg.group_name = 'basic' and (ppg.can_read or ppg.can_write)), false)) as r_basic,
      (up.is_full or coalesce(bool_or(ppg.group_name = 'basic' and ppg.can_write), false)) as w_basic,
      (up.is_full or coalesce(bool_or(ppg.group_name = 'customer_contact' and (ppg.can_read or ppg.can_write)), false)) as r_customer,
      (up.is_full or coalesce(bool_or(ppg.group_name = 'customer_contact' and ppg.can_write), false)) as w_customer,
      (up.is_full or coalesce(bool_or(ppg.group_name = 'payments' and (ppg.can_read or ppg.can_write)), false)) as r_payments,
      (up.is_full or coalesce(bool_or(ppg.group_name = 'payments' and ppg.can_write), false)) as w_payments,
      (up.is_full or coalesce(bool_or(ppg.group_name = 'lift_details' and (ppg.can_read or ppg.can_write)), false)) as r_lift,
      (up.is_full or coalesce(bool_or(ppg.group_name = 'lift_details' and ppg.can_write), false)) as w_lift,
      (up.is_full or coalesce(bool_or(ppg.group_name = 'pwd' and (ppg.can_read or ppg.can_write)), false)) as r_pwd,
      (up.is_full or coalesce(bool_or(ppg.group_name = 'pwd' and ppg.can_write), false)) as w_pwd,
      (up.is_full or coalesce(bool_or(ppg.group_name = 'special_remarks' and (ppg.can_read or ppg.can_write)), false)) as r_remarks,
      (up.is_full or coalesce(bool_or(ppg.group_name = 'special_remarks' and ppg.can_write), false)) as w_remarks
    from user_perms up
    left join public.project_permissions pp
      on pp.project_id = up.proj_id and pp.user_id = v_uid
    left join public.project_permission_groups ppg
      on ppg.permission_id = pp.id
    group by up.proj_id, up.is_full
  ),
  pay_totals as (
    select py.project_id, coalesce(sum(py.amount), 0)::numeric(14,2) as total_paid
    from public.payments py
    group by py.project_id
  )
  select
    p.id,
    p.job_number,
    p.site_name,
    p.builder_id,
    p.builder_name,
    p.production_status,
    case when gp.r_basic then p.site_address else null end,
    case when gp.r_basic then p.jlpl_engineer else null end,
    case when gp.r_basic then p.customer_code else null end,
    case when gp.r_remarks then p.special_remarks else null end,
    case when gp.r_customer then b.office_address else null end,
    case when gp.r_customer then b.contact_number else null end,
    case when gp.r_customer then b.email else null end,
    case when gp.r_customer then p.site_contact else null end,
    case when gp.r_customer then p.site_email else null end,
    case when gp.r_payments then p.agreement_value else null end,
    case when gp.r_payments then p.payment_terms else null end,
    case when gp.r_payments then p.due_percentage else null end,
    case when gp.r_payments then round((p.agreement_value * p.due_percentage) / 100.0, 2) else null end,
    case when gp.r_payments then coalesce(pt.total_paid, 0) else null end,
    case when gp.r_payments then (p.agreement_value - coalesce(pt.total_paid, 0)) else null end,
    case when gp.r_lift then p.floor_designation else null end,
    case when gp.r_lift then p.capacity else null end,
    case when gp.r_lift then p.stops else null end,
    case when gp.r_lift then p.speed else null end,
    case when gp.r_lift then p.finish else null end,
    case when gp.r_lift then p.special_inclusion else null end,
    case when gp.r_lift then p.is17900 else null end,
    case when gp.r_lift then p.gad_status else null end,
    case when gp.r_pwd then p.pwd_contact_number else null end,
    case when gp.r_pwd then p.pwd_email else null end,
    p.created_by,
    coalesce(prof.full_name, prof.email) as owner_name,
    p.created_at,
    p.updated_at,
    p.is_archived,
    up.role_type as access_role,
    jsonb_build_object(
      'basic', jsonb_build_object('read', gp.r_basic, 'write', gp.w_basic),
      'customer_contact', jsonb_build_object('read', gp.r_customer, 'write', gp.w_customer),
      'payments', jsonb_build_object('read', gp.r_payments, 'write', gp.w_payments),
      'lift_details', jsonb_build_object('read', gp.r_lift, 'write', gp.w_lift),
      'pwd', jsonb_build_object('read', gp.r_pwd, 'write', gp.w_pwd),
      'special_remarks', jsonb_build_object('read', gp.r_remarks, 'write', gp.w_remarks)
    ) as permissions
  from public.projects p
  join user_perms up on up.proj_id = p.id
  join group_perms gp on gp.proj_id = p.id
  left join public.builders b on b.id = p.builder_id
  left join public.profiles prof on prof.id = p.created_by
  left join pay_totals pt on pt.project_id = p.id
  order by p.updated_at desc;
end;
$$;

-- Secure field-group-enforced update RPC + automatic audit logging
create or replace function public.update_project_fields(
  p_project_id uuid,
  p_updates jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_old public.projects%rowtype;
  v_w_basic boolean;
  v_w_customer boolean;
  v_w_payments boolean;
  v_w_lift boolean;
  v_w_pwd boolean;
  v_w_remarks boolean;
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_old from public.projects where id = p_project_id;
  if not found then
    raise exception 'Project not found';
  end if;

  if not public.has_any_project_access(p_project_id, v_uid) then
    raise exception 'Access denied';
  end if;

  v_w_basic := public.has_group_permission(p_project_id, 'basic', 'write', v_uid);
  v_w_customer := public.has_group_permission(p_project_id, 'customer_contact', 'write', v_uid);
  v_w_payments := public.has_group_permission(p_project_id, 'payments', 'write', v_uid);
  v_w_lift := public.has_group_permission(p_project_id, 'lift_details', 'write', v_uid);
  v_w_pwd := public.has_group_permission(p_project_id, 'pwd', 'write', v_uid);
  v_w_remarks := public.has_group_permission(p_project_id, 'special_remarks', 'write', v_uid);

  -- Enforce archive/restore only by owner
  if p_updates ? 'is_archived' and v_old.created_by <> v_uid then
    raise exception 'Only project owner can archive or restore a project';
  end if;

  -- Check group write permissions for supplied keys
  if (p_updates ?| array['job_number','site_name','builder_name','builder_id','site_address','jlpl_engineer','production_status','customer_code']) and not v_w_basic then
    raise exception 'No write permission for Basic Project Details';
  end if;
  if (p_updates ?| array['site_contact','site_email']) and not v_w_customer then
    raise exception 'No write permission for Customer Contact';
  end if;
  if (p_updates ?| array['agreement_value','payment_terms','due_percentage']) and not v_w_payments then
    raise exception 'No write permission for Payment Details';
  end if;
  if (p_updates ?| array['floor_designation','capacity','stops','speed','finish','special_inclusion','is17900','gad_status']) and not v_w_lift then
    raise exception 'No write permission for Lift Details';
  end if;
  if (p_updates ?| array['pwd_contact_number','pwd_email']) and not v_w_pwd then
    raise exception 'No write permission for PWD Details';
  end if;
  if (p_updates ? 'special_remarks') and not v_w_remarks then
    raise exception 'No write permission for Special Remarks';
  end if;

  update public.projects set
    job_number = coalesce(nullif(trim(p_updates->>'job_number'), ''), job_number),
    site_name = coalesce(nullif(trim(p_updates->>'site_name'), ''), site_name),
    builder_name = coalesce(nullif(trim(p_updates->>'builder_name'), ''), builder_name),
    builder_id = case when p_updates ? 'builder_id' then (p_updates->>'builder_id')::uuid else builder_id end,
    site_address = case when p_updates ? 'site_address' then p_updates->>'site_address' else site_address end,
    jlpl_engineer = case when p_updates ? 'jlpl_engineer' then p_updates->>'jlpl_engineer' else jlpl_engineer end,
    production_status = coalesce(nullif(trim(p_updates->>'production_status'), ''), production_status),
    customer_code = case when p_updates ? 'customer_code' then p_updates->>'customer_code' else customer_code end,
    site_contact = case when p_updates ? 'site_contact' then p_updates->>'site_contact' else site_contact end,
    site_email = case when p_updates ? 'site_email' then p_updates->>'site_email' else site_email end,
    agreement_value = case when p_updates ? 'agreement_value' then (p_updates->>'agreement_value')::numeric else agreement_value end,
    payment_terms = case when p_updates ? 'payment_terms' then p_updates->>'payment_terms' else payment_terms end,
    due_percentage = case when p_updates ? 'due_percentage' then (p_updates->>'due_percentage')::numeric else due_percentage end,
    floor_designation = case when p_updates ? 'floor_designation' then p_updates->>'floor_designation' else floor_designation end,
    capacity = case when p_updates ? 'capacity' then p_updates->>'capacity' else capacity end,
    stops = case when p_updates ? 'stops' then nullif(p_updates->>'stops', '')::integer else stops end,
    speed = case when p_updates ? 'speed' then nullif(p_updates->>'speed', '')::numeric else speed end,
    finish = case when p_updates ? 'finish' then p_updates->>'finish' else finish end,
    special_inclusion = case when p_updates ? 'special_inclusion' then p_updates->>'special_inclusion' else special_inclusion end,
    is17900 = coalesce(nullif(trim(p_updates->>'is17900'), ''), is17900),
    gad_status = coalesce(nullif(trim(p_updates->>'gad_status'), ''), gad_status),
    pwd_contact_number = case when p_updates ? 'pwd_contact_number' then p_updates->>'pwd_contact_number' else pwd_contact_number end,
    pwd_email = case when p_updates ? 'pwd_email' then p_updates->>'pwd_email' else pwd_email end,
    special_remarks = case when p_updates ? 'special_remarks' then p_updates->>'special_remarks' else special_remarks end,
    is_archived = case when p_updates ? 'is_archived' then (p_updates->>'is_archived')::boolean else is_archived end,
    updated_by = v_uid,
    updated_at = now()
  where id = p_project_id;

  -- Record audit logs for key tracked fields
  if p_updates ? 'production_status' and (p_updates->>'production_status') is distinct from v_old.production_status then
    insert into public.project_audit_logs (project_id, user_id, action, field_name, old_value, new_value)
    values (p_project_id, v_uid, 'STATUS_CHANGE', 'production_status', v_old.production_status, p_updates->>'production_status');
  end if;

  if p_updates ? 'gad_status' and (p_updates->>'gad_status') is distinct from v_old.gad_status then
    insert into public.project_audit_logs (project_id, user_id, action, field_name, old_value, new_value)
    values (p_project_id, v_uid, 'STATUS_CHANGE', 'gad_status', v_old.gad_status, p_updates->>'gad_status');
  end if;

  if p_updates ? 'agreement_value' and (p_updates->>'agreement_value')::numeric is distinct from v_old.agreement_value then
    insert into public.project_audit_logs (project_id, user_id, action, field_name, old_value, new_value)
    values (p_project_id, v_uid, 'FINANCIAL_CHANGE', 'agreement_value', v_old.agreement_value::text, p_updates->>'agreement_value');
  end if;

  if p_updates ? 'due_percentage' and (p_updates->>'due_percentage')::numeric is distinct from v_old.due_percentage then
    insert into public.project_audit_logs (project_id, user_id, action, field_name, old_value, new_value)
    values (p_project_id, v_uid, 'FINANCIAL_CHANGE', 'due_percentage', v_old.due_percentage::text, p_updates->>'due_percentage');
  end if;

  if p_updates ? 'is_archived' and (p_updates->>'is_archived')::boolean is distinct from v_old.is_archived then
    insert into public.project_audit_logs (project_id, user_id, action, field_name, old_value, new_value)
    values (p_project_id, v_uid, 'ARCHIVE_CHANGE', 'is_archived', v_old.is_archived::text, p_updates->>'is_archived');
  end if;
end;
$$;
