export type PermissionGroup =
  | 'basic'
  | 'customer_contact'
  | 'payments'
  | 'lift_details'
  | 'pwd'
  | 'special_remarks';

export interface GroupPermission {
  read: boolean;
  write: boolean;
}

export type PermissionsMap = Record<PermissionGroup, GroupPermission>;

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  designation: string;
  is_active: boolean;
  is_admin: boolean;
  created_at: string;
}

export interface Builder {
  id: string;
  builder_name: string;
  office_address: string | null;
  contact_number: string | null;
  email: string | null;
}

export interface AccessibleProject {
  id: string;
  job_number: string;
  site_name: string;
  builder_id: string | null;
  builder_name: string;
  production_status: string;
  // basic
  site_address: string | null;
  jlpl_engineer: string | null;
  customer_code: string | null;
  // special_remarks
  special_remarks: string | null;
  // customer_contact
  builder_office_address: string | null;
  builder_contact_number: string | null;
  builder_email: string | null;
  site_contact: string | null;
  site_email: string | null;
  // payments
  agreement_value: number | null;
  payment_terms: string | null;
  due_percentage: number | null;
  due_amount: number | null;
  received_total: number | null;
  balance: number | null;
  // lift_details
  floor_designation: string | null;
  capacity: string | null;
  stops: number | null;
  speed: number | null;
  finish: string | null;
  special_inclusion: string | null;
  is17900: string | null;
  gad_status: string | null;
  // pwd
  pwd_contact_number: string | null;
  pwd_email: string | null;
  // system
  created_by: string;
  owner_name: string;
  created_at: string;
  updated_at: string;
  is_archived: boolean;
  access_role: 'owner' | 'full' | 'custom';
  permissions: PermissionsMap;
}

export interface PaymentEntry {
  id: string;
  project_id: string;
  amount: number;
  payment_date: string;
  reference_number: string | null;
  remarks: string | null;
  created_by: string;
  created_at: string;
}

export interface PwdComment {
  id: string;
  project_id: string;
  comment: string;
  comment_date: string;
  created_by: string;
  created_at: string;
  author?: { full_name: string; email: string };
}

export interface ProjectPermissionRecord {
  id: string;
  project_id: string;
  user_id: string;
  access_type: 'full' | 'custom';
  granted_by: string;
  created_at: string;
  profile?: Profile;
  groups?: Array<{
    id: string;
    group_name: PermissionGroup;
    can_read: boolean;
    can_write: boolean;
  }>;
}

export interface AuditLogEntry {
  id: string;
  project_id: string;
  user_id: string;
  action: string;
  field_name: string | null;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
  actor?: { full_name: string; email: string };
}

export interface SavedView {
  id: string;
  user_id: string;
  view_name: string;
  selected_columns: string[];
  filters: Record<string, string>;
  sorting: { field: string; dir: 'asc' | 'desc' };
  grouping: string | null;
  created_at: string;
}

export type ViewPreset = 'complete' | 'customer' | 'payments' | 'lift' | 'pwd';

export type NavSection =
  | 'dashboard'
  | 'all'
  | 'mine'
  | 'shared'
  | 'saved_views'
  | 'archived'
  | 'settings';
