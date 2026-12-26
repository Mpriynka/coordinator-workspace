# JLPL Coordinator Workspace
## Product Requirements & Technical Design Document

**Version:** 1.0  
**Project Type:** Internal Business Management Application  
**Organization:** JLPL – Elevators & Lifts  
**Primary Users:** Coordinators and Managers  
**Target Platforms:** Desktop, Android, iOS, Tablet (PWA)

---

# 1. Project Overview

## 1.1 Problem Statement

Currently, JLPL employees use Excel sheets to maintain information about customers, builders, lift installation sites, contracts, production status, payments, and PWD documentation.

As the amount of data grows, this approach creates several problems:

- Finding specific project information takes time.
- Different employees may maintain separate copies of the same data.
- Sharing information while maintaining privacy and access restrictions is difficult.
- Viewing only specific information, such as payment details or contact information, requires navigating large spreadsheets.
- Tracking changes and identifying who modified information is difficult.
- Calculating financial subtotals and percentages manually can lead to errors.
- Excel sheets are not particularly convenient on mobile devices.

## 1.2 Proposed Solution

Develop a centralized, responsive web application called **JLPL Coordinator Workspace**.

The application will provide a structured database where coordinators and managers can:

1. Create and manage lift installation projects.
2. Maintain builder, customer, site, contract, payment, production, and PWD information.
3. View project information through customizable views.
4. Search, sort, filter, and group records.
5. Export filtered information into Excel.
6. Share individual projects with other JLPL employees.
7. Assign granular read and write permissions.
8. Track changes through an audit history.
9. Access the application through desktop and mobile devices.

## 1.3 Core Design Philosophy

The application should follow these principles:

- **Single source of truth:** A project has one canonical record, regardless of how many views display it.
- **Flexible presentation:** Users should be able to see the same project through different views.
- **Secure sharing:** Project access must be explicitly granted.
- **Mobile-first usability:** Every major operation must work on a phone.
- **Excel compatibility:** Existing spreadsheet workflows should remain supported through import and export.
- **Data integrity:** Financial calculations and critical changes must be handled carefully.
- **Minimal complexity:** Employees should be able to use the application without technical training.

---

# 2. Users and Access Management

## 2.1 User Types

The initial application will support two employee categories:

| User | Responsibilities |
|---|---|
| Coordinator | Creates and manages projects, maintains information and shares projects. |
| Manager | Creates and manages projects, maintains information and shares projects. |

Both categories should have the same project-level capabilities initially. The distinction can be extended later if JLPL requires organizational reporting or administrative controls.

Every employee must have an authenticated account.

Public registration must be disabled. Accounts should be created or invited by an authorized company administrator.

## 2.2 Project Ownership

Every project must have an owner (creator).

The employee who creates a project becomes its owner.

The owner has complete control over that project, including:

- Reading all project information.
- Editing all project information.
- Deleting or archiving the project.
- Sharing the project with other employees.
- Granting and revoking permissions.
- Changing previously granted permissions.
- Viewing the project's activity history.

A project can have only one owner at a time.

## 2.3 Project-Level Sharing and RBAC

This is one of the most important features of the application.

**Access to a project must be private by default. Only its creator can grant access to other employees.**

The creator can share a project with one or multiple employees.

Each employee can receive either full access or partial access.

### A. Full Access

The recipient can:

- View all project information.
- Edit all project information.
- Export the information they can access.

Full access does not transfer ownership or sharing rights.

### B. Partial Access

The creator can select individual information groups and grant separate read/write permissions.

For example:

| Information Group | Employee A | Employee B |
|---|---|---|
| Basic Project Details | Read + Write | Read |
| Customer Contact | Read + Write | No Access |
| Payment Details | Read | No Access |
| Lift Details | Read + Write | Read |
| PWD Details | Read + Write | Read + Write |
| Special Remarks | Read | No Access |

The permission options for each group are:

- No Access
- Read Only
- Read + Write

