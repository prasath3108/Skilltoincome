import { ThinkingLevel, Type } from '@google/genai';
import type { AuthenticatedUser } from './auth.ts';
import { db } from './db.ts';
import { generateGeminiJson } from './gemini.ts';

export type RealityTier = 'Starter Sprint' | 'Field Prototype' | 'Client-Ready Deliverable';
export type RealityMasteryLevel = 'Novice' | 'Practitioner' | 'Builder' | 'Specialist' | 'Master';

export interface RealityMilestone {
  step: number;
  title: string;
  minutes: number;
  done: boolean;
}

export interface RealityChallenge {
  id: number;
  user_id: number | null;
  workspace_key: string;
  title: string;
  target_skills: string[];
  tier: RealityTier;
  output_format: string;
  difficulty_level: string;
  estimated_hours: number;
  challenge_brief: string;
  real_world_context: string;
  deliverable_spec: string;
  acceptance_criteria: string[];
  milestone_checklist: RealityMilestone[];
  verification_prompt: string;
  source_type: 'curated' | 'ai_generated' | 'genesis_exchange';
  optional_exchange_ref: string;
  status: 'assigned' | 'in_progress' | 'submitted' | 'mastered';
  created_at: string;
}

export interface RealityEvaluation {
  id: number;
  challenge_id: number;
  challenge_title?: string;
  workspace_key: string;
  submission_summary: string;
  artifact_url: string;
  execution_notes: string;
  self_reflection: string;
  overall_score: number;
  craft_quality_score: number;
  real_world_utility_score: number;
  clarity_score: number;
  problem_fit_score: number;
  verdict: 'Mastered' | 'Passed' | 'Needs Iteration';
  strengths: string[];
  improvement_actions: string[];
  verified_skills: string[];
  portfolio_blurb: string;
  model_used: string;
  created_at: string;
}

export interface RealitySkillEvolution {
  id: number;
  workspace_key: string;
  skill_name: string;
  xp: number;
  mastery_level: RealityMasteryLevel;
  challenges_completed: number;
  avg_evaluation_score: number;
  last_evidence: string;
  updated_at: string;
}

