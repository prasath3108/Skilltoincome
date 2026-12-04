import { ThinkingLevel, Type } from '@google/genai';
import { db } from './db.ts';
import { GEMINI_MODEL, generateGeminiJson } from './gemini.ts';

export interface JobRow {
  id: number;
  shop_id: number;
  owner_user_id: number;
  title: string;
  description: string;
  pay_rate: number;
  pay_unit: string;
  timings: string;
  requirements: string;
  required_skills: string;
  location: string;
  work_type: string;
  status: string;
  created_at: string;
  shop_name: string;
  shop_category: string;
  shop_image_url: string;
}

export interface WorkerMatchInput {
  userId?: number;
  skills: string[];
  experienceYears: number;
  experienceSummary: string;
  availabilityDays: string;
  availabilityHours: string;
  preferredWorkType: string;
  preferredLocation: string;
  hourlyRateMin: number;
  preferredPlatforms?: string;
  preferencesNote?: string;
}

export interface JobMatchResult {
  job: JobRow;
  matchScore: number;
  matchedSkills: string[];
  matchFactors: string[];
  aiExplanation: string;
}

export interface MatchJobsResponse {
  matches: JobMatchResult[];
  provider: 'gemini';
  model: string;
  careerGuidance?: string;
}

function normalizeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9+#]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

export function loadWorkerMatchInput(userId: number, overrides?: Partial<WorkerMatchInput>): WorkerMatchInput {
  const userRow = db
    .prepare('SELECT location FROM users WHERE id = ?')
    .get(userId) as { location: string } | undefined;

  const profile = db
    .prepare('SELECT * FROM worker_profiles WHERE user_id = ?')
    .get(userId) as
    | {
        experience_years: number;
        experience_summary: string;
        availability_days: string;
        availability_hours: string;
        preferred_work_type: string;
        preferred_location: string;
        hourly_rate_min: number;
      }
    | undefined;

  const skillRows = db
    .prepare('SELECT skill_name FROM skills WHERE user_id = ?')
    .all(userId) as Array<{ skill_name: string }>;

  const plannerRow = db
    .prepare('SELECT platform, skill, income_goal FROM planner_plans WHERE workspace_key = ?')
    .get(`user_${userId}`) as { platform: string; skill: string; income_goal: number } | undefined;

  return {
    userId,
    skills: overrides?.skills?.length ? overrides.skills : skillRows.map((s) => s.skill_name),
    experienceYears: overrides?.experienceYears ?? profile?.experience_years ?? 1,
    experienceSummary: overrides?.experienceSummary ?? profile?.experience_summary ?? '',
    availabilityDays: overrides?.availabilityDays ?? profile?.availability_days ?? 'Flexible',
    availabilityHours: overrides?.availabilityHours ?? profile?.availability_hours ?? 'Part-time',
    preferredWorkType: overrides?.preferredWorkType ?? profile?.preferred_work_type ?? 'flexible',
    preferredLocation: overrides?.preferredLocation ?? profile?.preferred_location ?? userRow?.location ?? '',
    hourlyRateMin: overrides?.hourlyRateMin ?? profile?.hourly_rate_min ?? 15,
    preferredPlatforms: overrides?.preferredPlatforms ?? plannerRow?.platform ?? '',
    preferencesNote: overrides?.preferencesNote ?? '',
  };
}