### C. Permission Management Interface

Inside each project, the owner should have a **Manage Access** section.

The interface should allow the owner to:

1. Search for an existing JLPL employee.
2. Select the employee.
3. Choose Full Access or Custom Access.
4. Select the information groups.
5. Assign Read or Read + Write permissions.
6. Review the permission summary.
7. Confirm and save.

The owner must also be able to modify or revoke access later.

### D. Important Permission Rules

1. Only the project creator can grant, modify, or revoke access.
2. A recipient cannot share the project with another employee.
3. A recipient cannot change project ownership.
4. Users must not be able to access unshared projects.
5. Read-only users must not be able to modify information.
6. Users must not be able to access restricted fields through direct API requests.
7. Excel exports must respect the user's permissions.
8. Shared project information must remain accessible only while the permission exists.
9. Removing an employee's access must immediately revoke their access to future requests.

**Important:** These restrictions must be implemented at the database/backend level, not merely by hiding buttons in the frontend.

---

# 3. Data Structure and Organization

The application must use a structured relational database rather than storing all project information in one large spreadsheet-like table.

The central entity is a **Project**, identified by its unique Job Number.

## 3.1 Mandatory Project Identifiers

These four fields must always be displayed, regardless of the selected view:

1. Site Name
2. Builder Name
3. Job Number
4. Production Status

These are the application's permanent project identifiers.

Every project list, search result, filtered table, and project detail header must include these four fields.

## 3.2 Information Groups

Project information should be divided into the following logical groups.

### Group 1: Basic Project Details

| Field | Data Type | Required |
|---|---|---|
| Job Number | Text (Unique UID) | Yes |
| Site Name | Text | Yes |
| Builder Name | Text / Relationship | Yes |
| Site Address | Text | No |
| JLPL Engineer | Text / Employee | No |
| Production Status | Enum | Yes |
| Customer Code | Text | No |
| Special Remarks | Long Text | No |

### Group 2: Customer Contact Information

**Builder Information**

| Field | Data Type |
|---|---|
| Builder Name | Text |
| Office Address | Text |
| Contact Number | Text |
| Email | Email |

**Site Information**

| Field | Data Type |
|---|---|
| Site Name | Text |
| Site Address | Text |
| Site Contact | Text |
| Site Email | Email |

Contact numbers must be stored as text, not numbers, to preserve country codes and leading zeroes.

Builder and site contacts should be maintained separately.

### Group 3: Payment Details

| Field | Data Type |
|---|---|
| Agreement Value | Currency (INR) |
| Payment Terms | Long Text |
| Due % | Percentage |
| Due Amount | Currency (INR) |
| Received Total | Currency (INR) |
| Balance | Currency (INR) |

**Calculation rules:**

- Due Amount = Agreement Value × Due Percentage / 100.
- Balance = Agreement Value − Received Total.
- Received Total should preferably be calculated from individual payment entries.
- Percentages must be stored and calculated accurately.
- Financial values must use decimal/numeric types, never floating-point arithmetic.

The system should display amounts in Indian currency format (₹).

The application should support manual adjustments only through an explicitly authorized process, with an audit record.

The precise meaning of Due % and whether it represents the current payment milestone or total outstanding percentage must be confirmed before finalizing the production calculation logic.

### Group 4: Lift Details

| Field | Data Type |
|---|---|
| Floor Designation | Text |
| Capacity | Text / Number |
| Stops | Integer |
| Speed | Decimal |
| Finish | Text |
| Special Inclusion | Long Text |
| IS17900 | Enum |

The IS17900 field should initially support:

- Applicable
- Not Applicable
- Pending
- To Be Confirmed

These values should be configurable if JLPL uses a different classification.

### Group 5: PWD Documentation

| Field | Data Type |
|---|---|
| PWD Documents Contact Number | Text |
| PWD Documents Email ID | Email |
| PWD Comments | Multiple Entries |

**PWD Comments must support multiple dated entries.**

