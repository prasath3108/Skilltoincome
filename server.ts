import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { ThinkingLevel, Type } from '@google/genai';
import {
  createAuthMiddleware,
  hashPassword,
  signToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import { createNotification, db, getUserWithRoles, initDatabase } from './server/db.ts';
import { checkGeminiStatus, generateGeminiJson } from './server/gemini.ts';
import { loadWorkerMatchInput, matchJobsForWorker } from './server/jobMatcher.ts';
import { runEcosystemAiAgent, type AgentMode } from './server/aiAgent.ts';
import {
  addProblem,
  addResource,
  createOpportunityBlueprint,
  getGenesisOverview,
  getWorkspaceKey,
  launchOpportunityWithConsent,
  removeResource,
  runOpportunityGenesisEngine,
  updatePermissions,
} from './server/genesisEngine.ts';
import {
  evaluateChallengeSubmission,
  generateRealityChallenges,
  getRealityOverview,
  getRealityWorkspaceKey,
  integrateChallengeWithPlatform,
  toggleChallengeMilestone,
  updatePortfolioVisibility,
} from './server/realityEngine.ts';

initDatabase();

const app = express();
app.use(express.json({ limit: '1mb' }));

const requireAuth = createAuthMiddleware(getUserWithRoles, true);
const optionalAuth = createAuthMiddleware(getUserWithRoles, false);

// Helper: initial 7-day planner seed builder for newly created user workspaces
function buildSevenDayPlanTasks(params: {
  skill: string;
  audience: string;
  platform: string;
  experience: string;
  incomeGoal: number;
}): Array<{
  day_number: number;
  day_title: string;
  content_format: string;
  action_item: string;
  estimated_minutes: number;
  revenue_milestone: string;
}> {
  const skill = params.skill.trim() || 'Digital Craft';
  const audience = params.audience.trim() || 'Local Small Businesses';
  const platform = params.platform.trim() || 'Instagram';
  const experience = params.experience.trim() || 'Intermediate';
  const weeklyTarget = Math.max(100, Math.round(params.incomeGoal / 4));

  return [
    {
      day_number: 1,
      day_title: `Day 1: Define ${skill} Offer`,
      content_format: `${platform} Carousel / Intro Post`,
      action_item: `Package your ${skill} skill into a clear starter offer priced for ${audience} and publish a problem-to-outcome overview on ${platform}.`,
      estimated_minutes: 45,
      revenue_milestone: 'Starter offer published',
    },
    {
      day_number: 2,
      day_title: 'Day 2: Build Fast Proof Sample',
      content_format: 'Short Demo Video (45s)',
      action_item: `Create a tangible 45-second before/after walkthrough showing ${skill} solving a real bottleneck for ${audience}.`,
      estimated_minutes: 50,
      revenue_milestone: 'Portfolio proof live',
    },
    {
      day_number: 3,
      day_title: 'Day 3: Local Ecosystem Outreach',
      content_format: 'Direct Pitch + Shop Visit',
      action_item: `Reach out to 5 shops in the Ecosystem Marketplace offering a tailored ${skill} sprint or applying to matching part-time roles.`,
      estimated_minutes: 60,
      revenue_milestone: '2–3 warm lead replies',
    },
    {
      day_number: 4,
      day_title: 'Day 4: Authority Breakdown',
      content_format: `${platform} Checklist Post`,
      action_item: `Share 5 common mistakes ${audience} make and explain how your ${experience} approach fixes them cleanly.`,
      estimated_minutes: 40,
      revenue_milestone: 'Inbound profile engagement',
    },
    {
      day_number: 5,
      day_title: 'Day 5: Retainer & Shift Anchor',
      content_format: 'Service Bundle / Application',
      action_item: `Combine your freelance ${skill} package with a steady part-time shift from the Jobs Hub to stabilize your weekly cashflow.`,
      estimated_minutes: 45,
      revenue_milestone: `Target $${Math.round(weeklyTarget * 0.6)} anchored`,
    },
    {
      day_number: 6,
      day_title: 'Day 6: Behind-the-Scenes Case',
      content_format: 'Story / Mini Case Study',
      action_item: `Walk followers on ${platform} through your real workflow, turnaround time, and measurable result from a sample project.`,
      estimated_minutes: 35,
      revenue_milestone: 'Discovery calls booked',
    },
    {
      day_number: 7,
      day_title: 'Day 7: Follow-Up & Weekly Close',
      content_format: 'Pipeline Review & Offer CTA',
      action_item: `Follow up with every warm contact, log completed deliverables, and lock in bookings toward your $${weeklyTarget}/week target.`,
      estimated_minutes: 45,
      revenue_milestone: `$${weeklyTarget} weekly goal checkpoint`,
    },
  ];
}

// ============================================================================
// HEALTH & GEMINI AI STATUS
// ============================================================================
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.get('/api/ai/status', async (req, res) => {
  const forceProbe = req.query.probe === '1';
  const status = await checkGeminiStatus(forceProbe);
  res.json(status);
});

// ============================================================================
// AUTHENTICATION & UNIFIED ROLE PROFILE
// ============================================================================
app.post('/api/auth/register', (req, res) => {
  const { email, password, fullName, phone = '', location = '', roles } = req.body as {
    email?: string;
    password?: string;
    fullName?: string;
    phone?: string;
    location?: string;
    roles?: string[];
  };

  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanName = (fullName || '').trim();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (!password || password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }
  if (!cleanName) {
    res.status(400).json({ error: 'Full name is required.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const validRoles = new Set(['customer', 'worker', 'business_owner']);
  const selectedRoles = Array.isArray(roles)
    ? roles.filter((r) => validRoles.has(r))
    : ['customer', 'worker'];
  if (selectedRoles.length === 0) selectedRoles.push('customer', 'worker');

  const passwordHash = hashPassword(password);

  const tx = db.transaction(() => {
    const userId = Number(
      db
        .prepare('INSERT INTO users (email, password_hash, full_name, phone, location) VALUES (?, ?, ?, ?, ?)')
        .run(cleanEmail, passwordHash, cleanName, phone.trim(), location.trim()).lastInsertRowid
    );

    const insertRole = db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, ?)');
    for (const r of selectedRoles) {
      insertRole.run(userId, r);
    }

    if (selectedRoles.includes('customer')) {
      db.prepare(
        'INSERT OR IGNORE INTO customer_profiles (user_id, preferred_location) VALUES (?, ?)'
      ).run(userId, location.trim());
    }
    if (selectedRoles.includes('worker')) {
      db.prepare(
        'INSERT OR IGNORE INTO worker_profiles (user_id, preferred_location) VALUES (?, ?)'
      ).run(userId, location.trim());
    }
    if (selectedRoles.includes('business_owner')) {
      db.prepare(
        'INSERT OR IGNORE INTO business_profiles (user_id, business_name) VALUES (?, ?)'
      ).run(userId, `${cleanName}'s Business`);
    }

    return userId;
  });

  const userId = tx();
  const user = getUserWithRoles(userId);
  if (!user) {
    res.status(500).json({ error: 'Failed to create user profile.' });
    return;
  }

  const token = signToken(user.id, user.email);
  res.status(201).json({ token, user });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const row = db
    .prepare('SELECT id, password_hash FROM users WHERE email = ?')
    .get(cleanEmail) as { id: number; password_hash: string } | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const user = getUserWithRoles(row.id);
  if (!user) {
    res.status(401).json({ error: 'Account unavailable.' });
    return;
  }

  const token = signToken(user.id, user.email);
  res.json({ token, user });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const customerProfile = db
    .prepare('SELECT * FROM customer_profiles WHERE user_id = ?')
    .get(user.id);
  const businessProfile = db
    .prepare('SELECT * FROM business_profiles WHERE user_id = ?')
    .get(user.id);
  const workerProfile = db
    .prepare('SELECT * FROM worker_profiles WHERE user_id = ?')
    .get(user.id);
  const skills = db
    .prepare('SELECT id, skill_name, proficiency FROM skills WHERE user_id = ? ORDER BY id ASC')
    .all(user.id);

  res.json({
    user,
    customerProfile: customerProfile || null,
    businessProfile: businessProfile || null,
    workerProfile: workerProfile || null,
    skills,
  });
});

app.post('/api/auth/roles/enable', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { role } = req.body as { role?: string };
  if (!role || !['customer', 'worker', 'business_owner'].includes(role)) {
    res.status(400).json({ error: 'Invalid role requested.' });
    return;
  }

  db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, ?)').run(user.id, role);
  if (role === 'customer') {
    db.prepare('INSERT OR IGNORE INTO customer_profiles (user_id, preferred_location) VALUES (?, ?)').run(
      user.id,
      user.location
    );
  } else if (role === 'worker') {
    db.prepare('INSERT OR IGNORE INTO worker_profiles (user_id, preferred_location) VALUES (?, ?)').run(
      user.id,
      user.location
    );
  } else if (role === 'business_owner') {
    db.prepare('INSERT OR IGNORE INTO business_profiles (user_id, business_name) VALUES (?, ?)').run(
      user.id,
      `${user.full_name}'s Shop`
    );
  }

  const updated = getUserWithRoles(user.id);
  res.json({ user: updated });
});

app.put('/api/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { fullName, phone, location, preferredLocation, interests, deliveryAddress, businessName, ownerBio } =
    req.body as {
      fullName?: string;
      phone?: string;
      location?: string;
      preferredLocation?: string;
      interests?: string;
      deliveryAddress?: string;
      businessName?: string;
      ownerBio?: string;
    };

  if (fullName !== undefined || phone !== undefined || location !== undefined) {
    db.prepare(
      `UPDATE users SET
        full_name = COALESCE(NULLIF(?, ''), full_name),
        phone = COALESCE(?, phone),
        location = COALESCE(?, location)
       WHERE id = ?`
    ).run(fullName?.trim() ?? '', phone ?? user.phone, location ?? user.location, user.id);
  }

  if (preferredLocation !== undefined || interests !== undefined || deliveryAddress !== undefined) {
    db.prepare(
      `INSERT INTO customer_profiles (user_id, preferred_location, interests, delivery_address, updated_at)
       VALUES (?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET
         preferred_location = excluded.preferred_location,
         interests = excluded.interests,
         delivery_address = excluded.delivery_address,
         updated_at = datetime('now')`
    ).run(user.id, preferredLocation ?? user.location, interests ?? '', deliveryAddress ?? '');
  }

  if (businessName !== undefined || ownerBio !== undefined) {
    db.prepare(
      `INSERT INTO business_profiles (user_id, business_name, owner_bio, updated_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET
         business_name = excluded.business_name,
         owner_bio = excluded.owner_bio,
         updated_at = datetime('now')`
    ).run(user.id, businessName ?? '', ownerBio ?? '');
  }

  res.json({ user: getUserWithRoles(user.id) });
});

