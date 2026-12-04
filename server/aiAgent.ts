import { ThinkingLevel } from '@google/genai';
import type { AuthenticatedUser } from './auth.ts';
import { db } from './db.ts';
import { generateGeminiText } from './gemini.ts';
import { loadWorkerMatchInput } from './jobMatcher.ts';

export type AgentMode = 'planner' | 'customer' | 'business_owner' | 'worker';

export interface GroundedRecord {
  kind: 'shop' | 'product' | 'service' | 'job' | 'order' | 'worker';
  id: number;
  title: string;
  subtitle: string;
  meta: string;
}

export interface AgentResponse {
  reply: string;
  provider: 'gemini';
  model: string;
  groundedRecords: GroundedRecord[];
  dbContextSummary: string;
}

function gatherGroundedContext(
  mode: AgentMode,
  userMessage: string,
  user?: AuthenticatedUser,
  plannerState?: {
    skill?: string;
    audience?: string;
    platform?: string;
    experience?: string;
    incomeGoal?: number;
  }
): {
  contextText: string;
  groundedRecords: GroundedRecord[];
  summaryLabel: string;
} {
  const q = userMessage.toLowerCase();
  const groundedRecords: GroundedRecord[] = [];
  const sections: string[] = [];

  const shops = db
    .prepare('SELECT id, name, category, description, location, hours FROM shops WHERE is_active = 1 LIMIT 12')
    .all() as Array<{
    id: number;
    name: string;
    category: string;
    description: string;
    location: string;
    hours: string;
  }>;

  const products = db
    .prepare(
      `SELECT p.id, p.shop_id, p.name, p.category, p.price, p.stock, p.unit, s.name as shop_name
       FROM products p JOIN shops s ON s.id = p.shop_id
       WHERE p.is_available = 1 LIMIT 24`
    )
    .all() as Array<{
    id: number;
    shop_id: number;
    name: string;
    category: string;
    price: number;
    stock: number;
    unit: string;
    shop_name: string;
  }>;

  const services = db
    .prepare(
      `SELECT sv.id, sv.shop_id, sv.name, sv.category, sv.price, sv.duration_minutes, s.name as shop_name
       FROM services sv JOIN shops s ON s.id = sv.shop_id
       WHERE sv.is_available = 1 LIMIT 20`
    )
    .all() as Array<{
    id: number;
    shop_id: number;
    name: string;
    category: string;
    price: number;
    duration_minutes: number;
    shop_name: string;
  }>;

  const openJobs = db
    .prepare(
      `SELECT j.id, j.shop_id, j.title, j.description, j.pay_rate, j.pay_unit, j.timings, j.required_skills, j.location, j.work_type, s.name as shop_name
       FROM job_postings j JOIN shops s ON s.id = j.shop_id
       WHERE j.status = 'open' LIMIT 20`
    )
    .all() as Array<{
    id: number;
    shop_id: number;
    title: string;
    description: string;
    pay_rate: number;
    pay_unit: string;
    timings: string;
    required_skills: string;
    location: string;
    work_type: string;
    shop_name: string;
  }>;

  // Always include user's worker skills, projects/experience, salary expectations, and active planner goals when available
  const workerData = user ? loadWorkerMatchInput(user.id) : null;
  const activePlanner = db
    .prepare('SELECT * FROM planner_plans WHERE workspace_key = ?')
    .get(user ? `user_${user.id}` : 'default') as
    | {
        id: number;
        skill: string;
        audience: string;
        platform: string;
        experience: string;
        income_goal: number;
      }
    | undefined;
  const plannerTasks = activePlanner
    ? db
        .prepare('SELECT day_number, day_title, content_format, action_item, revenue_milestone, is_completed FROM planner_tasks WHERE plan_id = ? ORDER BY day_number ASC')
        .all(activePlanner.id)
    : [];

  if (mode === 'customer') {
    const matchedShops = shops.filter(
      (s) =>
        q.includes(s.name.toLowerCase()) ||
        q.includes(s.category.toLowerCase()) ||
        q.includes(s.location.toLowerCase()) ||
        q.includes('shop') ||
        q.includes('recommend') ||
        q.includes('coffee') ||
        q.includes('design') ||
        q.includes('fitness') ||
        q.includes('repair')
    );

    const relevantProducts = products.filter(
      (p) =>
        q.includes(p.name.toLowerCase()) ||
        q.includes(p.category.toLowerCase()) ||
        p.name.toLowerCase().split(' ').some((w) => w.length > 3 && q.includes(w))
    );

    const relevantServices = services.filter(
      (sv) =>
        q.includes(sv.name.toLowerCase()) ||
        q.includes(sv.category.toLowerCase()) ||
        sv.name.toLowerCase().split(' ').some((w) => w.length > 3 && q.includes(w))
    );

    for (const s of (matchedShops.length ? matchedShops : shops).slice(0, 3)) {
      groundedRecords.push({
        kind: 'shop',
        id: s.id,
        title: s.name,
        subtitle: `${s.category} · ${s.location}`,
        meta: `Hours: ${s.hours}`,
      });
    }
    for (const p of (relevantProducts.length ? relevantProducts : products).slice(0, 4)) {
      groundedRecords.push({
        kind: 'product',
        id: p.id,
        title: p.name,
        subtitle: `${p.shop_name} · $${p.price.toFixed(2)}`,
        meta: `${p.stock} ${p.unit} in stock`,
      });
    }
    for (const sv of relevantServices.slice(0, 3)) {
      groundedRecords.push({
        kind: 'service',
        id: sv.id,
        title: sv.name,
        subtitle: `${sv.shop_name} · $${sv.price.toFixed(2)}`,
        meta: `${sv.duration_minutes} min session`,
      });
    }

    sections.push(`REAL SHOPS IN DATABASE:\n${JSON.stringify(shops)}`);
    sections.push(`REAL PRODUCTS IN DATABASE:\n${JSON.stringify(products)}`);
    sections.push(`REAL SERVICES IN DATABASE:\n${JSON.stringify(services)}`);
    sections.push(`REAL OPEN PART-TIME JOBS:\n${JSON.stringify(openJobs)}`);

    if (user) {
      const orders = db
        .prepare(
          `SELECT o.id, o.status, o.total_amount, o.created_at, s.name as shop_name
           FROM orders o JOIN shops s ON s.id = o.shop_id
           WHERE o.customer_user_id = ?
           ORDER BY o.created_at DESC LIMIT 10`
        )
        .all(user.id) as Array<{
        id: number;
        status: string;
        total_amount: number;
        created_at: string;
        shop_name: string;
      }>;
      sections.push(`CUSTOMER'S REAL ORDERS:\n${JSON.stringify(orders)}`);
      for (const ord of orders.slice(0, 2)) {
        groundedRecords.push({
          kind: 'order',
          id: ord.id,
          title: `Order #${ord.id} — ${ord.shop_name}`,
          subtitle: `Status: ${ord.status.toUpperCase()}`,
          meta: `$${ord.total_amount.toFixed(2)}`,
        });
      }
    }

    return {
      contextText: sections.join('\n\n'),
      groundedRecords,
      summaryLabel: `${shops.length} shops, ${products.length} products, ${services.length} services`,
    };
  }

  if (mode === 'business_owner') {
    const ownerShops = user
      ? (db
          .prepare('SELECT id, name, category, location, hours FROM shops WHERE owner_user_id = ?')
          .all(user.id) as Array<{ id: number; name: string; category: string; location: string; hours: string }>)
      : [];

    const ownerOrders = user
      ? (db
          .prepare(
            `SELECT o.id, o.status, o.total_amount, o.created_at, s.name as shop_name, u.full_name as customer_name
             FROM orders o
             JOIN shops s ON s.id = o.shop_id
             JOIN users u ON u.id = o.customer_user_id
             WHERE s.owner_user_id = ?
             ORDER BY o.created_at DESC LIMIT 15`
          )
          .all(user.id) as Array<{
          id: number;
          status: string;
          total_amount: number;
          created_at: string;
          shop_name: string;
          customer_name: string;
        }>)
      : [];

    const ownerJobs = user
      ? (db
          .prepare(
            `SELECT j.id, j.title, j.pay_rate, j.pay_unit, j.status, j.required_skills, s.name as shop_name
             FROM job_postings j JOIN shops s ON s.id = j.shop_id
             WHERE j.owner_user_id = ?`
          )
          .all(user.id) as Array<{
          id: number;
          title: string;
          pay_rate: number;
          pay_unit: string;
          status: string;
          required_skills: string;
          shop_name: string;
        }>)
      : [];

    const workers = db
      .prepare(
        `SELECT u.id, u.full_name, u.location, wp.headline, wp.experience_years, wp.experience_summary, wp.availability_days, wp.preferred_work_type, wp.hourly_rate_min,
                GROUP_CONCAT(sk.skill_name, ', ') as skills
         FROM users u
         JOIN worker_profiles wp ON wp.user_id = u.id
         LEFT JOIN skills sk ON sk.user_id = u.id
         GROUP BY u.id LIMIT 15`
      )
      .all() as Array<{
      id: number;
      full_name: string;
      location: string;
      headline: string;
      experience_years: number;
      experience_summary: string;
      availability_days: string;
      preferred_work_type: string;
      hourly_rate_min: number;
      skills: string | null;
    }>;

    for (const sh of ownerShops.slice(0, 3)) {
      groundedRecords.push({
        kind: 'shop',
        id: sh.id,
        title: sh.name,
        subtitle: `${sh.category} · ${sh.location}`,
        meta: `Hours: ${sh.hours}`,
      });
    }
    for (const w of workers.slice(0, 3)) {
      groundedRecords.push({
        kind: 'worker',
        id: w.id,
        title: w.full_name,
        subtitle: w.headline || 'Part-Time Worker',
        meta: w.skills ? `Skills: ${w.skills}` : `${w.experience_years} yrs exp`,
      });
    }
    for (const ord of ownerOrders.slice(0, 2)) {
      groundedRecords.push({
        kind: 'order',
        id: ord.id,
        title: `Order #${ord.id} (${ord.customer_name})`,
        subtitle: `${ord.shop_name} · ${ord.status.toUpperCase()}`,
        meta: `$${ord.total_amount.toFixed(2)}`,
      });
    }

    sections.push(`OWNER'S REAL SHOPS:\n${JSON.stringify(ownerShops)}`);
    sections.push(`OWNER'S REAL ORDERS:\n${JSON.stringify(ownerOrders)}`);
    sections.push(`OWNER'S REAL JOB POSTINGS:\n${JSON.stringify(ownerJobs)}`);
    sections.push(`REAL REGISTERED WORKERS IN DATABASE:\n${JSON.stringify(workers)}`);

    return {
      contextText: sections.join('\n\n'),
      groundedRecords,
      summaryLabel: `${ownerShops.length} owner shops, ${ownerOrders.length} orders, ${workers.length} available workers`,
    };
  }

  if (mode === 'worker') {
    const applications = user
      ? (db
          .prepare(
            `SELECT a.id, a.status, j.title, s.name as shop_name
             FROM job_applications a
             JOIN job_postings j ON j.id = a.job_id
             JOIN shops s ON s.id = j.shop_id
             WHERE a.worker_user_id = ?`
          )
          .all(user.id) as Array<{ id: number; status: string; title: string; shop_name: string }>)
      : [];

    for (const j of openJobs.slice(0, 4)) {
      groundedRecords.push({
        kind: 'job',
        id: j.id,
        title: j.title,
        subtitle: `${j.shop_name} · ${j.location}`,
        meta: `$${j.pay_rate}/${j.pay_unit === 'hourly' ? 'hr' : j.pay_unit} · ${j.work_type}`,
      });
    }

    sections.push(`USER SKILLS, PROJECTS, EXPERIENCE, SALARY EXPECTATIONS & PREFERRED PLATFORMS:\n${JSON.stringify({
      workerProfile: workerData,
      plannerGoals: plannerState || activePlanner || null,
    })}`);
    sections.push(`WORKER'S REAL APPLICATIONS:\n${JSON.stringify(applications)}`);
    sections.push(`REAL OPEN PART-TIME JOBS IN DATABASE:\n${JSON.stringify(openJobs)}`);

    return {
      contextText: sections.join('\n\n'),
      groundedRecords,
      summaryLabel: `${openJobs.length} open jobs, ${applications.length} applications`,
    };
  }

  // 'planner' mode
  const effectiveSkill = plannerState?.skill || activePlanner?.skill || '';
  const relevantJobs = openJobs.filter((j) => {
    const skillText = effectiveSkill.toLowerCase();
    if (!skillText) return true;
    const tokens = skillText.split(/[^a-z0-9]+/).filter((t) => t.length > 2);
    return tokens.some(
      (t) =>
        j.title.toLowerCase().includes(t) ||
        j.required_skills.toLowerCase().includes(t) ||
        j.description.toLowerCase().includes(t)
    );
  });

  for (const j of (relevantJobs.length ? relevantJobs : openJobs).slice(0, 3)) {
    groundedRecords.push({
      kind: 'job',
      id: j.id,
      title: j.title,
      subtitle: `${j.shop_name} · ${j.location}`,
      meta: `$${j.pay_rate}/${j.pay_unit === 'hourly' ? 'hr' : j.pay_unit} · ${j.required_skills}`,
    });
  }
  for (const sh of shops.slice(0, 2)) {
    groundedRecords.push({
      kind: 'shop',
      id: sh.id,
      title: sh.name,
      subtitle: `${sh.category} · ${sh.location}`,
      meta: sh.hours,
    });
  }

  sections.push(
    `SKILL-TO-INCOME PLANNER INPUTS & USER PROFILE (SKILLS, PROJECTS/EXPERIENCE, SALARY EXPECTATIONS, PREFERRED PLATFORMS):\n${JSON.stringify({
      plannerInputs: plannerState || activePlanner || {},
      currentSevenDayTasks: plannerTasks,
      workerSkillsAndExperience: workerData,
    })}`
  );
  sections.push(`REAL OPEN LOCAL JOBS:\n${JSON.stringify(openJobs)}`);
  sections.push(`REAL LOCAL SHOPS:\n${JSON.stringify(shops)}`);

  return {
    contextText: sections.join('\n\n'),
    groundedRecords,
    summaryLabel: `Planner state + ${openJobs.length} open local jobs`,
  };
}