Instead of maintaining one text field, implement a separate PWD Comments History.

Each entry should contain:

- Comment / Update
- Date
- Added By
- Created At

Example:

| Date | Comment |
|---|---|
| 12/12/2026 | Initial PWD documents requested. |
| 16/12/2026 | Revised drawings submitted. |
| 21/12/2026 | Awaiting approval. |

Users with write permission for PWD Details can add new entries.

Previous entries should not be silently overwritten.

### Group 6: System Information

These fields should be generated and maintained automatically:

- Project ID (UUID)
- Created By
- Created At
- Last Updated By
- Last Updated At
- Archived Status
- Project Owner

These fields should not be editable through ordinary project forms.

---

# 4. Application Navigation and Interface

The application should have a clean, professional business dashboard.

Avoid making it look like a traditional spreadsheet application. The design should be closer to a modern CRM or project management application.

## 4.1 Main Navigation

The desktop sidebar should contain:

1. Dashboard
2. All Projects
3. My Projects
4. Shared With Me
5. Saved Views
6. Archived Projects
7. Settings

The mobile application should use a compact bottom navigation or collapsible navigation drawer.

## 4.2 Dashboard

The dashboard should provide a quick overview of the employee's accessible projects.

Suggested summary cards:

- Total Accessible Projects
- Projects in Production
- Projects Pending Production
- Projects on Hold
- Projects Completed
- Total Agreement Value
- Total Received Amount
- Total Outstanding Balance

All dashboard calculations must consider the employee's project and field-level permissions.

A user must not receive aggregate financial information from projects whose payment details they cannot access.

The dashboard should also include:

- Recently Updated Projects
- Recently Accessed Projects
- Projects Created by Me
- Projects Shared With Me
- Quick Search

## 4.3 All Projects / Project Listing

This is the application's primary working screen.

The interface should display projects in a table on desktop and a compact card/list layout on mobile.

**Mandatory columns:**

| Job No. | Site Name | Builder Name | Production Status |
|---|---|---|---|

Additional columns should be configurable.

Users should be able to:

- Show or hide optional columns.
- Rearrange columns.
- Sort by any accessible field.
- Search by Job Number, Site Name, Builder Name, or Customer Code.
- Apply multiple filters simultaneously.
- Group projects by selected attributes.
- Save frequently used filter configurations.
- Export the currently filtered data.

The four mandatory identifiers must never be removable.

## 4.4 Project Details Page

Clicking a project should open its detailed view.

The top section must always show:

- Site Name
- Builder Name
- Job Number
- Production Status

Below this, information should be organized into tabs or sections.

Suggested layout:

**Overview | Customer | Payments | Lift Details | PWD | Activity | Access**

Each tab should display only the information the logged-in employee is authorized to see.

For example, an employee with only payment access should not see the customer contact details.

The project page should also have:

- Edit button (only when permitted).
- Export button (only when permitted).
- Activity history (only when permitted).
- Manage Access (project owner only).

## 4.5 Flexible Views

Different employees have different information requirements.

The application must support predefined views.

### View A: Complete Project View

Displays all accessible project information.

### View B: Customer Contact View

Displays:

- Site Name
- Builder Name
- Job Number
- Production Status
- Builder Contact Number
- Builder Email
- Office Address
- Site Contact
- Site Email
- Site Address

### View C: Payment View

Displays:

- Site Name
- Builder Name
- Job Number
- Production Status
- Agreement Value
- Payment Terms
- Due %
- Due Amount
- Received Total
- Balance

### View D: Lift Details View

Displays:

- Site Name
- Builder Name
- Job Number
- Production Status
- JLPL Engineer
- Floor Designation
- Capacity
- Stops
- Speed
- Finish
- Special Inclusion
- IS17900

### View E: PWD View

Displays:

- Site Name
- Builder Name
- Job Number
- Production Status
- PWD Contact Number
- PWD Email
- PWD Comments History