// ============================================================================
// SKILL TO INCOME PLANNER (PERSISTED IN SQLITE)
// ============================================================================
interface PlannerPlanRow {
  id: number;
  user_id: number | null;
  workspace_key: string;
  skill: string;
  audience: string;
  platform: string;
  experience: string;
  income_goal: number;
  theme_preference: string;
  updated_at: string;
}

function getOrCreatePlannerPlan(userId: number | null) {
  const workspaceKey = userId ? `user_${userId}` : 'default';
  let plan = db
    .prepare('SELECT * FROM planner_plans WHERE workspace_key = ?')
    .get(workspaceKey) as PlannerPlanRow | undefined;

  if (!plan && userId) {
    // Copy from default workspace for seamless onboarding
    const defaultPlan = db
      .prepare('SELECT * FROM planner_plans WHERE workspace_key = ?')
      .get('default') as PlannerPlanRow | undefined;

    const skill = defaultPlan?.skill || 'Canva & Social Media Design';
    const audience = defaultPlan?.audience || 'Local cafes & small businesses';
    const platform = defaultPlan?.platform || 'Instagram';
    const experience = defaultPlan?.experience || 'Intermediate (1-3 years)';
    const incomeGoal = defaultPlan?.income_goal || 2000;
    const theme = defaultPlan?.theme_preference || 'light';

    const newPlanId = Number(
      db
        .prepare(
          `INSERT INTO planner_plans (user_id, workspace_key, skill, audience, platform, experience, income_goal, theme_preference)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(userId, workspaceKey, skill, audience, platform, experience, incomeGoal, theme).lastInsertRowid
    );

    const tasks = buildSevenDayPlanTasks({ skill, audience, platform, experience, incomeGoal });
    const insertTask = db.prepare(
      `INSERT INTO planner_tasks (plan_id, day_number, day_title, content_format, action_item, estimated_minutes, revenue_milestone, is_completed)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
    );
    for (const t of tasks) {
      insertTask.run(newPlanId, t.day_number, t.day_title, t.content_format, t.action_item, t.estimated_minutes, t.revenue_milestone);
    }

    plan = db.prepare('SELECT * FROM planner_plans WHERE id = ?').get(newPlanId) as PlannerPlanRow | undefined;
  }

  const tasks = plan
    ? db
        .prepare('SELECT * FROM planner_tasks WHERE plan_id = ? ORDER BY day_number ASC, id ASC')
        .all(plan.id)
    : [];

  let aiInsights: {
    growthInsights: string;
    incomeSuggestions: string;
    careerRecommendations: string;
    firstMoveGuidance: string;
  } | null = null;

  if (plan) {
    const insightRow = db
      .prepare(
        `SELECT content FROM ai_conversations
         WHERE session_key = ? AND agent_mode = 'planner' AND role = 'assistant'
         ORDER BY id DESC LIMIT 1`
      )
      .get(`planner_insights_${plan.workspace_key}`) as { content: string } | undefined;
    if (insightRow?.content) {
      try {
        aiInsights = JSON.parse(insightRow.content);
      } catch {
        aiInsights = null;
      }
    }
  }

  return { plan, tasks, aiInsights };
}

app.get('/api/planner', optionalAuth, (req: AuthenticatedRequest, res) => {
  const data = getOrCreatePlannerPlan(req.user?.id ?? null);
  res.json(data);
});

app.put('/api/planner', optionalAuth, (req: AuthenticatedRequest, res) => {
  const { skill, audience, platform, experience, incomeGoal, themePreference } = req.body as {
    skill?: string;
    audience?: string;
    platform?: string;
    experience?: string;
    incomeGoal?: number;
    themePreference?: string;
  };

  const { plan } = getOrCreatePlannerPlan(req.user?.id ?? null);
  if (!plan) {
    res.status(500).json({ error: 'Planner record unavailable.' });
    return;
  }

  db.prepare(
    `UPDATE planner_plans SET
       skill = ?,
       audience = ?,
       platform = ?,
       experience = ?,
       income_goal = ?,
       theme_preference = ?,
       updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    (skill ?? plan.skill).trim(),
    (audience ?? plan.audience).trim(),
    (platform ?? plan.platform).trim(),
    (experience ?? plan.experience).trim(),
    Number(incomeGoal ?? plan.income_goal) || 1500,
    themePreference === 'dark' ? 'dark' : themePreference === 'light' ? 'light' : plan.theme_preference,
    plan.id
  );

  res.json(getOrCreatePlannerPlan(req.user?.id ?? null));
});

app.post('/api/planner/generate', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const { skill, audience, platform, experience, incomeGoal } = req.body as {
    skill?: string;
    audience?: string;
    platform?: string;
    experience?: string;
    incomeGoal?: number;
  };

  const { plan } = getOrCreatePlannerPlan(req.user?.id ?? null);
  if (!plan) {
    res.status(500).json({ error: 'Planner record unavailable.' });
    return;
  }

  const nextSkill = (skill ?? plan.skill).trim() || 'Digital Services';
  const nextAudience = (audience ?? plan.audience).trim() || 'Local Small Businesses';
  const nextPlatform = (platform ?? plan.platform).trim() || 'Instagram';
  const nextExperience = (experience ?? plan.experience).trim() || 'Intermediate';
  const nextGoal = Math.max(100, Number(incomeGoal ?? plan.income_goal) || 1500);

  db.prepare(
    `UPDATE planner_plans SET
       skill = ?, audience = ?, platform = ?, experience = ?, income_goal = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(nextSkill, nextAudience, nextPlatform, nextExperience, nextGoal, plan.id);

  // Gather user's worker profile (skills, projects/experience, salary expectations, preferred work types) + real open local jobs
  const workerContext = req.user ? loadWorkerMatchInput(req.user.id) : null;
  const openJobs = db
    .prepare(
      `SELECT j.id, j.title, j.pay_rate, j.pay_unit, j.required_skills, j.work_type, j.location, s.name as shop_name
       FROM job_postings j JOIN shops s ON s.id = j.shop_id
       WHERE j.status = 'open' LIMIT 10`
    )
    .all();

  const prompt = JSON.stringify({
    plannerInputs: {
      skill: nextSkill,
      targetAudience: nextAudience,
      preferredPlatform: nextPlatform,
      experienceLevel: nextExperience,
      monthlyIncomeGoalUSD: nextGoal,
    },
    workerProfileContext: workerContext
      ? {
          savedSkills: workerContext.skills,
          projectsAndExperience: workerContext.experienceSummary,
          experienceYears: workerContext.experienceYears,
          salaryExpectationHourlyMin: workerContext.hourlyRateMin,
          preferredWorkType: workerContext.preferredWorkType,
          preferredLocation: workerContext.preferredLocation,
          availability: `${workerContext.availabilityDays} (${workerContext.availabilityHours})`,
        }
      : null,
    realOpenLocalJobs: openJobs,
  });

  try {
    const { data, model } = await generateGeminiJson<{
      tasks: Array<{
        day_number: number;
        day_title: string;
        content_format: string;
        action_item: string;
        estimated_minutes: number;
        revenue_milestone: string;
      }>;
      growthInsights: string;
      incomeSuggestions: string;
      careerRecommendations: string;
      firstMoveGuidance: string;
    }>({
      systemInstruction: `You are an expert Skill-to-Income & Career Strategist AI.
Generate a bespoke, high-impact 7-day execution plan plus dynamic growth insights, income suggestions, career recommendations, and first-move guidance.
Tailor every recommendation to the user's specific skill, projects/experience, salary/income goals, preferred platform, and any matching real local jobs in the database (never invent job names or companies not in realOpenLocalJobs).`,
      contents: prompt,
      thinkingLevel: ThinkingLevel.LOW,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          tasks: {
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
          growthInsights: {
            type: Type.STRING,
            description: '2-3 concise sentences on positioning, channel leverage, and weekly conversion math.',
          },
          incomeSuggestions: {
            type: Type.STRING,
            description: '2-3 concrete pricing, service package, and part-time income stream suggestions.',
          },
          careerRecommendations: {
            type: Type.STRING,
            description: '2 sentences recommending career paths or real local jobs from realOpenLocalJobs.',
          },
          firstMoveGuidance: {
            type: Type.STRING,
            description: '1-2 concrete first-move actions to complete within the next 60 minutes.',
          },
        },
        required: [
          'tasks',
          'growthInsights',
          'incomeSuggestions',
          'careerRecommendations',
          'firstMoveGuidance',
        ],
      },
    });

    if (!Array.isArray(data.tasks) || data.tasks.length === 0) {
      throw new Error('Gemini did not return 7-day planner tasks.');
    }

    const normalizedTasks = data.tasks.slice(0, 7).map((item, idx) => ({
      day_number: idx + 1,
      day_title: String(item.day_title || `Day ${idx + 1}: Action Step`).trim(),
      content_format: String(item.content_format || `${nextPlatform} Post`).trim(),
      action_item: String(item.action_item || '').trim(),
      estimated_minutes: Math.max(15, Number(item.estimated_minutes) || 45),
      revenue_milestone: String(item.revenue_milestone || 'Milestone').trim(),
    }));

    const insightsPayload = {
      growthInsights: data.growthInsights?.trim() || '',
      incomeSuggestions: data.incomeSuggestions?.trim() || '',
      careerRecommendations: data.careerRecommendations?.trim() || '',
      firstMoveGuidance: data.firstMoveGuidance?.trim() || '',
    };

    db.transaction(() => {
      db.prepare('DELETE FROM planner_tasks WHERE plan_id = ?').run(plan.id);
      const ins = db.prepare(
        `INSERT INTO planner_tasks (plan_id, day_number, day_title, content_format, action_item, estimated_minutes, revenue_milestone, is_completed)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
      );
      for (const t of normalizedTasks) {
        ins.run(
          plan.id,
          t.day_number,
          t.day_title,
          t.content_format,
          t.action_item,
          t.estimated_minutes,
          t.revenue_milestone
        );
      }

      db.prepare(
        `INSERT INTO ai_conversations (user_id, session_key, agent_mode, role, content, db_context_summary, model_used)
         VALUES (?, ?, 'planner', 'assistant', ?, 'planner_insights', ?)`
      ).run(
        req.user?.id ?? null,
        `planner_insights_${plan.workspace_key}`,
        JSON.stringify(insightsPayload),
        `gemini:${model}`
      );
    })();

    const updated = getOrCreatePlannerPlan(req.user?.id ?? null);
    res.json({ ...updated, provider: 'gemini', model });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Unable to generate AI plan with Gemini.',
    });
  }
});

app.patch('/api/planner/tasks/:taskId', optionalAuth, (req: AuthenticatedRequest, res) => {
  const taskId = Number(req.params.taskId);
  const { isCompleted, actionItem } = req.body as { isCompleted?: boolean; actionItem?: string };
  const { plan } = getOrCreatePlannerPlan(req.user?.id ?? null);
  if (!plan) {
    res.status(404).json({ error: 'Planner not found.' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM planner_tasks WHERE id = ? AND plan_id = ?')
    .get(taskId, plan.id);
  if (!existing) {
    res.status(404).json({ error: 'Task not found in active plan.' });
    return;
  }

  if (typeof isCompleted === 'boolean') {
    db.prepare('UPDATE planner_tasks SET is_completed = ? WHERE id = ?').run(isCompleted ? 1 : 0, taskId);
  }
  if (typeof actionItem === 'string' && actionItem.trim()) {
    db.prepare('UPDATE planner_tasks SET action_item = ? WHERE id = ?').run(actionItem.trim(), taskId);
  }

  res.json(getOrCreatePlannerPlan(req.user?.id ?? null));
});

// ============================================================================
// MARKETPLACE (CUSTOMER DISCOVERY, CATALOG SEARCH & ORDERS)
// ============================================================================
app.get('/api/shops', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const location = typeof req.query.location === 'string' ? req.query.location.trim() : '';

  let sql = `
    SELECT s.*,
      u.full_name as owner_name,
      (SELECT COUNT(*) FROM products p WHERE p.shop_id = s.id AND p.is_available = 1) as product_count,
      (SELECT COUNT(*) FROM services sv WHERE sv.shop_id = s.id AND sv.is_available = 1) as service_count,
      (SELECT COUNT(*) FROM job_postings j WHERE j.shop_id = s.id AND j.status = 'open') as open_job_count
    FROM shops s
    JOIN users u ON u.id = s.owner_user_id
    WHERE s.is_active = 1
  `;
  const params: Array<string | number> = [];

  if (q) {
    sql += ` AND (LOWER(s.name) LIKE ? OR LOWER(s.description) LIKE ? OR LOWER(s.category) LIKE ? OR LOWER(s.location) LIKE ?)`;
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (category && category !== 'All') {
    sql += ` AND s.category = ?`;
    params.push(category);
  }
  if (location && location !== 'All') {
    sql += ` AND s.location = ?`;
    params.push(location);
  }

  sql += ` ORDER BY s.id ASC`;
  const shops = db.prepare(sql).all(...params);
  res.json({ shops });
});

app.get('/api/catalog/search', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const type = typeof req.query.type === 'string' ? req.query.type : 'all';

  const like = `%${q}%`;
  const products =
    type === 'service'
      ? []
      : db
          .prepare(
            `SELECT p.*, s.name as shop_name, s.location as shop_location, s.image_url as shop_image_url
             FROM products p
             JOIN shops s ON s.id = p.shop_id
             WHERE p.is_available = 1 AND s.is_active = 1
               AND (? = '' OR LOWER(p.name) LIKE ? OR LOWER(p.description) LIKE ? OR LOWER(p.category) LIKE ? OR LOWER(s.name) LIKE ?)
             ORDER BY p.id DESC`
          )
          .all(q, like, like, like, like);

  const services =
    type === 'product'
      ? []
      : db
          .prepare(
            `SELECT sv.*, s.name as shop_name, s.location as shop_location, s.image_url as shop_image_url
             FROM services sv
             JOIN shops s ON s.id = sv.shop_id
             WHERE sv.is_available = 1 AND s.is_active = 1
               AND (? = '' OR LOWER(sv.name) LIKE ? OR LOWER(sv.description) LIKE ? OR LOWER(sv.category) LIKE ? OR LOWER(s.name) LIKE ?)
             ORDER BY sv.id DESC`
          )
          .all(q, like, like, like, like);

  res.json({ products, services });
});

app.get('/api/shops/:shopId', (req, res) => {
  const shopId = Number(req.params.shopId);
  const shop = db
    .prepare(
      `SELECT s.*, u.full_name as owner_name
       FROM shops s JOIN users u ON u.id = s.owner_user_id
       WHERE s.id = ? AND s.is_active = 1`
    )
    .get(shopId);

  if (!shop) {
    res.status(404).json({ error: 'Shop not found.' });
    return;
  }

  const products = db
    .prepare('SELECT * FROM products WHERE shop_id = ? AND is_available = 1 ORDER BY id ASC')
    .all(shopId);
  const services = db
    .prepare('SELECT * FROM services WHERE shop_id = ? AND is_available = 1 ORDER BY id ASC')
    .all(shopId);
  const jobs = db
    .prepare("SELECT * FROM job_postings WHERE shop_id = ? AND status = 'open' ORDER BY id DESC")
    .all(shopId);

  res.json({ shop, products, services, jobs });
});

app.post('/api/orders', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { shopId, items, notes = '', deliveryAddress = '' } = req.body as {
    shopId?: number;
    items?: Array<{ itemType: 'product' | 'service'; itemId: number; quantity: number }>;
    notes?: string;
    deliveryAddress?: string;
  };

  if (!shopId || !Array.isArray(items) || items.length === 0) {
    res.status(400).json({ error: 'Shop and at least one item are required to place an order.' });
    return;
  }

  const shop = db
    .prepare('SELECT id, name, owner_user_id FROM shops WHERE id = ? AND is_active = 1')
    .get(Number(shopId)) as { id: number; name: string; owner_user_id: number } | undefined;

  if (!shop) {
    res.status(404).json({ error: 'Selected shop not found.' });
    return;
  }

  try {
    const orderId = db.transaction(() => {
      db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, ?)').run(user.id, 'customer');

      let totalAmount = 0;
      const verifiedItems: Array<{
        itemType: 'product' | 'service';
        itemId: number;
        itemName: string;
        quantity: number;
        unitPrice: number;
        subtotal: number;
      }> = [];

      for (const reqItem of items) {
        const qty = Math.max(1, Math.floor(Number(reqItem.quantity) || 1));
        if (reqItem.itemType === 'product') {
          const prod = db
            .prepare('SELECT id, name, price, stock, is_available FROM products WHERE id = ? AND shop_id = ?')
            .get(Number(reqItem.itemId), shop.id) as
            | { id: number; name: string; price: number; stock: number; is_available: number }
            | undefined;

          if (!prod || !prod.is_available) {
            throw new Error('One or more selected products are unavailable.');
          }
          if (prod.stock < qty) {
            throw new Error(`Insufficient stock for "${prod.name}" (${prod.stock} left).`);
          }
          db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(qty, prod.id);
          const subtotal = Number((prod.price * qty).toFixed(2));
          totalAmount += subtotal;
          verifiedItems.push({
            itemType: 'product',
            itemId: prod.id,
            itemName: prod.name,
            quantity: qty,
            unitPrice: prod.price,
            subtotal,
          });
        } else {
          const svc = db
            .prepare('SELECT id, name, price, is_available FROM services WHERE id = ? AND shop_id = ?')
            .get(Number(reqItem.itemId), shop.id) as
            | { id: number; name: string; price: number; is_available: number }
            | undefined;
          if (!svc || !svc.is_available) {
            throw new Error('One or more selected services are unavailable.');
          }
          const subtotal = Number((svc.price * qty).toFixed(2));
          totalAmount += subtotal;
          verifiedItems.push({
            itemType: 'service',
            itemId: svc.id,
            itemName: svc.name,
            quantity: qty,
            unitPrice: svc.price,
            subtotal,
          });
        }
      }

      const newOrderId = Number(
        db
          .prepare(
            `INSERT INTO orders (customer_user_id, shop_id, status, total_amount, notes, delivery_address)
             VALUES (?, ?, 'pending', ?, ?, ?)`
          )
          .run(user.id, shop.id, Number(totalAmount.toFixed(2)), notes.trim(), deliveryAddress.trim()).lastInsertRowid
      );

      const insItem = db.prepare(
        `INSERT INTO order_items (order_id, item_type, item_id, item_name, quantity, unit_price, subtotal)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const vi of verifiedItems) {
        insItem.run(newOrderId, vi.itemType, vi.itemId, vi.itemName, vi.quantity, vi.unitPrice, vi.subtotal);
      }

      createNotification(
        shop.owner_user_id,
        'new_order',
        'New Customer Order',
        `${user.full_name} placed Order #${newOrderId} ($${totalAmount.toFixed(2)}) at ${shop.name}.`,
        'order',
        newOrderId
      );

      return newOrderId;
    })();

    const createdOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
    const createdItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
    res.status(201).json({ order: createdOrder, items: createdItems });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to place order.' });
  }
});

app.get('/api/orders/my', requireAuth, (req: AuthenticatedRequest, res) => {
  const orders = db
    .prepare(
      `SELECT o.*, s.name as shop_name, s.location as shop_location, s.image_url as shop_image_url
       FROM orders o
       JOIN shops s ON s.id = o.shop_id
       WHERE o.customer_user_id = ?
       ORDER BY o.created_at DESC, o.id DESC`
    )
    .all(req.user!.id) as Array<Record<string, unknown> & { id: number }>;

  const getItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  const enriched = orders.map((o) => ({
    ...o,
    items: getItems.all(o.id),
  }));

  res.json({ orders: enriched });
});

// ============================================================================
// PART-TIME WORKER & JOB MATCHING
// ============================================================================
app.get('/api/jobs', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const workType = typeof req.query.workType === 'string' ? req.query.workType.trim() : '';
  const location = typeof req.query.location === 'string' ? req.query.location.trim() : '';
  const minPay = Number(req.query.minPay) || 0;

  let sql = `
    SELECT j.*, s.name as shop_name, s.category as shop_category, s.image_url as shop_image_url
    FROM job_postings j
    JOIN shops s ON s.id = j.shop_id
    WHERE j.status = 'open' AND s.is_active = 1
  `;
  const params: Array<string | number> = [];

  if (q) {
    sql += ` AND (LOWER(j.title) LIKE ? OR LOWER(j.description) LIKE ? OR LOWER(j.required_skills) LIKE ? OR LOWER(s.name) LIKE ?)`;
    const like = `%${q}%`;
    params.push(like, like, like, like);
  }
  if (workType && workType !== 'all') {
    sql += ` AND j.work_type = ?`;
    params.push(workType);
  }
  if (location && location !== 'All') {
    sql += ` AND j.location = ?`;
    params.push(location);
  }
  if (minPay > 0) {
    sql += ` AND j.pay_rate >= ?`;
    params.push(minPay);
  }

  sql += ` ORDER BY j.id DESC`;
  const jobs = db.prepare(sql).all(...params);
  res.json({ jobs });
});