export interface RealityPortfolioItem {
  id: number;
  workspace_key: string;
  challenge_id: number;
  evaluation_id: number;
  project_title: string;
  case_study_summary: string;
  deliverable_type: string;
  verified_skills: string[];
  evaluation_score: number;
  artifact_url: string;
  visibility: 'private' | 'ecosystem_ready';
  created_at: string;
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getRealityWorkspaceKey(user?: AuthenticatedUser): string {
  return user ? `user_${user.id}` : 'default';
}

export function sanitizeExternalUrl(raw?: string): string {
  const trimmed = (raw || '').trim().slice(0, 500);
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function computeMasteryLevel(xp: number): RealityMasteryLevel {
  if (xp >= 450) return 'Master';
  if (xp >= 300) return 'Specialist';
  if (xp >= 180) return 'Builder';
  if (xp >= 80) return 'Practitioner';
  return 'Novice';
}

function hydrateChallenge(row: Record<string, unknown>): RealityChallenge {
  return {
    id: Number(row.id),
    user_id: row.user_id ? Number(row.user_id) : null,
    workspace_key: String(row.workspace_key),
    title: String(row.title),
    target_skills: safeJsonParse<string[]>(String(row.target_skills_json || '[]'), []),
    tier:
      row.tier === 'Field Prototype' || row.tier === 'Client-Ready Deliverable'
        ? row.tier
        : 'Starter Sprint',
    output_format: String(row.output_format || 'Digital Asset'),
    difficulty_level: String(row.difficulty_level || 'Intermediate'),
    estimated_hours: Number(row.estimated_hours) || 4,
    challenge_brief: String(row.challenge_brief || ''),
    real_world_context: String(row.real_world_context || ''),
    deliverable_spec: String(row.deliverable_spec || ''),
    acceptance_criteria: safeJsonParse<string[]>(String(row.acceptance_criteria_json || '[]'), []),
    milestone_checklist: safeJsonParse<RealityMilestone[]>(
      String(row.milestone_checklist_json || '[]'),
      []
    ),
    verification_prompt: String(row.verification_prompt || ''),
    source_type:
      row.source_type === 'curated' || row.source_type === 'genesis_exchange'
        ? row.source_type
        : 'ai_generated',
    optional_exchange_ref: String(row.optional_exchange_ref || ''),
    status:
      row.status === 'in_progress' || row.status === 'submitted' || row.status === 'mastered'
        ? row.status
        : 'assigned',
    created_at: String(row.created_at),
  };
}

function hydrateEvaluation(row: Record<string, unknown>): RealityEvaluation {
  return {
    id: Number(row.id),
    challenge_id: Number(row.challenge_id),
    challenge_title: row.challenge_title ? String(row.challenge_title) : undefined,
    workspace_key: String(row.workspace_key),
    submission_summary: String(row.submission_summary),
    artifact_url: String(row.artifact_url || ''),
    execution_notes: String(row.execution_notes || ''),
    self_reflection: String(row.self_reflection || ''),
    overall_score: Number(row.overall_score) || 0,
    craft_quality_score: Number(row.craft_quality_score) || 0,
    real_world_utility_score: Number(row.real_world_utility_score) || 0,
    clarity_score: Number(row.clarity_score) || 0,
    problem_fit_score: Number(row.problem_fit_score) || 0,
    verdict:
      row.verdict === 'Mastered' || row.verdict === 'Passed' ? row.verdict : 'Needs Iteration',
    strengths: safeJsonParse<string[]>(String(row.strengths_json || '[]'), []),
    improvement_actions: safeJsonParse<string[]>(String(row.improvement_actions_json || '[]'), []),
    verified_skills: safeJsonParse<string[]>(String(row.verified_skills_json || '[]'), []),
    portfolio_blurb: String(row.portfolio_blurb || ''),
    model_used: String(row.model_used || ''),
    created_at: String(row.created_at),
  };
}

function hydratePortfolioItem(row: Record<string, unknown>): RealityPortfolioItem {
  return {
    id: Number(row.id),
    workspace_key: String(row.workspace_key),
    challenge_id: Number(row.challenge_id),
    evaluation_id: Number(row.evaluation_id),
    project_title: String(row.project_title),
    case_study_summary: String(row.case_study_summary),
    deliverable_type: String(row.deliverable_type),
    verified_skills: safeJsonParse<string[]>(String(row.verified_skills_json || '[]'), []),
    evaluation_score: Number(row.evaluation_score) || 0,
    artifact_url: String(row.artifact_url || ''),
    visibility: row.visibility === 'ecosystem_ready' ? 'ecosystem_ready' : 'private',
    created_at: String(row.created_at),
  };
}

function ensureStarterRealityChallenges(workspaceKey: string, userId: number | null): void {
  const countRow = db
    .prepare('SELECT COUNT(*) as count FROM reality_challenges WHERE workspace_key = ?')
    .get(workspaceKey) as { count: number };
  if (countRow.count > 0) return;

  const insertChallenge = db.prepare(
    `INSERT INTO reality_challenges (
       user_id, workspace_key, title, target_skills_json, tier, output_format,
       difficulty_level, estimated_hours, challenge_brief, real_world_context,
       deliverable_spec, acceptance_criteria_json, milestone_checklist_json,
       verification_prompt, source_type, status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'curated', 'assigned')`
  );

  insertChallenge.run(
    userId,
    workspaceKey,
    'Design a Print-Ready High-Contrast Menu & QR Reorder Card for an Independent Cafe',
    JSON.stringify(['Graphic Design', 'Canva', 'Customer Service']),
    'Starter Sprint',
    'Digital Asset & Print Kit',
    'Beginner',
    3,
    'Transform generic design skills into a real commercial artifact: produce a single-page A4 menu + countertop QR reorder card engineered for rush-hour legibility and zero reprint waste.',
    'Neighborhood coffee roasters often lose walk-in upsells because cluttered chalkboards or low-contrast PDFs slow down counter ordering.',
    '1 high-contrast print-ready menu layout (with 3mm bleed notes), 1 countertop QR reorder tent card, and a 3-bullet counter conversion rationale.',
    JSON.stringify([
      'Meets WCAG AA contrast for prices and allergen tags under dim cafe lighting',
      'Separates flagship drinks from add-on pastries in under 3 seconds visual scan time',
      'Includes clear QR placement CTA without cluttering table footprint',
    ]),
    JSON.stringify([
      { step: 1, title: 'Audit 2 real cafe menus and list 3 ordering friction points', minutes: 35, done: false },
      { step: 2, title: 'Draft visual hierarchy grid with pricing alignment and allergen markers', minutes: 60, done: false },
      { step: 3, title: 'Design matching countertop QR reorder card with 3mm margin notes', minutes: 45, done: false },
      { step: 4, title: 'Run contrast check & collect feedback from 1 peer or shop owner', minutes: 40, done: false },
    ]),
    'Summarize your layout decisions, share contrast ratios or dimension specs, and describe feedback from reviewing it against a real counter menu.'
  );

  insertChallenge.run(
    userId,
    workspaceKey,
    'Build a 48-Hour Automated Client Intake & Quote Triage Workflow',
    JSON.stringify(['Automation Scripting', 'Service Operations', 'Copywriting']),
    'Field Prototype',
    'Operational Workflow Prototype',
    'Intermediate',
    5,
    'Ship a working intake-to-quote prototype for a local service business (repair, tutoring, or studio booking) that turns messy customer requests into structured price estimates in under 2 minutes.',
    'Solo repair labs and coaching studios waste hours replying back-and-forth to vague messages before quoting.',
    'A working structured intake form specification, automated triage rules/scoring logic, and 3 tested sample client quote responses.',
    JSON.stringify([
      'Captures scope, urgency, and budget guardrails in <= 5 clear questions',
      'Routes edge cases or missing specs to a safe manual-review fallback',
      'Tested end-to-end against at least 3 realistic noisy customer inquiries',
    ]),
    JSON.stringify([
      { step: 1, title: 'Map top 5 clarifying questions service owners repeatedly ask leads', minutes: 45, done: false },
      { step: 2, title: 'Define deterministic triage matrix (Quick Quote vs Custom Inspection)', minutes: 60, done: false },
      { step: 3, title: 'Build and dry-run 3 sample lead scenarios with response templates', minutes: 90, done: false },
      { step: 4, title: 'Document setup guide and measurable time-saved benchmark', minutes: 45, done: false },
    ]),
    'Paste your intake schema, triage logic, and results from your 3 dry-run customer quote tests.'
  );
}

export function getRealityOverview(user?: AuthenticatedUser) {
  const workspaceKey = getRealityWorkspaceKey(user);
  ensureStarterRealityChallenges(workspaceKey, user?.id ?? null);

  const challengeRows = db
    .prepare(
      `SELECT * FROM reality_challenges
       WHERE workspace_key = ?
       ORDER BY id DESC
       LIMIT 40`
    )
    .all(workspaceKey) as Array<Record<string, unknown>>;

  const evaluationRows = db
    .prepare(
      `SELECT e.*, c.title as challenge_title
       FROM reality_evaluations e
       JOIN reality_challenges c ON c.id = e.challenge_id
       WHERE e.workspace_key = ?
       ORDER BY e.id DESC
       LIMIT 30`
    )
    .all(workspaceKey) as Array<Record<string, unknown>>;

  const evolutionRows = db
    .prepare(
      `SELECT * FROM reality_skill_evolution
       WHERE workspace_key = ?
       ORDER BY xp DESC, id DESC`
    )
    .all(workspaceKey) as RealitySkillEvolution[];

  const portfolioRows = db
    .prepare(
      `SELECT * FROM reality_portfolio
       WHERE workspace_key = ?
       ORDER BY id DESC`
    )
    .all(workspaceKey) as Array<Record<string, unknown>>;

  // Optional read-only snapshot of user's own worker skills & planner skill if present
  const profileSkills = user
    ? (
        db.prepare('SELECT skill_name FROM skills WHERE user_id = ?').all(user.id) as Array<{
          skill_name: string;
        }>
      ).map((r) => r.skill_name)
    : [];

  const plannerRow = db
    .prepare('SELECT skill, audience, experience FROM planner_plans WHERE workspace_key = ?')
    .get(workspaceKey) as { skill: string; audience: string; experience: string } | undefined;

  return {
    challenges: challengeRows.map(hydrateChallenge),
    evaluations: evaluationRows.map(hydrateEvaluation),
    skillEvolution: evolutionRows,
    portfolio: portfolioRows.map(hydratePortfolioItem),
    skillSuggestions: Array.from(
      new Set([
        ...profileSkills,
        ...(plannerRow?.skill ? [plannerRow.skill] : []),
        ...evolutionRows.map((e) => e.skill_name),
      ])
    ).filter(Boolean),
  };
}

export async function generateRealityChallenges(params: {
  user?: AuthenticatedUser;
  targetSkills: string[];
  currentLevel: 'Beginner' | 'Intermediate' | 'Advanced';
  outputPreference: string;
  weeklyHours: number;
  focusContext?: string;
  optionalGenesisConcept?: { title: string; problemSolved: string; proposedInnovation: string } | null;
}): Promise<{ challenges: RealityChallenge[]; model: string }> {
  const workspaceKey = getRealityWorkspaceKey(params.user);
  const cleanSkills = params.targetSkills.map((s) => s.trim()).filter(Boolean).slice(0, 8);
  const effectiveSkills = cleanSkills.length > 0 ? cleanSkills : ['Digital Prototyping', 'Problem Solving'];

  // Pull existing skill evolution and independent ecosystem context (without touching Genesis Engine)
  const existingEvolution = db
    .prepare('SELECT skill_name, xp, mastery_level FROM reality_skill_evolution WHERE workspace_key = ?')
    .all(workspaceKey) as Array<{ skill_name: string; xp: number; mastery_level: string }>;

  const localShops = db
    .prepare('SELECT id, name, category, location FROM shops WHERE is_active = 1 LIMIT 6')
    .all() as Array<{ id: number; name: string; category: string; location: string }>;

  const openJobs = db
    .prepare(
      `SELECT j.title, j.required_skills, s.name as shop_name
       FROM job_postings j JOIN shops s ON s.id = j.shop_id
       WHERE j.status = 'open' LIMIT 6`
    )
    .all() as Array<{ title: string; required_skills: string; shop_name: string }>;

  const systemInstruction = `You are the AI Skill-to-Reality Engine — an Industry Craft Mentor and Practical Execution Architect.
Your singular mission is to convert a builder's skills into verifiable, real-world executed projects, field prototypes, and portfolio proof.
Design 3 progressive execution challenges across tiers:
1) "Starter Sprint" (focused 2-4 hr rapid deliverable)
2) "Field Prototype" (4-8 hr testable system or real-world trial)
3) "Client-Ready Deliverable" (6-12 hr production-grade portfolio centerpiece)

RULES:
- Every challenge must specify a concrete, inspectable tangible deliverable (never vague advice like "study tutorials").
- Include verifiable acceptanceCriteria (3 items) and milestoneChecklist (4 concrete step-by-step tasks with minutes).
- Ground realWorldContext in realistic domain settings or provided local ecosystem shops/jobs where helpful.`;

  const contents = JSON.stringify({
    targetSkills: effectiveSkills,
    proficiencyLevel: params.currentLevel,
    preferredOutputFormat: params.outputPreference || 'Digital Asset & Working Prototype',
    availableHoursPerWeek: Math.max(2, Math.min(40, Number(params.weeklyHours) || 6)),
    focusContext: params.focusContext || '',
    currentSkillEvolution: existingEvolution,
    optionalImportedConcept: params.optionalGenesisConcept || null,
    ecosystemContextSnapshot: { localShops, openJobs },
  });

  const { data, model } = await generateGeminiJson<{
    challenges: Array<{
      title: string;
      targetSkills: string[];
      tier: RealityTier;
      outputFormat: string;
      difficultyLevel: string;
      estimatedHours: number;
      challengeBrief: string;
      realWorldContext: string;
      deliverableSpec: string;
      acceptanceCriteria: string[];
      milestoneChecklist: Array<{ step: number; title: string; minutes: number }>;
      verificationPrompt: string;
    }>;
  }>({
    systemInstruction,
    contents,
    thinkingLevel: ThinkingLevel.LOW,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        challenges: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              targetSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
              tier: { type: Type.STRING },
              outputFormat: { type: Type.STRING },
              difficultyLevel: { type: Type.STRING },
              estimatedHours: { type: Type.INTEGER },
              challengeBrief: { type: Type.STRING },
              realWorldContext: { type: Type.STRING },
              deliverableSpec: { type: Type.STRING },
              acceptanceCriteria: { type: Type.ARRAY, items: { type: Type.STRING } },
              milestoneChecklist: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    step: { type: Type.INTEGER },
                    title: { type: Type.STRING },
                    minutes: { type: Type.INTEGER },
                  },
                  required: ['step', 'title', 'minutes'],
                },
              },
              verificationPrompt: { type: Type.STRING },
            },
            required: [
              'title',
              'targetSkills',
              'tier',
              'outputFormat',
              'difficultyLevel',
              'estimatedHours',
              'challengeBrief',
              'realWorldContext',
              'deliverableSpec',
              'acceptanceCriteria',
              'milestoneChecklist',
              'verificationPrompt',
            ],
          },
        },
      },
      required: ['challenges'],
    },
  });

  if (!Array.isArray(data?.challenges) || data.challenges.length === 0) {
    throw new Error('Skill-to-Reality Engine did not return valid execution challenges.');
  }

  const insertStmt = db.prepare(
    `INSERT INTO reality_challenges (
       user_id, workspace_key, title, target_skills_json, tier, output_format,
       difficulty_level, estimated_hours, challenge_brief, real_world_context,
       deliverable_spec, acceptance_criteria_json, milestone_checklist_json,
       verification_prompt, source_type, optional_exchange_ref, status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'assigned')`
  );

  const sourceType = params.optionalGenesisConcept ? 'genesis_exchange' : 'ai_generated';
  const exchangeRef = params.optionalGenesisConcept?.title || '';
  const createdIds: number[] = [];

  db.transaction(() => {
    for (const raw of data.challenges.slice(0, 3)) {
      const title = String(raw.title || '').trim().slice(0, 180);
      const brief = String(raw.challengeBrief || '').trim();
      const spec = String(raw.deliverableSpec || '').trim();
      if (!title || !brief || !spec) continue;

      const tier: RealityTier =
        raw.tier === 'Field Prototype' || raw.tier === 'Client-Ready Deliverable'
          ? raw.tier
          : 'Starter Sprint';

      const milestones: RealityMilestone[] = Array.isArray(raw.milestoneChecklist)
        ? raw.milestoneChecklist.slice(0, 6).map((m, idx) => ({
            step: idx + 1,
            title: String(m.title || `Milestone ${idx + 1}`).trim(),
            minutes: Math.max(15, Math.min(240, Number(m.minutes) || 45)),
            done: false,
          }))
        : [];

      const newId = Number(
        insertStmt.run(
          params.user?.id ?? null,
          workspaceKey,
          title,
          JSON.stringify(
            Array.isArray(raw.targetSkills) && raw.targetSkills.length > 0
              ? raw.targetSkills.map(String)
              : effectiveSkills
          ),
          tier,
          String(raw.outputFormat || params.outputPreference || 'Digital Asset').slice(0, 100),
          String(raw.difficultyLevel || params.currentLevel).slice(0, 40),
          Math.max(1, Math.min(40, Math.round(Number(raw.estimatedHours) || 4))),
          brief,
          String(raw.realWorldContext || '').trim(),
          spec,
          JSON.stringify(Array.isArray(raw.acceptanceCriteria) ? raw.acceptanceCriteria.map(String) : []),
          JSON.stringify(milestones),
          String(raw.verificationPrompt || 'Describe what you built and test results.').trim(),
          sourceType,
          exchangeRef.slice(0, 180)
        ).lastInsertRowid
      );
      createdIds.push(newId);
    }
  })();

  if (createdIds.length === 0) {
    throw new Error('Could not persist generated challenges.');
  }

  const placeholders = createdIds.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT * FROM reality_challenges WHERE id IN (${placeholders}) ORDER BY id ASC`)
    .all(...createdIds) as Array<Record<string, unknown>>;

  return { challenges: rows.map(hydrateChallenge), model };
}

export function toggleChallengeMilestone(params: {
  challengeId: number;
  step: number;
  done: boolean;
  user?: AuthenticatedUser;
}): RealityChallenge {
  const workspaceKey = getRealityWorkspaceKey(params.user);
  const row = db
    .prepare(
      `SELECT * FROM reality_challenges WHERE id = ? AND workspace_key = ?`
    )
    .get(params.challengeId, workspaceKey) as Record<string, unknown> | undefined;

  if (!row) {
    throw new Error('Challenge not found.');
  }

  // If interacting with a shared curated challenge while signed in, fork to workspace or update if owner
  const challenge = hydrateChallenge(row);
  const updatedMilestones = challenge.milestone_checklist.map((m) =>
    m.step === params.step ? { ...m, done: params.done } : m
  );

  const anyDone = updatedMilestones.some((m) => m.done);
  const nextStatus =
    challenge.status === 'mastered' || challenge.status === 'submitted'
      ? challenge.status
      : anyDone
        ? 'in_progress'
        : 'assigned';

  db.prepare(
    `UPDATE reality_challenges SET milestone_checklist_json = ?, status = ? WHERE id = ?`
  ).run(JSON.stringify(updatedMilestones), nextStatus, challenge.id);

  const fresh = db
    .prepare('SELECT * FROM reality_challenges WHERE id = ?')
    .get(challenge.id) as Record<string, unknown>;
  return hydrateChallenge(fresh);
}

export async function evaluateChallengeSubmission(params: {
  challengeId: number;
  user?: AuthenticatedUser;
  submissionSummary: string;
  artifactUrl?: string;
  executionNotes?: string;
  selfReflection?: string;
}): Promise<{
  evaluation: RealityEvaluation;
  challenge: RealityChallenge;
  skillEvolution: RealitySkillEvolution[];
  portfolioItem: RealityPortfolioItem | null;
}> {
  const workspaceKey = getRealityWorkspaceKey(params.user);
  const row = db
    .prepare(
      `SELECT * FROM reality_challenges WHERE id = ? AND workspace_key = ?`
    )
    .get(params.challengeId, workspaceKey) as Record<string, unknown> | undefined;

  if (!row) {
    throw new Error('Challenge not found.');
  }

  const challenge = hydrateChallenge(row);
  const safeUrl = sanitizeExternalUrl(params.artifactUrl);

  const systemInstruction = `You are the AI Project Evaluation Assessor for the Skill-to-Reality Engine.
