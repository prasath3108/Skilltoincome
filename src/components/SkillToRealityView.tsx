import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Bot,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  ExternalLink,
  FileText,
  FolderGit2,
  Hammer,
  Layers,
  Plus,
  RefreshCw,
  Rocket,
  ShoppingBag,
  Sparkles,
  Store,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type {
  ExchangeGenesisOpportunitySummary,
  RealityChallenge,
  RealityEvaluation,
  RealityIntegrateResult,
  RealityPortfolioItem,
  RealitySkillEvolution,
  User,
} from '../types';

interface SkillToRealityViewProps {
  user: User | null;
  onPlannerSynced: () => void;
  onUserSkillsSynced: () => void;
  onNavigateToView: (
    view: 'planner' | 'marketplace' | 'jobs' | 'business' | 'copilot',
    copilotMode?: 'planner' | 'customer' | 'worker' | 'business_owner'
  ) => void;
}

type RealityTab = 'studio' | 'evaluate' | 'evolution' | 'portfolio';

const OUTPUT_FORMATS = [
  'Digital Asset & Print Kit',
  'Working Software Prototype',
  'Operational Workflow & SOP',
  'Local Service Pilot',
  'Content & Growth Campaign',
];

export function SkillToRealityView({
  user,
  onPlannerSynced,
  onUserSkillsSynced,
  onNavigateToView,
}: SkillToRealityViewProps) {
  const [activeTab, setActiveTab] = useState<RealityTab>('studio');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [challenges, setChallenges] = useState<RealityChallenge[]>([]);
  const [evaluations, setEvaluations] = useState<RealityEvaluation[]>([]);
  const [skillEvolution, setSkillEvolution] = useState<RealitySkillEvolution[]>([]);
  const [portfolio, setPortfolio] = useState<RealityPortfolioItem[]>([]);
  const [skillSuggestions, setSkillSuggestions] = useState<string[]>([]);

  // Challenge Generation Form State
  const [skillsInput, setSkillsInput] = useState('Graphic Design, Canva, Automation Scripting');
  const [currentLevel, setCurrentLevel] = useState<'Beginner' | 'Intermediate' | 'Advanced'>('Intermediate');
  const [outputPreference, setOutputPreference] = useState(OUTPUT_FORMATS[0]);
  const [weeklyHours, setWeeklyHours] = useState(6);
  const [focusContext, setFocusContext] = useState('');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [activeModelNote, setActiveModelNote] = useState<string | null>(null);

  // Optional Genesis Engine Exchange Picker (never required)
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [exchangeLoading, setExchangeLoading] = useState(false);
  const [exchangeOpps, setExchangeOpps] = useState<ExchangeGenesisOpportunitySummary[]>([]);
  const [selectedExchangeOpp, setSelectedExchangeOpp] =
    useState<ExchangeGenesisOpportunitySummary | null>(null);

  // Evaluation Form State
  const [evalChallengeId, setEvalChallengeId] = useState<number | null>(null);
  const [submissionSummary, setSubmissionSummary] = useState('');
  const [artifactUrl, setArtifactUrl] = useState('');
  const [executionNotes, setExecutionNotes] = useState('');
  const [selfReflection, setSelfReflection] = useState('');
  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<string | null>(null);
  const [latestEvaluation, setLatestEvaluation] = useState<RealityEvaluation | null>(null);

  // Integration Modal State
  const [integrateChallenge, setIntegrateChallenge] = useState<RealityChallenge | null>(null);
  const [integrateOpts, setIntegrateOpts] = useState({
    pushToPlanner: true,
    matchMarketplace: true,
    matchJobsHub: true,
    syncSkillsToWorkerProfile: false,
    prepareBusinessPackage: true,
    seedAiAgent: true,
    userConfirmed: false,
  });
  const [integrating, setIntegrating] = useState(false);
  const [integrateError, setIntegrateError] = useState<string | null>(null);
  const [integrateResult, setIntegrateResult] = useState<RealityIntegrateResult | null>(null);

  // Portfolio copy state
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<{
        challenges: RealityChallenge[];
        evaluations: RealityEvaluation[];
        skillEvolution: RealitySkillEvolution[];
        portfolio: RealityPortfolioItem[];
        skillSuggestions: string[];
      }>('/api/reality/overview');

      const nextChallenges = Array.isArray(res.challenges) ? res.challenges : [];
      const nextEvaluations = Array.isArray(res.evaluations) ? res.evaluations : [];
      setChallenges(nextChallenges);
      setEvaluations(nextEvaluations);
      setSkillEvolution(Array.isArray(res.skillEvolution) ? res.skillEvolution : []);
      setPortfolio(Array.isArray(res.portfolio) ? res.portfolio : []);
      const sugg = Array.isArray(res.skillSuggestions) ? res.skillSuggestions : [];
      setSkillSuggestions(sugg);
      if (sugg.length > 0) {
        setSkillsInput((prev) =>
          prev === 'Graphic Design, Canva, Automation Scripting' ? sugg.slice(0, 4).join(', ') : prev
        );
      }
      if (!evalChallengeId && nextChallenges.length > 0) {
        setEvalChallengeId(nextChallenges[0].id);
      }
      if (!latestEvaluation && nextEvaluations.length > 0) {
        setLatestEvaluation(nextEvaluations[0]);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load Skill-to-Reality Engine.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [user]);

  const handleLoadOptionalExchange = async () => {
    if (exchangeOpen) {
      setExchangeOpen(false);
      return;
    }
    setExchangeOpen(true);
    setExchangeLoading(true);
    try {
      const res = await apiFetch<{ opportunities: ExchangeGenesisOpportunitySummary[] }>(
        '/api/exchange/genesis-to-reality'
      );
      setExchangeOpps(Array.isArray(res.opportunities) ? res.opportunities : []);
    } catch {
      setExchangeOpps([]);
    } finally {
      setExchangeLoading(false);
    }
  };

  const handleGenerateChallenges = async (e: FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setGenError(null);
    try {
      const targetSkills = skillsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await apiFetch<{ challenges: RealityChallenge[]; model: string }>(
        '/api/reality/challenges/generate',
        {
          method: 'POST',
          body: JSON.stringify({
            targetSkills,
            currentLevel,
            outputPreference,
            weeklyHours,
            focusContext,
            optionalGenesisConcept: selectedExchangeOpp
              ? {
                  title: selectedExchangeOpp.title,
                  problemSolved: selectedExchangeOpp.problem_solved,
                  proposedInnovation: selectedExchangeOpp.proposed_innovation,
                }
              : null,
          }),
        }
      );

      const created = Array.isArray(res.challenges) ? res.challenges : [];
      setChallenges((prev) => [...created, ...prev]);
      if (created[0]) {
        setEvalChallengeId(created[0].id);
      }
      setActiveModelNote(res.model);
      setSelectedExchangeOpp(null);
      setExchangeOpen(false);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Failed to generate execution challenges.');
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleMilestone = async (challengeId: number, step: number, done: boolean) => {
    try {
      const res = await apiFetch<{ challenge: RealityChallenge }>(
        `/api/reality/challenges/${challengeId}/milestones`,
        {
          method: 'PATCH',
          body: JSON.stringify({ step, done }),
        }
      );
      setChallenges((prev) =>
        prev.map((c) => (c.id === challengeId ? res.challenge : c))
      );
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Unable to update milestone.');
    }
  };

  const handleEvaluateSubmission = async (e: FormEvent) => {
    e.preventDefault();
    if (!evalChallengeId) return;
    setEvaluating(true);
    setEvalError(null);
    try {
      const res = await apiFetch<{
        evaluation: RealityEvaluation;
        challenge: RealityChallenge;
        skillEvolution: RealitySkillEvolution[];
        portfolioItem: RealityPortfolioItem | null;
      }>(`/api/reality/challenges/${evalChallengeId}/evaluate`, {
        method: 'POST',
        body: JSON.stringify({
          submissionSummary,
          artifactUrl,
          executionNotes,
          selfReflection,
        }),
      });

      setLatestEvaluation(res.evaluation);
      setEvaluations((prev) => [res.evaluation, ...prev]);
      setChallenges((prev) =>
        prev.map((c) => (c.id === res.challenge.id ? res.challenge : c))
      );
      if (Array.isArray(res.skillEvolution)) {
        setSkillEvolution(res.skillEvolution);
      }
      if (res.portfolioItem) {
        setPortfolio((prev) => [
          res.portfolioItem!,
          ...prev.filter((p) => p.id !== res.portfolioItem!.id),
        ]);
      }
      setSubmissionSummary('');
      setArtifactUrl('');
      setExecutionNotes('');
      setSelfReflection('');
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'Unable to evaluate submission.');
    } finally {
      setEvaluating(false);
    }
  };

  const handleTogglePortfolioVisibility = async (item: RealityPortfolioItem) => {
    const nextVis = item.visibility === 'private' ? 'ecosystem_ready' : 'private';
    try {
      const res = await apiFetch<{ portfolioItem: RealityPortfolioItem }>(
        `/api/reality/portfolio/${item.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ visibility: nextVis }),
        }
      );
      setPortfolio((prev) =>
        prev.map((p) => (p.id === item.id ? res.portfolioItem : p))
      );
    } catch {
      // ignore toggle failure silently or keep current state
    }
  };

  const handleIntegrateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!integrateChallenge) return;
    if (!integrateOpts.userConfirmed) {
      setIntegrateError('Please confirm permission before connecting challenge actions.');
      return;
    }
    setIntegrating(true);
    setIntegrateError(null);
    try {
      const res = await apiFetch<RealityIntegrateResult>(
        `/api/reality/challenges/${integrateChallenge.id}/integrate`,
        {
          method: 'POST',
          body: JSON.stringify(integrateOpts),
        }
      );
      setIntegrateResult(res);
      if (res.plannerSynced) onPlannerSynced();
      if (res.syncedWorkerSkills) onUserSkillsSynced();
      setIntegrateChallenge(null);
    } catch (err) {
      setIntegrateError(err instanceof Error ? err.message : 'Integration failed.');
    } finally {
      setIntegrating(false);
    }
  };

  const totalXp = skillEvolution.reduce((sum, s) => sum + s.xp, 0);
  const selectedEvalChallenge = challenges.find((c) => c.id === evalChallengeId) || challenges[0] || null;

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-slate-200 dark:border-slate-800 pb-6">
        <div className="space-y-2 max-w-2xl">
          <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
            Independent AI Engine · Practical Execution, Rubric Evaluation & Verified Portfolio
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            AI Skill-to-Reality Engine
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Turn skills into tangible real-world artifacts. Generate progressive execution challenges,
            submit proof for rubric-based AI evaluation, evolve skill mastery XP, and compile an evidence-backed portfolio.
          </p>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto shrink-0">
          {(
            [
              { id: 'studio', label: 'Challenge Studio', icon: Hammer },
              { id: 'evaluate', label: 'Evaluate & Proof', icon: ClipboardCheck },
              { id: 'evolution', label: 'Skill Evolution', icon: TrendingUp },
              { id: 'portfolio', label: 'Reality Portfolio', icon: FolderGit2 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Active Challenges</div>
          <div className="mt-1 text-2xl font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
            {challenges.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {challenges.filter((c) => c.status === 'mastered').length} mastered
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Evaluations Logged</div>
          <div className="mt-1 text-2xl font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
            {evaluations.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Rubric-scored submissions
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Verified Skill XP</div>
          <div className="mt-1 text-2xl font-mono-tabular font-bold text-indigo-600 dark:text-indigo-400">
            {totalXp}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Across {skillEvolution.length} evolved skills
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Portfolio Case Studies</div>
          <div className="mt-1 text-2xl font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
            {portfolio.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Evidence-backed deliverables
          </div>
        </div>
      </section>

      {loadError && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-4">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadOverview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      )}

      {/* Cross-Module Integration Result Banner */}
      {integrateResult && (
        <section className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Challenge Connected to Selected Modules
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                {integrateResult.challenge.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setIntegrateResult(null)}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 self-start"
            >
              Dismiss
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            {integrateResult.plannerSynced && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Planner Milestones Synced
                </div>
                <p className="text-slate-600 dark:text-slate-400">
                  Challenge execution steps are loaded into your active Planner checklist.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateToView('planner')}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Open Planner <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}

            {integrateResult.marketplaceMatches.length > 0 && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <ShoppingBag className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Marketplace Testbeds ({integrateResult.marketplaceMatches.length})
                </div>
                <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                  {integrateResult.marketplaceMatches.slice(0, 2).map((s) => (
                    <li key={s.id}>
                      <strong className="text-slate-800 dark:text-slate-200">{s.name}</strong> · {s.location}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => onNavigateToView('marketplace')}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Open Marketplace <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}

            {integrateResult.jobMatches.length > 0 && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Briefcase className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Jobs Hub Role Matches ({integrateResult.jobMatches.length})
                </div>
                <ul className="space-y-1 text-slate-600 dark:text-slate-400">
                  {integrateResult.jobMatches.slice(0, 2).map((j) => (
                    <li key={j.id}>
                      <strong className="text-slate-800 dark:text-slate-200">{j.title}</strong> (${j.pay_rate}/{j.pay_unit})
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => onNavigateToView('jobs')}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Open Jobs Hub <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}

            {integrateResult.businessPackageBrief && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Store className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Commercial Service Package
                </div>
                <p className="text-slate-600 dark:text-slate-400">
                  {integrateResult.businessPackageBrief.suggestedPricingTier} · {integrateResult.businessPackageBrief.suggestedOfferTitle}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateToView('business')}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Open Business Hub <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}

            {integrateResult.seededAiAgent && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Bot className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  AI Agent Coaching Ready
                </div>
                <p className="text-slate-600 dark:text-slate-400">
                  Deliverable spec and acceptance rubric handed off for live execution coaching.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateToView('copilot', 'worker')}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Open AI Agent <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 1: CHALLENGE STUDIO */}
      {activeTab === 'studio' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Challenge Architect Controls */}
          <div className="lg:col-span-4 space-y-5">
            <form
              onSubmit={handleGenerateChallenges}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Hammer className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Challenge Generator
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">Standalone</span>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Skills to Prove in Reality (Comma-separated)
                </label>
                <input
                  type="text"
                  required
                  value={skillsInput}
                  onChange={(e) => setSkillsInput(e.target.value)}
                  placeholder="e.g. TypeScript, UI Design, Local Marketing"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {skillSuggestions.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {skillSuggestions.slice(0, 5).map((sk) => (
                      <button
                        key={sk}
                        type="button"
                        onClick={() => {
                          if (!skillsInput.toLowerCase().includes(sk.toLowerCase())) {
                            setSkillsInput((prev) => (prev ? `${prev}, ${sk}` : sk));
                          }
                        }}
                        className="text-[11px] px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-500"
                      >
                        + {sk}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Current Level
                  </label>
                  <select
                    value={currentLevel}
                    onChange={(e) =>
                      setCurrentLevel(e.target.value as 'Beginner' | 'Intermediate' | 'Advanced')
                    }
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Weekly Hours
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={40}
                    value={weeklyHours}
                    onChange={(e) => setWeeklyHours(Number(e.target.value) || 6)}
                    className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Deliverable Output Format
                </label>
                <select
                  value={outputPreference}
                  onChange={(e) => setOutputPreference(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {OUTPUT_FORMATS.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {fmt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Industry or Real-World Context (Optional)
                </label>
                <textarea
                  rows={2}
                  value={focusContext}
                  onChange={(e) => setFocusContext(e.target.value)}
                  placeholder="e.g. Local cafes, independent clinics, freelance client onboarding..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              {/* Optional Genesis Exchange (strictly decoupled, read-only import) */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <button
                  type="button"
                  onClick={handleLoadOptionalExchange}
                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1.5"
                >
                  <Compass className="w-3.5 h-3.5" />
                  {selectedExchangeOpp
                    ? `Using Optional Concept: ${selectedExchangeOpp.title}`
                    : 'Optional: Import a concept via Genesis Exchange API'}
                </button>

                {exchangeOpen && (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2 text-xs">
                    {exchangeLoading ? (
                      <div className="text-slate-500">Checking optional exchange API...</div>
                    ) : exchangeOpps.length === 0 ? (
                      <div className="text-slate-500">
                        No Genesis concepts found yet. Skill-to-Reality works completely standalone without them.
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {exchangeOpps.map((op) => (
                          <button
                            key={op.id}
                            type="button"
                            onClick={() => {
                              setSelectedExchangeOpp(op);
                              if (op.required_skills.length > 0) {
                                setSkillsInput(op.required_skills.slice(0, 4).join(', '));
                              }
                            }}
                            className={`w-full text-left p-2 rounded border transition-colors ${
                              selectedExchangeOpp?.id === op.id
                                ? 'border-indigo-600 bg-white dark:bg-slate-900'
                                : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                            }`}
                          >
                            <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {op.title}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {op.required_skills.join(' · ')}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                    {selectedExchangeOpp && (
                      <button
                        type="button"
                        onClick={() => setSelectedExchangeOpp(null)}
                        className="text-[11px] text-slate-500 hover:text-slate-800"
                      >
                        Clear optional concept
                      </button>
                    )}
                  </div>
                )}
              </div>

              {genError && (
                <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                  {genError}
                </div>
              )}

              <button
                type="submit"
                disabled={generating}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 transition-colors"
              >
                <Sparkles className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
                {generating ? 'Synthesizing 3 Execution Tiers...' : 'Generate Execution Challenges'}
              </button>

              {activeModelNote && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
                  Generated via {activeModelNote}
                </div>
              )}
            </form>
          </div>

          {/* Right: Challenge Cards */}
          <div className="lg:col-span-8 space-y-6">
            {loading ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
                Loading Skill-to-Reality Engine...
              </div>
            ) : challenges.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
                <Hammer className="w-8 h-8 mx-auto text-indigo-600 dark:text-indigo-400 opacity-80" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  No execution challenges yet
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Enter your target skills on the left to generate a Starter Sprint, Field Prototype, and Client-Ready Deliverable.
                </p>
              </div>
            ) : (
              challenges.map((ch) => {
                const doneCount = ch.milestone_checklist.filter((m) => m.done).length;
                return (
                  <article
                    key={ch.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                      <div className="space-y-1">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {ch.tier} · {ch.output_format} · {ch.difficulty_level} ·{' '}
                          <span className="font-mono-tabular">{ch.estimated_hours}h</span> · Status:{' '}
                          <span className="font-medium text-indigo-600 dark:text-indigo-400 capitalize">
                            {ch.status.replace('_', ' ')}
                          </span>
                        </div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                          {ch.title}
                        </h3>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Target Skills:{' '}
                          <span className="text-slate-700 dark:text-slate-200">
                            {ch.target_skills.join(' · ')}
                          </span>
                          {ch.optional_exchange_ref
                            ? ` · Optional Genesis Ref: ${ch.optional_exchange_ref}`
                            : ''}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="space-y-1">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          Challenge Brief
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          {ch.challenge_brief}
                        </p>
                      </div>
                      <div className="space-y-1">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          Real-World Context & Deliverable Spec
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          {ch.real_world_context} <strong>Deliverable:</strong> {ch.deliverable_spec}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="space-y-2">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          Execution Checklist ({doneCount}/{ch.milestone_checklist.length})
                        </div>
                        <div className="space-y-1.5">
                          {ch.milestone_checklist.map((m) => (
                            <label
                              key={m.step}
                              className="flex items-start gap-2 cursor-pointer text-slate-700 dark:text-slate-300"
                            >
                              <input
                                type="checkbox"
                                checked={m.done}
                                onChange={(e) =>
                                  handleToggleMilestone(ch.id, m.step, e.target.checked)
                                }
                                className="mt-0.5 rounded text-indigo-600"
                              />
                              <span className={m.done ? 'line-through text-slate-400' : ''}>
                                {m.title}{' '}
                                <span className="font-mono-tabular text-slate-400">
                                  ({m.minutes}m)
                                </span>
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          Acceptance Rubric
                        </div>
                        <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                          {ch.acceptance_criteria.map((ac, i) => (
                            <li key={i}>{ac}</li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setEvalChallengeId(ch.id);
                          setActiveTab('evaluate');
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        Submit Proof & Evaluate
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIntegrateChallenge(ch);
                          setIntegrateError(null);
                          setIntegrateOpts((p) => ({ ...p, userConfirmed: false }));
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 whitespace-nowrap"
                      >
                        <Rocket className="w-3.5 h-3.5" />
                        Connect to Modules
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: EVALUATE & PROOF */}
      {activeTab === 'evaluate' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleEvaluateSubmission}
            className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Submit Real-World Execution Proof
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Select Challenge
              </label>
              <select
                value={evalChallengeId ?? ''}
                onChange={(e) => setEvalChallengeId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {challenges.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    [{ch.tier}] {ch.title}
                  </option>
                ))}
              </select>
            </div>

            {selectedEvalChallenge && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  Verification Prompt
                </div>
                <p>{selectedEvalChallenge.verification_prompt}</p>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Deliverable Summary & What You Built (Required)
              </label>
              <textarea
                rows={4}
                required
                value={submissionSummary}
                onChange={(e) => setSubmissionSummary(e.target.value)}
                placeholder="Describe exact deliverables created, specifications, test scenarios passed, or feedback collected..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Artifact / Demo Link (Optional https:// URL)
              </label>
              <input
                type="url"
                value={artifactUrl}
                onChange={(e) => setArtifactUrl(e.target.value)}
                placeholder="https://github.com/... or https://..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Execution Notes & Trade-offs (Optional)
              </label>
              <textarea
                rows={2}
                value={executionNotes}
                onChange={(e) => setExecutionNotes(e.target.value)}
                placeholder="Any constraints, tools used, or measurable before/after metrics..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Self-Reflection / Next Iteration (Optional)
              </label>
              <input
                type="text"
                value={selfReflection}
                onChange={(e) => setSelfReflection(e.target.value)}
                placeholder="What worked best and what would you refine next?"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            {evalError && (
              <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {evalError}
              </div>
            )}

            <button
              type="submit"
              disabled={evaluating || !evalChallengeId}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60"
            >
              <Award className="w-4 h-4" />
              {evaluating ? 'Evaluating Against Rubric...' : 'Run AI Project Evaluation'}
            </button>
          </form>

          {/* Right: Latest Scorecard & History */}
          <div className="lg:col-span-7 space-y-6">
            {latestEvaluation ? (
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      AI Rubric Evaluation · {latestEvaluation.verdict} · {latestEvaluation.model_used}
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                      {latestEvaluation.challenge_title || 'Project Evaluation Report'}
                    </h3>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[11px] text-slate-500">Overall Score</div>
                    <div className="text-3xl font-mono-tabular font-bold text-indigo-600 dark:text-indigo-400">
                      {latestEvaluation.overall_score}/100
                    </div>
                  </div>
                </div>

                {/* Rubric Breakdown */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  {[
                    { label: 'Craft Quality', val: latestEvaluation.craft_quality_score },
                    { label: 'Real-World Utility', val: latestEvaluation.real_world_utility_score },
                    { label: 'Clarity', val: latestEvaluation.clarity_score },
                    { label: 'Problem Fit', val: latestEvaluation.problem_fit_score },
                  ].map((m) => (
                    <div
                      key={m.label}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 p-3"
                    >
                      <div className="text-slate-500 dark:text-slate-400">{m.label}</div>
                      <div className="mt-1 text-lg font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                        {m.val}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 space-y-1.5">
                    <div className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Verified Strengths
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                      {latestEvaluation.strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50/40 dark:bg-amber-950/20 p-3.5 space-y-1.5">
                    <div className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5" /> Next Improvement Actions
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
                      {latestEvaluation.improvement_actions.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-3 space-y-1">
                  <div>
                    <strong className="text-slate-800 dark:text-slate-200">
                      Verified Skills Credited:
                    </strong>{' '}
                    {latestEvaluation.verified_skills.join(' · ')}
                  </div>
                  <div>
                    <strong className="text-slate-800 dark:text-slate-200">
                      Portfolio Case Study Summary:
                    </strong>{' '}
                    {latestEvaluation.portfolio_blurb}
                  </div>
                </div>
              </section>
            ) : (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
                Submit a challenge deliverable on the left to receive a rubric evaluation, XP update, and portfolio entry.
              </div>
            )}

            {evaluations.length > 1 && (
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Recent Evaluation History
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {evaluations.slice(0, 6).map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setLatestEvaluation(ev)}
                      className="w-full py-2.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 px-2 rounded"
                    >
                      <div>
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {ev.challenge_title || `Challenge #${ev.challenge_id}`}
                        </div>
                        <div className="text-slate-500">
                          {ev.verdict} · {ev.verified_skills.join(', ')}
                        </div>
                      </div>
                      <span className="font-mono-tabular font-bold text-indigo-600 dark:text-indigo-400">
                        {ev.overall_score}/100
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SKILL EVOLUTION */}
      {activeTab === 'evolution' && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Skill Mastery & Evolution Ledger
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Skills evolve strictly from evaluated project deliverables (Novice → Practitioner → Builder → Specialist → Master).
              </p>
            </div>
            <div className="text-xs font-mono-tabular text-slate-600 dark:text-slate-300">
              Total Verified XP: <strong>{totalXp}</strong>
            </div>
          </div>

          {skillEvolution.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <TrendingUp className="w-8 h-8 mx-auto text-indigo-600 dark:text-indigo-400 opacity-75" />
              <p className="text-sm text-slate-600 dark:text-slate-300">
                No evolved skills recorded yet. Complete and evaluate your first challenge to unlock mastery XP.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('evaluate')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white"
              >
                Evaluate a Challenge
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Skill</th>
                    <th className="py-2.5 pr-4 font-medium">Mastery Level</th>
                    <th className="py-2.5 pr-4 font-medium">XP Trajectory</th>
                    <th className="py-2.5 pr-4 font-medium text-right">Challenges</th>
                    <th className="py-2.5 pr-4 font-medium text-right">Avg Score</th>
                    <th className="py-2.5 font-medium">Latest Verified Evidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {skillEvolution.map((sk) => {
                    const pct = Math.min(100, Math.round((sk.xp / 500) * 100));
                    return (
                      <tr key={sk.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 pr-4 font-semibold text-slate-900 dark:text-slate-100">
                          {sk.skill_name}
                        </td>
                        <td className="py-3 pr-4 text-indigo-600 dark:text-indigo-400 font-medium">
                          {sk.mastery_level}
                        </td>
                        <td className="py-3 pr-4 min-w-[160px]">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full bg-indigo-600 dark:bg-indigo-400"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="font-mono-tabular text-slate-700 dark:text-slate-300 w-12 text-right">
                              {sk.xp} XP
                            </span>
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-right font-mono-tabular">
                          {sk.challenges_completed}
                        </td>
                        <td className="py-3 pr-4 text-right font-mono-tabular font-semibold">
                          {sk.avg_evaluation_score}/100
                        </td>
                        <td className="py-3 text-slate-600 dark:text-slate-300 max-w-xs truncate">
                          {sk.last_evidence}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 4: REALITY PORTFOLIO */}
      {activeTab === 'portfolio' && (
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Verified Reality Portfolio
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Passed and mastered challenge evaluations automatically compile into shareable proof-of-work case studies.
              </p>
            </div>
          </div>

          {portfolio.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
              <FolderGit2 className="w-8 h-8 mx-auto text-indigo-600 dark:text-indigo-400 opacity-75" />
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Your portfolio builds automatically whenever an evaluated project scores 68 or higher.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('evaluate')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white"
              >
                Submit Project Proof
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {portfolio.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
                >
                  <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div className="space-y-1">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {item.deliverable_type} · Visibility:{' '}
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {item.visibility === 'ecosystem_ready' ? 'Ecosystem Ready' : 'Private'}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {item.project_title}
                      </h3>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[11px] text-slate-500">Verified</div>
                      <div className="text-lg font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
                        {item.evaluation_score}/100
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.case_study_summary}
                  </p>

                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Skills Proven:{' '}
                    <span className="text-slate-800 dark:text-slate-200">
                      {item.verified_skills.join(' · ')}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-3">
                      {item.artifact_url && (
                        <a
                          href={item.artifact_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> View Artifact
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleTogglePortfolioVisibility(item)}
                        className="text-xs text-slate-600 dark:text-slate-300 hover:text-indigo-600"
                      >
                        Switch to {item.visibility === 'private' ? 'Ecosystem Ready' : 'Private'}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(
                          `${item.project_title} (${item.evaluation_score}/100)\nSkills: ${item.verified_skills.join(', ')}\n${item.case_study_summary}`
                        );
                        setCopiedId(item.id);
                        setTimeout(() => setCopiedId(null), 1800);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {copiedId === item.id ? 'Copied Case Study' : 'Copy Case Study'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* CONSENT-GATED INTEGRATION MODAL */}
      {integrateChallenge && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleIntegrateSubmit}
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                  Permission-Gated Platform Integration
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {integrateChallenge.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIntegrateChallenge(null)}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>

            <div className="space-y-2 text-xs">
              {[
                {
                  key: 'pushToPlanner' as const,
                  icon: FileText,
                  label: 'Push Challenge Milestones to Planner',
                  desc: 'Populates your 7-day Planner checklist with this challenge workflow.',
                },
                {
                  key: 'matchMarketplace' as const,
                  icon: ShoppingBag,
                  label: 'Discover Marketplace Testbed Shops (Read-Only)',
                  desc: 'Surfaces local shops where you can propose piloting this deliverable.',
                },
                {
                  key: 'matchJobsHub' as const,
                  icon: Briefcase,
                  label: 'Match Open Jobs in Jobs Hub (Read-Only)',
                  desc: 'Lists relevant open roles without auto-applying or contacting owners.',
                },
                {
                  key: 'prepareBusinessPackage' as const,
                  icon: Store,
                  label: 'Prepare Business Hub Commercial Offer Brief',
                  desc: 'Packages this deliverable with suggested pricing tiers for Business Hub.',
                },
                {
                  key: 'seedAiAgent' as const,
                  icon: Bot,
                  label: 'Hand Off Challenge Rubric to AI Agent',
                  desc: 'Seeds your AI Agent thread with the deliverable spec for live coaching.',
                },
              ].map((opt) => {
                const Icon = opt.icon;
                return (
                  <label
                    key={opt.key}
                    className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={integrateOpts[opt.key]}
                      onChange={(e) =>
                        setIntegrateOpts((p) => ({ ...p, [opt.key]: e.target.checked }))
                      }
                      className="mt-0.5 rounded text-indigo-600"
                    />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <Icon className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        {opt.label}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">{opt.desc}</div>
                    </div>
                  </label>
                );
              })}

              {user && (
                <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={integrateOpts.syncSkillsToWorkerProfile}
                    onChange={(e) =>
                      setIntegrateOpts((p) => ({
                        ...p,
                        syncSkillsToWorkerProfile: e.target.checked,
                      }))
                    }
                    className="mt-0.5 rounded text-indigo-600"
                  />
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      Add Target Skills to Worker Profile
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      Appends these challenge skills to your Jobs Hub worker profile.
                    </div>
                  </div>
                </label>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 pt-2 border-t border-slate-200 dark:border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={integrateOpts.userConfirmed}
                onChange={(e) =>
                  setIntegrateOpts((p) => ({ ...p, userConfirmed: e.target.checked }))
                }
                className="rounded text-indigo-600"
              />
              <span>I authorize executing only the selected module connections above.</span>
            </label>

            {integrateError && (
              <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {integrateError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIntegrateChallenge(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={integrating}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                {integrating ? 'Connecting...' : 'Confirm & Connect'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