app.post('/api/jobs/match', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const {
    skills,
    experienceYears,
    experienceSummary,
    availabilityDays,
    availabilityHours,
    preferredWorkType,
    preferredLocation,
    hourlyRateMin,
    preferredPlatforms,
    preferencesNote,
  } = req.body as {
    skills?: string[];
    experienceYears?: number;
    experienceSummary?: string;
    availabilityDays?: string;
    availabilityHours?: string;
    preferredWorkType?: string;
    preferredLocation?: string;
    hourlyRateMin?: number;
    preferredPlatforms?: string;
    preferencesNote?: string;
  };

  const baseInput = req.user
    ? loadWorkerMatchInput(req.user.id, {
        skills,
        experienceYears,
        experienceSummary,
        availabilityDays,
        availabilityHours,
        preferredWorkType,
        preferredLocation,
        hourlyRateMin,
        preferredPlatforms,
        preferencesNote,
      })
    : {
        skills: Array.isArray(skills) ? skills : [],
        experienceYears: Number(experienceYears) || 1,
        experienceSummary: experienceSummary || '',
        availabilityDays: availabilityDays || 'Flexible',
        availabilityHours: availabilityHours || 'Part-time',
        preferredWorkType: preferredWorkType || 'flexible',
        preferredLocation: preferredLocation || '',
        hourlyRateMin: Number(hourlyRateMin) || 15,
        preferredPlatforms: preferredPlatforms || '',
        preferencesNote: preferencesNote || '',
      };

  try {
    const result = await matchJobsForWorker(baseInput);
    res.json(result);
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Unable to match jobs via Gemini AI.',
    });
  }
});