### Custom Views

Employees should eventually be able to create their own views by selecting fields, filters, sorting, and grouping.

However, custom views must never override permissions.

If an employee does not have access to Payment Details, they must not be able to add payment fields to a custom view.

---

# 5. Search, Filters and Data Organization

A strong filtering system is essential because the application may eventually contain thousands of projects.

## 5.1 Global Search

Search should support:

- Job Number
- Site Name
- Builder Name
- Customer Code
- JLPL Engineer

Search results must be restricted to projects accessible to the logged-in employee.

## 5.2 Filters

Support multiple simultaneous filters.

Examples:

- Production Status = In Production
- Builder Name = ABC Builders
- JLPL Engineer = Employee X
- Stops = 10
- IS17900 = Applicable
- Agreement Value greater than ₹10,00,000
- Balance greater than ₹5,00,000

Support date-based filters for creation, updates, and PWD comments where applicable.

## 5.3 Sorting

Allow ascending and descending sorting by:

- Job Number
- Site Name
- Builder Name
- Production Status
- Agreement Value
- Balance
- Due Percentage
- Created Date
- Last Updated Date

## 5.4 Grouping

Allow grouping by:

- Builder Name
- Production Status
- JLPL Engineer
- Customer Code
- IS17900

Grouped views should display group-level record counts and authorized financial subtotals.

---

# 6. Excel Import and Export

Excel compatibility is a major requirement because employees currently work with Excel sheets.

## 6.1 Excel Export

The application must support exporting information in `.xlsx` format.

Export options:

1. Export all accessible projects.
2. Export currently filtered projects.
3. Export selected projects.
4. Export the current view.
5. Export an individual project.

Exported files should contain only fields the user is permitted to read.

### Subtotal Excel

The export system should support:

- Total Agreement Value
- Total Received Amount
- Total Balance
- Total Due Amount
- Record Count

Subtotals should be calculated based on the selected records and the user's permissions.

When grouping is enabled, provide group-wise subtotals and a grand total.

For example:

| Builder | Projects | Agreement Value | Received | Balance |
|---|---:|---:|---:|---:|
| Builder A | 10 | ₹50,00,000 | ₹30,00,000 | ₹20,00,000 |
| Builder B | 5 | ₹25,00,000 | ₹15,00,000 | ₹10,00,000 |
| Grand Total | 15 | ₹75,00,000 | ₹45,00,000 | ₹30,00,000 |

## 6.2 Excel Import

The application should support importing existing Excel records.

The import workflow:

1. Upload an Excel file.
2. Select the relevant worksheet.
3. Map Excel columns to application fields.
4. Preview the imported records.
5. Validate mandatory fields.
6. Detect duplicate Job Numbers.
7. Highlight invalid or incomplete rows.
8. Allow correction or rejection of invalid records.
9. Confirm the import.
10. Display an import summary.

Do not silently overwrite existing projects.

For duplicate Job Numbers, provide explicit options to skip or update records, depending on the user's permissions.

Maintain an import history containing:

- File Name
- Imported By
- Import Date
- Total Rows
- Successful Rows
- Failed Rows

---

# 7. Additional Functionalities

## 7.1 Confirmation Before Important Changes

The application should provide an additional confirmation step for sensitive actions.

Examples:

- Changing Production Status.
- Modifying Agreement Value.
- Modifying Received Total.
- Changing Due Percentage.
- Deleting or archiving a project.
- Modifying PWD information.
- Granting or revoking access.
- Bulk updating multiple projects.

For important changes, display:

- Field Name
- Previous Value
- New Value
- User performing the action

Require explicit confirmation before saving.

For financial changes and access modifications, show a more prominent confirmation dialog.

Ordinary text edits should not require repeated confirmation for every individual field.

## 7.2 Audit History

Every important modification must be recorded.

Each audit entry should include:

- Project ID
- User ID
- Action
- Field Changed
- Old Value
- New Value
- Timestamp

