import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Bot,
  Briefcase,
  CheckCircle2,
  Compass,
  Cpu,
  FileText,
  GitBranch,
  History,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  Unlock,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type {
  ExchangeRealityVerifiedSkillSummary,
  GenesisLaunchResult,
  GenesisOpportunity,
  GenesisPermissions,
  GenesisProblem,
  GenesisResource,
  GraphEdge,
  GraphNode,
  SkillResourceAnalysis,
  User,
} from '../types';

interface OpportunityGenesisViewProps {
  user: User | null;
  onPlannerSynced: () => void;
  onNavigateToView: (
    view: 'planner' | 'marketplace' | 'jobs' | 'business' | 'copilot',
    copilotMode?: 'planner' | 'customer' | 'worker' | 'business_owner'
  ) => void;
}

type GenesisTab = 'discover' | 'problems' | 'analyzer' | 'history';

const RESOURCE_CATEGORIES: Array<GenesisResource['category']> = [
  'tool',
  'technology',
  'capital',
  'network',
  'time',
  'space',
];

export function OpportunityGenesisView({
  user,
  onPlannerSynced,
  onNavigateToView,
}: OpportunityGenesisViewProps) {
  const [activeTab, setActiveTab] = useState<GenesisTab>('discover');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [permissions, setPermissions] = useState<GenesisPermissions | null>(null);
  const [problems, setProblems] = useState<GenesisProblem[]>([]);
  const [resources, setResources] = useState<GenesisResource[]>([]);
  const [skillAnalysis, setSkillAnalysis] = useState<SkillResourceAnalysis | null>(null);
  const [opportunities, setOpportunities] = useState<GenesisOpportunity[]>([]);

  // Generation controls
  const [mode, setMode] = useState<'standard' | 'counterfactual'>('standard');
  const [focusDomain, setFocusDomain] = useState('Sustainable Local Commerce & Micro-SaaS');
  const [emergingTrend, setEmergingTrend] = useState(
    'AI-assisted hyperlocal operations, circular verification, micro-automation'
  );
  const [customChallenge, setCustomChallenge] = useState('');
  const [manualSkillsInput, setManualSkillsInput] = useState('');
  const [selectedProblemIds, setSelectedProblemIds] = useState<number[]>([]);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  // Latest Reasoning Graph & Pipeline Telemetry
  const [graphNodes, setGraphNodes] = useState<GraphNode[]>([]);
  const [graphEdges, setGraphEdges] = useState<GraphEdge[]>([]);
  const [telemetry, setTelemetry] = useState<{
    mode: string;
    llmModel: string;
    embeddingModel: string;
    embeddingSource: string;
    ragDocumentsEvaluated: number;
    permissionSummary: string;
    agentStages: string[];
  } | null>(null);

  // Problem Explorer filters & form
  const [problemQuery, setProblemQuery] = useState('');
  const [industryFilter, setIndustryFilter] = useState('All');
  const [newProblemTitle, setNewProblemTitle] = useState('');
  const [newProblemIndustry, setNewProblemIndustry] = useState('Local Operations');
  const [newProblemDesc, setNewProblemDesc] = useState('');
  const [newProblemGap, setNewProblemGap] = useState('');
  const [newProblemGroup, setNewProblemGroup] = useState('');
  const [newProblemUrgency, setNewProblemUrgency] = useState(80);
  const [addingProblem, setAddingProblem] = useState(false);
  const [problemFeedback, setProblemFeedback] = useState<string | null>(null);

  // Resource form
  const [resName, setResName] = useState('');
  const [resCategory, setResCategory] = useState<GenesisResource['category']>('tool');
  const [resAvailability, setResAvailability] = useState('');
  const [resConstraint, setResConstraint] = useState('');
  const [addingResource, setAddingResource] = useState(false);

  // Blueprint & Launch modal state
  const [blueprintLoadingId, setBlueprintLoadingId] = useState<number | null>(null);
  const [activeBlueprintOpp, setActiveBlueprintOpp] = useState<GenesisOpportunity | null>(null);
  const [launchTargetOpp, setLaunchTargetOpp] = useState<GenesisOpportunity | null>(null);
  const [launchOpts, setLaunchOpts] = useState({
    assignToPlanner: true,
    discoverMarketplace: true,
    discoverTalent: true,
    prepareBusinessEvaluation: true,
    seedAiAgent: true,
    userConfirmed: false,
  });
  const [launching, setLaunching] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const [launchResult, setLaunchResult] = useState<GenesisLaunchResult | null>(null);
  const [exchangeSkillNote, setExchangeSkillNote] = useState<string | null>(null);

  const handleImportVerifiedPortfolioSkills = async () => {
    setExchangeSkillNote(null);
    try {
      const res = await apiFetch<{ verifiedSkills: ExchangeRealityVerifiedSkillSummary[] }>(
        '/api/exchange/reality-to-genesis'
      );
      const list = Array.isArray(res.verifiedSkills) ? res.verifiedSkills : [];
      if (list.length === 0) {
        setExchangeSkillNote('No verified portfolio skills available yet (Genesis runs independently).');
        return;
      }
      const names = list.map((s) => s.skill_name);
      setManualSkillsInput((prev) => {
        const existing = prev
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean);
        return Array.from(new Set([...existing, ...names])).join(', ');
      });
      setExchangeSkillNote(
        `Imported ${names.length} verified skills into Discovery skills input: ${names.join(', ')}`
      );
    } catch {
      setExchangeSkillNote('Optional exchange unavailable; Genesis continues standalone.');
    }
  };

  const loadOverview = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await apiFetch<{
        permissions: GenesisPermissions;
        problems: GenesisProblem[];
        resources: GenesisResource[];
        skillAnalysis: SkillResourceAnalysis;
        opportunities: GenesisOpportunity[];
      }>('/api/genesis/overview');
      setPermissions(res.permissions);
      setProblems(Array.isArray(res.problems) ? res.problems : []);
      setResources(Array.isArray(res.resources) ? res.resources : []);
      setSkillAnalysis(res.skillAnalysis || null);
      setOpportunities(Array.isArray(res.opportunities) ? res.opportunities : []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load Opportunity Genesis Engine.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [user]);

  const handleTogglePermission = async (
    key: 'allowProfileSkills' | 'allowPlannerContext' | 'allowEcosystemData',
    nextVal: boolean
  ) => {
    try {
      const res = await apiFetch<{
        permissions: GenesisPermissions;
        skillAnalysis: SkillResourceAnalysis;
      }>('/api/genesis/permissions', {
        method: 'PUT',
        body: JSON.stringify({ [key]: nextVal }),
      });
      setPermissions(res.permissions);
      setSkillAnalysis(res.skillAnalysis);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Unable to update permission setting.');
    }
  };

  const handleGenerateOpportunities = async (e: FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setGenError(null);
    try {
      const manualSkills = manualSkillsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await apiFetch<{
        opportunities: GenesisOpportunity[];
        knowledgeGraph: { nodes: GraphNode[]; edges: GraphEdge[] };
        pipelineTelemetry: typeof telemetry;
      }>('/api/genesis/generate', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          focusDomain,
          emergingTrend,
          customChallenge,
          selectedProblemIds,
          manualSkills,
        }),
      });

      const created = Array.isArray(res.opportunities) ? res.opportunities : [];
      setOpportunities((prev) => {
        const existingIds = new Set(created.map((c) => c.id));
        return [...created, ...prev.filter((p) => !existingIds.has(p.id))];
      });
      setGraphNodes(Array.isArray(res.knowledgeGraph?.nodes) ? res.knowledgeGraph.nodes : []);
      setGraphEdges(Array.isArray(res.knowledgeGraph?.edges) ? res.knowledgeGraph.edges : []);
      setTelemetry(res.pipelineTelemetry || null);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Failed to generate opportunities.');
    } finally {
      setGenerating(false);
    }
  };

  const handleAddProblem = async (e: FormEvent) => {
    e.preventDefault();
    if (!newProblemTitle.trim() || !newProblemDesc.trim()) return;
    setAddingProblem(true);
    setProblemFeedback(null);
    try {
      const res = await apiFetch<{ problem: GenesisProblem }>('/api/genesis/problems', {
        method: 'POST',
        body: JSON.stringify({
          title: newProblemTitle,
          industry: newProblemIndustry,
          description: newProblemDesc,
          existingGap: newProblemGap,
          affectedGroup: newProblemGroup,
          urgencyScore: newProblemUrgency,
        }),
      });
      setProblems((prev) => [res.problem, ...prev]);
      setSelectedProblemIds((prev) => [...prev, res.problem.id]);
      setNewProblemTitle('');
      setNewProblemDesc('');
      setNewProblemGap('');
      setNewProblemGroup('');
      setProblemFeedback('Problem logged and indexed for semantic retrieval.');
    } catch (err) {
      setProblemFeedback(err instanceof Error ? err.message : 'Unable to save problem.');
    } finally {
      setAddingProblem(false);
    }
  };

  const handleAddResource = async (e: FormEvent) => {
    e.preventDefault();
    if (!resName.trim()) return;
    setAddingResource(true);
    try {
      const res = await apiFetch<{
        resource: GenesisResource;
        skillAnalysis: SkillResourceAnalysis;
      }>('/api/genesis/resources', {
        method: 'POST',
        body: JSON.stringify({
          resourceName: resName,
          category: resCategory,
          availabilityNote: resAvailability,
          constraintNote: resConstraint,
        }),
      });
      setResources((prev) => [res.resource, ...prev]);
      setSkillAnalysis(res.skillAnalysis);
      setResName('');
      setResAvailability('');
      setResConstraint('');
    } catch {
      // keep form values
    } finally {
      setAddingResource(false);
    }
  };

  const handleDeleteResource = async (id: number) => {
    try {
      const res = await apiFetch<{ ok: boolean; skillAnalysis: SkillResourceAnalysis }>(
        `/api/genesis/resources/${id}`,
        { method: 'DELETE' }
      );
      setResources((prev) => prev.filter((r) => r.id !== id));
      setSkillAnalysis(res.skillAnalysis);
    } catch {
      // ignore
    }
  };

  const handleGenerateBlueprint = async (opp: GenesisOpportunity) => {
    if (opp.blueprint) {
      setActiveBlueprintOpp(opp);
      return;
    }
    setBlueprintLoadingId(opp.id);
    setGenError(null);
    try {
      const res = await apiFetch<{ opportunity: GenesisOpportunity }>(
        `/api/genesis/opportunities/${opp.id}/blueprint`,
        { method: 'POST' }
      );
      setOpportunities((prev) =>
        prev.map((item) => (item.id === opp.id ? res.opportunity : item))
      );
      setActiveBlueprintOpp(res.opportunity);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Unable to generate project blueprint.');
    } finally {
      setBlueprintLoadingId(null);
    }
  };

  const handleOpenLaunch = (opp: GenesisOpportunity) => {
    setLaunchTargetOpp(opp);
    setLaunchError(null);
    setLaunchOpts({
      assignToPlanner: true,
      discoverMarketplace: true,
      discoverTalent: true,
      prepareBusinessEvaluation: true,
      seedAiAgent: true,
      userConfirmed: false,
    });
  };

  const handleExecuteLaunch = async (e: FormEvent) => {
    e.preventDefault();
    if (!launchTargetOpp) return;
    if (!launchOpts.userConfirmed) {
      setLaunchError('Please check the confirmation box to authorize these workspace actions.');
      return;
    }
    setLaunching(true);
    setLaunchError(null);
    try {
      const res = await apiFetch<GenesisLaunchResult>(
        `/api/genesis/opportunities/${launchTargetOpp.id}/launch`,
        {
          method: 'POST',
          body: JSON.stringify(launchOpts),
        }
      );
      setOpportunities((prev) =>
        prev.map((item) => (item.id === res.opportunity.id ? res.opportunity : item))
      );
      setLaunchResult(res);
      setLaunchTargetOpp(null);
      if (res.actionsExecuted.assignedToPlanner) {
        onPlannerSynced();
      }
    } catch (err) {
      setLaunchError(err instanceof Error ? err.message : 'Unable to launch project.');
    } finally {
      setLaunching(false);
    }
  };

  const toggleSelectProblem = (id: number) => {
    setSelectedProblemIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const industries = ['All', ...Array.from(new Set(problems.map((p) => p.industry)))];
  const filteredProblems = problems.filter((p) => {
    const matchesInd = industryFilter === 'All' || p.industry === industryFilter;
    const q = problemQuery.trim().toLowerCase();
    const matchesQ =
      !q ||
      p.title.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.existing_gap.toLowerCase().includes(q);
    return matchesInd && matchesQ;
  });

  const launchedCount = opportunities.filter((o) => o.status === 'launched').length;
  const activeOpportunities =
    activeTab === 'history' ? opportunities : opportunities.slice(0, 6);

  return (
    <div className="space-y-8">
      {/* Hero & KPI Summary */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 md:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
              AI Opportunity Genesis Engine · Multi-Agent Venture & Project Synthesis
            </p>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
              Synthesize unsolved problems, underutilized skills, and real resources into new ventures
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Combines Knowledge Graph reasoning, semantic RAG embeddings, and Counterfactual Opportunity Generation to surface original project blueprints with explicit evidence vs. assumptions.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0">
            {[
              { id: 'discover', label: 'Discovery & Genesis' },
              { id: 'problems', label: `Problem Explorer (${problems.length})` },
              { id: 'analyzer', label: 'Skill & Resource Analyzer' },
              { id: 'history', label: `Opportunity History (${opportunities.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as GenesisTab)}
                className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* 4-Column KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-6 border-t border-slate-200 dark:border-slate-800">
          <div className="space-y-1">
            <div className="text-xs text-slate-500 dark:text-slate-400">Discovered Problems</div>
            <div className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
              {problems.length}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {selectedProblemIds.length} pinned for synthesis
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-slate-500 dark:text-slate-400">Underutilized Skills</div>
            <div className="text-2xl font-bold font-mono-tabular text-indigo-600 dark:text-indigo-400">
              {skillAnalysis?.underutilizedSkills.length ?? 0}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {resources.length} resource assets mapped
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-slate-500 dark:text-slate-400">Generated Opportunities</div>
            <div className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
              {opportunities.length}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Multi-criteria ranked concepts
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-slate-500 dark:text-slate-400">Launched Projects</div>
            <div className="text-2xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400">
              {launchedCount}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Permission-gated execution
            </div>
          </div>
        </div>

        {/* Explicit User Permission Bar */}
        {permissions && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              {permissions.allow_profile_skills || permissions.allow_planner_context ? (
                <Unlock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              )}
              <span className="font-medium">Data Access Permissions:</span>
              <span className="text-slate-500 dark:text-slate-400">
                Personal profile & planner records are only read when you opt in.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={permissions.allow_profile_skills}
                  onChange={(e) => handleTogglePermission('allowProfileSkills', e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Use Profile Skills</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={permissions.allow_planner_context}
                  onChange={(e) => handleTogglePermission('allowPlannerContext', e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Use Planner Context</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={permissions.allow_ecosystem_data}
                  onChange={(e) => handleTogglePermission('allowEcosystemData', e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>Use Ecosystem Catalog</span>
              </label>
            </div>
          </div>
        )}
      </section>

      {loadError && (
        <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-700 dark:text-red-300">
          {loadError}
        </div>
      )}

      {/* Cross-Module Launch Execution Summary Banner */}
      {launchResult && (
        <section className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold">
                  Project Launched: {launchResult.opportunity.title}
                </h2>
                <p className="text-xs opacity-90">
                  Executed only your confirmed cross-module actions without auto-publishing or contacting external users.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLaunchResult(null)}
              className="text-xs font-medium text-emerald-800 dark:text-emerald-300 hover:underline self-start md:self-center"
            >
              Dismiss
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            {launchResult.actionsExecuted.assignedToPlanner && (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="font-semibold text-slate-900 dark:text-slate-100">Planner Sprint Assigned</div>
                <p className="text-slate-600 dark:text-slate-400">
                  7 executable project sprint tasks added to your Planner schedule.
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

            {launchResult.actionsExecuted.collaboratorMatches.length > 0 && (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Marketplace Collaborators ({launchResult.actionsExecuted.collaboratorMatches.length})
                </div>
                <p className="text-slate-600 dark:text-slate-400 truncate">
                  Top fit: {launchResult.actionsExecuted.collaboratorMatches[0].name}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateToView('marketplace')}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Explore Marketplace <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}

            {launchResult.actionsExecuted.talentMatches.length > 0 && (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Jobs Hub Talent Identified ({launchResult.actionsExecuted.talentMatches.length})
                </div>
                <p className="text-slate-600 dark:text-slate-400 truncate">
                  Candidate: {launchResult.actionsExecuted.talentMatches[0].full_name}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateToView('jobs')}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  View in Jobs Hub <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}

            {launchResult.actionsExecuted.seededAiAgent && (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  AI Agent Brief Ready
                </div>
                <p className="text-slate-600 dark:text-slate-400">
                  Blueprint handed off to your AI Agent workspace for step-by-step coordination.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateToView('copilot', 'planner')}
                  className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Coordinate in AI Agent <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 1: DISCOVERY & GENESIS */}
      {activeTab === 'discover' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Synthesis Controls */}
          <div className="lg:col-span-4 space-y-6">
            <form
              onSubmit={handleGenerateOpportunities}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Genesis Orchestrator
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">Multi-Agent</span>
              </div>

              {/* Standard vs Counterfactual Mode */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Reasoning Mode
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setMode('standard')}
                    className={`py-2 px-2 rounded-md text-xs font-medium transition-colors ${
                      mode === 'standard'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Evidence Synthesis
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('counterfactual')}
                    className={`py-2 px-2 rounded-md text-xs font-medium transition-colors ${
                      mode === 'counterfactual'
                        ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Counterfactual
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {mode === 'counterfactual'
                    ? 'Counterfactual mode deliberately fuses distant, unrelated problems with underutilized skills & constraints to uncover non-obvious innovations.'
                    : 'Standard mode ranks highest-fit semantic intersections between problems, skills, resources, and real local ecosystem gaps.'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Target Domain / Opportunity Lens
                </label>
                <input
                  type="text"
                  value={focusDomain}
                  onChange={(e) => setFocusDomain(e.target.value)}
                  placeholder="e.g. Local climate resilience, clinic ops, micro-commerce"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Emerging Tech or Market Shift
                </label>
                <input
                  type="text"
                  value={emergingTrend}
                  onChange={(e) => setEmergingTrend(e.target.value)}
                  placeholder="e.g. Edge vision, QR provenance, asynchronous coaching"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Specific Unsolved Challenge (Optional)
                </label>
                <textarea
                  rows={2}
                  value={customChallenge}
                  onChange={(e) => setCustomChallenge(e.target.value)}
                  placeholder="Describe a friction or unmet need you noticed..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Additional Skills to Combine (Comma-separated)
                </label>
                <input
                  type="text"
                  value={manualSkillsInput}
                  onChange={(e) => setManualSkillsInput(e.target.value)}
                  placeholder="e.g. Electronics repair, Data visualization, Audio editing"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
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
                {generating
                  ? 'Running Multi-Agent Genesis...'
                  : mode === 'counterfactual'
                    ? 'Generate Counterfactual Opportunities'
                    : 'Generate Original Opportunities'}
              </button>
            </form>

            {/* Knowledge Graph & Pipeline Telemetry */}
            {(telemetry || graphEdges.length > 0) && (
              <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    Knowledge Graph Reasoning
                  </h3>
                  <span className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                    {graphNodes.length} nodes · {graphEdges.length} edges
                  </span>
                </div>

                {telemetry && (
                  <div className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">LLM:</span>{' '}
                      <span className="font-mono-tabular">{telemetry.llmModel}</span> ·{' '}
                      <span className="text-slate-500 dark:text-slate-400">Embeddings:</span>{' '}
                      <span className="font-mono-tabular">{telemetry.embeddingModel}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">RAG Corpus:</span>{' '}
                      <span className="font-mono-tabular">{telemetry.ragDocumentsEvaluated} records</span>
                    </div>
                  </div>
                )}

                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {graphEdges.slice(0, 6).map((edge, idx) => {
                    const fromNode = graphNodes.find((n) => n.id === edge.from);
                    const toNode = graphNodes.find((n) => n.id === edge.to);
                    return (
                      <div
                        key={`${edge.from}-${edge.to}-${idx}`}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-[11px] space-y-1"
                      >
                        <div className="flex items-center justify-between text-indigo-600 dark:text-indigo-400 font-mono-tabular font-semibold">
                          <span>{edge.relation}</span>
                          <span>w={edge.weight}</span>
                        </div>
                        <div className="text-slate-700 dark:text-slate-300">
                          {fromNode?.label || edge.from} → {toNode?.label || edge.to}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          {/* Right: AI-Generated Opportunity Cards */}
          <div className="lg:col-span-8 space-y-6">
            {loading ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                Loading Opportunity Genesis Engine...
              </div>
            ) : activeOpportunities.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
                <Compass className="w-8 h-8 mx-auto text-indigo-600 dark:text-indigo-400 opacity-80" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  No opportunities generated in this workspace yet
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                  Configure your lens, toggle Evidence Synthesis or Counterfactual mode, and run the multi-agent engine to synthesize original, feasibility-scored project concepts.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {activeOpportunities.map((opp) => (
                  <OpportunityCard
                    key={opp.id}
                    opp={opp}
                    blueprintLoading={blueprintLoadingId === opp.id}
                    onGenerateBlueprint={() => handleGenerateBlueprint(opp)}
                    onLaunchProject={() => handleOpenLaunch(opp)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PROBLEM EXPLORER */}
      {activeTab === 'problems' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4">
            <form
              onSubmit={handleAddProblem}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
            >
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Plus className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Submit Real-World Challenge
              </h2>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Problem Title
                </label>
                <input
                  type="text"
                  required
                  value={newProblemTitle}
                  onChange={(e) => setNewProblemTitle(e.target.value)}
                  placeholder="e.g. Small clinics waste hours manually verifying patient intake forms"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Industry / Domain
                  </label>
                  <input
                    type="text"
                    value={newProblemIndustry}
                    onChange={(e) => setNewProblemIndustry(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Urgency (20–100)
                  </label>
                  <input
                    type="number"
                    min={20}
                    max={100}
                    value={newProblemUrgency}
                    onChange={(e) => setNewProblemUrgency(Number(e.target.value) || 75)}
                    className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Problem Description
                </label>
                <textarea
                  rows={3}
                  required
                  value={newProblemDesc}
                  onChange={(e) => setNewProblemDesc(e.target.value)}
                  placeholder="Explain who faces this bottleneck and why it persists..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Gap in Existing Solutions
                </label>
                <input
                  type="text"
                  value={newProblemGap}
                  onChange={(e) => setNewProblemGap(e.target.value)}
                  placeholder="Why current tools fail to solve this..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Affected Group
                </label>
                <input
                  type="text"
                  value={newProblemGroup}
                  onChange={(e) => setNewProblemGroup(e.target.value)}
                  placeholder="e.g. Independent clinics, delivery couriers"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              {problemFeedback && (
                <p className="text-xs text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 rounded-lg px-3 py-2">
                  {problemFeedback}
                </p>
              )}

              <button
                type="submit"
                disabled={addingProblem}
                className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {addingProblem ? 'Indexing Problem...' : 'Add & Pin to Genesis Engine'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={problemQuery}
                  onChange={(e) => setProblemQuery(e.target.value)}
                  placeholder="Search problems, gaps, or industries..."
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <select
                value={industryFilter}
                onChange={(e) => setIndustryFilter(e.target.value)}
                className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {industries.map((ind) => (
                  <option key={ind} value={ind}>
                    {ind}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredProblems.map((prob) => {
                const pinned = selectedProblemIds.includes(prob.id);
                return (
                  <div
                    key={prob.id}
                    className={`rounded-xl border p-5 space-y-3 transition-colors ${
                      pinned
                        ? 'border-indigo-600 bg-indigo-50/40 dark:bg-indigo-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        {prob.industry} · {prob.source_type}
                      </span>
                      <span className="font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                        Urgency {prob.urgency_score}/100
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {prob.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {prob.description}
                    </p>
                    <div className="text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <strong className="text-slate-800 dark:text-slate-200">Solution Gap:</strong>{' '}
                      {prob.existing_gap}
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[190px]">
                        {prob.affected_group}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleSelectProblem(prob.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          pinned
                            ? 'bg-indigo-600 text-white'
                            : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {pinned ? 'Pinned for Genesis' : 'Pin Problem'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SKILL & RESOURCE ANALYZER */}
      {activeTab === 'analyzer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Skill Intelligence */}
          <div className="lg:col-span-6 space-y-6">
            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Skill Intelligence Engine
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {skillAnalysis?.permissionGranted ? 'Profile Access Enabled' : 'Opt-In Required'}
                </span>
              </div>

              {!skillAnalysis?.permissionGranted && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 text-xs text-slate-600 dark:text-slate-300 space-y-2">
                  <p>
                    Personal Worker Profile skills and Planner goals are currently locked. Enable the permission checkboxes in the top bar (or add manual skills in Discovery) to analyze underutilized skills.
                  </p>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Active Skills Detected ({skillAnalysis?.activeSkills.length ?? 0})
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {skillAnalysis?.activeSkills.length
                      ? skillAnalysis.activeSkills.join(' · ')
                      : 'None unlocked yet — enable "Use Profile Skills" or enter skills manually.'}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 mb-1">
                    Underutilized Skills ({skillAnalysis?.underutilizedSkills.length ?? 0})
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {skillAnalysis?.underutilizedSkills.length
                      ? skillAnalysis.underutilizedSkills.join(' · ')
                      : 'No idle skills flagged against your active Planner focus or job applications.'}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Complementary Skill Combinations
                  </div>
                  {skillAnalysis?.complementaryPairs.length ? (
                    <div className="space-y-2">
                      {skillAnalysis.complementaryPairs.map((pair) => (
                        <div
                          key={pair.pair}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1"
                        >
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{pair.pair}</div>
                          <div className="text-slate-600 dark:text-slate-400">{pair.rationale}</div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Unlock at least two skills to compute complementary combinations.
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                  <button
                    type="button"
                    onClick={handleImportVerifiedPortfolioSkills}
                    className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Optional: Import Verified Portfolio Skills (Exchange API)
                  </button>
                  {exchangeSkillNote && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-400">{exchangeSkillNote}</p>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* Right: Resource Intelligence & Constraints */}
          <div className="lg:col-span-6 space-y-6">
            <form
              onSubmit={handleAddResource}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
            >
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Resource & Constraint Intelligence
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={resName}
                  onChange={(e) => setResName(e.target.value)}
                  placeholder="Tool, tech, or asset..."
                  className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <select
                  value={resCategory}
                  onChange={(e) => setResCategory(e.target.value as GenesisResource['category'])}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {RESOURCE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={resAvailability}
                  onChange={(e) => setResAvailability(e.target.value)}
                  placeholder="Availability (e.g. Weekends, $250)"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={resConstraint}
                  onChange={(e) => setResConstraint(e.target.value)}
                  placeholder="Constraint (e.g. No full-time staff)"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                disabled={addingResource}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {addingResource ? 'Adding...' : 'Add Resource / Constraint'}
              </button>
            </form>

            <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Mapped Workspace Resources ({resources.length})
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {resources.map((res) => (
                  <div key={res.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {res.resource_name}{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          · {res.category}
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-400">
                        Availability: {res.availability_note}
                        {res.constraint_note ? ` · Constraint: ${res.constraint_note}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteResource(res.id)}
                      aria-label={`Remove ${res.resource_name}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 4: OPPORTUNITY HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <History className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Persisted Opportunity History ({opportunities.length})
            </h2>
            <button
              type="button"
              onClick={loadOverview}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh History
            </button>
          </div>

          {opportunities.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Your generated opportunities, blueprints, and launched projects will appear here.
            </div>
          ) : (
            <div className="space-y-6">
              {opportunities.map((opp) => (
                <OpportunityCard
                  key={opp.id}
                  opp={opp}
                  blueprintLoading={blueprintLoadingId === opp.id}
                  onGenerateBlueprint={() => handleGenerateBlueprint(opp)}
                  onLaunchProject={() => handleOpenLaunch(opp)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* BLUEPRINT VIEWER MODAL */}
      {activeBlueprintOpp && activeBlueprintOpp.blueprint && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                  Project Blueprint · Rank {activeBlueprintOpp.overall_rank_score}/100
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {activeBlueprintOpp.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveBlueprintOpp(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Close
              </button>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Executive Architecture
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {activeBlueprintOpp.blueprint.executiveSummary}
              </p>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                7-Day Executable Sprint (Ready for Planner)
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {activeBlueprintOpp.blueprint.sevenDaySprint.map((step) => (
                  <div key={step.day_number} className="p-3.5 space-y-1 text-xs">
                    <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-slate-100">
                      <span>{step.day_title}</span>
                      <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                        {step.content_format} · {step.estimated_minutes}m
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{step.action_item}</p>
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                      Milestone: {step.revenue_milestone}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Collaborator & Marketplace Needs
                </div>
                <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                  {activeBlueprintOpp.blueprint.collaboratorNeeds.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Talent Roles Needed (Jobs Hub)
                </div>
                <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                  {activeBlueprintOpp.blueprint.talentRolesNeeded.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2 text-xs">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Business Potential & Validation Experiments
              </div>
              <p className="text-slate-600 dark:text-slate-300">
                {activeBlueprintOpp.blueprint.businessPotentialSummary}
              </p>
              <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-400">
                {activeBlueprintOpp.blueprint.validationExperiments.map((exp, i) => (
                  <li key={i}>{exp}</li>
                ))}
              </ul>
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  const target = activeBlueprintOpp;
                  setActiveBlueprintOpp(null);
                  handleOpenLaunch(target);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700"
              >
                <Rocket className="w-3.5 h-3.5" />
                Launch Project with Permission
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PERMISSION-GATED LAUNCH MODAL */}
      {launchTargetOpp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleExecuteLaunch}
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-2xl"
          >
            <div className="space-y-1 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                Permission-Gated Opportunity Execution
              </div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Launch: {launchTargetOpp.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nothing is published automatically, and no messages, job applications, or purchases are ever triggered. Choose which modules to prepare:
              </p>
            </div>

            <div className="space-y-2.5 text-xs">
              <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={launchOpts.assignToPlanner}
                  onChange={(e) =>
                    setLaunchOpts((p) => ({ ...p, assignToPlanner: e.target.checked }))
                  }
                  className="mt-0.5 rounded text-indigo-600"
                />
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    Assign 7-Day Sprint Tasks to Planner
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Replaces your current Planner checklist with this project&apos;s 7-day execution sprint.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={launchOpts.discoverMarketplace}
                  onChange={(e) =>
                    setLaunchOpts((p) => ({ ...p, discoverMarketplace: e.target.checked }))
                  }
                  className="mt-0.5 rounded text-indigo-600"
                />
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <ShoppingBag className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    Discover Marketplace Collaborators (Read-Only)
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Finds matching local shops and services for review without placing orders.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={launchOpts.discoverTalent}
                  onChange={(e) =>
                    setLaunchOpts((p) => ({ ...p, discoverTalent: e.target.checked }))
                  }
                  className="mt-0.5 rounded text-indigo-600"
                />
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    Identify Relevant Talent in Jobs Hub (Read-Only)
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Matches registered skills for review without sending outreach or applying.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={launchOpts.prepareBusinessEvaluation}
                  onChange={(e) =>
                    setLaunchOpts((p) => ({ ...p, prepareBusinessEvaluation: e.target.checked }))
                  }
                  className="mt-0.5 rounded text-indigo-600"
                />
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Store className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    Evaluate Business Potential (Business Hub)
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Generates cost, risk, and commercial impact summary for Business Hub planning.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={launchOpts.seedAiAgent}
                  onChange={(e) =>
                    setLaunchOpts((p) => ({ ...p, seedAiAgent: e.target.checked }))
                  }
                  className="mt-0.5 rounded text-indigo-600"
                />
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Bot className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    Hand Off Coordination Brief to AI Agent
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Saves the approved blueprint brief in your AI Agent thread so you can coordinate next steps.
                  </div>
                </div>
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 pt-2 border-t border-slate-200 dark:border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={launchOpts.userConfirmed}
                onChange={(e) =>
                  setLaunchOpts((p) => ({ ...p, userConfirmed: e.target.checked }))
                }
                className="rounded text-indigo-600"
              />
              <span>I authorize executing only the selected project actions above.</span>
            </label>

            {launchError && (
              <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {launchError}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setLaunchTargetOpp(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={launching}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Rocket className="w-3.5 h-3.5" />
                {launching ? 'Launching...' : 'Confirm & Launch Project'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function OpportunityCard({
  opp,
  blueprintLoading,
  onGenerateBlueprint,
  onLaunchProject,
}: {
  opp: GenesisOpportunity;
  blueprintLoading: boolean;
  onGenerateBlueprint: () => void;
  onLaunchProject: () => void;
}) {
  return (
    <article className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="space-y-1">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {opp.mode === 'counterfactual' ? 'Counterfactual Synthesis' : 'Evidence Synthesis'} · Complexity:{' '}
            <span className="font-medium text-slate-700 dark:text-slate-200">{opp.complexity_level}</span> · Status:{' '}
            <span className="font-medium text-indigo-600 dark:text-indigo-400 capitalize">{opp.status}</span>
          </div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">{opp.title}</h3>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Target Users: <span className="text-slate-700 dark:text-slate-200">{opp.target_users}</span>
            {opp.estimated_cost_range ? ` · Est. Pilot Cost: ${opp.estimated_cost_range}` : ''}
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div className="text-right">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Feasibility</div>
            <div className="text-base font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
              {opp.technical_feasibility}%
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Impact</div>
            <div className="text-base font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
              {opp.impact_score}%
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Rank Score</div>
            <div className="text-lg font-mono-tabular font-bold text-indigo-600 dark:text-indigo-400">
              {opp.overall_rank_score}
            </div>
          </div>
        </div>
      </div>

      {/* Problem & Innovation */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="space-y-1">
          <div className="font-semibold text-slate-800 dark:text-slate-200">Problem Being Solved</div>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{opp.problem_solved}</p>
        </div>
        <div className="space-y-1">
          <div className="font-semibold text-slate-800 dark:text-slate-200">Proposed Innovation</div>
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{opp.proposed_innovation}</p>
        </div>
      </div>

      {opp.value_creation_logic && (
        <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <strong className="text-slate-800 dark:text-slate-200">Value Creation & Graph Bridge:</strong>{' '}
          {opp.value_creation_logic}
          {opp.graph_reasoning?.counterfactualBridge
            ? ` (${opp.graph_reasoning.counterfactualBridge})`
            : ''}
        </div>
      )}

      {/* Required Skills & Resources */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
        <div>
          <span className="font-semibold text-slate-800 dark:text-slate-200">Required Skills: </span>
          <span className="text-slate-600 dark:text-slate-300">
            {opp.required_skills.join(' · ') || 'Generalist prototyping'}
          </span>
        </div>
        <div>
          <span className="font-semibold text-slate-800 dark:text-slate-200">Required Resources: </span>
          <span className="text-slate-600 dark:text-slate-300">
            {opp.required_resources.join(' · ') || 'Lean software stack'}
          </span>
        </div>
      </div>

      {/* Evidence vs Assumptions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 space-y-1.5">
          <div className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Grounded Evidence
          </div>
          <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
            {opp.evidence.map((ev, i) => (
              <li key={i}>{ev}</li>
            ))}
          </ul>
        </div>

        <div className="rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50/40 dark:bg-amber-950/20 p-3.5 space-y-1.5">
          <div className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5" />
            Assumptions & Risks to Validate
          </div>
          <ul className="list-disc pl-4 space-y-1 text-slate-700 dark:text-slate-300">
            {opp.assumptions.map((asmp, i) => (
              <li key={i}>{asmp}</li>
            ))}
            {opp.risks.slice(0, 2).map((r, i) => (
              <li key={`risk-${i}`} className="text-slate-600 dark:text-slate-400">
                Risk: {r}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
        <button
          type="button"
          disabled={blueprintLoading}
          onClick={onGenerateBlueprint}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
        >
          <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
          {blueprintLoading
            ? 'Generating Blueprint...'
            : opp.blueprint
              ? 'View Project Blueprint'
              : 'Generate Project Blueprint'}
        </button>
        <button
          type="button"
          onClick={onLaunchProject}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 whitespace-nowrap"
        >
          <Rocket className="w-3.5 h-3.5" />
          Launch Project
        </button>
      </div>
    </article>
  );
}