app.post('/api/jobs/:jobId/apply', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const jobId = Number(req.params.jobId);
  const { coverNote = '', availabilityNote = '' } = req.body as {
    coverNote?: string;
    availabilityNote?: string;
  };

  const job = db
    .prepare(
      `SELECT j.*, s.name as shop_name FROM job_postings j JOIN shops s ON s.id = j.shop_id WHERE j.id = ? AND j.status = 'open'`
    )
    .get(jobId) as { id: number; owner_user_id: number; title: string; shop_name: string } | undefined;

  if (!job) {
    res.status(404).json({ error: 'Job posting not found or no longer accepting applications.' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM job_applications WHERE job_id = ? AND worker_user_id = ?')
    .get(jobId, user.id);

  if (existing) {
    res.status(409).json({ error: 'You have already applied for this job.' });
    return;
  }

  db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, ?)').run(user.id, 'worker');
  db.prepare('INSERT OR IGNORE INTO worker_profiles (user_id, preferred_location) VALUES (?, ?)').run(
    user.id,
    user.location
  );

  const appId = Number(
    db
      .prepare(
        `INSERT INTO job_applications (job_id, worker_user_id, cover_note, availability_note, status)
         VALUES (?, ?, ?, ?, 'submitted')`
      )
      .run(jobId, user.id, coverNote.trim(), availabilityNote.trim()).lastInsertRowid
  );

  createNotification(
    job.owner_user_id,
    'new_application',
    'New Job Applicant',
    `${user.full_name} applied for ${job.title} at ${job.shop_name}.`,
    'application',
    appId
  );

  const application = db.prepare('SELECT * FROM job_applications WHERE id = ?').get(appId);
  res.status(201).json({ application });
});

app.get('/api/worker/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const workerProfile = db
    .prepare('SELECT * FROM worker_profiles WHERE user_id = ?')
    .get(user.id);
  const skills = db
    .prepare('SELECT id, skill_name, proficiency FROM skills WHERE user_id = ? ORDER BY id ASC')
    .all(user.id);
  const applications = db
    .prepare(
      `SELECT a.*, j.title as job_title, j.pay_rate, j.pay_unit, j.timings, j.location, j.work_type,
              s.id as shop_id, s.name as shop_name
       FROM job_applications a
       JOIN job_postings j ON j.id = a.job_id
       JOIN shops s ON s.id = j.shop_id
       WHERE a.worker_user_id = ?
       ORDER BY a.updated_at DESC, a.id DESC`
    )
    .all(user.id);
  const schedules = db
    .prepare(
      `SELECT ws.*, s.name as shop_name, s.address as shop_address
       FROM work_schedules ws
       JOIN shops s ON s.id = ws.shop_id
       WHERE ws.worker_user_id = ?
       ORDER BY ws.id DESC`
    )
    .all(user.id);

  res.json({
    workerProfile: workerProfile || null,
    skills,
    applications,
    schedules,
  });
});

