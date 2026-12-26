import type { AccessibleProject, PermissionGroup, ViewPreset } from '../types/database';

export interface ColumnDef {
  key: keyof AccessibleProject;
  label: string;
  group: PermissionGroup | 'mandatory' | 'system';
  mandatory?: boolean;
  type?: 'text' | 'currency' | 'percent' | 'number' | 'date' | 'status';
  align?: 'left' | 'right';
}

export const ALL_COLUMNS: ColumnDef[] = [
  // 4 Mandatory Identifiers (always visible, never removable)
  { key: 'job_number', label: 'Job No.', group: 'mandatory', mandatory: true },
  { key: 'site_name', label: 'Site Name', group: 'mandatory', mandatory: true },
  { key: 'builder_name', label: 'Builder Name', group: 'mandatory', mandatory: true },
  { key: 'production_status', label: 'Production Status', group: 'mandatory', mandatory: true, type: 'status' },

  // Basic
  { key: 'site_address', label: 'Site Address', group: 'basic' },
  { key: 'jlpl_engineer', label: 'JLPL Engineer', group: 'basic' },
  { key: 'customer_code', label: 'Customer Code', group: 'basic' },

  // Customer Contact
  { key: 'builder_contact_number', label: 'Builder Contact', group: 'customer_contact' },
  { key: 'builder_email', label: 'Builder Email', group: 'customer_contact' },
  { key: 'builder_office_address', label: 'Builder Office Address', group: 'customer_contact' },
  { key: 'site_contact', label: 'Site Contact', group: 'customer_contact' },
  { key: 'site_email', label: 'Site Email', group: 'customer_contact' },

  // Payments
  { key: 'agreement_value', label: 'Agreement Value', group: 'payments', type: 'currency', align: 'right' },
  { key: 'payment_terms', label: 'Payment Terms', group: 'payments' },
  { key: 'due_percentage', label: 'Due %', group: 'payments', type: 'percent', align: 'right' },
  { key: 'due_amount', label: 'Due Amount', group: 'payments', type: 'currency', align: 'right' },
  { key: 'received_total', label: 'Received Total', group: 'payments', type: 'currency', align: 'right' },
  { key: 'balance', label: 'Balance', group: 'payments', type: 'currency', align: 'right' },

  // Lift Details
  { key: 'floor_designation', label: 'Floor Designation', group: 'lift_details' },
  { key: 'capacity', label: 'Capacity', group: 'lift_details' },
  { key: 'stops', label: 'Stops', group: 'lift_details', type: 'number', align: 'right' },
  { key: 'speed', label: 'Speed (m/s)', group: 'lift_details', type: 'number', align: 'right' },
  { key: 'finish', label: 'Finish', group: 'lift_details' },
  { key: 'special_inclusion', label: 'Special Inclusion', group: 'lift_details' },
  { key: 'is17900', label: 'IS17900', group: 'lift_details' },
  { key: 'gad_status', label: 'GAD Status', group: 'lift_details', type: 'status' },

  // PWD
  { key: 'pwd_contact_number', label: 'PWD Contact', group: 'pwd' },
  { key: 'pwd_email', label: 'PWD Email', group: 'pwd' },

  // Special Remarks
  { key: 'special_remarks', label: 'Special Remarks', group: 'special_remarks' },

  // System
  { key: 'owner_name', label: 'Owner', group: 'system' },
  { key: 'updated_at', label: 'Last Updated', group: 'system', type: 'date' },
];

export const VIEW_PRESETS: Record<ViewPreset, { label: string; columns: Array<keyof AccessibleProject> }> = {
  complete: {
    label: 'Complete View',
    columns: [
      'job_number', 'site_name', 'builder_name', 'production_status',
      'jlpl_engineer', 'customer_code', 'agreement_value', 'due_percentage',
      'received_total', 'balance', 'stops', 'is17900', 'gad_status', 'updated_at',
    ],
  },
  customer: {
    label: 'Customer Contact',
    columns: [
      'job_number', 'site_name', 'builder_name', 'production_status',
      'builder_contact_number', 'builder_email', 'builder_office_address',
      'site_contact', 'site_email', 'site_address',
    ],
  },
  payments: {
    label: 'Payment View',
    columns: [
      'job_number', 'site_name', 'builder_name', 'production_status',
      'agreement_value', 'payment_terms', 'due_percentage',
      'due_amount', 'received_total', 'balance',
    ],
  },
  lift: {
    label: 'Lift Details',
    columns: [
      'job_number', 'site_name', 'builder_name', 'production_status',
      'jlpl_engineer', 'floor_designation', 'capacity', 'stops',
      'speed', 'finish', 'special_inclusion', 'is17900', 'gad_status',
    ],
  },
  pwd: {
    label: 'PWD View',
    columns: [
      'job_number', 'site_name', 'builder_name', 'production_status',
      'pwd_contact_number', 'pwd_email',
    ],
  },
};

export function canReadColumn(project: AccessibleProject, col: ColumnDef): boolean {
  if (col.group === 'mandatory' || col.group === 'system') return true;
  return Boolean(project.permissions?.[col.group]?.read);
}

export const PERMISSION_GROUP_LABELS: Record<PermissionGroup, { title: string; description: string }> = {
  basic: {
    title: 'Basic Project Details',
    description: 'Site address, JLPL engineer, customer code, and status updates',
  },
  customer_contact: {
    title: 'Customer Contact',
    description: 'Builder office/contact details and site contact/email',
  },
  payments: {
    title: 'Payment Details',
    description: 'Agreement value, due %, payment terms, and payment entries',
  },
  lift_details: {
    title: 'Lift Details',
    description: 'Floor designation, capacity, stops, speed, finish, IS17900, and GAD status',
  },
  pwd: {
    title: 'PWD Documentation',
    description: 'PWD contact details and dated PWD comments history',
  },
  special_remarks: {
    title: 'Special Remarks',
    description: 'Project-level special remarks and notes',
  },
};