The project activity section should display changes in chronological order.

Audit entries must be immutable to ordinary users.

## 7.3 Project Archiving

Instead of permanently deleting records, support archiving.

Archived projects:

- Should disappear from normal project listings.
- Should remain searchable by authorized users.
- Should retain their history.
- Should not be included in normal subtotals unless explicitly selected.

Only the project owner should be able to archive or restore a project.

## 7.4 Notifications

Future functionality:

- Project shared with you.
- Access permissions changed.
- Project information updated.
- Production status changed.
- Important project remarks added.

Notifications should be configurable.

---

# 8. Proposed Production Status Workflow

Production Status must be a controlled dropdown rather than free-form text.

The initial suggested statuses are:

1. Enquiry / Initial
2. Order Confirmed
3. Documentation Pending
4. Documentation Completed
5. Drawing / GAD Pending
6. GAD Approved
7. Material Pending
8. In Production
9. Production Completed
10. Dispatch Pending
11. Dispatched
12. Installation Pending
13. Installation In Progress
14. Installation Completed
15. Handover Completed
16. On Hold
17. Cancelled

These are proposed values, not assumed official JLPL statuses.

The system should allow the authorized company administrator to configure the available statuses.

**Important workflow considerations:**

- Status changes must be recorded in the activity history.
- Every status change must record who changed it and when.
- The application should not automatically force a project into the next status.
- On Hold and Cancelled should be available as exceptional states.
- A project should retain its previous status history.

Production Status is separate from GAD Status.

GAD Status should be maintained as its own field with configurable values such as Pending, Submitted, Under Review, Approved, and Rejected.

---

# 9. Technical Architecture

## 9.1 Recommended Technology Stack

- React + TypeScript + vite
- Python + Fastapi
- PostgreSQL
- Supabase

### Why Supabase?

Supabase is preferable to a basic Firebase setup for this application because:

- The data is naturally relational.
- Projects contain multiple related information groups.
- Builders can be associated with multiple projects.
- PWD comments need one-to-many relationships.
- Payments can be maintained as individual entries.
- Access permissions require granular database-level rules.
- Excel subtotals and grouped reporting benefit from SQL.

Supabase also provides authentication, storage, real-time capabilities, and server-side functions.

The application should connect to a company-owned Supabase project rather than depend exclusively on temporary development infrastructure.

## 9.2 Architecture Overview

The application should follow this structure:

**Frontend (React / TypeScript)**

- Dashboard
- Project Management
- Search and Filtering
- Project Details
- Access Management
- Excel Import/Export
- Settings

↓

**Supabase Authentication**

- Employee Identity
- Login Sessions
- User Profiles

↓

**PostgreSQL Database**

- Projects
- Builders
- Sites
- Payments
- PWD Comments
- Permissions
- Audit Logs

↓

**Security and Backend Logic**

- Row Level Security
- Database Functions
- Edge Functions
- Validation
- Secure Excel Processing

↓

**Supabase Storage**

- Uploaded Excel Files
- Project Documents
- Generated Files (where required)

## 9.3 Progressive Web Application (PWA)

The application should be installable on Android, iOS, and desktop.

PWA features:

- Installable application icon.
- App-like interface.
- Responsive layouts.
- Full-screen experience where supported.
- Fast loading.
- Cached application shell.
- Mobile-friendly forms and tables.

For the first release, the application should require an internet connection for viewing and editing project information.

Do not implement offline editing initially. Offline synchronization introduces conflict-resolution and permission-revocation complications.

---

# 10. Database Design

Use a normalized relational database.

The following tables are recommended.

## 10.1 Core Tables

### `profiles`

Stores employee information.

- id (UUID, references auth.users)
- full_name
- email
- designation
- is_active
- created_at

### `builders`

Stores builder information.

- id
- builder_name
- office_address
- contact_number
- email
- created_by
- created_at
- updated_at

A builder can have multiple projects.

### `projects`

The central project table.