app.put('/api/worker/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const {
    headline = '',
    experienceYears = 0,
    experienceSummary = '',
    availabilityDays = '',
    availabilityHours = '',
    preferredWorkType = 'flexible',
    preferredLocation = '',
    hourlyRateMin = 18,
    bio = '',
    skills = [],
  } = req.body as {
    headline?: string;
    experienceYears?: number;
    experienceSummary?: string;
    availabilityDays?: string;
    availabilityHours?: string;
    preferredWorkType?: string;
    preferredLocation?: string;
    hourlyRateMin?: number;
    bio?: string;
    skills?: Array<{ skill_name: string; proficiency?: string } | string>;
  };

  const allowedWorkTypes = new Set(['on-site', 'remote', 'hybrid', 'flexible']);
  const safeWorkType = allowedWorkTypes.has(preferredWorkType) ? preferredWorkType : 'flexible';

  db.transaction(() => {
    db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, ?)').run(user.id, 'worker');
    db.prepare(
      `INSERT INTO worker_profiles (
         user_id, headline, experience_years, experience_summary, availability_days,
         availability_hours, preferred_work_type, preferred_location, hourly_rate_min, bio, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET
         headline = excluded.headline,
         experience_years = excluded.experience_years,
         experience_summary = excluded.experience_summary,
         availability_days = excluded.availability_days,
         availability_hours = excluded.availability_hours,
         preferred_work_type = excluded.preferred_work_type,
         preferred_location = excluded.preferred_location,
         hourly_rate_min = excluded.hourly_rate_min,
         bio = excluded.bio,
         updated_at = datetime('now')`
    ).run(
      user.id,
      headline.trim(),
      Number(experienceYears) || 0,
      experienceSummary.trim(),
      availabilityDays.trim(),
      availabilityHours.trim(),
      safeWorkType,
      preferredLocation.trim(),
      Number(hourlyRateMin) || 15,
      bio.trim()
    );

    if (Array.isArray(skills)) {
      db.prepare('DELETE FROM skills WHERE user_id = ?').run(user.id);
      const insSkill = db.prepare(
        'INSERT OR IGNORE INTO skills (user_id, skill_name, proficiency) VALUES (?, ?, ?)'
      );
      for (const s of skills) {
        const name = (typeof s === 'string' ? s : s.skill_name).trim();
        if (!name) continue;
        const prof =
          typeof s === 'object' && s.proficiency && ['beginner', 'intermediate', 'advanced'].includes(s.proficiency)
            ? s.proficiency
            : 'intermediate';
        insSkill.run(user.id, name, prof);
      }
    }
  })();

  const updatedProfile = db.prepare('SELECT * FROM worker_profiles WHERE user_id = ?').get(user.id);
  const updatedSkills = db.prepare('SELECT * FROM skills WHERE user_id = ?').all(user.id);
  res.json({ workerProfile: updatedProfile, skills: updatedSkills, user: getUserWithRoles(user.id) });
});

// ============================================================================
// BUSINESS OWNER HUB
// ============================================================================
app.get('/api/business/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const shops = db
    .prepare('SELECT * FROM shops WHERE owner_user_id = ? ORDER BY id DESC')
    .all(user.id) as Array<{ id: number }>;

  const shopIds = shops.map((s) => s.id);
  if (shopIds.length === 0) {
    res.json({ shops: [], products: [], services: [], orders: [], jobs: [], applications: [], schedules: [] });
    return;
  }

  const placeholders = shopIds.map(() => '?').join(',');
  const products = db
    .prepare(`SELECT * FROM products WHERE shop_id IN (${placeholders}) ORDER BY id DESC`)
    .all(...shopIds);
  const services = db
    .prepare(`SELECT * FROM services WHERE shop_id IN (${placeholders}) ORDER BY id DESC`)
    .all(...shopIds);

  const orders = db
    .prepare(
      `SELECT o.*, s.name as shop_name, u.full_name as customer_name, u.email as customer_email, u.phone as customer_phone
       FROM orders o
       JOIN shops s ON s.id = o.shop_id
       JOIN users u ON u.id = o.customer_user_id
       WHERE o.shop_id IN (${placeholders})
       ORDER BY o.created_at DESC, o.id DESC`
    )
    .all(...shopIds) as Array<Record<string, unknown> & { id: number }>;

  const getOrderItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  const enrichedOrders = orders.map((o) => ({
    ...o,
    items: getOrderItems.all(o.id),
  }));

  const jobs = db
    .prepare(
      `SELECT j.*, s.name as shop_name
       FROM job_postings j JOIN shops s ON s.id = j.shop_id
       WHERE j.owner_user_id = ? ORDER BY j.id DESC`
    )
    .all(user.id);

  const applications = db
    .prepare(
      `SELECT a.*, j.title as job_title, j.shop_id, j.timings as job_timings, s.name as shop_name,
              u.full_name as worker_name, u.email as worker_email, u.location as worker_location,
              wp.headline as worker_headline, wp.experience_years, wp.experience_summary,
              wp.availability_days, wp.availability_hours, wp.preferred_work_type,
              (SELECT GROUP_CONCAT(sk.skill_name, ', ') FROM skills sk WHERE sk.user_id = u.id) as worker_skills
       FROM job_applications a
       JOIN job_postings j ON j.id = a.job_id
       JOIN shops s ON s.id = j.shop_id
       JOIN users u ON u.id = a.worker_user_id
       LEFT JOIN worker_profiles wp ON wp.user_id = u.id
       WHERE j.owner_user_id = ?
       ORDER BY a.created_at DESC, a.id DESC`
    )
    .all(user.id);

  const schedules = db
    .prepare(
      `SELECT ws.*, u.full_name as worker_name, u.email as worker_email, s.name as shop_name
       FROM work_schedules ws
       JOIN users u ON u.id = ws.worker_user_id
       JOIN shops s ON s.id = ws.shop_id
       WHERE ws.shop_id IN (${placeholders})
       ORDER BY ws.id DESC`
    )
    .all(...shopIds);

  res.json({
    shops,
    products,
    services,
    orders: enrichedOrders,
    jobs,
    applications,
    schedules,
  });
});

app.post('/api/business/shops', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { name, category, description = '', location, address = '', phone = '', hours = '09:00 - 18:00', imageUrl = '' } =
    req.body as {
      name?: string;
      category?: string;
      description?: string;
      location?: string;
      address?: string;
      phone?: string;
      hours?: string;
      imageUrl?: string;
    };

  if (!name?.trim() || !category?.trim() || !location?.trim()) {
    res.status(400).json({ error: 'Shop name, category, and location are required.' });
    return;
  }

  db.prepare('INSERT OR IGNORE INTO user_roles (user_id, role) VALUES (?, ?)').run(user.id, 'business_owner');

  const safeImage = imageUrl.startsWith('/src/assets/') ? imageUrl : '';
  const shopId = Number(
    db
      .prepare(
        `INSERT INTO shops (owner_user_id, name, category, description, location, address, phone, hours, image_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        user.id,
        name.trim(),
        category.trim(),
        description.trim(),
        location.trim(),
        address.trim(),
        phone.trim(),
        hours.trim(),
        safeImage
      ).lastInsertRowid
  );

  const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId);
  res.status(201).json({ shop, user: getUserWithRoles(user.id) });
});

app.patch('/api/business/shops/:shopId', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const shopId = Number(req.params.shopId);
  const owned = db
    .prepare('SELECT id FROM shops WHERE id = ? AND owner_user_id = ?')
    .get(shopId, user.id);
  if (!owned) {
    res.status(403).json({ error: 'You do not have permission to edit this shop.' });
    return;
  }

  const { name, category, description, location, address, phone, hours, isActive } = req.body as {
    name?: string;
    category?: string;
    description?: string;
    location?: string;
    address?: string;
    phone?: string;
    hours?: string;
    isActive?: boolean;
  };

  db.prepare(
    `UPDATE shops SET
       name = COALESCE(NULLIF(?, ''), name),
       category = COALESCE(NULLIF(?, ''), category),
       description = COALESCE(?, description),
       location = COALESCE(NULLIF(?, ''), location),
       address = COALESCE(?, address),
       phone = COALESCE(?, phone),
       hours = COALESCE(NULLIF(?, ''), hours),
       is_active = COALESCE(?, is_active)
     WHERE id = ?`
  ).run(
    name?.trim() ?? '',
    category?.trim() ?? '',
    description ?? null,
    location?.trim() ?? '',
    address ?? null,
    phone ?? null,
    hours?.trim() ?? '',
    typeof isActive === 'boolean' ? (isActive ? 1 : 0) : null,
    shopId
  );

  res.json({ shop: db.prepare('SELECT * FROM shops WHERE id = ?').get(shopId) });
});

app.post('/api/business/shops/:shopId/products', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const shopId = Number(req.params.shopId);
  const owned = db
    .prepare('SELECT id FROM shops WHERE id = ? AND owner_user_id = ?')
    .get(shopId, user.id);
  if (!owned) {
    res.status(403).json({ error: 'You do not own this shop.' });
    return;
  }

  const { name, category = 'General', description = '', price, stock = 10, unit = 'item' } = req.body as {
    name?: string;
    category?: string;
    description?: string;
    price?: number;
    stock?: number;
    unit?: string;
  };

  if (!name?.trim() || Number(price) < 0 || Number.isNaN(Number(price))) {
    res.status(400).json({ error: 'Valid product name and price are required.' });
    return;
  }

  const productId = Number(
    db
      .prepare(
        `INSERT INTO products (shop_id, name, category, description, price, stock, unit)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        shopId,
        name.trim(),
        category.trim(),
        description.trim(),
        Number(price),
        Math.max(0, Math.floor(Number(stock) || 0)),
        unit.trim() || 'item'
      ).lastInsertRowid
  );

  res.status(201).json({ product: db.prepare('SELECT * FROM products WHERE id = ?').get(productId) });
});

