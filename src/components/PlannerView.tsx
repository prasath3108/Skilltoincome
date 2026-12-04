import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Bot,
  Briefcase,
  CheckCircle2,
  Circle,
  RefreshCw,
  Send,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type {
  AiChatResponse,
  AiStatus,
  JobPosting,
  PlannerAiInsights,
  PlannerPlan,
  PlannerTask,
} from '../types';

interface PlannerViewProps {
  plan: PlannerPlan | null;
  tasks: PlannerTask[];
  aiInsights: PlannerAiInsights | null;
  aiStatus: AiStatus | null;
  onPlanUpdated: (
    plan: PlannerPlan,
    tasks: PlannerTask[],
    insights?: PlannerAiInsights | null
  ) => void;
  onNavigateToJobs: () => void;
  onNavigateToCopilot: () => void;
}

const PLATFORMS = ['Instagram', 'YouTube', 'LinkedIn', 'TikTok', 'Newsletter', 'Local Freelance'];
const EXPERIENCE_LEVELS = [
  'Beginner (0-1 years)',
  'Intermediate (1-3 years)',
  'Experienced (3-5 years)',
  'Expert (5+ years)',
];

export function PlannerView({
  plan,
  tasks,
  aiInsights,
  aiStatus,
  onPlanUpdated,
  onNavigateToJobs,
  onNavigateToCopilot,
}: PlannerViewProps) {
  const [skill, setSkill] = useState(plan?.skill || 'Canva & Social Media Design');
  const [audience, setAudience] = useState(plan?.audience || 'Local cafes, bakeries & boutique studios');
  const [platform, setPlatform] = useState(plan?.platform || 'Instagram');
  const [experience, setExperience] = useState(plan?.experience || 'Intermediate (1-3 years)');
  const [incomeGoal, setIncomeGoal] = useState<number>(plan?.income_goal || 2000);

  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [matchingJobs, setMatchingJobs] = useState<JobPosting[]>([]);

  // Embedded Skill-to-Income AI Agent state
  const [agentPrompt, setAgentPrompt] = useState('');
  const [agentLoading, setAgentLoading] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [agentReply, setAgentReply] = useState<AiChatResponse | null>(null);

  useEffect(() => {
    if (plan) {
      setSkill(plan.skill);
      setAudience(plan.audience);
      setPlatform(plan.platform);
      setExperience(plan.experience);
      setIncomeGoal(plan.income_goal);
    }
  }, [plan]);

  // Fetch matching real jobs for Growth Insights bridge
  useEffect(() => {
    const keyword = (skill || '').split(/[&,/\s]+/).find((w) => w.length > 2) || '';
    apiFetch<{ jobs?: JobPosting[] }>(`/api/jobs?q=${encodeURIComponent(keyword)}`)
      .then((res) => {
        const matched = Array.isArray(res?.jobs) ? res.jobs : [];
        if (matched.length > 0) {
          setMatchingJobs(matched.slice(0, 3));
        } else {
          apiFetch<{ jobs?: JobPosting[] }>('/api/jobs')
            .then((all) => setMatchingJobs(Array.isArray(all?.jobs) ? all.jobs.slice(0, 3) : []))
            .catch(() => {});
        }
      })
      .catch(() => {});
  }, [skill]);

  const handleSaveInputs = async () => {
    setSaving(true);
    setStatusMessage(null);
    try {
      const res = await apiFetch<{ plan: PlannerPlan; tasks: PlannerTask[] }>('/api/planner', {
        method: 'PUT',
        body: JSON.stringify({ skill, audience, platform, experience, incomeGoal }),
      });
      onPlanUpdated(res.plan, res.tasks);
      setStatusMessage('Planner inputs saved to database.');
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Unable to save inputs.');
    } finally {
      setSaving(false);
    }
  };

  const handleGeneratePlan = async (e: FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setStatusMessage(null);
    setPlanError(null);
    try {
      const res = await apiFetch<{
        plan: PlannerPlan;
        tasks: PlannerTask[];
        aiInsights?: PlannerAiInsights | null;
        model: string;
      }>('/api/planner/generate', {
        method: 'POST',
        body: JSON.stringify({
          skill,
          audience,
          platform,
          experience,
          incomeGoal,
        }),
      });
      onPlanUpdated(res.plan, res.tasks, res.aiInsights || null);
      setStatusMessage(`Generated fresh 7-day plan & insights with Gemini (${res.model}).`);
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Failed to generate AI plan.');
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleTask = async (task: PlannerTask) => {
    try {
      const res = await apiFetch<{ plan: PlannerPlan; tasks: PlannerTask[] }>(
        `/api/planner/tasks/${task.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ isCompleted: !task.is_completed }),
        }
      );
      onPlanUpdated(res.plan, res.tasks);
    } catch {
      // ignore transient toggle error
    }
  };

  const handleAskPlannerAgent = async (e: FormEvent) => {
    e.preventDefault();
    if (!agentPrompt.trim()) return;
    setAgentLoading(true);
    setAgentError(null);
    try {
      const res = await apiFetch<AiChatResponse>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'planner',
          message: agentPrompt.trim(),
          plannerState: { skill, audience, platform, experience, incomeGoal },
        }),
      });
      setAgentReply(res);
      setAgentPrompt('');
    } catch (err) {
      setAgentError(err instanceof Error ? err.message : 'AI request failed.');
    } finally {
      setAgentLoading(false);
    }
  };

  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const completedCount = safeTasks.filter((t) => t.is_completed === 1).length;
  const totalTasks = safeTasks.length || 7;
  const completionPct = Math.round((completedCount / totalTasks) * 100);
  const totalMinutes = safeTasks.reduce((acc, t) => acc + (t.estimated_minutes || 45), 0);
  const weeklyGoal = Math.round(incomeGoal / 4);
  const projectedPipeline = Math.round((completedCount / totalTasks) * weeklyGoal);

  return (
    <div className="space-y-8">
      {/* Top Hero & KPI Summary Strip */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 md:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
              Skill to Income Planner · Weekly Execution Workspace
            </p>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
              Turn your practical skills into repeatable weekly revenue
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Configure your core skill, audience, and income target to build a 7-day execution roadmap, track progress, and pair freelance content with local ecosystem work.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onNavigateToJobs}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Briefcase className="w-3.5 h-3.5" />
              Browse Local Jobs
            </button>
            <button
              type="button"
              onClick={onNavigateToCopilot}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              <Bot className="w-3.5 h-3.5" />
              Open Full AI Copilot
            </button>
          </div>
        </div>

        {/* 4-Column Progress & Goal Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-6 border-t border-slate-200 dark:border-slate-800">
          <div className="space-y-1">
            <div className="text-xs text-slate-500 dark:text-slate-400">Monthly Income Goal</div>
            <div className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
              ${incomeGoal.toLocaleString()}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              ${weeklyGoal.toLocaleString()} / week target
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-slate-500 dark:text-slate-400">7-Day Progress Tracker</div>
            <div className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
              {completedCount} / {totalTasks} days
            </div>
            <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-indigo-600 transition-all duration-300"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-slate-500 dark:text-slate-400">Weekly Effort Budget</div>
            <div className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
              {Math.round(totalMinutes / 60 * 10) / 10} hrs
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {totalMinutes} min across 7 days
            </div>
          </div>

          <div className="space-y-1">
            <div className="text-xs text-slate-500 dark:text-slate-400">Active Pipeline Pace</div>
            <div className="text-2xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400">
              ${projectedPipeline.toLocaleString()}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {completionPct}% weekly milestone pace
            </div>
          </div>
        </div>
      </section>

      {/* Main Split: Planner Configuration & 7-Day Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Inputs + Growth Insights */}
        <div className="lg:col-span-5 space-y-6">
          <form
            onSubmit={handleGeneratePlan}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Planner Inputs
              </h2>
              <button
                type="button"
                onClick={handleSaveInputs}
                disabled={saving}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Inputs'}
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Core Skill
              </label>
              <input
                type="text"
                required
                value={skill}
                onChange={(e) => setSkill(e.target.value)}
                placeholder="e.g. Canva & Social Media Design"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target Audience
              </label>
              <input
                type="text"
                required
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                placeholder="e.g. Local cafes & boutique studios"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Primary Platform
                </label>
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {PLATFORMS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Experience Level
                </label>
                <select
                  value={experience}
                  onChange={(e) => setExperience(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {EXPERIENCE_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Monthly Income Goal (USD)
              </label>
              <input
                type="number"
                min={100}
                step={50}
                required
                value={incomeGoal}
                onChange={(e) => setIncomeGoal(Math.max(100, Number(e.target.value) || 100))}
                className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {statusMessage && (
              <p className="text-xs text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 rounded-lg px-3 py-2">
                {statusMessage}
              </p>
            )}

            {planError && (
              <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2">
                {planError}
              </p>
            )}

            <button
              type="submit"
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
              {generating ? 'Building 7-Day Plan...' : 'Generate 7-Day Content & Income Plan'}
            </button>
          </form>

          {/* Growth Insights */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Growth Insights
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">{platform}</span>
            </div>

            <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <div className="flex items-baseline justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span>Weekly Sprint Target</span>
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  ${weeklyGoal.toLocaleString()} / wk
                </span>
              </div>
              <div className="flex items-baseline justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span>Suggested Package Anchor</span>
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  ${Math.max(120, Math.round(weeklyGoal * 0.45))} / client
                </span>
              </div>
              <div className="flex items-baseline justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span>Deals Needed per Month</span>
                <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100">
                  {Math.max(2, Math.ceil(incomeGoal / Math.max(120, Math.round(weeklyGoal * 0.45))))} clients
                </span>
              </div>
            </div>

            {aiInsights && (
              <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                {aiInsights.growthInsights && (
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">AI Growth Analysis</div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{aiInsights.growthInsights}</p>
                  </div>
                )}
                {aiInsights.incomeSuggestions && (
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">Income Suggestions</div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{aiInsights.incomeSuggestions}</p>
                  </div>
                )}
                {aiInsights.careerRecommendations && (
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">Career Recommendations</div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{aiInsights.careerRecommendations}</p>
                  </div>
                )}
                {aiInsights.firstMoveGuidance && (
                  <div>
                    <div className="font-semibold text-emerald-700 dark:text-emerald-400">First-Move Guidance</div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{aiInsights.firstMoveGuidance}</p>
                  </div>
                )}
              </div>
            )}

            <div className="pt-2 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Real Local Jobs Matching "{skill}"
                </span>
                <button
                  type="button"
                  onClick={onNavigateToJobs}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  View all <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              {matchingJobs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No open jobs loaded yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {matchingJobs.map((job) => (
                    <div key={job.id} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {job.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {job.shop_name} · {job.location}
                        </div>
                      </div>
                      <span className="text-xs font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        ${job.pay_rate}/{job.pay_unit === 'hourly' ? 'hr' : job.pay_unit}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right Column: 7-Day Content Planner + Skill-to-Income AI Agent */}
        <div className="lg:col-span-7 space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  7-Day Skill-Based Content & Income Plan
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Check off daily deliverables as you execute — saved automatically to SQLite
                </p>
              </div>
              <span className="text-xs font-mono-tabular font-semibold text-indigo-600 dark:text-indigo-400">
                {completionPct}% complete
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {safeTasks.map((task) => {
                const done = task.is_completed === 1;
                return (
                  <div key={task.id} className="py-4 flex items-start gap-3.5">
                    <button
                      type="button"
                      onClick={() => handleToggleTask(task)}
                      className="mt-0.5 text-indigo-600 dark:text-indigo-400 hover:scale-105 transition-transform shrink-0"
                      aria-label={done ? `Mark ${task.day_title} incomplete` : `Mark ${task.day_title} complete`}
                    >
                      {done ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600" />
                      )}
                    </button>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3
                          className={`text-sm font-semibold ${
                            done
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {task.day_title}
                        </h3>
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                          {task.content_format} · {task.estimated_minutes}m
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {task.action_item}
                      </p>
                      <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                        Milestone: {task.revenue_milestone}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Embedded Skill-to-Income AI Agent */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Bot className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Skill to Income AI Agent
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Powered by Google Gemini ({aiStatus?.configuredModel || 'gemini-4-hydrogen'}) with live local job & profile context
                </p>
              </div>
              <span
                className={`text-xs font-medium ${
                  aiStatus?.reachable
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {aiStatus ? (aiStatus.reachable ? 'Gemini Connected' : 'Not Connected') : 'Checking...'}
              </span>
            </div>

            <form onSubmit={handleAskPlannerAgent} className="flex gap-2">
              <input
                type="text"
                value={agentPrompt}
                onChange={(e) => setAgentPrompt(e.target.value)}
                placeholder={`Ask how to monetize ${skill} or get first-move career guidance...`}
                className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="submit"
                disabled={agentLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                {agentLoading ? 'Thinking...' : 'Ask Agent'}
              </button>
            </form>

            {agentError && (
              <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
                {agentError}
              </div>
            )}

            {agentReply && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Source: Google Gemini ({agentReply.model})</span>
                  <span>{agentReply.dbContextSummary}</span>
                </div>
                <div className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {agentReply.reply}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