- id (UUID)
- job_number (Unique)
- site_name
- builder_id
- site_address
- site_contact
- site_email
- jlpl_engineer
- customer_code
- production_status
- agreement_value
- payment_terms
- floor_designation
- capacity
- stops
- speed
- finish
- special_inclusion
- due_percentage
- is17900
- gad_status
- pwd_contact_number
- pwd_email
- special_remarks
- created_by
- created_at
- updated_at
- is_archived

### `payments`

Stores individual payment entries.

- id
- project_id
- amount
- payment_date
- reference_number
- remarks
- created_by
- created_at

Received Total should be derived from the sum of valid payment entries.

### `pwd_comments`

Stores multiple dated PWD updates.

- id
- project_id
- comment
- comment_date
- created_by
- created_at

### `project_permissions`

Stores project sharing information.

- id
- project_id
- user_id
- access_type (full/custom)
- granted_by
- created_at
- updated_at

### `project_permission_groups`

Stores individual group-level permissions.

- id
- permission_id
- group_name
- can_read
- can_write

### `project_audit_logs`

Stores project activity.

- id
- project_id
- user_id
- action
- field_name
- old_value
- new_value
- created_at

### `saved_views`

Stores employee-specific view configurations.

- id
- user_id
- view_name
- selected_columns
- filters
- sorting
- grouping
- created_at
- updated_at

### `import_history`

Stores Excel import information.

- id
- uploaded_by
- file_name
- total_rows
- successful_rows
- failed_rows
- created_at

## 10.2 Database Relationships

- One builder can have many projects.
- One project can have many payments.
- One project can have many PWD comments.
- One project can have multiple permission records.
- One permission record can have multiple permission groups.
- One project can have many audit records.
- One employee can own many projects.
- One employee can receive access to many projects.
- One employee can save multiple views.

## 10.3 Important Data Integrity Rules

- Job Number must be unique.
- Site Name cannot be empty.
- Builder Name cannot be empty.
- Production Status cannot be empty.
- Financial amounts cannot be negative unless a separately authorized adjustment process is implemented.
- Stops must be a valid non-negative integer.
- Email addresses must be validated.
- Contact numbers must be stored as strings.
- Deleting a builder must not accidentally delete its projects.
- Historical payments and PWD comments must not disappear when project information changes.

---

# 11. Security Requirements

Security is especially important because projects contain financial and customer information.

The following rules are mandatory:

1. Authentication must be required for all application routes containing business data.
2. Public employee registration must be disabled.
3. Every project must have a creator/owner.
4. New projects must be private by default.
5. Project access must be checked using database-level Row Level Security (RLS).
6. Field-group permissions must be enforced by secure backend operations.
7. Frontend visibility controls are not sufficient security.
8. Service-role credentials must never be exposed to the browser.
9. Sensitive operations must be logged.
10. File downloads must respect project permissions.
11. Excel exports must respect field-level permissions.
12. Revoked permissions must stop working immediately on subsequent requests.
13. Database backups must be enabled and periodically tested.
14. Use secure transport (HTTPS).

### Important implementation detail

PostgreSQL RLS primarily protects rows. Since JLPL also requires partial access to fields within a project, the application must implement field-group restrictions through secure database functions, permission-aware views, or equivalent backend enforcement.

Do not expose the unrestricted `projects` table directly to ordinary users if that would allow them to read restricted fields.

The permission checks must also cover related tables such as payments and PWD comments.

---

# 12. Development Phases

The application should be built in four phases.

Each phase should result in a functional and testable application.

## Phase 1 – Foundation and Core Project Management

**Goal:** Build the basic working application and establish the database.

### Features

- Connect Lovable to Supabase.
- Create the database schema.
- Set up employee authentication.
- Build the login screen.
- Build the dashboard layout.
- Implement project creation.
- Implement project editing.
- Implement project deletion/archive.
- Implement project details page.
- Add all required data fields.
- Implement mandatory project identifiers.
- Add basic search.
- Add basic sorting and filtering.
- Implement responsive desktop and mobile layouts.