app.patch('/api/business/products/:productId', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const productId = Number(req.params.productId);
  const owned = db
    .prepare(
      `SELECT p.id FROM products p JOIN shops s ON s.id = p.shop_id WHERE p.id = ? AND s.owner_user_id = ?`
    )
    .get(productId, user.id);
  if (!owned) {
    res.status(403).json({ error: 'You do not own this product.' });
    return;
  }

  const { price, stock, isAvailable, name } = req.body as {
    price?: number;
    stock?: number;
    isAvailable?: boolean;
    name?: string;
  };

  db.prepare(
    `UPDATE products SET
       name = COALESCE(NULLIF(?, ''), name),
       price = COALESCE(?, price),
       stock = COALESCE(?, stock),
       is_available = COALESCE(?, is_available)
     WHERE id = ?`
  ).run(
    name?.trim() ?? '',
    typeof price === 'number' && price >= 0 ? price : null,
    typeof stock === 'number' && stock >= 0 ? Math.floor(stock) : null,
    typeof isAvailable === 'boolean' ? (isAvailable ? 1 : 0) : null,
    productId
  );

  res.json({ product: db.prepare('SELECT * FROM products WHERE id = ?').get(productId) });
});

app.post('/api/business/shops/:shopId/services', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const shopId = Number(req.params.shopId);
  const owned = db
    .prepare('SELECT id FROM shops WHERE id = ? AND owner_user_id = ?')
    .get(shopId, user.id);
  if (!owned) {
    res.status(403).json({ error: 'You do not own this shop.' });
    return;
  }

  const { name, category = 'Service', description = '', price, durationMinutes = 60 } = req.body as {
    name?: string;
    category?: string;
    description?: string;
    price?: number;
    durationMinutes?: number;
  };

  if (!name?.trim() || Number(price) < 0 || Number.isNaN(Number(price))) {
    res.status(400).json({ error: 'Valid service name and price are required.' });
    return;
  }

  const serviceId = Number(
    db
      .prepare(
        `INSERT INTO services (shop_id, name, category, description, price, duration_minutes)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        shopId,
        name.trim(),
        category.trim(),
        description.trim(),
        Number(price),
        Math.max(15, Math.floor(Number(durationMinutes) || 60))
      ).lastInsertRowid
  );

  res.status(201).json({ service: db.prepare('SELECT * FROM services WHERE id = ?').get(serviceId) });
});

app.patch('/api/business/services/:serviceId', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const serviceId = Number(req.params.serviceId);
  const owned = db
    .prepare(
      `SELECT sv.id FROM services sv JOIN shops s ON s.id = sv.shop_id WHERE sv.id = ? AND s.owner_user_id = ?`
    )
    .get(serviceId, user.id);
  if (!owned) {
    res.status(403).json({ error: 'You do not own this service.' });
    return;
  }

  const { isAvailable, price } = req.body as { isAvailable?: boolean; price?: number };
  db.prepare(
    `UPDATE services SET
       is_available = COALESCE(?, is_available),
       price = COALESCE(?, price)
     WHERE id = ?`
  ).run(
    typeof isAvailable === 'boolean' ? (isAvailable ? 1 : 0) : null,
    typeof price === 'number' && price >= 0 ? price : null,
    serviceId
  );

  res.json({ service: db.prepare('SELECT * FROM services WHERE id = ?').get(serviceId) });
});

app.patch('/api/business/orders/:orderId/status', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const orderId = Number(req.params.orderId);
  const { status } = req.body as { status?: string };
  const allowed = new Set(['accepted', 'preparing', 'ready', 'completed', 'rejected']);

  if (!status || !allowed.has(status)) {
    res.status(400).json({ error: 'Invalid order status.' });
    return;
  }

  const order = db
    .prepare(
      `SELECT o.id, o.customer_user_id, s.name as shop_name
       FROM orders o JOIN shops s ON s.id = o.shop_id
       WHERE o.id = ? AND s.owner_user_id = ?`
    )
    .get(orderId, user.id) as { id: number; customer_user_id: number; shop_name: string } | undefined;

  if (!order) {
    res.status(403).json({ error: 'You do not have permission to update this order.' });
    return;
  }

  db.prepare(`UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, orderId);

  createNotification(
    order.customer_user_id,
    'order_update',
    `Order #${orderId} ${status.toUpperCase()}`,
    `${order.shop_name} updated your Order #${orderId} status to "${status}".`,
    'order',
    orderId
  );

  res.json({ order: db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) });
});

app.post('/api/business/jobs', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const {
    shopId,
    title,
    description,
    payRate,
    payUnit = 'hourly',
    timings,
    requirements = '',
    requiredSkills = '',
    location,
    workType = 'on-site',
  } = req.body as {
    shopId?: number;
    title?: string;
    description?: string;
    payRate?: number;
    payUnit?: string;
    timings?: string;
    requirements?: string;
    requiredSkills?: string;
    location?: string;
    workType?: string;
  };

  const shop = db
    .prepare('SELECT id, location FROM shops WHERE id = ? AND owner_user_id = ?')
    .get(Number(shopId), user.id) as { id: number; location: string } | undefined;

  if (!shop) {
    res.status(403).json({ error: 'Select one of your registered shops to post a job.' });
    return;
  }

  if (!title?.trim() || !description?.trim() || !timings?.trim()) {
    res.status(400).json({ error: 'Job title, description, and timings are required.' });
    return;
  }

  const safePayUnit = ['hourly', 'daily', 'project'].includes(payUnit) ? payUnit : 'hourly';
  const safeWorkType = ['on-site', 'remote', 'hybrid'].includes(workType) ? workType : 'on-site';

  const jobId = Number(
    db
      .prepare(
        `INSERT INTO job_postings (
           shop_id, owner_user_id, title, description, pay_rate, pay_unit,
           timings, requirements, required_skills, location, work_type
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        shop.id,
        user.id,
        title.trim(),
        description.trim(),
        Number(payRate) || 20,
        safePayUnit,
        timings.trim(),
        requirements.trim(),
        requiredSkills.trim(),
        (location || shop.location).trim(),
        safeWorkType
      ).lastInsertRowid
  );

  res.status(201).json({ job: db.prepare('SELECT * FROM job_postings WHERE id = ?').get(jobId) });
});

app.patch('/api/business/jobs/:jobId', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const jobId = Number(req.params.jobId);
  const { status } = req.body as { status?: string };
  if (!status || !['open', 'paused', 'filled', 'closed'].includes(status)) {
    res.status(400).json({ error: 'Invalid job status.' });
    return;
  }

  const owned = db
    .prepare('SELECT id FROM job_postings WHERE id = ? AND owner_user_id = ?')
    .get(jobId, user.id);
  if (!owned) {
    res.status(403).json({ error: 'You do not own this job posting.' });
    return;
  }

  db.prepare('UPDATE job_postings SET status = ? WHERE id = ?').run(status, jobId);
  res.json({ job: db.prepare('SELECT * FROM job_postings WHERE id = ?').get(jobId) });
});

app.patch('/api/business/applications/:applicationId', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const applicationId = Number(req.params.applicationId);
  const { status, ownerNotes = '', shiftDay, shiftTime } = req.body as {
    status?: string;
    ownerNotes?: string;
    shiftDay?: string;
    shiftTime?: string;
  };

  if (!status || !['shortlisted', 'accepted', 'rejected'].includes(status)) {
    res.status(400).json({ error: 'Invalid application status.' });
    return;
  }

  const appRow = db
    .prepare(
      `SELECT a.id, a.job_id, a.worker_user_id, j.title as job_title, j.shop_id, j.timings, s.name as shop_name
       FROM job_applications a
       JOIN job_postings j ON j.id = a.job_id
       JOIN shops s ON s.id = j.shop_id
       WHERE a.id = ? AND j.owner_user_id = ?`
    )
    .get(applicationId, user.id) as
    | {
        id: number;
        job_id: number;
        worker_user_id: number;
        job_title: string;
        shop_id: number;
        timings: string;
        shop_name: string;
      }
    | undefined;

  if (!appRow) {
    res.status(403).json({ error: 'You do not have permission to review this application.' });
    return;
  }

  db.transaction(() => {
    db.prepare(
      `UPDATE job_applications SET status = ?, owner_notes = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(status, ownerNotes.trim(), applicationId);

    if (status === 'accepted') {
      const existingShift = db
        .prepare('SELECT id FROM work_schedules WHERE application_id = ?')
        .get(applicationId);
      if (!existingShift) {
        db.prepare(
          `INSERT INTO work_schedules (job_id, application_id, worker_user_id, shop_id, shift_day, shift_time, role_title, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'scheduled')`
        ).run(
          appRow.job_id,
          applicationId,
          appRow.worker_user_id,
          appRow.shop_id,
          shiftDay?.trim() || 'Flexible / Weekly',
          shiftTime?.trim() || appRow.timings || 'TBD with Shop Owner',
          appRow.job_title
        );
      }
    }

    createNotification(
      appRow.worker_user_id,
      'application_update',
      `Application ${status.toUpperCase()}`,
      `${appRow.shop_name} marked your application for "${appRow.job_title}" as ${status}.`,
      'application',
      applicationId
    );
  })();

  res.json({ application: db.prepare('SELECT * FROM job_applications WHERE id = ?').get(applicationId) });
});