export async function runEcosystemAiAgent(params: {
  mode: AgentMode;
  message: string;
  sessionKey: string;
  user?: AuthenticatedUser;
  plannerState?: {
    skill?: string;
    audience?: string;
    platform?: string;
    experience?: string;
    incomeGoal?: number;
  };
}): Promise<AgentResponse> {
  const { mode, message, sessionKey, user, plannerState } = params;

  const { contextText, groundedRecords, summaryLabel } = gatherGroundedContext(
    mode,
    message,
    user,
    plannerState
  );

  const historyRows = db
    .prepare(
      `SELECT role, content FROM ai_conversations
       WHERE session_key = ? AND agent_mode = ?
       ORDER BY id DESC LIMIT 8`
    )
    .all(sessionKey, mode) as Array<{ role: 'user' | 'assistant'; content: string }>;
  const recentHistory = historyRows.reverse();

  const roleGuidance: Record<AgentMode, string> = {
    planner:
      'You are the Skill to Income Planner AI Strategist. Analyze the user’s skills, projects/experience, salary/income expectations, and preferred platforms to deliver dynamic career recommendations, growth insights, income suggestions, 7-day execution refinements, and concrete first-move guidance, connecting their skill with real local jobs and businesses in the database.',
    customer:
      'You are the Local Marketplace Customer Assistant. Recommend real shops, products, services, and check real order statuses or local job opportunities strictly from the database.',
    business_owner:
      'You are the Business Owner Operations & Growth Advisor. Help draft professional job postings, suggest real registered workers from the database, analyze real shop orders/inventory, and recommend actionable local growth improvements.',
    worker:
      'You are the Part-Time Worker Career & Matching Agent. Evaluate the user’s skills, projects/experience, salary expectations, preferred work platforms/types, and availability to recommend real open jobs, explain why each fits, provide income/growth suggestions, and give step-by-step first-move application guidance.',
  };

  const systemInstruction = `${roleGuidance[mode]}

STRICT GROUNDING RULES:
1. NEVER invent, fabricate, or hallucinate shop names, products, prices, orders, worker names, or job listings.
2. Only cite database entities that appear in the REAL DATABASE CONTEXT below.
3. Explicitly structure your reply clearly with:
   - "**From Platform Database:**" when citing real shops, products, jobs, orders, or workers.
   - "**AI Recommendations & First-Move Guidance:**" when giving personalized career recommendations, growth insights, income suggestions, or next steps.
4. Keep advice concise, practical, and directly tailored to the user's inputs and database context.`;

  const formattedHistory = recentHistory
    .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.content}`)
    .join('\n\n');

  const combinedContents = `${contextText}${
    formattedHistory ? `\n\nRECENT CONVERSATION HISTORY:\n${formattedHistory}` : ''
  }\n\nCURRENT USER REQUEST:\n${message}`;

  // Call real Gemini API BEFORE recording success so errors propagate cleanly without polluting history
  const geminiResult = await generateGeminiText({
    systemInstruction,
    contents: combinedContents,
    thinkingLevel: ThinkingLevel.LOW,
  });

  db.transaction(() => {
    db.prepare(
      `INSERT INTO ai_conversations (user_id, session_key, agent_mode, role, content)
       VALUES (?, ?, ?, 'user', ?)`
    ).run(user?.id ?? null, sessionKey, mode, message);

    db.prepare(
      `INSERT INTO ai_conversations (user_id, session_key, agent_mode, role, content, db_context_summary, model_used)
       VALUES (?, ?, ?, 'assistant', ?, ?, ?)`
    ).run(
      user?.id ?? null,
      sessionKey,
      mode,
      geminiResult.text,
      summaryLabel,
      `gemini:${geminiResult.model}`
    );
  })();

  return {
    reply: geminiResult.text,
    provider: 'gemini',
    model: geminiResult.model,
    groundedRecords,
    dbContextSummary: summaryLabel,
  };
}
