export interface User {
  id: number;
  email: string;
  full_name: string;
  phone: string;
  location: string;
  roles: string[];
}

export interface PlannerPlan {
  id: number;
  user_id: number | null;
  workspace_key: string;
  skill: string;
  audience: string;
  platform: string;
  experience: string;
  income_goal: number;
  theme_preference: 'light' | 'dark';
  updated_at: string;
}

export interface PlannerTask {
  id: number;
  plan_id: number;
  day_number: number;
  day_title: string;
  content_format: string;
  action_item: string;
  estimated_minutes: number;
  revenue_milestone: string;
  is_completed: number;
}

export interface PlannerAiInsights {
  growthInsights: string;
  incomeSuggestions: string;
  careerRecommendations: string;
  firstMoveGuidance: string;
}

export interface Shop {
  id: number;
  owner_user_id: number;
  owner_name?: string;
  name: string;
  category: string;
  description: string;
  location: string;
  address: string;
  phone: string;
  hours: string;
  image_url: string;
  is_active: number;
  product_count?: number;
  service_count?: number;
  open_job_count?: number;
}

export interface Product {
  id: number;
  shop_id: number;
  shop_name?: string;
  shop_location?: string;
  name: string;
  category: string;
  description: string;
  price: number;
  stock: number;
  unit: string;
  is_available: number;
}

export interface ServiceItem {
  id: number;
  shop_id: number;
  shop_name?: string;
  shop_location?: string;
  name: string;
  category: string;
  description: string;
  price: number;
  duration_minutes: number;
  is_available: number;
}

export interface OrderItem {
  id: number;
  order_id: number;
  item_type: 'product' | 'service';
  item_id: number;
  item_name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export interface Order {
  id: number;
  customer_user_id: number;
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  shop_id: number;
  shop_name?: string;
  shop_location?: string;
  status: 'pending' | 'accepted' | 'preparing' | 'ready' | 'completed' | 'rejected' | 'cancelled';
  total_amount: number;
  notes: string;
  delivery_address: string;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
}

export interface WorkerProfile {
  user_id: number;
  headline: string;
  experience_years: number;
  experience_summary: string;
  availability_days: string;
  availability_hours: string;
  preferred_work_type: 'on-site' | 'remote' | 'hybrid' | 'flexible';
  preferred_location: string;
  hourly_rate_min: number;
  bio: string;
}

export interface SkillItem {
  id?: number;
  skill_name: string;
  proficiency: 'beginner' | 'intermediate' | 'advanced';
}

export interface JobPosting {
  id: number;
  shop_id: number;
  owner_user_id: number;
  shop_name?: string;
  shop_category?: string;
  shop_image_url?: string;
  title: string;
  description: string;
  pay_rate: number;
  pay_unit: 'hourly' | 'daily' | 'project';
  timings: string;
  requirements: string;
  required_skills: string;
  location: string;
  work_type: 'on-site' | 'remote' | 'hybrid';
  status: 'open' | 'paused' | 'filled' | 'closed';
  created_at: string;
}

export interface JobMatchResult {
  job: JobPosting;
  matchScore: number;
  matchedSkills: string[];
  matchFactors: string[];
  aiExplanation: string;
}

export interface JobApplication {
  id: number;
  job_id: number;
  worker_user_id: number;
  job_title?: string;
  shop_id?: number;
  shop_name?: string;
  pay_rate?: number;
  pay_unit?: string;
  timings?: string;
  job_timings?: string;
  location?: string;
  work_type?: string;
  cover_note: string;
  availability_note: string;
  status: 'submitted' | 'shortlisted' | 'accepted' | 'rejected';
  owner_notes: string;
  worker_name?: string;
  worker_email?: string;
  worker_location?: string;
  worker_headline?: string;
  experience_years?: number;
  experience_summary?: string;
  availability_days?: string;
  availability_hours?: string;
  preferred_work_type?: string;
  worker_skills?: string | null;
  created_at: string;
  updated_at: string;
}

export interface WorkSchedule {
  id: number;
  job_id: number;
  application_id: number;
  worker_user_id: number;
  worker_name?: string;
  worker_email?: string;
  shop_id: number;
  shop_name?: string;
  shop_address?: string;
  shift_day: string;
  shift_time: string;
  role_title: string;
  status: 'scheduled' | 'completed' | 'cancelled';
}

export interface NotificationItem {
  id: number;
  user_id: number;
  type: string;
  title: string;
  message: string;
  related_entity_type: string;
  related_entity_id: number | null;
  is_read: number;
  created_at: string;
}

export interface AiStatus {
  reachable: boolean;
  configuredModel: string;
  keyConfigured: boolean;
  error?: string;
}

export interface GroundedRecord {
  kind: 'shop' | 'product' | 'service' | 'job' | 'order' | 'worker';
  id: number;
  title: string;
  subtitle: string;
  meta: string;
}

export interface AiChatResponse {
  reply: string;
  provider: 'gemini';
  model: string;
  groundedRecords: GroundedRecord[];
  dbContextSummary: string;
}

export interface AiHistoryMessage {
  id: number;
  agent_mode: string;
  role: 'user' | 'assistant';
  content: string;
  db_context_summary: string;
  model_used: string;
  created_at: string;
}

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

export interface SkillResourceAnalysis {
  permissionGranted: boolean;
  activeSkills: string[];
  underutilizedSkills: string[];
  complementaryPairs: Array<{ pair: string; rationale: string }>;
  resourceConstraints: string[];
  plannerSkill: string | null;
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

export interface GenesisLaunchResult {
  opportunity: GenesisOpportunity;
  actionsExecuted: {
    assignedToPlanner: boolean;
    assignedPlanId: number | null;
    collaboratorMatches: Array<{
      id: number;
      name: string;
      category: string;
      location: string;
      description: string;
      matchedNeed: string;
    }>;
    talentMatches: Array<{
      id: number;
      full_name: string;
      location: string;
      headline: string;
      hourly_rate_min: number;
      preferred_work_type: string;
      skills: string | null;
    }>;
    businessEvaluation: {
      estimatedCostRange: string;
      impactScore: number;
      technicalFeasibility: number;
      summary: string;
      risks: string[];
    } | null;
    seededAiAgent: boolean;
  };
}

// ENGINE 2: AI SKILL-TO-REALITY ENGINE TYPES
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

export interface RealityIntegrateResult {
  challenge: RealityChallenge;
  plannerSynced: boolean;
  planId: number | null;
  marketplaceMatches: Array<{
    id: number;
    name: string;
    category: string;
    location: string;
    description: string;
    testbedAngle: string;
  }>;
  jobMatches: Array<{
    id: number;
    title: string;
    pay_rate: number;
    pay_unit: string;
    required_skills: string;
    location: string;
    shop_name: string;
  }>;
  syncedWorkerSkills: boolean;
  businessPackageBrief: {
    suggestedOfferTitle: string;
    targetSkills: string[];
    deliverableSpec: string;
    suggestedPricingTier: string;
  } | null;
  seededAiAgent: boolean;
}

export interface ExchangeGenesisOpportunitySummary {
  id: number;
  title: string;
  problem_solved: string;
  proposed_innovation: string;
  required_skills: string[];
  mode: 'standard' | 'counterfactual';
}

export interface ExchangeRealityVerifiedSkillSummary {
  skill_name: string;
  xp: number;
  mastery_level: RealityMasteryLevel;
  avg_evaluation_score: number;
}

