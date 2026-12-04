import { ThinkingLevel, Type } from '@google/genai';
import type { AuthenticatedUser } from './auth.ts';
import { db } from './db.ts';
import { embedGeminiTexts, generateGeminiJson } from './gemini.ts';

export interface GenesisPermissions {
  workspace_key: string;
  allow_profile_skills: boolean;
  allow_planner_context: boolean;
  allow_ecosystem_data: boolean;
  updated_at: string;
}

export interface GenesisProblem {
  id: number;
  user_id: number | null;
  workspace_key: string;
  title: string;
  industry: string;
  description: string;
  existing_gap: string;
  affected_group: string;
  urgency_score: number;
  source_type: 'curated' | 'user' | 'ecosystem';
  created_at: string;
}

export interface GenesisResource {
  id: number;
  user_id: number | null;
  workspace_key: string;
  resource_name: string;
  category: 'tool' | 'technology' | 'capital' | 'network' | 'time' | 'space';
  availability_note: string;
  constraint_note: string;
  created_at: string;
}

export interface GraphNode {
  id: string;
  label: string;
  type: 'problem' | 'skill' | 'underutilized_skill' | 'resource' | 'ecosystem' | 'need';
}

export interface GraphEdge {
  from: string;
  to: string;
  relation: string;
  weight: number;
}

export interface OpportunityBlueprint {
  executiveSummary: string;
  sevenDaySprint: Array<{
    day_number: number;
    day_title: string;
    content_format: string;
    action_item: string;
    estimated_minutes: number;
    revenue_milestone: string;
  }>;
  collaboratorNeeds: string[];
  talentRolesNeeded: string[];
  businessPotentialSummary: string;
  validationExperiments: string[];
  agentCoordinationBrief: string;
}

export interface GenesisOpportunity {
  id: number;
  workspace_key: string;
  mode: 'standard' | 'counterfactual';
  title: string;
  problem_solved: string;
  proposed_innovation: string;
  value_creation_logic: string;
  required_skills: string[];
  required_resources: string[];
  target_users: string;
  technical_feasibility: number;
  impact_score: number;
  complexity_level: 'Low' | 'Medium' | 'High';
  overall_rank_score: number;
  estimated_cost_range: string;
  risks: string[];
  evidence: string[];
  assumptions: string[];
  graph_reasoning: {
    pathSummary?: string;
    counterfactualBridge?: string;
    noveltyScore?: number;
    skillResourceFit?: number;
    ragAnchors?: string[];
  };
  blueprint: OpportunityBlueprint | null;
  status: 'generated' | 'approved' | 'launched';
  launched_plan_id: number | null;
  created_at: string;
}

