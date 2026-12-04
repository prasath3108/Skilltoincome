import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { hashPassword, type AuthenticatedUser } from './auth.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'ecosystem.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('customer', 'worker', 'business_owner')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, role),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS customer_profiles (
      user_id INTEGER PRIMARY KEY,
      preferred_location TEXT NOT NULL DEFAULT '',
      interests TEXT NOT NULL DEFAULT '',
      delivery_address TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS business_profiles (
      user_id INTEGER PRIMARY KEY,
      business_name TEXT NOT NULL DEFAULT '',
      owner_bio TEXT NOT NULL DEFAULT '',
      registration_code TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS shops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      hours TEXT NOT NULL DEFAULT '09:00 - 19:00',
      image_url TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'General',
      description TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL DEFAULT 0,
      stock INTEGER NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'item',
      is_available INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Service',
      description TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL DEFAULT 0,
      duration_minutes INTEGER NOT NULL DEFAULT 60,
      is_available INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_user_id INTEGER NOT NULL,
      shop_id INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'preparing', 'ready', 'completed', 'rejected', 'cancelled')),
      total_amount REAL NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      delivery_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (customer_user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      item_type TEXT NOT NULL CHECK (item_type IN ('product', 'service')),
      item_id INTEGER NOT NULL,
      item_name TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL DEFAULT 0,
      subtotal REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS worker_profiles (
      user_id INTEGER PRIMARY KEY,
      headline TEXT NOT NULL DEFAULT '',
      experience_years REAL NOT NULL DEFAULT 0,
      experience_summary TEXT NOT NULL DEFAULT '',
      availability_days TEXT NOT NULL DEFAULT 'Weekdays, Weekends',
      availability_hours TEXT NOT NULL DEFAULT 'Flexible (10-20 hrs/wk)',
      preferred_work_type TEXT NOT NULL DEFAULT 'flexible' CHECK (preferred_work_type IN ('on-site', 'remote', 'hybrid', 'flexible')),
      preferred_location TEXT NOT NULL DEFAULT '',
      hourly_rate_min REAL NOT NULL DEFAULT 18,
      bio TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS skills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      skill_name TEXT NOT NULL,
      proficiency TEXT NOT NULL DEFAULT 'intermediate' CHECK (proficiency IN ('beginner', 'intermediate', 'advanced')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, skill_name),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS job_postings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      shop_id INTEGER NOT NULL,
      owner_user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      pay_rate REAL NOT NULL DEFAULT 20,
      pay_unit TEXT NOT NULL DEFAULT 'hourly' CHECK (pay_unit IN ('hourly', 'daily', 'project')),
      timings TEXT NOT NULL DEFAULT '',
      requirements TEXT NOT NULL DEFAULT '',
      required_skills TEXT NOT NULL DEFAULT '',
      location TEXT NOT NULL DEFAULT '',
      work_type TEXT NOT NULL DEFAULT 'on-site' CHECK (work_type IN ('on-site', 'remote', 'hybrid')),
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'paused', 'filled', 'closed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
      FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS job_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id INTEGER NOT NULL,
      worker_user_id INTEGER NOT NULL,
      cover_note TEXT NOT NULL DEFAULT '',
      availability_note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'shortlisted', 'accepted', 'rejected')),
      owner_notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(job_id, worker_user_id),
      FOREIGN KEY (job_id) REFERENCES job_postings(id) ON DELETE CASCADE,
      FOREIGN KEY (worker_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS work_schedules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id INTEGER NOT NULL,
      application_id INTEGER NOT NULL,
      worker_user_id INTEGER NOT NULL,
      shop_id INTEGER NOT NULL,
      shift_day TEXT NOT NULL,
      shift_time TEXT NOT NULL,
      role_title TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'cancelled')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (job_id) REFERENCES job_postings(id) ON DELETE CASCADE,
      FOREIGN KEY (application_id) REFERENCES job_applications(id) ON DELETE CASCADE,
      FOREIGN KEY (worker_user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      related_entity_type TEXT NOT NULL DEFAULT '',
      related_entity_id INTEGER,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS ai_conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      session_key TEXT NOT NULL,
      agent_mode TEXT NOT NULL CHECK (agent_mode IN ('planner', 'customer', 'business_owner', 'worker')),
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      db_context_summary TEXT NOT NULL DEFAULT '',
      model_used TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS planner_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      workspace_key TEXT NOT NULL UNIQUE,
      skill TEXT NOT NULL,
      audience TEXT NOT NULL,
      platform TEXT NOT NULL,
      experience TEXT NOT NULL,
      income_goal REAL NOT NULL DEFAULT 1500,
      theme_preference TEXT NOT NULL DEFAULT 'light',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS planner_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_id INTEGER NOT NULL,
      day_number INTEGER NOT NULL,
      day_title TEXT NOT NULL,
      content_format TEXT NOT NULL,
      action_item TEXT NOT NULL,
      estimated_minutes INTEGER NOT NULL DEFAULT 45,
      revenue_milestone TEXT NOT NULL DEFAULT '',
      is_completed INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (plan_id) REFERENCES planner_plans(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS genesis_problems (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      workspace_key TEXT NOT NULL DEFAULT 'default',
      title TEXT NOT NULL,
      industry TEXT NOT NULL,
      description TEXT NOT NULL,
      existing_gap TEXT NOT NULL,
      affected_group TEXT NOT NULL DEFAULT '',
      urgency_score INTEGER NOT NULL DEFAULT 75,
      source_type TEXT NOT NULL DEFAULT 'user' CHECK (source_type IN ('curated', 'user', 'ecosystem')),
      embedding_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS genesis_resources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      workspace_key TEXT NOT NULL DEFAULT 'default',
      resource_name TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('tool', 'technology', 'capital', 'network', 'time', 'space')),
      availability_note TEXT NOT NULL DEFAULT '',
      constraint_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS genesis_opportunities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      workspace_key TEXT NOT NULL DEFAULT 'default',
      mode TEXT NOT NULL DEFAULT 'standard' CHECK (mode IN ('standard', 'counterfactual')),
      title TEXT NOT NULL,
      problem_solved TEXT NOT NULL,
      proposed_innovation TEXT NOT NULL,
      value_creation_logic TEXT NOT NULL,
      required_skills_json TEXT NOT NULL DEFAULT '[]',
      required_resources_json TEXT NOT NULL DEFAULT '[]',
      target_users TEXT NOT NULL,
      technical_feasibility INTEGER NOT NULL DEFAULT 70,
      impact_score INTEGER NOT NULL DEFAULT 75,
      complexity_level TEXT NOT NULL DEFAULT 'Medium',
      overall_rank_score INTEGER NOT NULL DEFAULT 75,
      estimated_cost_range TEXT NOT NULL DEFAULT '',
      risks_json TEXT NOT NULL DEFAULT '[]',
      evidence_json TEXT NOT NULL DEFAULT '[]',
      assumptions_json TEXT NOT NULL DEFAULT '[]',
      graph_reasoning_json TEXT NOT NULL DEFAULT '{}',
      blueprint_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL DEFAULT 'generated' CHECK (status IN ('generated', 'approved', 'launched')),
      launched_plan_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS genesis_permissions (
      workspace_key TEXT PRIMARY KEY,
      user_id INTEGER,
      allow_profile_skills INTEGER NOT NULL DEFAULT 0,
      allow_planner_context INTEGER NOT NULL DEFAULT 0,
      allow_ecosystem_data INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    -- ENGINE 2: AI SKILL-TO-REALITY ENGINE (Completely Independent Schema)
    CREATE TABLE IF NOT EXISTS reality_challenges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      workspace_key TEXT NOT NULL DEFAULT 'default',
      title TEXT NOT NULL,
      target_skills_json TEXT NOT NULL DEFAULT '[]',
      tier TEXT NOT NULL DEFAULT 'Starter Sprint' CHECK (tier IN ('Starter Sprint', 'Field Prototype', 'Client-Ready Deliverable')),
      output_format TEXT NOT NULL DEFAULT 'Digital Asset',
      difficulty_level TEXT NOT NULL DEFAULT 'Intermediate',
      estimated_hours INTEGER NOT NULL DEFAULT 4,
      challenge_brief TEXT NOT NULL,
      real_world_context TEXT NOT NULL,
      deliverable_spec TEXT NOT NULL,
      acceptance_criteria_json TEXT NOT NULL DEFAULT '[]',
      milestone_checklist_json TEXT NOT NULL DEFAULT '[]',
      verification_prompt TEXT NOT NULL DEFAULT '',
      source_type TEXT NOT NULL DEFAULT 'ai_generated' CHECK (source_type IN ('curated', 'ai_generated', 'genesis_exchange')),
      optional_exchange_ref TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned', 'in_progress', 'submitted', 'mastered')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS reality_evaluations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      challenge_id INTEGER NOT NULL,
      user_id INTEGER,
      workspace_key TEXT NOT NULL DEFAULT 'default',
      submission_summary TEXT NOT NULL,
      artifact_url TEXT NOT NULL DEFAULT '',
      execution_notes TEXT NOT NULL DEFAULT '',
      self_reflection TEXT NOT NULL DEFAULT '',
      overall_score INTEGER NOT NULL DEFAULT 0,
      craft_quality_score INTEGER NOT NULL DEFAULT 0,
      real_world_utility_score INTEGER NOT NULL DEFAULT 0,
      clarity_score INTEGER NOT NULL DEFAULT 0,
      problem_fit_score INTEGER NOT NULL DEFAULT 0,
      verdict TEXT NOT NULL DEFAULT 'Needs Iteration' CHECK (verdict IN ('Mastered', 'Passed', 'Needs Iteration')),
      strengths_json TEXT NOT NULL DEFAULT '[]',
      improvement_actions_json TEXT NOT NULL DEFAULT '[]',
      verified_skills_json TEXT NOT NULL DEFAULT '[]',
      portfolio_blurb TEXT NOT NULL DEFAULT '',
      model_used TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (challenge_id) REFERENCES reality_challenges(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS reality_skill_evolution (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_key TEXT NOT NULL DEFAULT 'default',
      user_id INTEGER,
      skill_name TEXT NOT NULL,
      xp INTEGER NOT NULL DEFAULT 0,
      mastery_level TEXT NOT NULL DEFAULT 'Novice' CHECK (mastery_level IN ('Novice', 'Practitioner', 'Builder', 'Specialist', 'Master')),
      challenges_completed INTEGER NOT NULL DEFAULT 0,
      avg_evaluation_score INTEGER NOT NULL DEFAULT 0,
      last_evidence TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (workspace_key, skill_name),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS reality_portfolio (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_key TEXT NOT NULL DEFAULT 'default',
      user_id INTEGER,
      challenge_id INTEGER NOT NULL,
      evaluation_id INTEGER NOT NULL,
      project_title TEXT NOT NULL,
      case_study_summary TEXT NOT NULL,
      deliverable_type TEXT NOT NULL,
      verified_skills_json TEXT NOT NULL DEFAULT '[]',
      evaluation_score INTEGER NOT NULL DEFAULT 0,
      artifact_url TEXT NOT NULL DEFAULT '',
      visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'ecosystem_ready')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (challenge_id) REFERENCES reality_challenges(id) ON DELETE CASCADE,
      FOREIGN KEY (evaluation_id) REFERENCES reality_evaluations(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    );
  `);

  seedInitialData();
  seedGenesisProblems();
  seedRealityStarterChallenges();
}

export function getUserWithRoles(userId: number): AuthenticatedUser | null {
  const userRow = db
    .prepare('SELECT id, email, full_name, phone, location FROM users WHERE id = ?')
    .get(userId) as
    | { id: number; email: string; full_name: string; phone: string; location: string }
    | undefined;
  if (!userRow) return null;

  const roleRows = db
    .prepare('SELECT role FROM user_roles WHERE user_id = ?')
    .all(userId) as Array<{ role: string }>;

  return {
    ...userRow,
    roles: roleRows.map((r) => r.role),
  };
}

export function createNotification(
  userId: number,
  type: string,
  title: string,
  message: string,
  relatedEntityType = '',
  relatedEntityId: number | null = null
): void {
  db.prepare(
    `INSERT INTO notifications (user_id, type, title, message, related_entity_type, related_entity_id)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(userId, type, title, message, relatedEntityType, relatedEntityId);
}

function seedInitialData(): void {
  const existingUsers = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (existingUsers.count > 0) return;

  const insertUser = db.prepare(
    `INSERT INTO users (email, password_hash, full_name, phone, location) VALUES (?, ?, ?, ?, ?)`
  );
  const insertRole = db.prepare(`INSERT INTO user_roles (user_id, role) VALUES (?, ?)`);

  const demoPasswordHash = hashPassword('DemoPass123!');

  // 1. Sample Business Owner 1: Maya Lin (Collective Roasters & Bakery + Local Design Press)
  const mayaId = Number(
    insertUser.run('maya.owner@local.app', demoPasswordHash, 'Maya Lin', '555-0142', 'Downtown East').lastInsertRowid
  );
  insertRole.run(mayaId, 'business_owner');
  insertRole.run(mayaId, 'customer');
  db.prepare(
    `INSERT INTO business_profiles (user_id, business_name, owner_bio, registration_code) VALUES (?, ?, ?, ?)`
  ).run(
    mayaId,
    'Collective Hospitality & Craft',
    'Independent neighborhood roastery and creative studio supporting local makers and flexible part-time talent.',
    'REG-2026-8841'
  );
  db.prepare(
    `INSERT INTO customer_profiles (user_id, preferred_location, interests, delivery_address) VALUES (?, ?, ?, ?)`
  ).run(mayaId, 'Downtown East', 'Specialty coffee, design prints', '214 Mercer Lane');

  // 2. Sample Business Owner 2: Marcus Vance (Alu Wellness & Tech Workshop)
  const marcusId = Number(
    insertUser.run('marcus.owner@local.app', demoPasswordHash, 'Marcus Vance', '555-0198', 'Midtown West').lastInsertRowid
  );
  insertRole.run(marcusId, 'business_owner');
  db.prepare(
    `INSERT INTO business_profiles (user_id, business_name, owner_bio, registration_code) VALUES (?, ?, ?, ?)`
  ).run(
    marcusId,
    'Vance Local Ventures',
    'Operating neighborhood fitness studios and precision laptop repair labs.',
    'REG-2026-4410'
  );

  // 3. Sample Customer + Part-Time Worker: Jordan Rivera
  const jordanId = Number(
    insertUser.run('jordan.worker@local.app', demoPasswordHash, 'Jordan Rivera', '555-0167', 'Downtown East').lastInsertRowid
  );
  insertRole.run(jordanId, 'customer');
  insertRole.run(jordanId, 'worker');
  db.prepare(
    `INSERT INTO customer_profiles (user_id, preferred_location, interests, delivery_address) VALUES (?, ?, ?, ?)`
  ).run(jordanId, 'Downtown East', 'Espresso, branding templates, tech accessories', '418 Oakwood Ave, Apt 3B');

  db.prepare(
    `INSERT INTO worker_profiles (user_id, headline, experience_years, experience_summary, availability_days, availability_hours, preferred_work_type, preferred_location, hourly_rate_min, bio)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    jordanId,
    'Graphic Designer & Social Media Creator',
    2.5,
    'Designed promotional campaigns, menus, and Instagram reels for local cafes and independent brands using Canva and Figma.',
    'Mon, Wed, Fri, Sat, Sun',
    'Afternoons & Weekends (15-20 hrs/wk)',
    'hybrid',
    'Downtown East',
    22,
    'Creative generalist combining Canva, social media storytelling, and friendly customer communication.'
  );

  const insertSkill = db.prepare(`INSERT INTO skills (user_id, skill_name, proficiency) VALUES (?, ?, ?)`);
  insertSkill.run(jordanId, 'Graphic Design', 'advanced');
  insertSkill.run(jordanId, 'Canva', 'advanced');
  insertSkill.run(jordanId, 'Social Media', 'advanced');
  insertSkill.run(jordanId, 'Content Creation', 'intermediate');
  insertSkill.run(jordanId, 'Customer Service', 'intermediate');

  // Seed Shops
  const insertShop = db.prepare(
    `INSERT INTO shops (owner_user_id, name, category, description, location, address, phone, hours, image_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const coffeeShopId = Number(
    insertShop.run(
      mayaId,
      'Collective Roasters & Bakery',
      'Cafe & Bakery',
      'Small-batch espresso bar, sourdough pastries, and whole-bean seasonal roasts crafted every morning.',
      'Downtown East',
      '108 Elmwood Street',
      '555-0142',
      '07:00 - 18:00',
      '/src/assets/images/shop_coffee_roastery_1795721701230.jpg'
    ).lastInsertRowid
  );

  const designShopId = Number(
    insertShop.run(
      mayaId,
      'The Local Press & Design Studio',
      'Creative & Print',
      'Boutique branding, risograph art prints, menu design, and social media launch kits for neighborhood businesses.',
      'Downtown East',
      '112 Elmwood Street, Suite 2',
      '555-0149',
      '09:30 - 18:30',
      '/src/assets/images/shop_design_studio_1795721701251.jpg'
    ).lastInsertRowid
  );

  const fitnessShopId = Number(
    insertShop.run(
      marcusId,
      'Alu Movement & Wellness Studio',
      'Fitness & Wellness',
      'Small-group kettlebell conditioning, mobility sessions, and recovery coaching in a sunlit studio.',
      'Midtown West',
      '450 Riverfront Blvd',
      '555-0198',
      '06:30 - 20:30',
      '/src/assets/images/shop_urban_fitness_1795721701434.jpg'
    ).lastInsertRowid
  );

  const techShopId = Number(
    insertShop.run(
      marcusId,
      'Benchcraft Tech Repair',
      'Electronics & Repair',
      'Same-day laptop diagnostics, battery replacements, thermal cleaning, and refurbished accessories.',
      'Midtown West',
      '462 Riverfront Blvd',
      '555-0192',
      '10:00 - 19:00',
      '/src/assets/images/shop_tech_repair_1795721702375.jpg'
    ).lastInsertRowid
  );

  // Seed Products
  const insertProduct = db.prepare(
    `INSERT INTO products (shop_id, name, category, description, price, stock, unit) VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const espressoBagId = Number(
    insertProduct.run(coffeeShopId, 'House Espresso Whole Bean (340g)', 'Coffee Beans', 'Washed Ethiopian & Colombian blend with cacao and stone fruit notes.', 18.5, 42, 'bag').lastInsertRowid
  );
  const coldBrewId = Number(
    insertProduct.run(coffeeShopId, 'Single-Origin Cold Brew Bottle (500ml)', 'Beverages', '18-hour slow-steeped craft cold brew ready to pour.', 6.5, 28, 'bottle').lastInsertRowid
  );
  insertProduct.run(coffeeShopId, 'Cardamom Morning Bun Box (4 pcs)', 'Bakery', 'Flaky laminated brioche buns dusted with fresh cardamom sugar.', 16.0, 15, 'box');

  insertProduct.run(designShopId, 'Archival Risograph City Poster (A3)', 'Art Prints', 'Two-color soy-ink risograph print on 250gsm cotton stock.', 28.0, 20, 'print');
  insertProduct.run(designShopId, 'Local Brand Starter Stationery Pack', 'Print Goods', '50 letterpress business cards and matching thank-you slips.', 45.0, 12, 'pack');

  insertProduct.run(fitnessShopId, 'Cork Alignment Yoga Mat', 'Gear', 'High-grip natural cork and tree rubber mat for studio or home practice.', 64.0, 14, 'mat');
  insertProduct.run(fitnessShopId, 'Electrolyte Recovery Pack (10 sachets)', 'Nutrition', 'Clean citrus mineral hydration blend without artificial dyes.', 22.0, 35, 'box');

  insertProduct.run(techShopId, 'Braided USB-C 100W PD Cable (2m)', 'Accessories', 'Durable nylon-woven fast-charging cable for laptops and phones.', 19.0, 50, 'cable');
  insertProduct.run(techShopId, 'Precision 24-Bit Electronics Driver Kit', 'Tools', 'Magnetic aluminum screwdriver set for laptops and small electronics.', 34.0, 18, 'kit');

  // Seed Services
  const insertService = db.prepare(
    `INSERT INTO services (shop_id, name, category, description, price, duration_minutes) VALUES (?, ?, ?, ?, ?, ?)`
  );
  insertService.run(coffeeShopId, 'Private Pour-Over Tasting Flight', 'Workshop', 'Guided tasting of three seasonal single-origin coffees for up to 2 guests.', 32.0, 45);
  insertService.run(designShopId, 'Social Media Brand Refresh Package', 'Design Service', 'Custom Canva template suite (10 posts + 5 stories) tailored to your brand.', 140.0, 120);
  insertService.run(designShopId, 'Print Menu Layout & Typesetting', 'Design Service', 'Clean two-page menu layout prepared print-ready for local cafes.', 95.0, 90);
  insertService.run(fitnessShopId, '1-on-1 Mobility & Kettlebell Assessment', 'Coaching', 'Personalized movement screen and 4-week strength plan.', 65.0, 60);
  insertService.run(techShopId, 'Laptop Thermal Paste & Fan Tune-Up', 'Repair Service', 'Complete dust cleaning, thermal compound replacement, and fan calibration.', 55.0, 60);
  insertService.run(techShopId, 'Same-Day Battery Replacement Diagnostic', 'Repair Service', 'Full power-rail check and battery health inspection.', 35.0, 30);

  // Seed Job Postings
  const insertJob = db.prepare(
    `INSERT INTO job_postings (shop_id, owner_user_id, title, description, pay_rate, pay_unit, timings, requirements, required_skills, location, work_type)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const designJobId = Number(
    insertJob.run(
      coffeeShopId,
      mayaId,
      'Part-Time Social Media & Canva Designer',
      'Collective Roasters is looking for a part-time creative designer to craft weekly promotional Instagram posts, seasonal drink flyers, and menu graphics using Canva.',
      24,
      'hourly',
      'Weekdays afternoons or Saturday mornings (10-14 hrs/week)',
      'Portfolio of social posts or flyers, reliable turnaround, eye for clean typography.',
      'Graphic Design, Canva, Social Media, Content Creation',
      'Downtown East',
      'hybrid'
    ).lastInsertRowid
  );

  insertJob.run(
    coffeeShopId,
    mayaId,
    'Weekend Barista & Counter Host',
    'Prepare espresso drinks, greet morning regulars, and pack online bakery orders in a warm neighborhood cafe.',
    19,
    'hourly',
    'Sat & Sun, 07:30 - 13:30 (12 hrs/week)',
    'Friendly communication, punctual morning availability, food-handling care.',
    'Customer Service, Espresso, POS Operations, Communication',
    'Downtown East',
    'on-site'
  );

  insertJob.run(
    designShopId,
    mayaId,
    'Junior Print & Brand Production Assistant',
    'Assist our lead designer with packaging prep, Canva template adaptation, client asset organization, and local order fulfillment.',
    23,
    'hourly',
    'Tue & Thu, 13:00 - 18:00 (10 hrs/week)',
    'Familiarity with Canva or Figma, organized file management.',
    'Canva, Graphic Design, Typography, Organization',
    'Downtown East',
    'on-site'
  );

  insertJob.run(
    fitnessShopId,
    marcusId,
    'Morning Studio Front Desk & Community Coordinator',
    'Check in morning class members, keep the studio welcoming, and capture short member highlight stories for social channels.',
    20,
    'hourly',
    'Mon, Wed, Fri, 06:30 - 10:30 (12 hrs/week)',
    'Warm hospitality, basic social media familiarity, early riser.',
    'Customer Service, Social Media, Scheduling',
    'Midtown West',
    'on-site'
  );

  insertJob.run(
    techShopId,
    marcusId,
    'Part-Time Laptop Intake & Hardware Diagnostics Tech',
    'Log customer repair tickets, run battery/SSD health checks, and assist with clean laptop tune-ups.',
    26,
    'hourly',
    'Flexible Afternoons, 14:00 - 18:00 (12-16 hrs/week)',
    'Hands-on comfort with laptop hardware, clear customer explanations.',
    'Hardware Diagnostics, Laptop Repair, Customer Service, Troubleshooting',
    'Midtown West',
    'on-site'
  );

  // Seed one initial order for Jordan so Order History is populated immediately
  const orderId = Number(
    db
      .prepare(
        `INSERT INTO orders (customer_user_id, shop_id, status, total_amount, notes, delivery_address)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(jordanId, coffeeShopId, 'ready', 25.0, 'Whole beans unground please.', '418 Oakwood Ave, Apt 3B').lastInsertRowid
  );

  db.prepare(
    `INSERT INTO order_items (order_id, item_type, item_id, item_name, quantity, unit_price, subtotal)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(orderId, 'product', espressoBagId, 'House Espresso Whole Bean (340g)', 1, 18.5, 18.5);
  db.prepare(
    `INSERT INTO order_items (order_id, item_type, item_id, item_name, quantity, unit_price, subtotal)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(orderId, 'product', coldBrewId, 'Single-Origin Cold Brew Bottle (500ml)', 1, 6.5, 6.5);

  // Seed one initial application from Jordan to Maya's design job
  db.prepare(
    `INSERT INTO job_applications (job_id, worker_user_id, cover_note, availability_note, status)
     VALUES (?, ?, ?, ?, ?)`
  ).run(
    designJobId,
    jordanId,
    'I love Collective Roasters and already design social media carousel sets in Canva for local cafes.',
    'Available Monday, Wednesday, Friday afternoons and Saturday mornings.',
    'shortlisted'
  );

  createNotification(
    jordanId,
    'application_update',
    'Application Shortlisted',
    'Maya Lin shortlisted your application for Part-Time Social Media & Canva Designer at Collective Roasters & Bakery.',
    'job',
    designJobId
  );

  // Seed default Skill-to-Income Planner workspace so guest/default planner works immediately and persists
  const defaultPlanId = Number(
    db
      .prepare(
        `INSERT INTO planner_plans (user_id, workspace_key, skill, audience, platform, experience, income_goal, theme_preference)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        null,
        'default',
        'Canva & Social Media Design',
        'Local cafes, bakeries & boutique studios',
        'Instagram',
        'Intermediate (1-3 years)',
        2000,
        'light'
      ).lastInsertRowid
  );

  const insertTask = db.prepare(
    `INSERT INTO planner_tasks (plan_id, day_number, day_title, content_format, action_item, estimated_minutes, revenue_milestone, is_completed)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const seedTasks = [
    [1, 'Day 1: Offer & Niche Positioning', 'Carousel Post', 'Define 1 high-clarity Canva + Social Media Design starter package ($140–$250) for local cafes and publish your before/after menu makeover carousel.', 45, 'Offer validated ($0 → $150 pipeline)', 1],
    [2, 'Day 2: Proof Asset Creation', 'Short Reel (30s)', 'Record a 30-second screen-capture showing how you turn a plain cafe menu into a clean seasonal promo graphic in Canva.', 50, '3 portfolio samples live', 1],
    [3, 'Day 3: Local Business Outreach', 'Direct Pitch + DM', 'Message 5 local shops from the Ecosystem Marketplace with a personalized 1-slide promo mockup.', 60, 'First 2 discovery replies', 0],
    [4, 'Day 4: Educational Breakdown', 'Step-by-Step Guide', 'Post a 5-tip breakdown on Instagram explaining why local shops lose walk-in conversions from cluttered posters.', 40, 'Inbound profile visits +25%', 0],
    [5, 'Day 5: Part-Time Retainer Pitch', 'Proposal Template', 'Apply to matching part-time design roles in the Jobs Hub and pitch a recurring 10-hr/week content retainer.', 45, '$600–$960/mo recurring anchor', 0],
    [6, 'Day 6: Client Case Walkthrough', 'Story Sequence', 'Share behind-the-scenes templates, color pairing rationale, and time-saved metrics in a 4-frame Instagram Story.', 35, '1–2 warm consultation calls', 0],
    [7, 'Day 7: Weekly Review & Close', 'Audit + Follow-Up', 'Review outreach metrics, follow up with warm leads, and lock in next week’s paid sprint or part-time shifts.', 45, 'Target $500+ week-1 bookings', 0],
  ] as const;

  for (const [dayNumber, dayTitle, format, action, mins, milestone, done] of seedTasks) {
    insertTask.run(defaultPlanId, dayNumber, dayTitle, format, action, mins, milestone, done);
  }
}

function seedGenesisProblems(): void {
  const existing = db.prepare('SELECT COUNT(*) as count FROM genesis_problems').get() as { count: number };
  if (existing.count > 0) return;

  const insertProblem = db.prepare(
    `INSERT INTO genesis_problems (user_id, workspace_key, title, industry, description, existing_gap, affected_group, urgency_score, source_type)
     VALUES (NULL, 'default', ?, ?, ?, ?, ?, ?, ?)`
  );

  const problems = [
    [
      'Independent cafes lose 18–25% of perishable afternoon inventory before close',
      'Local Food & Hospitality',
      'Neighborhood bakeries and coffee roasters bake fresh morning batches but lack predictive foot-traffic alerts or rapid dynamic surplus bundles in the final 2 hours of service.',
      'Delivery marketplaces charge 25–30% commissions and require manual menu updates too slow for 2-hour flash batches.',
      'Independent cafe owners & budget-conscious evening commuters',
      84,
      'ecosystem',
    ],
    [
      'Refurbished laptops sit idle in repair shops due to missing micro-warranty verification',
      'Circular Electronics & Repair',
      'Local repair workshops replace batteries and thermal paste reliably, yet buyers hesitate because second-hand devices lack verifiable component health logs.',
      'Generic classifieds offer zero diagnostic telemetry or standardized battery-cycle provenance.',
      'Students, remote workers & independent repair labs',
      81,
      'ecosystem',
    ],
    [
      'Micro-brands spend hours creating menus & flyers that fail accessibility and print bleed checks',
      'Creative & Print Operations',
      'Small studios and food shops design promos in consumer tools without contrast checks, QR attribution, or print-ready CMYK margins, causing costly reprints.',
      'Enterprise print preflight software is expensive and disconnected from local print shops.',
      'Neighborhood print studios, cafes & solo designers',
      76,
      'ecosystem',
    ],
    [
      'Part-time gig workers struggle to prove reliability across fragmented 4-hour shifts',
      'Workforce & Micro-Credentials',
      'Skilled part-time workers accumulate punctual shift history across multiple small shops, but resumes fail to capture verified micro-skills and shift dependability.',
      'Traditional job boards prioritize full-time corporate titles rather than verifiable local shift reliability.',
      'Part-time workers, students & small shop managers',
      88,
      'curated',
    ],
    [
      'Small wellness studios lose 30% of trial clients after week 2 due to zero habit follow-up',
      'Community Health & Wellness',
      'Boutique movement and mobility studios run strong in-person assessments but have no low-effort asynchronous check-in loop between weekly classes.',
      'Heavy CRM suites feel impersonal and are built for sales funnels instead of movement recovery.',
      'Wellness coaches & sedentary office workers',
      74,
      'ecosystem',
    ],
    [
      'Neighborhood seniors miss local civic & clinic updates buried in PDF notices',
      'Civic Accessibility',
      'Public clinics, libraries, and transit schedules publish critical updates as dense multi-page PDFs unreadable on mobile screens or by screen readers.',
      'Government portals rarely offer localized plain-language audio or high-contrast digests.',
      'Older adults, caregivers & community centers',
      89,
      'curated',
    ],
    [
      'Solo makers cannot validate physical product packaging before ordering 500-unit print runs',
      'Sustainable Packaging & Retail',
      'Artisan food and print creators over-order custom boxes and labels because prototyping shelf appeal and barcode scannability locally is slow.',
      'Online packaging factories enforce high minimum order quantities and long shipping lead times.',
      'Artisan food producers & indie print studios',
      72,
      'curated',
    ],
    [
      'Rural & suburban clinics lack fast equipment maintenance triage before technicians arrive',
      'Healthcare Operations',
      'Small outpatient clinics experience multi-day downtime on routine diagnostic peripherals when minor cable, power, or calibration faults go undiagnosed.',
      'OEM service contracts require slow ticket escalations without guided local pre-checks.',
      'Outpatient clinic staff & local electronics technicians',
      85,
      'curated',
    ],
  ] as const;

  for (const [title, industry, description, existingGap, affectedGroup, urgencyScore, sourceType] of problems) {
    insertProblem.run(title, industry, description, existingGap, affectedGroup, urgencyScore, sourceType);
  }
}

function seedRealityStarterChallenges(): void {
  const countRow = db
    .prepare('SELECT COUNT(*) as count FROM reality_challenges')
    .get() as { count: number };
  if (countRow.count > 0) return;

  const insertChallenge = db.prepare(
    `INSERT INTO reality_challenges (
       user_id, workspace_key, title, target_skills_json, tier, output_format,
       difficulty_level, estimated_hours, challenge_brief, real_world_context,
       deliverable_spec, acceptance_criteria_json, milestone_checklist_json,
       verification_prompt, source_type, status
     ) VALUES (NULL, 'default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'curated', 'assigned')`
  );

  insertChallenge.run(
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