export async function matchJobsForWorker(input: WorkerMatchInput): Promise<MatchJobsResponse> {
  const openJobs = db
    .prepare(
      `SELECT j.*, s.name as shop_name, s.category as shop_category, s.image_url as shop_image_url
       FROM job_postings j
       JOIN shops s ON s.id = j.shop_id
       WHERE j.status = 'open'
       ORDER BY j.created_at DESC`
    )
    .all() as JobRow[];

  if (openJobs.length === 0) {
    return {
      matches: [],
      provider: 'gemini',
      model: GEMINI_MODEL,
    };
  }

  const workerSkillLower = input.skills.map((s) => s.trim().toLowerCase()).filter(Boolean);
  const workerTokens = new Set<string>([
    ...workerSkillLower.flatMap((s) => normalizeTokens(s)),
    ...normalizeTokens(input.experienceSummary),
    ...normalizeTokens(input.preferencesNote || ''),
  ]);
  const availTokens = new Set<string>([
    ...normalizeTokens(input.availabilityDays),
    ...normalizeTokens(input.availabilityHours),
  ]);

  const scored = openJobs.map((job) => {
    let score = 15;
    const matchedSkills: string[] = [];
    const matchFactors: string[] = [];

    const reqSkillsList = job.required_skills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const jobCorpusTokens = new Set(
      normalizeTokens(`${job.title} ${job.description} ${job.requirements} ${job.required_skills}`)
    );

    for (const skill of input.skills) {
      const sLower = skill.trim().toLowerCase();
      if (!sLower) continue;
      const tokens = normalizeTokens(sLower);
      const exactMatch = reqSkillsList.some(
        (rs) => rs.toLowerCase().includes(sLower) || sLower.includes(rs.toLowerCase())
      );
      const tokenMatch = tokens.some((t) => jobCorpusTokens.has(t));
      if (exactMatch || tokenMatch) {
        matchedSkills.push(skill.trim());
      }
    }

    if (matchedSkills.length > 0) {
      score += Math.min(45, matchedSkills.length * 16);
      matchFactors.push(`Skill fit: ${matchedSkills.join(', ')}`);
    } else {
      let overlapCount = 0;
      for (const tok of workerTokens) {
        if (jobCorpusTokens.has(tok)) overlapCount += 1;
      }
      if (overlapCount > 0) {
        score += Math.min(20, overlapCount * 6);
        matchFactors.push('Experience keywords align with job duties');
      }
    }

    if (
      input.preferredLocation &&
      job.location &&
      (job.location.toLowerCase().includes(input.preferredLocation.toLowerCase()) ||
        input.preferredLocation.toLowerCase().includes(job.location.toLowerCase()))
    ) {
      score += 14;
      matchFactors.push(`Location match (${job.location})`);
    } else if (job.work_type === 'remote') {
      score += 12;
      matchFactors.push('Remote-friendly role');
    }

    if (
      input.preferredWorkType === 'flexible' ||
      input.preferredWorkType.toLowerCase() === job.work_type.toLowerCase()
    ) {
      score += 10;
      matchFactors.push(`Preferred work type (${job.work_type})`);
    }

    const timingTokens = normalizeTokens(job.timings);
    const timingOverlap = timingTokens.filter((t) => availTokens.has(t));
    if (timingOverlap.length > 0 || input.availabilityDays.toLowerCase().includes('flexible')) {
      score += 10;
      matchFactors.push(`Timing compatibility (${job.timings})`);
    }

    if (job.pay_unit === 'hourly' && job.pay_rate >= input.hourlyRateMin) {
      score += 8;
      matchFactors.push(`Meets salary expectation ($${job.pay_rate}/hr)`);
    } else if (job.pay_unit !== 'hourly') {
      score += 6;
      matchFactors.push(`Structured ${job.pay_unit} pay ($${job.pay_rate})`);
    }

    return {
      job,
      matchScore: Math.min(99, Math.max(20, score)),
      matchedSkills,
      matchFactors,
      aiExplanation: '',
    };
  });

  scored.sort((a, b) => b.matchScore - a.matchScore);
  const topCandidates = scored.slice(0, 4);

  const systemInstruction = `You are a career strategist and job matching AI for Skill to Income Planner.
Evaluate the user's skills, projects & experience summary, salary expectations (minimum hourly rate), preferred platforms/work type, and availability against the REAL open job postings provided from SQLite.
Never invent job postings, companies, pay rates, or requirements. Only reference the exact job IDs provided.
Provide concrete, tailored reasoning for each job plus actionable career & first-move guidance.`;

  const userPrompt = JSON.stringify({
    workerProfile: {
      skills: input.skills,
      experienceYears: input.experienceYears,
      projectsAndExperience: input.experienceSummary,
      availabilityDays: input.availabilityDays,
      availabilityHours: input.availabilityHours,
      preferredWorkType: input.preferredWorkType,
      preferredLocation: input.preferredLocation,
      salaryExpectationHourlyMin: input.hourlyRateMin,
      preferredPlatforms: input.preferredPlatforms || '',
      preferencesNote: input.preferencesNote || '',
    },
    candidateJobs: topCandidates.map((c) => ({
      jobId: c.job.id,
      shopName: c.job.shop_name,
      title: c.job.title,
      description: c.job.description,
      requiredSkills: c.job.required_skills,
      requirements: c.job.requirements,
      timings: c.job.timings,
      location: c.job.location,
      workType: c.job.work_type,
      payRate: `${c.job.pay_rate} (${c.job.pay_unit})`,
      computedScore: c.matchScore,
      computedMatchedSkills: c.matchedSkills,
    })),
  });

  const { data, model } = await generateGeminiJson<{
    recommendations: Array<{ jobId: number; explanation: string }>;
    careerGuidance: string;
  }>({
    systemInstruction,
    contents: userPrompt,
    thinkingLevel: ThinkingLevel.LOW,
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        recommendations: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              jobId: { type: Type.INTEGER, description: 'Exact ID of the candidate job.' },
              explanation: {
                type: Type.STRING,
                description:
                  '2-3 sentences explaining why this job matches the user skills, experience/projects, salary expectation, schedule, and how to stand out when applying.',
              },
            },
            required: ['jobId', 'explanation'],
          },
        },
        careerGuidance: {
          type: Type.STRING,
          description:
            '2 sentences of overall career recommendation and immediate first-move advice tailored to their profile.',
        },
      },
      required: ['recommendations', 'careerGuidance'],
    },
  });

  for (const rec of data.recommendations || []) {
    const target = topCandidates.find((c) => c.job.id === Number(rec.jobId));
    if (target && rec.explanation?.trim()) {
      target.aiExplanation = rec.explanation.trim();
    }
  }

  for (const candidate of topCandidates) {
    if (!candidate.aiExplanation) {
      throw new Error('Gemini did not return match explanations for all candidate jobs.');
    }
  }

  return {
    matches: topCandidates,
    provider: 'gemini',
    model,
    careerGuidance: data.careerGuidance?.trim(),
  };
}
