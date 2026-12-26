-- Grant schema and table-level privileges to authenticated role
-- (Row Level Security policies still enforce all row & ownership restrictions)

grant usage on schema public to authenticated, anon;

grant select, insert, update, delete on table
  public.profiles,
  public.app_settings,
  public.builders,
  public.projects,
  public.payments,
  public.pwd_comments,
  public.project_permissions,
  public.project_permission_groups,
  public.project_audit_logs,
  public.saved_views,
  public.import_history
to authenticated;

grant execute on function
  public.get_accessible_projects(boolean),
  public.update_project_fields(uuid, jsonb),
  public.is_project_owner(uuid, uuid),
  public.has_full_access(uuid, uuid),
  public.has_group_permission(uuid, text, text, uuid),
  public.has_any_project_access(uuid, uuid)
to authenticated;

notify pgrst, 'reload schema';
