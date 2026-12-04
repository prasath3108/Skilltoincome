import { useEffect, useState } from 'react';
import { Settings } from 'lucide-react';
import { apiFetch, setInMemoryAuthToken } from './lib/api';
import {
  applyAccentColor,
  loadSavedAccentColor,
  saveAndApplyAccentColor,
} from './lib/accentTheme';
import type {
  AiStatus,
  NotificationItem,
  PlannerAiInsights,
  PlannerPlan,
  PlannerTask,
  User,
} from './types';
import { AuthModal } from './components/AuthModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SettingsDrawer } from './components/SettingsDrawer';
import { PlannerView } from './components/PlannerView';
import { MarketplaceView } from './components/MarketplaceView';
import { WorkerJobsView } from './components/WorkerJobsView';
import { BusinessHubView } from './components/BusinessHubView';
import { AiCopilotView, type CopilotMode } from './components/AiCopilotView';
import { OpportunityGenesisView } from './components/OpportunityGenesisView';
import { SkillToRealityView } from './components/SkillToRealityView';

type AppView = 'planner' | 'marketplace' | 'jobs' | 'business' | 'copilot' | 'genesis' | 'reality';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('planner');
  const [copilotMode, setCopilotMode] = useState<CopilotMode>('planner');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [accentColor, setAccentColor] = useState<string>(() => loadSavedAccentColor());

  const [user, setUser] = useState<User | null>(null);
  const [plan, setPlan] = useState<PlannerPlan | null>(null);
  const [tasks, setTasks] = useState<PlannerTask[]>([]);
  const [aiInsights, setAiInsights] = useState<PlannerAiInsights | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const applyThemeClass = (next: 'light' | 'dark') => {
    setTheme(next);
    if (next === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  const loadPlanner = async () => {
    try {
      const res = await apiFetch<{
        plan: PlannerPlan;
        tasks: PlannerTask[];
        aiInsights?: PlannerAiInsights | null;
      }>('/api/planner');
      setPlan(res.plan || null);
      setTasks(Array.isArray(res.tasks) ? res.tasks : []);
      setAiInsights(res.aiInsights || null);
      if (res.plan?.theme_preference === 'dark' || res.plan?.theme_preference === 'light') {
        applyThemeClass(res.plan.theme_preference);
      }
    } catch {
      // ignore initial load error
    }
  };

  const refreshAiStatus = async (forceProbe = false) => {
    try {
      const status = await apiFetch<AiStatus>(
        `/api/ai/status${forceProbe ? '?probe=1' : ''}`
      );
      setAiStatus(status);
    } catch {
      setAiStatus(null);
    }
  };

  const loadNotifications = async () => {
    if (!user) {
      setNotifications([]);
      return;
    }
    try {
      const res = await apiFetch<{ notifications: NotificationItem[] }>('/api/notifications');
      setNotifications(Array.isArray(res.notifications) ? res.notifications : []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    applyAccentColor(accentColor);
    loadPlanner();
    refreshAiStatus(false);
  }, []);

  useEffect(() => {
    loadPlanner();
    loadNotifications();
  }, [user]);

  const handleToggleTheme = async (next: 'light' | 'dark') => {
    applyThemeClass(next);
    try {
      await apiFetch('/api/planner', {
        method: 'PUT',
        body: JSON.stringify({ themePreference: next }),
      });
    } catch {
      // keep local toggle even if DB write fails
    }
  };

  const handleChangeAccentColor = (nextHex: string) => {
    const applied = saveAndApplyAccentColor(nextHex);
    setAccentColor(applied);
  };

  const handleSignOut = () => {
    setInMemoryAuthToken(null);
    setUser(null);
    setNotifications([]);
    setSettingsOpen(false);
  };

  const handleMarkNotificationRead = async (id: number) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
  };

  const unreadCount = notifications.filter((n) => n.is_read === 0).length;

  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'planner', label: 'Planner' },
    { id: 'marketplace', label: 'Marketplace' },
    { id: 'jobs', label: 'Jobs Hub' },
    { id: 'business', label: 'Business Hub' },
    { id: 'copilot', label: 'AI Agent' },
    { id: 'genesis', label: 'Genesis Engine' },
    { id: 'reality', label: 'Skill-to-Reality' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Clean 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('planner')}
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            Skill to Income Planner
          </button>

          {/* Zone 2: Concise Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-4 lg:gap-5 text-xs lg:text-sm font-medium overflow-x-auto">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  activeView === item.id
                    ? 'border-indigo-600 text-slate-900 dark:text-slate-100'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                <Settings className="w-3.5 h-3.5" />
                <span>{user.full_name.split(' ')[0]}</span>
                {unreadCount > 0 && (
                  <span className="font-mono-tabular opacity-85">({unreadCount})</span>
                )}
              </button>
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  aria-label="Open Settings"
                >
                  <Settings className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Navigation Strip */}
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center gap-4 overflow-x-auto">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`text-xs font-medium whitespace-nowrap shrink-0 py-1 ${
                activeView === item.id
                  ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Workspace Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        <ErrorBoundary resetKey={activeView} onReset={() => refreshAiStatus(false)}>
          {activeView === 'planner' && (
            <PlannerView
              plan={plan}
              tasks={tasks}
              aiInsights={aiInsights}
              aiStatus={aiStatus}
              onPlanUpdated={(nextPlan, nextTasks, nextInsights) => {
                setPlan(nextPlan);
                setTasks(Array.isArray(nextTasks) ? nextTasks : []);
                if (nextInsights !== undefined) setAiInsights(nextInsights);
              }}
              onNavigateToJobs={() => setActiveView('jobs')}
              onNavigateToCopilot={() => {
                setCopilotMode('planner');
                setActiveView('copilot');
              }}
            />
          )}

          {activeView === 'marketplace' && (
            <MarketplaceView
              user={user}
              onRequireAuth={() => setAuthModalOpen(true)}
              onSwitchToWorkerJobs={() => setActiveView('jobs')}
              onAskAiCustomer={() => {
                setCopilotMode('customer');
                setActiveView('copilot');
              }}
            />
          )}

          {activeView === 'jobs' && (
            <WorkerJobsView
              user={user}
              onRequireAuth={() => setAuthModalOpen(true)}
              onSwitchToCustomer={() => setActiveView('marketplace')}
              onUserUpdated={setUser}
            />
          )}

          {activeView === 'business' && (
            <BusinessHubView
              user={user}
              onRequireAuth={() => setAuthModalOpen(true)}
              onUserUpdated={setUser}
              onAskAiBusiness={() => {
                setCopilotMode('business_owner');
                setActiveView('copilot');
              }}
            />
          )}

          {activeView === 'copilot' && (
            <AiCopilotView
              initialMode={copilotMode}
              user={user}
              plan={plan}
              aiStatus={aiStatus}
              onRefreshAiStatus={() => refreshAiStatus(true)}
              onJumpToView={(view) => setActiveView(view)}
            />
          )}

          {activeView === 'genesis' && (
            <OpportunityGenesisView
              user={user}
              onPlannerSynced={loadPlanner}
              onNavigateToView={(view, nextCopilotMode) => {
                if (nextCopilotMode) setCopilotMode(nextCopilotMode);
                setActiveView(view);
              }}
            />
          )}

          {activeView === 'reality' && (
            <SkillToRealityView
              user={user}
              onPlannerSynced={loadPlanner}
              onUserSkillsSynced={loadNotifications}
              onNavigateToView={(view, nextCopilotMode) => {
                if (nextCopilotMode) setCopilotMode(nextCopilotMode);
                setActiveView(view);
              }}
            />
          )}
        </ErrorBoundary>
      </main>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(loggedInUser) => {
          setUser(loggedInUser);
        }}
      />

      <SettingsDrawer
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        accentColor={accentColor}
        onChangeAccentColor={handleChangeAccentColor}
        user={user}
        onUserUpdated={setUser}
        onSignOut={handleSignOut}
        onOpenAuth={() => setAuthModalOpen(true)}
        aiStatus={aiStatus}
        onRefreshAiStatus={() => refreshAiStatus(true)}
        notifications={notifications}
        onMarkNotificationRead={handleMarkNotificationRead}
      />
    </div>
  );
}
