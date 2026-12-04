import { useEffect, useState, type FormEvent } from 'react';
import { Bot, Database, RefreshCw, Send, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type {
  AiChatResponse,
  AiHistoryMessage,
  AiStatus,
  GroundedRecord,
  PlannerPlan,
  User,
} from '../types';

export type CopilotMode = 'planner' | 'customer' | 'worker' | 'business_owner';

interface AiCopilotViewProps {
  initialMode?: CopilotMode;
  user: User | null;
  plan: PlannerPlan | null;
  aiStatus: AiStatus | null;
  onRefreshAiStatus: () => void;
  onJumpToView: (view: 'planner' | 'marketplace' | 'jobs' | 'business') => void;
}

const MODE_META: Record<
  CopilotMode,
  { label: string; description: string; starters: string[] }
> = {
  planner: {
    label: 'Skill to Income Strategist',
    description: 'Combines your 7-day planner goals with real local ecosystem jobs & service ideas.',
    starters: [
      'How can I hit my monthly income goal faster using local shops and my skill?',
      'Which open part-time jobs in the database fit my current planner skill?',
    ],
  },
  customer: {
    label: 'Customer Concierge',
    description: 'Recommends real local shops, products, services, and checks your order statuses.',
    starters: [
      'Recommend shops for specialty coffee or graphic design services.',
      'What is the status of my recent orders?',
    ],
  },
  worker: {
    label: 'Worker Career & Match Coach',
    description: 'Matches real open jobs to your skills & availability and helps prepare applications.',
    starters: [
      'Recommend open part-time jobs that fit Canva and social media skills and explain why.',
      'How can I strengthen my worker profile for local creative studios?',
    ],
  },
  business_owner: {
    label: 'Business Owner Advisor',
    description: 'Drafts job postings, suggests registered workers, and reviews shop orders.',
    starters: [
      'Draft a part-time job posting for a weekend social media assistant and suggest matching workers.',
      'Summarize my shop orders and suggest ways to increase local sales.',
    ],
  },
};

export function AiCopilotView({
  initialMode = 'planner',
  user,
  plan,
  aiStatus,
  onRefreshAiStatus,
  onJumpToView,
}: AiCopilotViewProps) {
  const [mode, setMode] = useState<CopilotMode>(initialMode);
  const [history, setHistory] = useState<AiHistoryMessage[]>([]);
  const [latestGrounded, setLatestGrounded] = useState<GroundedRecord[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const loadHistory = async (targetMode: CopilotMode) => {
    try {
      const res = await apiFetch<{ messages?: AiHistoryMessage[] }>(
        `/api/ai/history?mode=${encodeURIComponent(targetMode)}`
      );
      setHistory(Array.isArray(res?.messages) ? res.messages : []);
    } catch {
      setHistory([]);
    }
  };

  useEffect(() => {
    loadHistory(mode);
    setLatestGrounded([]);
    setError(null);
  }, [mode, user]);

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || sending) return;
    setSending(true);
    setError(null);
    setInput('');

    const optimisticUser: AiHistoryMessage = {
      id: Date.now(),
      agent_mode: mode,
      role: 'user',
      content: clean,
      db_context_summary: '',
      model_used: '',
      created_at: new Date().toISOString(),
    };
    setHistory((prev) => [...(Array.isArray(prev) ? prev : []), optimisticUser]);

    try {
      const res = await apiFetch<AiChatResponse>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          message: clean,
          plannerState: plan
            ? {
                skill: plan.skill,
                audience: plan.audience,
                platform: plan.platform,
                experience: plan.experience,
                incomeGoal: plan.income_goal,
              }
            : undefined,
        }),
      });

      const grounded = Array.isArray(res?.groundedRecords) ? res.groundedRecords : [];
      setLatestGrounded(grounded);
      await loadHistory(mode);
    } catch (err) {
      setHistory((prev) =>
        (Array.isArray(prev) ? prev : []).filter((m) => m.id !== optimisticUser.id)
      );
      setInput(clean);
      setError(err instanceof Error ? err.message : 'AI request failed.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const meta = MODE_META[mode] || MODE_META.planner;
  const safeHistory = Array.isArray(history) ? history : [];
  const safeGrounded = Array.isArray(latestGrounded) ? latestGrounded : [];

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Bot className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
              Google Gemini Ecosystem AI Agent
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Grounded in real SQLite records — clearly separating verified database facts from AI-generated recommendations.
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs shrink-0">
            <span className="text-slate-600 dark:text-slate-300">
              Model: <strong className="font-mono-tabular">{aiStatus?.configuredModel || 'gemini-4-hydrogen'}</strong> ·{' '}
              <span
                className={
                  aiStatus?.reachable
                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                    : 'text-red-700 dark:text-red-400 font-semibold'
                }
              >
                {aiStatus
                  ? aiStatus.reachable
                    ? 'Gemini Connected'
                    : 'Not Connected'
                  : 'Checking...'}
              </span>
            </span>
            <button
              type="button"
              onClick={onRefreshAiStatus}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              aria-label="Test Gemini connection"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
          {(Object.keys(MODE_META) as CopilotMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                mode === m
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {MODE_META[m].label}
            </button>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Conversation Area */}
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-[520px]">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{meta.label}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{meta.description}</p>
            </div>
          </div>

          <div className="flex-1 p-6 space-y-4 overflow-y-auto max-h-[480px]">
            {safeHistory.length === 0 ? (
              <div className="py-10 text-center space-y-4">
                <Sparkles className="w-8 h-8 mx-auto text-indigo-600 dark:text-indigo-400 opacity-80" />
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Start a conversation or select a prompt below to query real database records with AI analysis.
                </p>
                <div className="flex flex-col items-center gap-2">
                  {meta.starters.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => sendMessage(s)}
                      className="max-w-lg w-full text-left px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 hover:border-indigo-500 transition-colors"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              safeHistory.map((msg, idx) => (
                <div
                  key={msg.id ?? idx}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-indigo-600 text-white'
                        : 'border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {msg.role === 'assistant' && msg.model_used && (
                      <div className="text-[10px] font-mono-tabular text-slate-500 dark:text-slate-400 mb-1.5 pb-1 border-b border-slate-200 dark:border-slate-800">
                        {msg.model_used} · Context: {msg.db_context_summary || 'SQLite'}
                      </div>
                    )}
                    {typeof msg.content === 'string' ? msg.content : String(msg.content ?? '')}
                  </div>
                </div>
              ))
            )}
          </div>

          {error && (
            <div className="mx-6 mb-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {sending && (
            <div className="mx-6 mb-2 text-xs text-slate-500 dark:text-slate-400">
              Generating real-time response with Google Gemini...
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-slate-200 dark:border-slate-800 flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask ${meta.label}...`}
              className="flex-1 px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              {sending ? 'Sending...' : 'Send'}
            </button>
          </form>
        </div>

        {/* Right Sidebar: Real Database Records Referenced */}
        <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Database className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Real Database Records
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">SQLite Verified</span>
          </div>

          {safeGrounded.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Send a message to inspect the exact shops, products, services, orders, workers, or open jobs retrieved from SQLite for the AI response.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {safeGrounded.map((rec, idx) => (
                <div key={`${rec?.kind || 'record'}-${rec?.id ?? idx}-${idx}`} className="py-3 space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                    {rec?.kind || 'record'} #{rec?.id ?? idx + 1}
                  </div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{rec?.title || ''}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{rec?.subtitle || ''}</div>
                  <div className="text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300">
                    {rec?.meta || ''}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onJumpToView('marketplace')}
              className="py-2 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Open Marketplace
            </button>
            <button
              type="button"
              onClick={() => onJumpToView('jobs')}
              className="py-2 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Open Jobs Hub
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