app.post('/api/business/schedules', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const { scheduleId, shiftDay, shiftTime, status } = req.body as {
    scheduleId?: number;
    shiftDay?: string;
    shiftTime?: string;
    status?: string;
  };

  if (!scheduleId) {
    res.status(400).json({ error: 'Schedule ID is required.' });
    return;
  }

  const owned = db
    .prepare(
      `SELECT ws.id, ws.worker_user_id, s.name as shop_name
       FROM work_schedules ws JOIN shops s ON s.id = ws.shop_id
       WHERE ws.id = ? AND s.owner_user_id = ?`
    )
    .get(scheduleId, user.id) as { id: number; worker_user_id: number; shop_name: string } | undefined;

  if (!owned) {
    res.status(403).json({ error: 'You do not own this worker schedule.' });
    return;
  }

  const safeStatus = status && ['scheduled', 'completed', 'cancelled'].includes(status) ? status : undefined;
  db.prepare(
    `UPDATE work_schedules SET
       shift_day = COALESCE(NULLIF(?, ''), shift_day),
       shift_time = COALESCE(NULLIF(?, ''), shift_time),
       status = COALESCE(?, status)
     WHERE id = ?`
  ).run(shiftDay?.trim() ?? '', shiftTime?.trim() ?? '', safeStatus ?? null, scheduleId);

  createNotification(
    owned.worker_user_id,
    'schedule_update',
    'Shift Schedule Updated',
    `${owned.shop_name} updated your shift schedule.`,
    'schedule',
    scheduleId
  );

  res.json({ schedule: db.prepare('SELECT * FROM work_schedules WHERE id = ?').get(scheduleId) });
});

// ============================================================================
// NOTIFICATIONS
// ============================================================================
app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 30')
    .all(req.user!.id);
  res.json({ notifications });
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(id, req.user!.id);
  res.json({ ok: true });
});

// ============================================================================
// AI AGENT (GOOGLE GEMINI + SQLITE GROUNDED)
// ============================================================================
app.get('/api/ai/history', optionalAuth, (req: AuthenticatedRequest, res) => {
  const mode = typeof req.query.mode === 'string' ? req.query.mode : 'planner';
  const sessionKey =
    typeof req.query.sessionKey === 'string' && req.query.sessionKey.trim()
      ? req.query.sessionKey.trim()
      : req.user
        ? `user_${req.user.id}`
        : 'guest_default';

  const messages = db
    .prepare(
      `SELECT id, agent_mode, role, content, db_context_summary, model_used, created_at
       FROM ai_conversations
       WHERE session_key = ? AND agent_mode = ?
       ORDER BY id ASC LIMIT 40`
    )
    .all(sessionKey, mode);

  res.json({ messages });
});

app.post('/api/ai/chat', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const { mode, message, sessionKey, plannerState } = req.body as {
    mode?: AgentMode;
    message?: string;
    sessionKey?: string;
    plannerState?: {
      skill?: string;
      audience?: string;
      platform?: string;
      experience?: string;
      incomeGoal?: number;
    };
  };

  if (!message || !message.trim()) {
    res.status(400).json({ error: 'Message is required.' });
    return;
  }

  const validMode: AgentMode =
    mode && ['planner', 'customer', 'business_owner', 'worker'].includes(mode) ? mode : 'planner';
  const activeSessionKey =
    sessionKey?.trim() || (req.user ? `user_${req.user.id}` : 'guest_default');

  try {
    const result = await runEcosystemAiAgent({
      mode: validMode,
      message: message.trim(),
      sessionKey: activeSessionKey,
      user: req.user,
      plannerState,
    });
    res.json(result);
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Unable to reach Google Gemini AI.',
    });
  }
});

// ============================================================================
// AI OPPORTUNITY GENESIS ENGINE
// ============================================================================
app.get('/api/genesis/overview', optionalAuth, (req: AuthenticatedRequest, res) => {
  const overview = getGenesisOverview(req.user);
  res.json(overview);
});

app.put('/api/genesis/permissions', optionalAuth, (req: AuthenticatedRequest, res) => {
  const { allowProfileSkills, allowPlannerContext, allowEcosystemData } = req.body as {
    allowProfileSkills?: boolean;
    allowPlannerContext?: boolean;
    allowEcosystemData?: boolean;
  };
  const workspaceKey = getWorkspaceKey(req.user);
  const permissions = updatePermissions(workspaceKey, req.user?.id ?? null, {
    allowProfileSkills,
    allowPlannerContext,
    allowEcosystemData,
  });
  const overview = getGenesisOverview(req.user);
  res.json({ permissions, skillAnalysis: overview.skillAnalysis });
});

app.post('/api/genesis/problems', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const { title, industry, description, existingGap, affectedGroup, urgencyScore } = req.body as {
    title?: string;
    industry?: string;
    description?: string;
    existingGap?: string;
    affectedGroup?: string;
    urgencyScore?: number;
  };
  if (!title?.trim() || !description?.trim()) {
    res.status(400).json({ error: 'Problem title and description are required.' });
    return;
  }
  if (title.trim().length > 180 || description.trim().length > 2000) {
    res.status(400).json({ error: 'Problem title or description exceeds maximum allowed length.' });
    return;
  }
  try {
    const problem = await addProblem(req.user, {
      title: title.slice(0, 180),
      industry: (industry || 'Cross-Industry').slice(0, 80),
      description: description.slice(0, 2000),
      existingGap: (existingGap || '').slice(0, 1000),
      affectedGroup: affectedGroup?.slice(0, 200),
      urgencyScore,
    });
    res.status(201).json({ problem });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to save problem.',
    });
  }
});

app.post('/api/genesis/resources', optionalAuth, (req: AuthenticatedRequest, res) => {
  const { resourceName, category, availabilityNote, constraintNote } = req.body as {
    resourceName?: string;
    category?: 'tool' | 'technology' | 'capital' | 'network' | 'time' | 'space';
    availabilityNote?: string;
    constraintNote?: string;
  };
  if (!resourceName?.trim()) {
    res.status(400).json({ error: 'Resource name is required.' });
    return;
  }
  if (resourceName.trim().length > 180) {
    res.status(400).json({ error: 'Resource name exceeds 180 characters.' });
    return;
  }
  const resource = addResource(req.user, {
    resourceName: resourceName.slice(0, 180),
    category: category || 'tool',
    availabilityNote: availabilityNote?.slice(0, 300),
    constraintNote: constraintNote?.slice(0, 300),
  });
  const overview = getGenesisOverview(req.user);
  res.status(201).json({ resource, skillAnalysis: overview.skillAnalysis });
});

app.delete('/api/genesis/resources/:id', optionalAuth, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: 'Invalid resource ID.' });
    return;
  }
  const removed = removeResource(req.user, id);
  if (!removed) {
    res.status(404).json({ error: 'Resource not found.' });
    return;
  }
  const overview = getGenesisOverview(req.user);
  res.json({ ok: true, skillAnalysis: overview.skillAnalysis });
});

app.post('/api/genesis/generate', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const {
    mode,
    focusDomain,
    customChallenge,
    selectedProblemIds,
    manualSkills,
    emergingTrend,
  } = req.body as {
    mode?: 'standard' | 'counterfactual';
    focusDomain?: string;
    customChallenge?: string;
    selectedProblemIds?: number[];
    manualSkills?: string[];
    emergingTrend?: string;
  };

  try {
    const result = await runOpportunityGenesisEngine({
      user: req.user,
      mode: mode === 'counterfactual' ? 'counterfactual' : 'standard',
      focusDomain,
      customChallenge,
      selectedProblemIds: Array.isArray(selectedProblemIds)
        ? selectedProblemIds.map(Number).filter(Number.isFinite)
        : [],
      manualSkills: Array.isArray(manualSkills) ? manualSkills.map(String) : [],
      emergingTrend,
    });
    res.json(result);
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Opportunity Genesis Engine failed.',
    });
  }
});

app.post(
  '/api/genesis/opportunities/:id/blueprint',
  optionalAuth,
  async (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid opportunity ID.' });
      return;
    }
    try {
      const result = await createOpportunityBlueprint(id, req.user);
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Blueprint generation failed.';
      res.status(msg.includes('not found') ? 404 : 503).json({ error: msg });
    }
  }
);