### Deliverable

An employee should be able to log in, create a project, edit its details, search for it, and view all its information.

### Completion Criteria

- Data persists after logout.
- Job Numbers are unique.
- All mandatory fields are enforced.
- Projects are not publicly accessible.
- Desktop and mobile interfaces work correctly.

## Phase 2 – Advanced Organization and Excel

**Goal:** Make the application efficient for everyday coordinator workflows.

### Features

- Predefined project views.
- Customer Contact View.
- Payment View.
- Lift Details View.
- PWD View.
- Customizable columns.
- Multiple filters.
- Advanced sorting.
- Grouping.
- Saved Views.
- Excel export.
- Excel import.
- Column mapping.
- Import validation.
- Duplicate detection.
- Subtotal Excel.
- Group-wise and grand-total calculations.
- Financial percentage calculations.

### Deliverable

Employees should be able to organize, filter, calculate, and export information without depending on manually maintained spreadsheets.

### Completion Criteria

- All views display the four mandatory identifiers.
- Filters work together correctly.
- Exports match the currently selected data.
- Financial totals are correct.
- Importing invalid or duplicate data does not silently corrupt existing records.

## Phase 3 – Sharing, Permissions and Security

**Goal:** Introduce secure collaboration between employees.

### Features

- Employee profiles.
- Employee directory.
- Project sharing.
- Full Access.
- Custom Access.
- Group-level Read permissions.
- Group-level Read + Write permissions.
- Revoke access.
- Modify permissions.
- Secure project-level RLS.
- Secure field-level authorization.
- Export permission checks.
- Additional confirmation dialogs.
- Audit history.
- Access management interface.

### Deliverable

A coordinator should be able to create a project and securely share selected information with other JLPL employees.

### Completion Criteria

- New projects remain private.
- Only the creator can grant or revoke access.
- Shared employees see only authorized information.
- Read-only employees cannot edit.
- Restricted fields cannot be retrieved through direct API requests.
- Revoked access is immediately enforced.
- Exports do not leak restricted information.

## Phase 4 – Workflow, Optimization and Production Release

**Goal:** Prepare the application for actual company-wide use.

### Features

- Configurable Production Status.
- GAD Status management.
- PWD comments history.
- Improved project activity timeline.
- Dashboard analytics.
- Group-wise financial summaries.
- PWA installation.
- Mobile optimizations.
- Performance optimization.
- Database indexes.
- Error handling.
- Loading and empty states.
- Backup and recovery configuration.
- Production deployment.
- User acceptance testing.

### Deliverable

A stable, installable application ready for real JLPL coordinator workflows.

### Completion Criteria

- All major workflows pass testing.
- No unauthorized access is possible.
- Excel import/export is reliable.
- Mobile experience is usable.
- Data backup and restoration have been verified.

---

# 13. Testing Strategy

Testing should happen throughout development, not only at the end.

## 13.1 Functional Testing

Test:

- Creating a project.
- Editing a project.
- Searching projects.
- Applying multiple filters.
- Changing Production Status.
- Adding PWD comments.
- Recording payments.
- Calculating balances.
- Exporting Excel.
- Importing Excel.
- Archiving and restoring projects.

## 13.2 Permission Testing

Create three test employees:

- Employee A: Project creator.
- Employee B: Full access.
- Employee C: Partial access.

Verify:

| Test | Employee A | Employee B | Employee C |
|---|---|---|---|
| View project | Yes | Yes | Yes, if granted |
| Edit all fields | Yes | Yes | Only permitted groups |
| View restricted payments | Yes | Yes | No |
| Share project | Yes | No | No |
| Change permissions | Yes | No | No |
| Revoke access | Yes | No | No |

Also test access using direct API calls, not just the interface.

## 13.3 Financial Testing

Verify:

