import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import type {
  AccessibleProject,
  NavSection,
  Profile,
  SavedView,
} from './types/database';
import { LoginView } from './components/LoginView';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { ProjectsTableView } from './components/ProjectsTableView';
import { ProjectDetailView } from './components/ProjectDetailView';
import { ProjectFormModal } from './components/ProjectFormModal';
import { ExcelImportModal } from './components/ExcelImportModal';
import { SavedViewsPage } from './components/SavedViewsPage';
import { SettingsView } from './components/SettingsView';

const DEFAULT_PRODUCTION_STATUSES = [
  'Enquiry / Initial',
  'Order Confirmed',
  'Documentation Pending',
  'Documentation Completed',
  'Drawing / GAD Pending',
  'GAD Approved',
  'Material Pending',
  'In Production',
  'Production Completed',
  'Dispatch Pending',
  'Dispatched',
  'Installation Pending',
  'Installation In Progress',
  'Installation Completed',
  'Handover Completed',
  'On Hold',
  'Cancelled',
];

const DEFAULT_GAD_STATUSES = ['Pending', 'Submitted', 'Under Review', 'Approved', 'Rejected'];
const DEFAULT_IS17900 = ['Applicable', 'Not Applicable', 'Pending', 'To Be Confirmed'];

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [projects, setProjects] = useState<AccessibleProject[]>([]);
  const [archivedProjects, setArchivedProjects] = useState<AccessibleProject[]>([]);
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [productionStatuses, setProductionStatuses] = useState(DEFAULT_PRODUCTION_STATUSES);
  const [gadStatuses, setGadStatuses] = useState(DEFAULT_GAD_STATUSES);
  const [is17900Options, setIs17900Options] = useState(DEFAULT_IS17900);

  const [nav, setNav] = useState<NavSection>('dashboard');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [activeSavedView, setActiveSavedView] = useState<SavedView | null>(null);

  const [showProjectForm, setShowProjectForm] = useState(false);
  const [editingProject, setEditingProject] = useState<AccessibleProject | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session?.user) {
      void loadWorkspaceData(session.user.id);
    }
  }, [session?.user]);

  async function loadWorkspaceData(userId: string) {
    setLoadingData(true);
    setDataError(null);
    try {
      const [profRes, activeRes, allInclArchivedRes, viewsRes, settingsRes] =
        await Promise.all([
          supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
          supabase.rpc('get_accessible_projects', { p_include_archived: false }),
          supabase.rpc('get_accessible_projects', { p_include_archived: true }),
          supabase.from('saved_views').select('*').order('created_at', { ascending: false }),
          supabase.from('app_settings').select('key, value'),
        ]);

      if (activeRes.error) throw activeRes.error;

      setProfile((profRes.data as Profile) ?? null);
      setProjects((activeRes.data as AccessibleProject[]) ?? []);
      const allRows = (allInclArchivedRes.data as AccessibleProject[]) ?? [];
      setArchivedProjects(allRows.filter((p) => p.is_archived));
      setSavedViews((viewsRes.data as SavedView[]) ?? []);

      if (settingsRes.data) {
        for (const row of settingsRes.data) {
          if (row.key === 'production_statuses' && Array.isArray(row.value)) {
            setProductionStatuses(row.value as string[]);
          }
          if (row.key === 'gad_statuses' && Array.isArray(row.value)) {
            setGadStatuses(row.value as string[]);
          }
          if (row.key === 'is17900_options' && Array.isArray(row.value)) {
            setIs17900Options(row.value as string[]);
          }
        }
      }
    } catch (err: unknown) {
      setDataError(err instanceof Error ? err.message : 'Failed to load workspace data.');
    } finally {
      setLoadingData(false);
    }
  }

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8f9fb] text-xs text-slate-500">
        Initializing JLPL Workspace...
      </div>
    );
  }

  if (!session?.user) {
    return <LoginView />;
  }

  const userId = session.user.id;
  const actorName = profile?.full_name || profile?.email || session.user.email || 'Employee';

  const myProjects = projects.filter((p) => p.created_by === userId);
  const sharedProjects = projects.filter((p) => p.created_by !== userId);
  const allCombined = [...projects, ...archivedProjects];
  const selectedProject = selectedProjectId
    ? allCombined.find((p) => p.id === selectedProjectId) ?? null
    : null;

  function openCreateModal() {
    setEditingProject(null);
    setShowProjectForm(true);
  }

  function openEditModal(p: AccessibleProject) {
    setEditingProject(p);
    setShowProjectForm(true);
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f8f9fb] lg:flex-row">
      <Sidebar
        active={nav}
        onNavigate={(next) => {
          setNav(next);
          setSelectedProjectId(null);
        }}
        profile={profile}
        onSignOut={() => void supabase.auth.signOut()}
        counts={{
          all: projects.length,
          mine: myProjects.length,
          shared: sharedProjects.length,
          archived: archivedProjects.length,
        }}
      />

      <main className="flex-1 overflow-x-hidden p-4 sm:p-6 lg:p-8">
        <div className="mx-auto max-w-7xl">
          {dataError && (
            <div className="mb-4 border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
              {dataError}
            </div>
          )}

          {loadingData && projects.length === 0 ? (
            <div className="border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
              Loading projects...
            </div>
          ) : selectedProject ? (
            <ProjectDetailView
              project={selectedProject}
              currentUserId={userId}
              actorName={actorName}
              onBack={() => setSelectedProjectId(null)}
              onEdit={() => openEditModal(selectedProject)}
              onRefresh={() => void loadWorkspaceData(userId)}
            />
          ) : nav === 'dashboard' ? (
            <DashboardView
              projects={projects}
              currentUserId={userId}
              onOpenProject={(p) => setSelectedProjectId(p.id)}
              onNavigate={setNav}
              onCreateNew={openCreateModal}
            />
          ) : nav === 'all' ? (
            <ProjectsTableView
              title="All Projects"
              subtitle="All active lift installation projects you own or have been granted access to."
              projects={projects}
              currentUserId={userId}
              productionStatuses={productionStatuses}
              is17900Options={is17900Options}
              savedViews={savedViews}
              initialSavedView={activeSavedView}
              onOpenProject={(p) => setSelectedProjectId(p.id)}
              onCreateNew={openCreateModal}
              onOpenImport={() => setShowImportModal(true)}
              onSavedViewsChanged={() => void loadWorkspaceData(userId)}
            />
          ) : nav === 'mine' ? (
            <ProjectsTableView
              title="My Projects"
              subtitle="Projects created and owned by you."
              projects={myProjects}
              currentUserId={userId}
              productionStatuses={productionStatuses}
              is17900Options={is17900Options}
              savedViews={savedViews}
              onOpenProject={(p) => setSelectedProjectId(p.id)}
              onCreateNew={openCreateModal}
              onOpenImport={() => setShowImportModal(true)}
              onSavedViewsChanged={() => void loadWorkspaceData(userId)}
            />
          ) : nav === 'shared' ? (
            <ProjectsTableView
              title="Shared With Me"
              subtitle="Projects shared with you by other JLPL coordinators."
              projects={sharedProjects}
              currentUserId={userId}
              productionStatuses={productionStatuses}
              is17900Options={is17900Options}
              savedViews={savedViews}
              onOpenProject={(p) => setSelectedProjectId(p.id)}
              onCreateNew={openCreateModal}
              onOpenImport={() => setShowImportModal(true)}
              onSavedViewsChanged={() => void loadWorkspaceData(userId)}
            />
          ) : nav === 'archived' ? (
            <ProjectsTableView
              title="Archived Projects"
              subtitle="Archived projects retained for reference and audit history."
              projects={archivedProjects}
              currentUserId={userId}
              productionStatuses={productionStatuses}
              is17900Options={is17900Options}
              savedViews={savedViews}
              onOpenProject={(p) => setSelectedProjectId(p.id)}
              onCreateNew={openCreateModal}
              onOpenImport={() => setShowImportModal(true)}
              onSavedViewsChanged={() => void loadWorkspaceData(userId)}
            />
          ) : nav === 'saved_views' ? (
            <SavedViewsPage
              views={savedViews}
              onApplyView={(v) => {
                setActiveSavedView(v);
                setNav('all');
              }}
              onRefresh={() => void loadWorkspaceData(userId)}
            />
          ) : (
            <SettingsView
              profile={profile}
              productionStatuses={productionStatuses}
              gadStatuses={gadStatuses}
              is17900Options={is17900Options}
              onUpdated={() => void loadWorkspaceData(userId)}
            />
          )}
        </div>
      </main>

      {showProjectForm && (
        <ProjectFormModal
          open={showProjectForm}
          project={editingProject}
          currentUserId={userId}
          actorName={actorName}
          productionStatuses={productionStatuses}
          gadStatuses={gadStatuses}
          is17900Options={is17900Options}
          onClose={() => setShowProjectForm(false)}
          onSaved={() => void loadWorkspaceData(userId)}
        />
      )}

      {showImportModal && (
        <ExcelImportModal
          open={showImportModal}
          currentUserId={userId}
          existingProjects={projects}
          onClose={() => setShowImportModal(false)}
          onImported={() => void loadWorkspaceData(userId)}
        />
      )}
    </div>
  );
}