Evaluate the user's submitted project proof objectively against the challenge deliverable specification and acceptance criteria.
Be rigorous, constructive, and grounded strictly in what the user actually submitted—never invent metrics or pretend unsubmitted work exists.
Scoring scale (0-100):
- overallScore >= 85 -> verdict: "Mastered"
- overallScore >= 68 -> verdict: "Passed"
- overallScore < 68 -> verdict: "Needs Iteration"`;

  const contents = JSON.stringify({
    challenge: {
      title: challenge.title,
      tier: challenge.tier,
      outputFormat: challenge.output_format,
      targetSkills: challenge.target_skills,
      deliverableSpec: challenge.deliverable_spec,
      acceptanceCriteria: challenge.acceptance_criteria,
    },
    submission: {
      submissionSummary: params.submissionSummary,
      artifactUrlProvided: Boolean(safeUrl),
      executionNotes: params.executionNotes || '',
      selfReflection: params.selfReflection || '',
      milestonesCompleted: challenge.milestone_checklist.filter((m) => m.done).length,
      totalMilestones: challenge.milestone_checklist.length,
    },
  });

  const { data, model } = await generateGeminiJson<{
    overallScore: number;
    craftQualityScore: number;
    realWorldUtilityScore: number;
    clarityScore: number;
    problemFitScore: number;
    verdict: 'Mastered' | 'Passed' | 'Needs Iteration';
    strengths: string[];
    improvementActions: string[];
    verifiedSkills: string[];
    portfolioBlurb: string;
  }>({
    systemInstruction,
    contents,
    thinkingLevel: ThinkingLevel.LOW,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        overallScore: { type: Type.INTEGER },
        craftQualityScore: { type: Type.INTEGER },
        realWorldUtilityScore: { type: Type.INTEGER },
        clarityScore: { type: Type.INTEGER },
        problemFitScore: { type: Type.INTEGER },
        verdict: { type: Type.STRING },
        strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
        improvementActions: { type: Type.ARRAY, items: { type: Type.STRING } },
        verifiedSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
        portfolioBlurb: { type: Type.STRING },
      },
      required: [
        'overallScore',
        'craftQualityScore',
        'realWorldUtilityScore',
        'clarityScore',
        'problemFitScore',
        'verdict',
        'strengths',
        'improvementActions',
        'verifiedSkills',
        'portfolioBlurb',
      ],
    },
  });

  const clampScore = (v: unknown, fb: number) =>
    Math.max(15, Math.min(100, Math.round(Number(v) || fb)));

  const overall = clampScore(data.overallScore, 74);
  const craft = clampScore(data.craftQualityScore, overall);
  const utility = clampScore(data.realWorldUtilityScore, overall);
  const clarity = clampScore(data.clarityScore, overall);
  const fit = clampScore(data.problemFitScore, overall);

  const verdict: 'Mastered' | 'Passed' | 'Needs Iteration' =
    overall >= 85 ? 'Mastered' : overall >= 68 ? 'Passed' : 'Needs Iteration';

  const verifiedSkills =
    Array.isArray(data.verifiedSkills) && data.verifiedSkills.length > 0
      ? data.verifiedSkills.map(String).filter(Boolean).slice(0, 6)
      : challenge.target_skills;

  const portfolioBlurb =
    String(data.portfolioBlurb || '').trim() ||
    `Delivered "${challenge.title}" (${challenge.output_format}) validated at ${overall}/100.`;

  let evaluationId = 0;
  let portfolioId: number | null = null;

  db.transaction(() => {
    evaluationId = Number(
      db
        .prepare(
          `INSERT INTO reality_evaluations (
             challenge_id, user_id, workspace_key, submission_summary, artifact_url,
             execution_notes, self_reflection, overall_score, craft_quality_score,
             real_world_utility_score, clarity_score, problem_fit_score, verdict,
             strengths_json, improvement_actions_json, verified_skills_json,
             portfolio_blurb, model_used
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          challenge.id,
          params.user?.id ?? null,
          workspaceKey,
          params.submissionSummary.trim(),
          safeUrl,
          (params.executionNotes || '').trim(),
          (params.selfReflection || '').trim(),
          overall,
          craft,
          utility,
          clarity,
          fit,
          verdict,
          JSON.stringify(Array.isArray(data.strengths) ? data.strengths.map(String) : []),
          JSON.stringify(
            Array.isArray(data.improvementActions) ? data.improvementActions.map(String) : []
          ),
          JSON.stringify(verifiedSkills),
          portfolioBlurb,
          model
        ).lastInsertRowid
    );

    const nextChallengeStatus =
      verdict === 'Mastered' ? 'mastered' : 'submitted';
    db.prepare('UPDATE reality_challenges SET status = ? WHERE id = ?').run(
      nextChallengeStatus,
      challenge.id
    );

    // Update Skill Evolution XP and Mastery Levels
    const xpGain = verdict === 'Mastered' ? 120 : verdict === 'Passed' ? 85 : 35;
    for (const sk of verifiedSkills) {
      const existing = db
        .prepare(
          `SELECT id, xp, challenges_completed, avg_evaluation_score
           FROM reality_skill_evolution WHERE workspace_key = ? AND skill_name = ?`
        )
        .get(workspaceKey, sk) as
        | { id: number; xp: number; challenges_completed: number; avg_evaluation_score: number }
        | undefined;

      if (existing) {
        const nextXp = existing.xp + xpGain;
        const nextCount = existing.challenges_completed + 1;
        const nextAvg = Math.round(
          (existing.avg_evaluation_score * existing.challenges_completed + overall) / nextCount
        );
        const nextLevel = computeMasteryLevel(nextXp);
        db.prepare(
          `UPDATE reality_skill_evolution
           SET xp = ?, mastery_level = ?, challenges_completed = ?, avg_evaluation_score = ?,
               last_evidence = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(nextXp, nextLevel, nextCount, nextAvg, challenge.title, existing.id);
      } else {
        db.prepare(
          `INSERT INTO reality_skill_evolution (
             workspace_key, user_id, skill_name, xp, mastery_level, challenges_completed,
             avg_evaluation_score, last_evidence
           ) VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
        ).run(
          workspaceKey,
          params.user?.id ?? null,
          sk,
          xpGain,
          computeMasteryLevel(xpGain),
          overall,
          challenge.title
        );
      }
    }

    // Create or update Portfolio entry when Passed or Mastered
    if (verdict === 'Mastered' || verdict === 'Passed') {
      const existingPort = db
        .prepare(
          'SELECT id FROM reality_portfolio WHERE workspace_key = ? AND challenge_id = ?'
        )
        .get(workspaceKey, challenge.id) as { id: number } | undefined;

      if (existingPort) {
        db.prepare(
          `UPDATE reality_portfolio
           SET evaluation_id = ?, case_study_summary = ?, verified_skills_json = ?,
               evaluation_score = ?, artifact_url = ?
           WHERE id = ?`
        ).run(
          evaluationId,
          portfolioBlurb,
          JSON.stringify(verifiedSkills),
          overall,
          safeUrl,
          existingPort.id
        );
        portfolioId = existingPort.id;
      } else {
        portfolioId = Number(
          db
            .prepare(
              `INSERT INTO reality_portfolio (
                 workspace_key, user_id, challenge_id, evaluation_id, project_title,
                 case_study_summary, deliverable_type, verified_skills_json,
                 evaluation_score, artifact_url, visibility
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'private')`
            )
            .run(
              workspaceKey,
              params.user?.id ?? null,
              challenge.id,
              evaluationId,
              challenge.title,
              portfolioBlurb,
              challenge.output_format,
              JSON.stringify(verifiedSkills),
              overall,
              safeUrl
            ).lastInsertRowid
        );
      }
    }
  })();

  const evalRow = db
    .prepare(
      `SELECT e.*, c.title as challenge_title
       FROM reality_evaluations e JOIN reality_challenges c ON c.id = e.challenge_id
       WHERE e.id = ?`
    )
    .get(evaluationId) as Record<string, unknown>;

  const updatedChallengeRow = db
    .prepare('SELECT * FROM reality_challenges WHERE id = ?')
    .get(challenge.id) as Record<string, unknown>;

  const skillEvolution = db
    .prepare('SELECT * FROM reality_skill_evolution WHERE workspace_key = ? ORDER BY xp DESC')
    .all(workspaceKey) as RealitySkillEvolution[];

  const portfolioItem = portfolioId
    ? hydratePortfolioItem(
        db.prepare('SELECT * FROM reality_portfolio WHERE id = ?').get(portfolioId) as Record<
          string,
          unknown
        >
      )
    : null;

  return {
    evaluation: hydrateEvaluation(evalRow),
    challenge: hydrateChallenge(updatedChallengeRow),
    skillEvolution,
    portfolioItem,
  };
}