- Due Amount calculations.
- Received Total calculations.
- Balance calculations.
- Percentage calculations.
- Group subtotals.
- Grand totals.
- Empty and zero-value records.
- Decimal precision.

## 13.4 Mobile Testing

Test on:

- Android Chrome.
- iOS Safari.
- Desktop Chrome.
- Firefox.
- Different screen sizes.

Ensure forms, tables, dialogs, filters, and exports work properly.

---

# 14. UI/UX Design Guidelines

The application should look professional, minimal, and suitable for everyday business use.

### Visual Direction

- Clean enterprise dashboard.
- White or light-grey backgrounds.
- Dark navy/blue primary color.
- Subtle borders and shadows.
- Consistent spacing.
- Clear typography.
- Restrained use of colors for status indicators.

### Desktop

- Persistent sidebar.
- Main content area.
- Search and filter toolbar.
- Data tables with sticky headers.
- Detail pages with tabs.
- Dialogs for confirmations.

### Mobile

- Compact navigation.
- Card-based project listing.
- Collapsible information sections.
- Full-width forms.
- Large touch targets.
- Bottom-sheet or modal filters.
- Avoid requiring horizontal scrolling for basic project identification.

### Status Indicators

Use clear visual indicators for production status, such as:

- Grey: Pending
- Blue: In Progress
- Green: Completed
- Orange: On Hold
- Red: Cancelled

The colors should be consistent throughout the application.

---

# 15. Non-Functional Requirements

| Requirement | Expected Behaviour |
|---|---|
| Responsiveness | Usable on phones, tablets and desktops |
| Performance | Fast search and pagination |
| Scalability | Support thousands of projects |
| Security | Database-enforced access control |
| Reliability | Persistent data storage |
| Maintainability | Modular frontend and backend |
| Usability | Minimal training required |
| Compatibility | Modern browsers |
| Data integrity | Validated financial and project data |
| Export | Accurate Excel output |
| Auditability | Record important changes |

Use server-side pagination for large project lists and add indexes for frequently searched or filtered fields.

---

# 16. Future Enhancements

These features are outside the initial development scope but should be considered when designing the architecture.

- Automated reminders for pending payments.
- Email notifications.
- Document attachments for GAD and PWD.
- Lift-wise installation tracking.
- Separate payment milestone tracking.
- Approval workflows.
- Project handover tracking.
- Advanced management dashboards.
- Bulk editing.
- PDF reports.
- Activity notifications.
- Integration with existing ERP/accounting systems.
- Company-wide administrative reporting.

---

# 17. Important Decisions and Assumptions

The following assumptions should be reviewed with JLPL before the production release.

1. Every project is identified by one unique Job Number.
2. A project has one owner/creator.
3. Coordinators and managers initially have equivalent project creation and sharing capabilities.
4. A project is private until its owner shares it.
5. Only the owner can manage sharing permissions.
6. Shared users cannot further share projects.
7. Partial permissions operate on predefined information groups.
8. The four mandatory identifiers are visible in every project view.
9. Excel export respects both project and field permissions.
10. The application is online-first, with no offline editing in the initial release.
11. Production Status values are configurable.
12. PWD comments are maintained as dated historical entries.
13. Financial calculations are centrally defined and validated.
14. Existing Excel sheets will be used as the initial data migration source.

---

# 18. Final Product Vision

The final application should become the central workspace for JLPL coordinators.

An employee should be able to:

- Open the application from a phone or computer.
- Quickly find a project using its Job Number.
- See all essential project identifiers immediately.
- Open only the information they need.
- Update project, customer, payment, lift, and PWD information.
- Filter hundreds of records into a useful working list.
- Generate Excel reports with accurate subtotals.
- Share specific project information with another employee.
- Maintain complete control over who can see or modify their projects.
- Review the history of important changes.

**The primary objective is not simply to digitize the existing Excel sheets. It is to create a secure, structured, flexible project information management system that makes JLPL's daily coordination work easier and more reliable.**