export interface SkillResourceAnalysis {
  permissionGranted: boolean;
  activeSkills: string[];
  underutilizedSkills: string[];
  complementaryPairs: Array<{ pair: string; rationale: string }>;
  resourceConstraints: string[];
  plannerSkill: string | null;
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export function getWorkspaceKey(user?: AuthenticatedUser): string {
  return user ? `user_${user.id}` : 'default';
}

export function getOrCreatePermissions(workspaceKey: string, userId: number | null): GenesisPermissions {
  let row = db
    .prepare('SELECT * FROM genesis_permissions WHERE workspace_key = ?')
    .get(workspaceKey) as
    | {
        workspace_key: string;
        allow_profile_skills: number;
        allow_planner_context: number;
        allow_ecosystem_data: number;
        updated_at: string;
      }
    | undefined;

  if (!row) {
    db.prepare(
      `INSERT INTO genesis_permissions (workspace_key, user_id, allow_profile_skills, allow_planner_context, allow_ecosystem_data)
       VALUES (?, ?, 0, 0, 1)`
    ).run(workspaceKey, userId);
    row = db
      .prepare('SELECT * FROM genesis_permissions WHERE workspace_key = ?')
      .get(workspaceKey) as NonNullable<typeof row>;
  }

  return {
    workspace_key: row.workspace_key,
    allow_profile_skills: row.allow_profile_skills === 1,
    allow_planner_context: row.allow_planner_context === 1,
    allow_ecosystem_data: row.allow_ecosystem_data === 1,
    updated_at: row.updated_at,
  };
}

export function updatePermissions(
  workspaceKey: string,
  userId: number | null,
  input: {
    allowProfileSkills?: boolean;
    allowPlannerContext?: boolean;
    allowEcosystemData?: boolean;
  }
): GenesisPermissions {
  const current = getOrCreatePermissions(workspaceKey, userId);
  const nextProfile = input.allowProfileSkills ?? current.allow_profile_skills;
  const nextPlanner = input.allowPlannerContext ?? current.allow_planner_context;
  const nextEco = input.allowEcosystemData ?? current.allow_ecosystem_data;

  db.prepare(
    `INSERT INTO genesis_permissions (workspace_key, user_id, allow_profile_skills, allow_planner_context, allow_ecosystem_data, updated_at)
     VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(workspace_key) DO UPDATE SET
       allow_profile_skills = excluded.allow_profile_skills,
       allow_planner_context = excluded.allow_planner_context,
       allow_ecosystem_data = excluded.allow_ecosystem_data,
       updated_at = datetime('now')`
  ).run(workspaceKey, userId, nextProfile ? 1 : 0, nextPlanner ? 1 : 0, nextEco ? 1 : 0);

  return getOrCreatePermissions(workspaceKey, userId);
}

function ensureStarterResources(workspaceKey: string, userId: number | null): GenesisResource[] {
  const rows = db
    .prepare('SELECT * FROM genesis_resources WHERE workspace_key = ? ORDER BY id DESC')
    .all(workspaceKey) as GenesisResource[];
  if (rows.length > 0) return rows;

  const insert = db.prepare(
    `INSERT INTO genesis_resources (user_id, workspace_key, resource_name, category, availability_note, constraint_note)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  insert.run(
    userId,
    workspaceKey,
    'Laptop & Gemini / Web Prototyping Stack',
    'technology',
    'Available daily for rapid MVP builds',
    'Prefer zero-upfront-infrastructure deployment'
  );
  insert.run(
    userId,
    workspaceKey,
    '10–15 Hours Weekly Builder Bandwidth',
    'time',
    'Evenings & weekend sprint blocks',
    'Must stay lean without full-time staffing'
  );
  insert.run(
    userId,
    workspaceKey,
    'Micro-Pilot Budget ($150–$400)',
    'capital',
    'Available for initial domain/print/testing',
    'Needs fast validation before larger spend'
  );

  return db
    .prepare('SELECT * FROM genesis_resources WHERE workspace_key = ? ORDER BY id DESC')
    .all(workspaceKey) as GenesisResource[];
}

export function analyzeSkillsAndResources(
  user: AuthenticatedUser | undefined,
  workspaceKey: string,
  permissions: GenesisPermissions,
  resources: GenesisResource[],
  manualSkills: string[] = []
): SkillResourceAnalysis {
  const activeSkills: string[] = [...manualSkills.map((s) => s.trim()).filter(Boolean)];
  let plannerSkill: string | null = null;
  let appliedJobCorpus = '';

  if (user && permissions.allow_profile_skills) {
    const skillRows = db
      .prepare('SELECT skill_name FROM skills WHERE user_id = ?')
      .all(user.id) as Array<{ skill_name: string }>;
    for (const r of skillRows) {
      if (!activeSkills.some((s) => s.toLowerCase() === r.skill_name.toLowerCase())) {
        activeSkills.push(r.skill_name);
      }
    }

    const apps = db
      .prepare(
        `SELECT j.required_skills, j.title FROM job_applications a
         JOIN job_postings j ON j.id = a.job_id
         WHERE a.worker_user_id = ?`
      )
      .all(user.id) as Array<{ required_skills: string; title: string }>;
    appliedJobCorpus = apps.map((a) => `${a.title} ${a.required_skills}`).join(' ').toLowerCase();
  }

  if (permissions.allow_planner_context) {
    const plan = db
      .prepare('SELECT skill FROM planner_plans WHERE workspace_key = ?')
      .get(workspaceKey) as { skill: string } | undefined;
    if (plan?.skill) {
      plannerSkill = plan.skill;
    }
  }

  const plannerLower = (plannerSkill || '').toLowerCase();
  const underutilizedSkills = activeSkills.filter((sk) => {
    const tokens = sk.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2);
    const inPlanner = tokens.some((t) => plannerLower.includes(t));
    const inApps = tokens.some((t) => appliedJobCorpus.includes(t));
    return !inPlanner && !inApps;
  });

  const complementaryPairs: Array<{ pair: string; rationale: string }> = [];
  for (let i = 0; i < activeSkills.length && complementaryPairs.length < 4; i++) {
    for (let j = i + 1; j < activeSkills.length && complementaryPairs.length < 4; j++) {
      complementaryPairs.push({
        pair: `${activeSkills[i]} + ${activeSkills[j]}`,
        rationale: `Combining ${activeSkills[i]} with ${activeSkills[j]} bridges execution craft and distribution.`,
      });
    }
  }

  const resourceConstraints = resources
    .map((r) => (r.constraint_note ? `${r.resource_name}: ${r.constraint_note}` : ''))
    .filter(Boolean);

  return {
    permissionGranted: permissions.allow_profile_skills || permissions.allow_planner_context,
    activeSkills,
    underutilizedSkills,
    complementaryPairs,
    resourceConstraints,
    plannerSkill,
  };
}

function hydrateOpportunityRow(row: Record<string, unknown>): GenesisOpportunity {
  const blueprintRaw = safeJsonParse<OpportunityBlueprint | Record<string, never>>(
    String(row.blueprint_json || '{}'),
    {}
  );
  const hasBlueprint =
    blueprintRaw && typeof blueprintRaw === 'object' && 'executiveSummary' in blueprintRaw;

  return {
    id: Number(row.id),
    workspace_key: String(row.workspace_key),
    mode: row.mode === 'counterfactual' ? 'counterfactual' : 'standard',
    title: String(row.title),
    problem_solved: String(row.problem_solved),
    proposed_innovation: String(row.proposed_innovation),
    value_creation_logic: String(row.value_creation_logic),
    required_skills: safeJsonParse<string[]>(String(row.required_skills_json || '[]'), []),
    required_resources: safeJsonParse<string[]>(String(row.required_resources_json || '[]'), []),
    target_users: String(row.target_users),
    technical_feasibility: Number(row.technical_feasibility) || 70,
    impact_score: Number(row.impact_score) || 70,
    complexity_level:
      row.complexity_level === 'Low' || row.complexity_level === 'High'
        ? row.complexity_level
        : 'Medium',
    overall_rank_score: Number(row.overall_rank_score) || 70,
    estimated_cost_range: String(row.estimated_cost_range || ''),
    risks: safeJsonParse<string[]>(String(row.risks_json || '[]'), []),
    evidence: safeJsonParse<string[]>(String(row.evidence_json || '[]'), []),
    assumptions: safeJsonParse<string[]>(String(row.assumptions_json || '[]'), []),
    graph_reasoning: safeJsonParse<GenesisOpportunity['graph_reasoning']>(
      String(row.graph_reasoning_json || '{}'),
      {}
    ),
    blueprint: hasBlueprint ? (blueprintRaw as OpportunityBlueprint) : null,
    status:
      row.status === 'approved' || row.status === 'launched' ? row.status : 'generated',
    launched_plan_id: row.launched_plan_id ? Number(row.launched_plan_id) : null,
    created_at: String(row.created_at),
  };
}

export function getGenesisOverview(user?: AuthenticatedUser) {
  const workspaceKey = getWorkspaceKey(user);
  const permissions = getOrCreatePermissions(workspaceKey, user?.id ?? null);
  const problems = db
    .prepare(
      `SELECT id, user_id, workspace_key, title, industry, description, existing_gap, affected_group, urgency_score, source_type, created_at
       FROM genesis_problems
       WHERE workspace_key = 'default' OR workspace_key = ?
       ORDER BY urgency_score DESC, id DESC`
    )
    .all(workspaceKey) as GenesisProblem[];

  const resources = ensureStarterResources(workspaceKey, user?.id ?? null);
  const analysis = analyzeSkillsAndResources(user, workspaceKey, permissions, resources);
  const opportunityRows = db
    .prepare(
      `SELECT * FROM genesis_opportunities WHERE workspace_key = ? ORDER BY id DESC LIMIT 40`
    )
    .all(workspaceKey) as Array<Record<string, unknown>>;

  return {
    permissions,
    problems,
    resources,
    skillAnalysis: analysis,
    opportunities: opportunityRows.map(hydrateOpportunityRow),
  };
}

export async function addProblem(
  user: AuthenticatedUser | undefined,
  input: {
    title: string;
    industry: string;
    description: string;
    existingGap: string;
    affectedGroup?: string;
    urgencyScore?: number;
  }
): Promise<GenesisProblem> {
  const workspaceKey = getWorkspaceKey(user);
  const title = input.title.trim();
  const industry = input.industry.trim() || 'Cross-Industry';
  const description = input.description.trim();
  const existingGap = input.existingGap.trim() || 'Current alternatives do not address the workflow bottleneck.';
  const affectedGroup = (input.affectedGroup || '').trim() || 'Local operators & end users';
  const urgencyScore = Math.max(20, Math.min(100, Math.round(Number(input.urgencyScore) || 80)));

  const emb = await embedGeminiTexts([`${title}. ${industry}. ${description}. Gap: ${existingGap}`]);
  const embJson = JSON.stringify(emb.vectors[0] || []);

  const id = Number(
    db
      .prepare(
        `INSERT INTO genesis_problems (user_id, workspace_key, title, industry, description, existing_gap, affected_group, urgency_score, source_type, embedding_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'user', ?)`
      )
      .run(
        user?.id ?? null,
        workspaceKey,
        title,
        industry,
        description,
        existingGap,
        affectedGroup,
        urgencyScore,
        embJson
      ).lastInsertRowid
  );

  return db
    .prepare(
      `SELECT id, user_id, workspace_key, title, industry, description, existing_gap, affected_group, urgency_score, source_type, created_at
       FROM genesis_problems WHERE id = ?`
    )
    .get(id) as GenesisProblem;
}

export function addResource(
  user: AuthenticatedUser | undefined,
  input: {
    resourceName: string;
    category: GenesisResource['category'];
    availabilityNote?: string;
    constraintNote?: string;
  }
): GenesisResource {
  const workspaceKey = getWorkspaceKey(user);
  const validCategories = new Set(['tool', 'technology', 'capital', 'network', 'time', 'space']);
  const category = validCategories.has(input.category) ? input.category : 'tool';

  const id = Number(
    db
      .prepare(
        `INSERT INTO genesis_resources (user_id, workspace_key, resource_name, category, availability_note, constraint_note)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        user?.id ?? null,
        workspaceKey,
        input.resourceName.trim(),
        category,
        (input.availabilityNote || '').trim() || 'Available',
        (input.constraintNote || '').trim()
      ).lastInsertRowid
  );