export function updatePortfolioVisibility(
  portfolioId: number,
  visibility: 'private' | 'ecosystem_ready',
  user?: AuthenticatedUser
): RealityPortfolioItem {
  const workspaceKey = getRealityWorkspaceKey(user);
  const existing = db
    .prepare('SELECT id FROM reality_portfolio WHERE id = ? AND workspace_key = ?')
    .get(portfolioId, workspaceKey);
  if (!existing) {
    throw new Error('Portfolio item not found in this workspace.');
  }
  db.prepare('UPDATE reality_portfolio SET visibility = ? WHERE id = ?').run(
    visibility,
    portfolioId
  );
  const row = db
    .prepare('SELECT * FROM reality_portfolio WHERE id = ?')
    .get(portfolioId) as Record<string, unknown>;
  return hydratePortfolioItem(row);
}

export function integrateChallengeWithPlatform(params: {
  challengeId: number;
  user?: AuthenticatedUser;
  pushToPlanner: boolean;
  matchMarketplace: boolean;
  matchJobsHub: boolean;
  syncSkillsToWorkerProfile: boolean;
  prepareBusinessPackage: boolean;
  seedAiAgent: boolean;
}) {
  const workspaceKey = getRealityWorkspaceKey(params.user);
  const row = db
    .prepare(
      `SELECT * FROM reality_challenges WHERE id = ? AND workspace_key = ?`
    )
    .get(params.challengeId, workspaceKey) as Record<string, unknown> | undefined;

  if (!row) {
    throw new Error('Challenge not found.');
  }
  const challenge = hydrateChallenge(row);

  // 1. Planner integration
  let plannerSynced = false;
  let planId: number | null = null;
  if (params.pushToPlanner) {
    let planRow = db
      .prepare('SELECT id FROM planner_plans WHERE workspace_key = ?')
      .get(workspaceKey) as { id: number } | undefined;

    if (!planRow) {
      const createdId = Number(
        db
          .prepare(
            `INSERT INTO planner_plans (user_id, workspace_key, skill, audience, platform, experience, income_goal, theme_preference)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'light')`
          )
          .run(
            params.user?.id ?? null,
            workspaceKey,
            challenge.target_skills.join(', ') || challenge.title,
            'Real-World Execution Challenge',
            challenge.output_format,
            challenge.difficulty_level,
            1500
          ).lastInsertRowid
      );
      planRow = { id: createdId };
    }

    const milestones =
      challenge.milestone_checklist.length > 0
        ? challenge.milestone_checklist
        : [
            { step: 1, title: `Scope ${challenge.title}`, minutes: 45, done: false },
            { step: 2, title: `Build ${challenge.output_format}`, minutes: 90, done: false },
            { step: 3, title: 'Validate & capture portfolio proof', minutes: 45, done: false },
          ];

    db.transaction(() => {
      db.prepare('DELETE FROM planner_tasks WHERE plan_id = ?').run(planRow!.id);
      const ins = db.prepare(
        `INSERT INTO planner_tasks (plan_id, day_number, day_title, content_format, action_item, estimated_minutes, revenue_milestone, is_completed)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      milestones.slice(0, 7).forEach((m, idx) => {
        ins.run(
          planRow!.id,
          idx + 1,
          `Step ${m.step}: ${m.title.slice(0, 60)}`,
          challenge.output_format,
          m.title,
          m.minutes,
          challenge.acceptance_criteria[idx % Math.max(1, challenge.acceptance_criteria.length)] ||
            'Deliverable milestone verified',
          m.done ? 1 : 0
        );
      });
    })();

    plannerSynced = true;
    planId = planRow.id;
  }

  // 2. Read-only Marketplace testbed shop discovery
  const marketplaceMatches = params.matchMarketplace
    ? (
        db
          .prepare(
            'SELECT id, name, category, location, description FROM shops WHERE is_active = 1 LIMIT 6'
          )
          .all() as Array<{
          id: number;
          name: string;
          category: string;
          location: string;
          description: string;
        }>
      ).map((s) => ({
        ...s,
        testbedAngle: `Pilot "${challenge.output_format}" deliverable with ${s.name}`,
      }))
    : [];

  // 3. Read-only Jobs Hub fit matches (+ explicit opt-in worker skill sync)
  const jobMatches = params.matchJobsHub
    ? (
        db
          .prepare(
            `SELECT j.id, j.title, j.pay_rate, j.pay_unit, j.required_skills, j.location, s.name as shop_name
             FROM job_postings j JOIN shops s ON s.id = j.shop_id
             WHERE j.status = 'open' LIMIT 8`
          )
          .all() as Array<{
          id: number;
          title: string;
          pay_rate: number;
          pay_unit: string;
          required_skills: string;
          location: string;
          shop_name: string;
        }>
      )
    : [];

  let syncedWorkerSkills = false;
  if (params.syncSkillsToWorkerProfile && params.user) {
    const insSkill = db.prepare(
      'INSERT OR IGNORE INTO skills (user_id, skill_name, proficiency) VALUES (?, ?, ?)'
    );
    for (const sk of challenge.target_skills) {
      insSkill.run(params.user.id, sk, 'intermediate');
    }
    syncedWorkerSkills = true;
  }

  // 4. Business Hub service packaging summary
  const businessPackageBrief = params.prepareBusinessPackage
    ? {
        suggestedOfferTitle: `${challenge.output_format}: ${challenge.title}`,
        targetSkills: challenge.target_skills,
        deliverableSpec: challenge.deliverable_spec,
        suggestedPricingTier:
          challenge.tier === 'Client-Ready Deliverable'
            ? '$250–$600 fixed package'
            : challenge.tier === 'Field Prototype'
              ? '$120–$280 pilot package'
              : '$45–$120 starter sprint',
      }
    : null;

  // 5. Optional AI Agent handoff
  let seededAiAgent = false;
  if (params.seedAiAgent) {
    const sessionKey = params.user ? `user_${params.user.id}` : 'guest_default';
    db.prepare(
      `INSERT INTO ai_conversations (user_id, session_key, agent_mode, role, content, db_context_summary, model_used)
       VALUES (?, ?, 'worker', 'assistant', ?, 'Skill-to-Reality Challenge Coaching', 'reality-engine')`
    ).run(
      params.user?.id ?? null,
      sessionKey,
      `**Skill-to-Reality Execution Challenge: ${challenge.title}**\n\n**Deliverable Target:** ${challenge.deliverable_spec}\n\n**Acceptance Rubric:**\n${challenge.acceptance_criteria.map((c) => `- ${c}`).join('\n')}\n\nAsk me for step-by-step execution feedback anytime!`
    );
    seededAiAgent = true;
  }

  return {
    challenge,
    plannerSynced,
    planId,
    marketplaceMatches,
    jobMatches,
    syncedWorkerSkills,
    businessPackageBrief,
    seededAiAgent,
  };
}