app.post(
  '/api/genesis/opportunities/:id/launch',
  optionalAuth,
  async (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid opportunity ID.' });
      return;
    }
    const {
      userConfirmed,
      assignToPlanner = false,
      discoverMarketplace = false,
      discoverTalent = false,
      prepareBusinessEvaluation = false,
      seedAiAgent = false,
    } = req.body as {
      userConfirmed?: boolean;
      assignToPlanner?: boolean;
      discoverMarketplace?: boolean;
      discoverTalent?: boolean;
      prepareBusinessEvaluation?: boolean;
      seedAiAgent?: boolean;
    };

    if (userConfirmed !== true) {
      res.status(400).json({
        error: 'Explicit user permission confirmation is required before launching project actions.',
      });
      return;
    }

    try {
      const result = await launchOpportunityWithConsent({
        opportunityId: id,
        user: req.user,
        assignToPlanner: Boolean(assignToPlanner),
        discoverMarketplace: Boolean(discoverMarketplace),
        discoverTalent: Boolean(discoverTalent),
        prepareBusinessEvaluation: Boolean(prepareBusinessEvaluation),
        seedAiAgent: Boolean(seedAiAgent),
      });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Launch orchestration failed.';
      res.status(msg.includes('not found') ? 404 : 503).json({ error: msg });
    }
  }
);

// ============================================================================
// ENGINE 2: AI SKILL-TO-REALITY ENGINE (COMPLETELY INDEPENDENT)
// ============================================================================
app.get('/api/reality/overview', optionalAuth, (req: AuthenticatedRequest, res) => {
  res.json(getRealityOverview(req.user));
});

app.post('/api/reality/challenges/generate', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const {
    targetSkills,
    currentLevel,
    outputPreference,
    weeklyHours,
    focusContext,
    optionalGenesisConcept,
  } = req.body as {
    targetSkills?: string[];
    currentLevel?: 'Beginner' | 'Intermediate' | 'Advanced';
    outputPreference?: string;
    weeklyHours?: number;
    focusContext?: string;
    optionalGenesisConcept?: {
      title?: string;
      problemSolved?: string;
      proposedInnovation?: string;
    } | null;
  };

  const skillsList = Array.isArray(targetSkills)
    ? targetSkills.map(String).map((s) => s.trim()).filter(Boolean).slice(0, 8)
    : [];

  if (skillsList.length === 0 && !optionalGenesisConcept?.title) {
    res.status(400).json({ error: 'Provide at least one target skill to generate execution challenges.' });
    return;
  }

  const safeLevel =
    currentLevel === 'Beginner' || currentLevel === 'Advanced' ? currentLevel : 'Intermediate';

  try {
    const result = await generateRealityChallenges({
      user: req.user,
      targetSkills: skillsList,
      currentLevel: safeLevel,
      outputPreference: (outputPreference || 'Digital Asset & Working Prototype').slice(0, 120),
      weeklyHours: Number(weeklyHours) || 6,
      focusContext: (focusContext || '').slice(0, 1000),
      optionalGenesisConcept: optionalGenesisConcept?.title
        ? {
            title: String(optionalGenesisConcept.title).slice(0, 180),
            problemSolved: String(optionalGenesisConcept.problemSolved || '').slice(0, 500),
            proposedInnovation: String(optionalGenesisConcept.proposedInnovation || '').slice(0, 500),
          }
        : null,
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Skill-to-Reality Engine failed to generate challenges.',
    });
  }
});

app.patch('/api/reality/challenges/:id/milestones', optionalAuth, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { step, done } = req.body as { step?: number; done?: boolean };
  if (!Number.isFinite(id) || !Number.isFinite(Number(step))) {
    res.status(400).json({ error: 'Valid challenge ID and milestone step are required.' });
    return;
  }
  try {
    const challenge = toggleChallengeMilestone({
      challengeId: id,
      step: Number(step),
      done: Boolean(done),
      user: req.user,
    });
    res.json({ challenge });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to update milestone.';
    res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

app.post('/api/reality/challenges/:id/evaluate', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: 'Invalid challenge ID.' });
    return;
  }
  const { submissionSummary, artifactUrl, executionNotes, selfReflection } = req.body as {
    submissionSummary?: string;
    artifactUrl?: string;
    executionNotes?: string;
    selfReflection?: string;
  };
  if (!submissionSummary?.trim() || submissionSummary.trim().length < 15) {
    res.status(400).json({
      error: 'Please describe what you built or executed (at least 15 characters) for evaluation.',
    });
    return;
  }
  if (submissionSummary.trim().length > 4000) {
    res.status(400).json({ error: 'Submission summary exceeds 4000 characters.' });
    return;
  }

  try {
    const result = await evaluateChallengeSubmission({
      challengeId: id,
      user: req.user,
      submissionSummary: submissionSummary.slice(0, 4000),
      artifactUrl: artifactUrl?.slice(0, 500),
      executionNotes: executionNotes?.slice(0, 2000),
      selfReflection: selfReflection?.slice(0, 1500),
    });
    res.status(201).json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Project evaluation failed.';
    res.status(msg.includes('not found') ? 404 : 503).json({ error: msg });
  }
});

app.patch('/api/reality/portfolio/:id', optionalAuth, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  const { visibility } = req.body as { visibility?: string };
  if (!Number.isFinite(id) || (visibility !== 'private' && visibility !== 'ecosystem_ready')) {
    res.status(400).json({ error: 'Valid portfolio ID and visibility setting are required.' });
    return;
  }
  try {
    const item = updatePortfolioVisibility(id, visibility, req.user);
    res.json({ portfolioItem: item });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to update portfolio visibility.';
    res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

app.post('/api/reality/challenges/:id/integrate', optionalAuth, (req: AuthenticatedRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: 'Invalid challenge ID.' });
    return;
  }
  const {
    userConfirmed,
    pushToPlanner = false,
    matchMarketplace = false,
    matchJobsHub = false,
    syncSkillsToWorkerProfile = false,
    prepareBusinessPackage = false,
    seedAiAgent = false,
  } = req.body as {
    userConfirmed?: boolean;
    pushToPlanner?: boolean;
    matchMarketplace?: boolean;
    matchJobsHub?: boolean;
    syncSkillsToWorkerProfile?: boolean;
    prepareBusinessPackage?: boolean;
    seedAiAgent?: boolean;
  };

  if (userConfirmed !== true) {
    res.status(400).json({
      error: 'Explicit user confirmation is required before integrating challenge actions with platform modules.',
    });
    return;
  }

  try {
    const result = integrateChallengeWithPlatform({
      challengeId: id,
      user: req.user,
      pushToPlanner: Boolean(pushToPlanner),
      matchMarketplace: Boolean(matchMarketplace),
      matchJobsHub: Boolean(matchJobsHub),
      syncSkillsToWorkerProfile: Boolean(syncSkillsToWorkerProfile),
      prepareBusinessPackage: Boolean(prepareBusinessPackage),
      seedAiAgent: Boolean(seedAiAgent),
    });
    res.json(result);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Platform integration failed.';
    res.status(msg.includes('not found') ? 404 : 400).json({ error: msg });
  }
});

// ============================================================================
// OPTIONAL INTER-ENGINE READ-ONLY DATA EXCHANGE APIS (ZERO HARD DEPENDENCY)
// ============================================================================
app.get('/api/exchange/genesis-to-reality', optionalAuth, (req: AuthenticatedRequest, res) => {
  const workspaceKey = getRealityWorkspaceKey(req.user);
  const rows = db
    .prepare(
      `SELECT id, title, problem_solved, proposed_innovation, required_skills_json, mode
       FROM genesis_opportunities
       WHERE workspace_key = ?
       ORDER BY id DESC LIMIT 12`
    )
    .all(workspaceKey) as Array<{
    id: number;
    title: string;
    problem_solved: string;
    proposed_innovation: string;
    required_skills_json: string;
    mode: 'standard' | 'counterfactual';
  }>;

  const opportunities = rows.map((r) => {
    let requiredSkills: string[] = [];
    try {
      requiredSkills = JSON.parse(r.required_skills_json || '[]') as string[];
    } catch {
      requiredSkills = [];
    }
    return {
      id: r.id,
      title: r.title,
      problem_solved: r.problem_solved,
      proposed_innovation: r.proposed_innovation,
      required_skills: requiredSkills,
      mode: r.mode,
    };
  });
  res.json({ opportunities });
});

app.get('/api/exchange/reality-to-genesis', optionalAuth, (req: AuthenticatedRequest, res) => {
  const workspaceKey = getWorkspaceKey(req.user);
  const verifiedSkills = db
    .prepare(
      `SELECT skill_name, xp, mastery_level, avg_evaluation_score
       FROM reality_skill_evolution
       WHERE workspace_key = ?
       ORDER BY xp DESC LIMIT 20`
    )
    .all(workspaceKey);
  res.json({ verifiedSkills });
});

// ============================================================================
// API 404 & JSON ERROR HANDLERS
// ============================================================================
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (req.path.startsWith('/api') || req.headers.accept?.includes('application/json')) {
    const status =
      typeof (err as { status?: number })?.status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message = err instanceof Error ? err.message : 'Internal server error.';
    res.status(status).json({ error: message });
    return;
  }
  next(err);
});

// ============================================================================
// STATIC / VITE MIDDLEWARE
// ============================================================================
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    const distExists = fs.existsSync(path.resolve(process.cwd(), 'dist'));
    console.log(
      `Skill to Income Planner server running on http://0.0.0.0:${port} (${isProd ? 'production' : 'development'}, dist=${distExists})`
    );
  });
}

startServer();