  return db.prepare('SELECT * FROM genesis_resources WHERE id = ?').get(id) as GenesisResource;
}

export function removeResource(user: AuthenticatedUser | undefined, resourceId: number): boolean {
  const workspaceKey = getWorkspaceKey(user);
  const result = db
    .prepare('DELETE FROM genesis_resources WHERE id = ? AND workspace_key = ?')
    .run(resourceId, workspaceKey);
  return result.changes > 0;
}

export async function runOpportunityGenesisEngine(params: {
  user?: AuthenticatedUser;
  mode: 'standard' | 'counterfactual';
  focusDomain?: string;
  customChallenge?: string;
  selectedProblemIds?: number[];
  manualSkills?: string[];
  emergingTrend?: string;
}): Promise<{
  opportunities: GenesisOpportunity[];
  knowledgeGraph: { nodes: GraphNode[]; edges: GraphEdge[] };
  pipelineTelemetry: {
    mode: 'standard' | 'counterfactual';
    llmModel: string;
    embeddingModel: string;
    embeddingSource: string;
    ragDocumentsEvaluated: number;
    permissionSummary: string;
    agentStages: string[];
  };
}> {
  const workspaceKey = getWorkspaceKey(params.user);
  const permissions = getOrCreatePermissions(workspaceKey, params.user?.id ?? null);
  const resources = ensureStarterResources(workspaceKey, params.user?.id ?? null);

  // Agent 1 & 2: Gather Problems + Permission-Gated Skills/Planner + Ecosystem RAG corpus
  const allProblems = db
    .prepare(
      `SELECT id, user_id, workspace_key, title, industry, description, existing_gap, affected_group, urgency_score, source_type, created_at
       FROM genesis_problems
       WHERE workspace_key = 'default' OR workspace_key = ?
       ORDER BY urgency_score DESC, id DESC LIMIT 16`
    )
    .all(workspaceKey) as GenesisProblem[];

  const skillAnalysis = analyzeSkillsAndResources(
    params.user,
    workspaceKey,
    permissions,
    resources,
    params.manualSkills || []
  );

  const shops = permissions.allow_ecosystem_data
    ? (db
        .prepare('SELECT id, name, category, description, location FROM shops WHERE is_active = 1 LIMIT 10')
        .all() as Array<{ id: number; name: string; category: string; description: string; location: string }>)
    : [];
  const openJobs = permissions.allow_ecosystem_data
    ? (db
        .prepare(
          `SELECT j.id, j.title, j.required_skills, j.pay_rate, j.pay_unit, s.name as shop_name
           FROM job_postings j JOIN shops s ON s.id = j.shop_id WHERE j.status = 'open' LIMIT 10`
        )
        .all() as Array<{
        id: number;
        title: string;
        required_skills: string;
        pay_rate: number;
        pay_unit: string;
        shop_name: string;
      }>)
    : [];

  // Semantic Embeddings & RAG Retrieval
  const queryText = [
    params.focusDomain || '',
    params.customChallenge || '',
    params.emergingTrend || '',
    `Skills: ${skillAnalysis.activeSkills.join(', ') || 'General problem-solving'}`,
    `Underutilized: ${skillAnalysis.underutilizedSkills.join(', ')}`,
    `Resources: ${resources.map((r) => r.resource_name).join(', ')}`,
  ]
    .filter(Boolean)
    .join(' | ');

  const problemTexts = allProblems.map(
    (p) => `${p.title} (${p.industry}): ${p.description} Gap: ${p.existing_gap}`
  );
  const embResult = await embedGeminiTexts([queryText, ...problemTexts]);
  const queryVec = embResult.vectors[0] || [];

  const rankedProblems = allProblems
    .map((p, idx) => {
      const vec = embResult.vectors[idx + 1] || [];
      const sim = cosineSimilarity(queryVec, vec);
      const selectedBoost = params.selectedProblemIds?.includes(p.id) ? 0.4 : 0;
      return { problem: p, similarity: sim, score: sim + selectedBoost };
    })
    .sort((a, b) =>
      params.mode === 'counterfactual'
        ? a.similarity - b.similarity // Counterfactual intentionally surfaces distant / unrelated problems!
        : b.score - a.score
    );

  const chosenProblems =
    params.mode === 'counterfactual'
      ? [
          ...rankedProblems.slice(0, 2),
          ...rankedProblems.slice(-2),
        ].filter((item, idx, arr) => arr.findIndex((x) => x.problem.id === item.problem.id) === idx)
      : rankedProblems.slice(0, 4);

  // Build Knowledge Graph Nodes & Edges
  const graphNodes: GraphNode[] = [];
  const graphEdges: GraphEdge[] = [];

  for (const item of chosenProblems) {
    graphNodes.push({
      id: `prob_${item.problem.id}`,
      label: item.problem.title.slice(0, 56),
      type: 'problem',
    });
  }
  const effectiveSkills =
    skillAnalysis.activeSkills.length > 0
      ? skillAnalysis.activeSkills
      : ['Applied Research', 'Digital Prototyping', 'Local Operations'];
  for (const sk of effectiveSkills.slice(0, 5)) {
    const isUnder = skillAnalysis.underutilizedSkills.includes(sk);
    graphNodes.push({
      id: `skill_${sk}`,
      label: sk,
      type: isUnder ? 'underutilized_skill' : 'skill',
    });
  }
  for (const res of resources.slice(0, 4)) {
    graphNodes.push({
      id: `res_${res.id}`,
      label: res.resource_name.slice(0, 40),
      type: 'resource',
    });
  }
  for (const sh of shops.slice(0, 3)) {
    graphNodes.push({
      id: `eco_${sh.id}`,
      label: sh.name,
      type: 'ecosystem',
    });
  }

  for (const item of chosenProblems) {
    const targetSkill = effectiveSkills[0];
    graphEdges.push({
      from: `skill_${targetSkill}`,
      to: `prob_${item.problem.id}`,
      relation: params.mode === 'counterfactual' ? 'COUNTERFACTUAL_BRIDGE' : 'SOLVES_GAP',
      weight: Math.round((params.mode === 'counterfactual' ? 1 - item.similarity : item.similarity) * 100) || 65,
    });
    if (resources[0]) {
      graphEdges.push({
        from: `res_${resources[0].id}`,
        to: `prob_${item.problem.id}`,
        relation: 'ENABLES_PROTOTYPE',
        weight: 78,
      });
    }
    if (shops[0]) {
      graphEdges.push({
        from: `prob_${item.problem.id}`,
        to: `eco_${shops[0].id}`,
        relation: 'ECOSYSTEM_TESTBED',
        weight: 72,
      });
    }
  }

  // Multi-Agent Prompt Orchestration
  const systemInstruction = `You are the multi-agent orchestrator for the AI Opportunity Genesis Engine:
1) Problem Discovery Agent -> diagnoses root unmet needs & gaps.
2) Skill & Resource Intelligence Agent -> unlocks underutilized skills & works within real resource constraints.
3) ${
    params.mode === 'counterfactual'
      ? 'Counterfactual Opportunity Agent -> deliberately fuses UNRELATED / cross-domain problems, distant skills, and constrained resources into surprising yet practical original ventures.'
      : 'Opportunity Genesis Agent -> synthesizes original, evidence-backed venture/project concepts (never generic clones like "run social media ads for a cafe").'
  }
4) Feasibility & Evidence Auditor -> scores feasibility, impact, complexity, costs, risks, and STRICTLY separates verifiable Evidence (from provided context) from Assumptions (hypotheses requiring field testing).

STRICT RULES:
- Generate exactly 3 distinct, highly original project opportunities.
- Never invent fake database shops/jobs/user data; only reference provided SQLite records in Evidence.
- Every number for technicalFeasibility, impactScore, noveltyScore, skillResourceFit must be between 35 and 96.`;

  const contents = JSON.stringify({
    generationMode: params.mode,
    focusDomain: params.focusDomain || 'Cross-domain local & digital innovation',
    userSubmittedChallenge: params.customChallenge || '',
    emergingTechnologicalOrMarketNeed:
      params.emergingTrend || 'AI-assisted micro-operations, circular economy verification, hyperlocal accessibility',
    candidateProblemsFromRAG: chosenProblems.map((c) => ({
      id: c.problem.id,
      title: c.problem.title,
      industry: c.problem.industry,
      description: c.problem.description,
      existingGap: c.problem.existing_gap,
      affectedGroup: c.problem.affected_group,
      urgencyScore: c.problem.urgency_score,
      semanticSimilarity: Number(c.similarity.toFixed(3)),
    })),
    skillIntelligence: {
      permissionToUsePersonalProfile: permissions.allow_profile_skills,
      permissionToUsePlanner: permissions.allow_planner_context,
      activeSkills: effectiveSkills,
      underutilizedSkills: skillAnalysis.underutilizedSkills,
      complementarySkillPairs: skillAnalysis.complementaryPairs,
      plannerSkill: skillAnalysis.plannerSkill,
    },
    resourceIntelligence: resources.map((r) => ({
      name: r.resource_name,
      category: r.category,
      availability: r.availability_note,
      constraint: r.constraint_note,
    })),
    knowledgeGraphSummary: {
      nodeCount: graphNodes.length,
      samplePaths: graphEdges.map((e) => `${e.from} -[${e.relation}]-> ${e.to}`),
    },
    groundedEcosystemContext: {
      permissionGranted: permissions.allow_ecosystem_data,
      localShops: shops,
      openJobs,
    },
  });

  const { data, model } = await generateGeminiJson<{
    opportunities: Array<{
      title: string;
      problemSolved: string;
      proposedInnovation: string;
      valueCreationLogic: string;
      requiredSkills: string[];
      requiredResources: string[];
      targetUsers: string;
      technicalFeasibility: number;
      impactScore: number;
      noveltyScore: number;
      skillResourceFit: number;
      complexityLevel: 'Low' | 'Medium' | 'High';
      estimatedCostRange: string;
      risks: string[];
      evidence: string[];
      assumptions: string[];
      graphPathSummary: string;
      counterfactualBridge: string;
      ragAnchors: string[];
    }>;
  }>({
    systemInstruction,
    contents,
    thinkingLevel: ThinkingLevel.LOW,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        opportunities: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              problemSolved: { type: Type.STRING },
              proposedInnovation: { type: Type.STRING },
              valueCreationLogic: { type: Type.STRING },
              requiredSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
              requiredResources: { type: Type.ARRAY, items: { type: Type.STRING } },
              targetUsers: { type: Type.STRING },
              technicalFeasibility: { type: Type.INTEGER },
              impactScore: { type: Type.INTEGER },
              noveltyScore: { type: Type.INTEGER },
              skillResourceFit: { type: Type.INTEGER },
              complexityLevel: { type: Type.STRING },
              estimatedCostRange: { type: Type.STRING },
              risks: { type: Type.ARRAY, items: { type: Type.STRING } },
              evidence: { type: Type.ARRAY, items: { type: Type.STRING } },
              assumptions: { type: Type.ARRAY, items: { type: Type.STRING } },
              graphPathSummary: { type: Type.STRING },
              counterfactualBridge: { type: Type.STRING },
              ragAnchors: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'title',
              'problemSolved',
              'proposedInnovation',
              'valueCreationLogic',
              'requiredSkills',
              'requiredResources',
              'targetUsers',
              'technicalFeasibility',
              'impactScore',
              'noveltyScore',
              'skillResourceFit',
              'complexityLevel',
              'estimatedCostRange',
              'risks',
              'evidence',
              'assumptions',
              'graphPathSummary',
              'counterfactualBridge',
            ],
          },
        },
      },
      required: ['opportunities'],
    },
  });

  if (!Array.isArray(data?.opportunities) || data.opportunities.length === 0) {
    throw new Error('Opportunity Genesis Engine returned no validated opportunities.');
  }

  const insertOpp = db.prepare(
    `INSERT INTO genesis_opportunities (
       user_id, workspace_key, mode, title, problem_solved, proposed_innovation, value_creation_logic,
       required_skills_json, required_resources_json, target_users,
       technical_feasibility, impact_score, complexity_level, overall_rank_score,
       estimated_cost_range, risks_json, evidence_json, assumptions_json, graph_reasoning_json
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const createdIds: number[] = [];
  db.transaction(() => {
    for (const raw of data.opportunities.slice(0, 4)) {
      const title = String(raw.title || '').trim();
      const problemSolved = String(raw.problemSolved || '').trim();
      const proposedInnovation = String(raw.proposedInnovation || '').trim();
      if (!title || !problemSolved || !proposedInnovation) continue;

      const tech = Math.max(25, Math.min(98, Math.round(Number(raw.technicalFeasibility) || 72)));
      const impact = Math.max(25, Math.min(98, Math.round(Number(raw.impactScore) || 76)));
      const novelty = Math.max(25, Math.min(98, Math.round(Number(raw.noveltyScore) || 80)));
      const fit = Math.max(25, Math.min(98, Math.round(Number(raw.skillResourceFit) || 74)));
      const overallRank = Math.round(0.3 * novelty + 0.25 * tech + 0.25 * impact + 0.2 * fit);

      const complexity: 'Low' | 'Medium' | 'High' =
        raw.complexityLevel === 'Low' || raw.complexityLevel === 'High'
          ? raw.complexityLevel
          : 'Medium';

      const reqSkills = Array.isArray(raw.requiredSkills) ? raw.requiredSkills.map(String).filter(Boolean) : [];
      const reqResources = Array.isArray(raw.requiredResources) ? raw.requiredResources.map(String).filter(Boolean) : [];
      const risks = Array.isArray(raw.risks) ? raw.risks.map(String).filter(Boolean) : [];
      const evidence = Array.isArray(raw.evidence) && raw.evidence.length > 0
        ? raw.evidence.map(String)
        : ['Grounded in submitted challenge and workspace resource profile.'];
      const assumptions = Array.isArray(raw.assumptions) && raw.assumptions.length > 0
        ? raw.assumptions.map(String)
        : ['Target customer willingness-to-pay requires 5 pilot interviews to confirm.'];

      const graphReasoning = {
        pathSummary: String(raw.graphPathSummary || ''),
        counterfactualBridge: String(raw.counterfactualBridge || ''),
        noveltyScore: novelty,
        skillResourceFit: fit,
        ragAnchors: Array.isArray(raw.ragAnchors) ? raw.ragAnchors.map(String) : [],
      };

      const newId = Number(
        insertOpp.run(
          params.user?.id ?? null,
          workspaceKey,
          params.mode,
          title,
          problemSolved,
          proposedInnovation,
          String(raw.valueCreationLogic || '').trim(),
          JSON.stringify(reqSkills),
          JSON.stringify(reqResources),
          String(raw.targetUsers || '').trim() || 'Target adopters',
          tech,
          impact,
          complexity,
          overallRank,
          String(raw.estimatedCostRange || '$100–$400 MVP pilot'),
          JSON.stringify(risks),
          JSON.stringify(evidence),
          JSON.stringify(assumptions),
          JSON.stringify(graphReasoning)
        ).lastInsertRowid
      );
      createdIds.push(newId);
    }
  })();

  if (createdIds.length === 0) {
    throw new Error('Validated opportunities could not be constructed from AI response.');
  }

  const placeholders = createdIds.map(() => '?').join(',');
  const savedRows = db
    .prepare(`SELECT * FROM genesis_opportunities WHERE id IN (${placeholders}) ORDER BY overall_rank_score DESC`)
    .all(...createdIds) as Array<Record<string, unknown>>;

  return {
    opportunities: savedRows.map(hydrateOpportunityRow),
    knowledgeGraph: { nodes: graphNodes, edges: graphEdges },
    pipelineTelemetry: {
      mode: params.mode,
      llmModel: model,
      embeddingModel: embResult.model,
      embeddingSource: embResult.source,
      ragDocumentsEvaluated: allProblems.length + shops.length + openJobs.length,
      permissionSummary: `Profile Skills: ${permissions.allow_profile_skills ? 'Allowed' : 'Restricted'} · Planner: ${permissions.allow_planner_context ? 'Allowed' : 'Restricted'} · Ecosystem: ${permissions.allow_ecosystem_data ? 'Allowed' : 'Restricted'}`,
      agentStages: [
        'Problem Discovery & Gap Audit',
        'Skill & Resource Intelligence',
        `Semantic RAG (${embResult.source}) + Knowledge Graph`,
        params.mode === 'counterfactual'
          ? 'Counterfactual Cross-Domain Synthesis'
          : 'Opportunity Genesis Synthesis',
        'Feasibility, Evidence vs. Assumptions & Multi-Criteria Ranking',
      ],
    },
  };
}

export async function createOpportunityBlueprint(
  opportunityId: number,
  user?: AuthenticatedUser
): Promise<{ opportunity: GenesisOpportunity; model: string }> {
  const workspaceKey = getWorkspaceKey(user);
  const row = db
    .prepare('SELECT * FROM genesis_opportunities WHERE id = ? AND workspace_key = ?')
    .get(opportunityId, workspaceKey) as Record<string, unknown> | undefined;

  if (!row) {
    throw new Error('Opportunity not found in this workspace.');
  }

  const opp = hydrateOpportunityRow(row);
  const { data, model } = await generateGeminiJson<OpportunityBlueprint>({
    systemInstruction: `You are a startup product architect. Convert the validated Opportunity Card into an executable 7-day project blueprint ready for cross-module orchestration (Planner tasks, Marketplace collaborator discovery, Jobs Hub talent matching, Business Hub viability evaluation, and AI Agent coordination).`,
    contents: JSON.stringify(opp),
    thinkingLevel: ThinkingLevel.LOW,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        executiveSummary: { type: Type.STRING },
        sevenDaySprint: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              day_number: { type: Type.INTEGER },
              day_title: { type: Type.STRING },
              content_format: { type: Type.STRING },
              action_item: { type: Type.STRING },
              estimated_minutes: { type: Type.INTEGER },
              revenue_milestone: { type: Type.STRING },
            },
            required: [
              'day_number',
              'day_title',
              'content_format',
              'action_item',
              'estimated_minutes',
              'revenue_milestone',
            ],
          },
        },
        collaboratorNeeds: { type: Type.ARRAY, items: { type: Type.STRING } },
        talentRolesNeeded: { type: Type.ARRAY, items: { type: Type.STRING } },
        businessPotentialSummary: { type: Type.STRING },
        validationExperiments: { type: Type.ARRAY, items: { type: Type.STRING } },
        agentCoordinationBrief: { type: Type.STRING },
      },
      required: [
        'executiveSummary',
        'sevenDaySprint',
        'collaboratorNeeds',
        'talentRolesNeeded',
        'businessPotentialSummary',
        'validationExperiments',
        'agentCoordinationBrief',
      ],
    },
  });

  if (!Array.isArray(data?.sevenDaySprint) || data.sevenDaySprint.length === 0) {
    throw new Error('Gemini did not return a 7-day sprint blueprint.');
  }

  const normalizedBlueprint: OpportunityBlueprint = {
    executiveSummary: String(data.executiveSummary || opp.proposed_innovation).trim(),
    sevenDaySprint: data.sevenDaySprint.slice(0, 7).map((t, idx) => ({
      day_number: idx + 1,
      day_title: String(t.day_title || `Day ${idx + 1}: Milestone`).trim(),
      content_format: String(t.content_format || 'Prototype / Validation').trim(),
      action_item: String(t.action_item || '').trim(),
      estimated_minutes: Math.max(15, Number(t.estimated_minutes) || 45),
      revenue_milestone: String(t.revenue_milestone || 'Validation step').trim(),
    })),
    collaboratorNeeds: Array.isArray(data.collaboratorNeeds) ? data.collaboratorNeeds.map(String) : [],
    talentRolesNeeded: Array.isArray(data.talentRolesNeeded) ? data.talentRolesNeeded.map(String) : [],
    businessPotentialSummary: String(data.businessPotentialSummary || ''),
    validationExperiments: Array.isArray(data.validationExperiments) ? data.validationExperiments.map(String) : [],
    agentCoordinationBrief: String(data.agentCoordinationBrief || ''),
  };

  db.prepare(
    `UPDATE genesis_opportunities
     SET blueprint_json = ?, status = CASE WHEN status = 'launched' THEN 'launched' ELSE 'approved' END
     WHERE id = ? AND workspace_key = ?`
  ).run(JSON.stringify(normalizedBlueprint), opportunityId, workspaceKey);

  const updatedRow = db
    .prepare('SELECT * FROM genesis_opportunities WHERE id = ?')
    .get(opportunityId) as Record<string, unknown>;

  return { opportunity: hydrateOpportunityRow(updatedRow), model };
}

export async function launchOpportunityWithConsent(params: {
  opportunityId: number;
  user?: AuthenticatedUser;
  assignToPlanner: boolean;
  discoverMarketplace: boolean;
  discoverTalent: boolean;
  prepareBusinessEvaluation: boolean;
  seedAiAgent: boolean;
}) {
  const workspaceKey = getWorkspaceKey(params.user);
  const row = db
    .prepare('SELECT * FROM genesis_opportunities WHERE id = ? AND workspace_key = ?')
    .get(params.opportunityId, workspaceKey) as Record<string, unknown> | undefined;

  if (!row) {
    throw new Error('Opportunity not found in this workspace.');
  }

  let opp = hydrateOpportunityRow(row);
  if (!opp.blueprint) {
    const generated = await createOpportunityBlueprint(params.opportunityId, params.user);
    opp = generated.opportunity;
  }

  const blueprint = opp.blueprint!;
  let assignedPlanId: number | null = opp.launched_plan_id;

  // 1. Optional permission-confirmed Planner integration
  if (params.assignToPlanner) {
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
            opp.title,
            opp.target_users,
            'Ecosystem Launch',
            opp.complexity_level,
            2500
          ).lastInsertRowid
      );
      planRow = { id: createdId };
    }

    db.transaction(() => {
      db.prepare('DELETE FROM planner_tasks WHERE plan_id = ?').run(planRow!.id);
      const ins = db.prepare(
        `INSERT INTO planner_tasks (plan_id, day_number, day_title, content_format, action_item, estimated_minutes, revenue_milestone, is_completed)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
      );
      for (const task of blueprint.sevenDaySprint) {
        ins.run(
          planRow!.id,
          task.day_number,
          task.day_title,
          task.content_format,
          task.action_item,
          task.estimated_minutes,
          task.revenue_milestone
        );
      }
    })();

    assignedPlanId = planRow.id;
  }

  // 2. Read-only Marketplace collaborator discovery (never auto-purchases or messages)
  const collaboratorMatches = params.discoverMarketplace
    ? (db
        .prepare(
          `SELECT s.id, s.name, s.category, s.location, s.description
           FROM shops s WHERE s.is_active = 1 LIMIT 6`
        )
        .all() as Array<{ id: number; name: string; category: string; location: string; description: string }>)
        .map((shop) => {
          const corpus = `${shop.name} ${shop.category} ${shop.description}`.toLowerCase();
          const matchedNeed =
            [...opp.required_skills, ...opp.required_resources, ...blueprint.collaboratorNeeds].find((k) =>
              k
                .toLowerCase()
                .split(/[^a-z0-9]+/)
                .some((tok) => tok.length > 3 && corpus.includes(tok))
            ) || 'Local ecosystem partner candidate';
          return { ...shop, matchedNeed };
        })
    : [];

  // 3. Read-only Jobs Hub talent discovery (never auto-contacts or auto-applies)
  const talentMatches = params.discoverTalent
    ? (db
        .prepare(
          `SELECT u.id, u.full_name, u.location, wp.headline, wp.hourly_rate_min, wp.preferred_work_type,
                  GROUP_CONCAT(sk.skill_name, ', ') as skills
           FROM users u
           JOIN worker_profiles wp ON wp.user_id = u.id
           LEFT JOIN skills sk ON sk.user_id = u.id
           GROUP BY u.id LIMIT 8`
        )
        .all() as Array<{
        id: number;
        full_name: string;
        location: string;
        headline: string;
        hourly_rate_min: number;
        preferred_work_type: string;
        skills: string | null;
      }>)
    : [];

  // 4. Business Hub potential evaluation summary
  const businessEvaluation = params.prepareBusinessEvaluation
    ? {
        estimatedCostRange: opp.estimated_cost_range,
        impactScore: opp.impact_score,
        technicalFeasibility: opp.technical_feasibility,
        summary: blueprint.businessPotentialSummary,
        risks: opp.risks,
      }
    : null;

  // 5. Optional AI Agent coordination handoff (explicitly confirmed by user)
  if (params.seedAiAgent) {
    const sessionKey = params.user ? `user_${params.user.id}` : 'guest_default';
    db.prepare(
      `INSERT INTO ai_conversations (user_id, session_key, agent_mode, role, content, db_context_summary, model_used)
       VALUES (?, ?, 'planner', 'assistant', ?, 'Opportunity Genesis Handoff', 'genesis-engine')`
    ).run(
      params.user?.id ?? null,
      sessionKey,
      `**Launched Opportunity Blueprint: ${opp.title}**\n\n${blueprint.executiveSummary}\n\n**Next Coordination Steps:**\n${blueprint.agentCoordinationBrief}`
    );
  }

  db.prepare(
    `UPDATE genesis_opportunities
     SET status = 'launched', launched_plan_id = COALESCE(?, launched_plan_id)
     WHERE id = ? AND workspace_key = ?`
  ).run(assignedPlanId, params.opportunityId, workspaceKey);

  const updatedRow = db
    .prepare('SELECT * FROM genesis_opportunities WHERE id = ?')
    .get(params.opportunityId) as Record<string, unknown>;

  return {
    opportunity: hydrateOpportunityRow(updatedRow),
    actionsExecuted: {
      assignedToPlanner: params.assignToPlanner,
      assignedPlanId,
      collaboratorMatches,
      talentMatches,
      businessEvaluation,
      seededAiAgent: params.seedAiAgent,
    },
  };
}
