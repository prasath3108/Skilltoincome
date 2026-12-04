import { useEffect, useState, type FormEvent } from 'react';
import {
  Briefcase,
  Calendar,
  MapPin,
  Plus,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type {
  JobApplication,
  JobMatchResult,
  JobPosting,
  SkillItem,
  User,
  WorkSchedule,
  WorkerProfile,
} from '../types';

interface WorkerJobsViewProps {
  user: User | null;
  onRequireAuth: () => void;
  onSwitchToCustomer: () => void;
  onUserUpdated: (user: User) => void;
}

export function WorkerJobsView({
  user,
  onRequireAuth,
  onSwitchToCustomer,
  onUserUpdated,
}: WorkerJobsViewProps) {
  const [activeTab, setActiveTab] = useState<'browse' | 'ai_match' | 'profile' | 'applications'>('browse');
  const [searchQuery, setSearchQuery] = useState('');
  const [workTypeFilter, setWorkTypeFilter] = useState('all');
  const [locationFilter, setLocationFilter] = useState('All');

  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(true);

  // Worker profile state
  const [headline, setHeadline] = useState('Graphic Designer & Social Media Creator');
  const [experienceYears, setExperienceYears] = useState(2);
  const [experienceSummary, setExperienceSummary] = useState('');
  const [availabilityDays, setAvailabilityDays] = useState('Weekdays Afternoons, Weekends');
  const [availabilityHours, setAvailabilityHours] = useState('12-20 hrs/week');
  const [preferredWorkType, setPreferredWorkType] = useState<'on-site' | 'remote' | 'hybrid' | 'flexible'>('flexible');
  const [preferredLocation, setPreferredLocation] = useState('Downtown East');
  const [hourlyRateMin, setHourlyRateMin] = useState(18);
  const [skills, setSkills] = useState<SkillItem[]>([
    { skill_name: 'Graphic Design', proficiency: 'advanced' },
    { skill_name: 'Canva', proficiency: 'advanced' },
    { skill_name: 'Social Media', proficiency: 'intermediate' },
  ]);
  const [newSkillText, setNewSkillText] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);

  // AI Job Matching state
  const [matchPreferences, setMatchPreferences] = useState('');
  const [matching, setMatching] = useState(false);
  const [matches, setMatches] = useState<JobMatchResult[]>([]);
  const [matchModel, setMatchModel] = useState<string | null>(null);
  const [careerGuidance, setCareerGuidance] = useState<string | null>(null);
  const [matchError, setMatchError] = useState<string | null>(null);

  // Worker dashboard (applications & shifts)
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [schedules, setSchedules] = useState<WorkSchedule[]>([]);

  // Apply modal
  const [applyingJob, setApplyingJob] = useState<JobPosting | null>(null);
  const [coverNote, setCoverNote] = useState('');
  const [availabilityNote, setAvailabilityNote] = useState('');
  const [submittingApp, setSubmittingApp] = useState(false);
  const [appFeedback, setAppFeedback] = useState<string | null>(null);
  const [appError, setAppError] = useState<string | null>(null);

  const loadJobs = async (q = searchQuery, wt = workTypeFilter, loc = locationFilter) => {
    setLoadingJobs(true);
    try {
      const res = await apiFetch<{ jobs?: JobPosting[] }>(
        `/api/jobs?q=${encodeURIComponent(q)}&workType=${encodeURIComponent(wt)}&location=${encodeURIComponent(loc)}`
      );
      setJobs(Array.isArray(res?.jobs) ? res.jobs : []);
    } catch {
      setJobs([]);
    } finally {
      setLoadingJobs(false);
    }
  };

  const loadWorkerDashboard = async () => {
    if (!user) return;
    try {
      const res = await apiFetch<{
        workerProfile: WorkerProfile | null;
        skills: SkillItem[];
        applications: JobApplication[];
        schedules: WorkSchedule[];
      }>('/api/worker/dashboard');

      if (res.workerProfile) {
        setHeadline(res.workerProfile.headline || '');
        setExperienceYears(res.workerProfile.experience_years || 0);
        setExperienceSummary(res.workerProfile.experience_summary || '');
        setAvailabilityDays(res.workerProfile.availability_days || 'Flexible');
        setAvailabilityHours(res.workerProfile.availability_hours || '10-20 hrs/wk');
        setPreferredWorkType(res.workerProfile.preferred_work_type || 'flexible');
        setPreferredLocation(res.workerProfile.preferred_location || user.location || '');
        setHourlyRateMin(res.workerProfile.hourly_rate_min || 18);
      }
      if (Array.isArray(res.skills) && res.skills.length > 0) {
        setSkills(res.skills);
      }
      setApplications(Array.isArray(res.applications) ? res.applications : []);
      setSchedules(Array.isArray(res.schedules) ? res.schedules : []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadJobs('', 'all', 'All');
  }, []);

  useEffect(() => {
    if (user) {
      loadWorkerDashboard();
    } else {
      setApplications([]);
      setSchedules([]);
    }
  }, [user]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    loadJobs(searchQuery, workTypeFilter, locationFilter);
  };

  const addSkill = () => {
    const clean = newSkillText.trim();
    if (!clean) return;
    if (!skills.some((s) => s.skill_name.toLowerCase() === clean.toLowerCase())) {
      setSkills((prev) => [...prev, { skill_name: clean, proficiency: 'intermediate' }]);
    }
    setNewSkillText('');
  };

  const removeSkill = (name: string) => {
    setSkills((prev) => prev.filter((s) => s.skill_name !== name));
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setSavingProfile(true);
    setProfileNotice(null);
    try {
      const res = await apiFetch<{ user: User }>('/api/worker/profile', {
        method: 'PUT',
        body: JSON.stringify({
          headline,
          experienceYears,
          experienceSummary,
          availabilityDays,
          availabilityHours,
          preferredWorkType,
          preferredLocation,
          hourlyRateMin,
          skills,
        }),
      });
      onUserUpdated(res.user);
      setProfileNotice('Worker profile, availability, and skills saved to SQLite.');
      await loadWorkerDashboard();
    } catch (err) {
      setProfileNotice(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const runAiMatcher = async () => {
    setActiveTab('ai_match');
    setMatching(true);
    setMatchError(null);
    setCareerGuidance(null);
    try {
      const res = await apiFetch<{
        matches: JobMatchResult[];
        provider: 'gemini';
        model: string;
        careerGuidance?: string;
      }>('/api/jobs/match', {
        method: 'POST',
        body: JSON.stringify({
          skills: skills.map((s) => s.skill_name),
          experienceYears,
          experienceSummary,
          availabilityDays,
          availabilityHours,
          preferredWorkType,
          preferredLocation,
          hourlyRateMin,
          preferencesNote: matchPreferences,
        }),
      });
      setMatches(Array.isArray(res?.matches) ? res.matches : []);
      setMatchModel(res?.model || null);
      setCareerGuidance(res?.careerGuidance || null);
    } catch (err) {
      setMatches([]);
      setMatchError(err instanceof Error ? err.message : 'Job matching failed.');
    } finally {
      setMatching(false);
    }
  };

  const submitApplication = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!applyingJob) return;

    setSubmittingApp(true);
    setAppError(null);
    try {
      await apiFetch(`/api/jobs/${applyingJob.id}/apply`, {
        method: 'POST',
        body: JSON.stringify({
          coverNote,
          availabilityNote: availabilityNote || `${availabilityDays} (${availabilityHours})`,
        }),
      });
      setAppFeedback(`Application submitted for ${applyingJob.title} at ${applyingJob.shop_name}.`);
      setApplyingJob(null);
      setCoverNote('');
      setAvailabilityNote('');
      await loadWorkerDashboard();
      setActiveTab('applications');
    } catch (err) {
      setAppError(err instanceof Error ? err.message : 'Failed to submit application.');
    } finally {
      setSubmittingApp(false);
    }
  };

  const appliedJobIds = new Set(applications.map((a) => a.job_id));

  return (
    <div className="space-y-6">
      {/* Header & Account Mode Switch */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-slate-100">
              Part-Time Jobs & Worker Hub
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Match your skills and availability to real local business openings, track applications, and manage shifts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={runAiMatcher}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI Match Jobs
            </button>
            <button
              type="button"
              onClick={onSwitchToCustomer}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Switch to Customer Marketplace
            </button>
          </div>
        </div>

        {/* Navigation Segmented Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 w-fit">
          {[
            { id: 'browse', label: `Open Jobs (${jobs.length})` },
            { id: 'ai_match', label: 'AI-Recommended' },
            { id: 'profile', label: 'Skills & Availability' },
            { id: 'applications', label: `Applications & Shifts (${applications.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {appFeedback && (
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {appFeedback}
        </div>
      )}

      {/* TAB 1: Browse & Filter Open Jobs */}
      {activeTab === 'browse' && (
        <div className="space-y-5">
          <form
            onSubmit={handleSearch}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col md:flex-row gap-3"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by skill (Canva, espresso, laptop repair) or title..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <select
              value={workTypeFilter}
              onChange={(e) => {
                setWorkTypeFilter(e.target.value);
                loadJobs(searchQuery, e.target.value, locationFilter);
              }}
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Work Types</option>
              <option value="on-site">On-site</option>
              <option value="hybrid">Hybrid</option>
              <option value="remote">Remote</option>
            </select>
            <select
              value={locationFilter}
              onChange={(e) => {
                setLocationFilter(e.target.value);
                loadJobs(searchQuery, workTypeFilter, e.target.value);
              }}
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="All">All Locations</option>
              <option value="Downtown East">Downtown East</option>
              <option value="Midtown West">Midtown West</option>
            </select>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 whitespace-nowrap"
            >
              Filter Jobs
            </button>
          </form>

          {loadingJobs ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Loading open positions...
            </div>
          ) : jobs.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No open part-time jobs matched your search filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {jobs.map((job) => {
                const alreadyApplied = appliedJobIds.has(job.id);
                return (
                  <div
                    key={job.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between space-y-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {job.shop_name} · {job.work_type}
                          </div>
                          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                            {job.title}
                          </h3>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400">
                            ${job.pay_rate}/{job.pay_unit === 'hourly' ? 'hr' : job.pay_unit}
                          </div>
                        </div>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {job.description}
                      </p>
                      <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1 pt-1">
                        <div>
                          <strong className="text-slate-700 dark:text-slate-200">Skills:</strong> {job.required_skills || 'General'}
                        </div>
                        <div>
                          <strong className="text-slate-700 dark:text-slate-200">Schedule:</strong> {job.timings}
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                        <MapPin className="w-3.5 h-3.5" />
                        {job.location}
                      </span>
                      <button
                        type="button"
                        disabled={alreadyApplied}
                        onClick={() => {
                          if (!user) {
                            onRequireAuth();
                            return;
                          }
                          setApplyingJob(job);
                          setAppError(null);
                        }}
                        className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 transition-colors whitespace-nowrap"
                      >
                        {alreadyApplied ? 'Applied' : 'Apply Now'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: AI-Powered Job Matcher */}
      {activeTab === 'ai_match' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  AI-Powered Job Matching
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Evaluates your skills ({skills.map((s) => s.skill_name).join(', ') || 'none set'}), availability ({availabilityDays}), and pay preferences against real SQLite job records.
                </p>
              </div>
              <button
                type="button"
                disabled={matching}
                onClick={runAiMatcher}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
              >
                {matching ? 'Matching...' : 'Refresh AI Recommendations'}
              </button>
            </div>

            <input
              type="text"
              value={matchPreferences}
              onChange={(e) => setMatchPreferences(e.target.value)}
              placeholder="Optional preference note (e.g. Looking for creative Canva work on weekends near Downtown East)"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />

            {matchError && (
              <p className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2">
                {matchError}
              </p>
            )}
          </div>

          {matching ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Analyzing your skills, experience, salary expectations, and open jobs with Gemini AI...
            </div>
          ) : matches.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Click &ldquo;Refresh AI Recommendations&rdquo; to match open database jobs against your skills and schedule.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Powered by Google Gemini ({matchModel || 'gemini-4-hydrogen'}) + SQLite Matcher
              </div>
              {careerGuidance && (
                <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/60 dark:bg-indigo-950/30 p-4 text-xs text-slate-700 dark:text-slate-200 space-y-1">
                  <div className="font-semibold text-indigo-700 dark:text-indigo-300">
                    Career & First-Move Guidance
                  </div>
                  <p className="leading-relaxed">{careerGuidance}</p>
                </div>
              )}
              {matches.map((m) => {
                const alreadyApplied = appliedJobIds.has(m.job.id);
                return (
                  <div
                    key={m.job.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {m.job.shop_name} · {m.job.location} · {m.job.work_type}
                        </div>
                        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">{m.job.title}</h3>
                        <div className="text-xs font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                          ${m.job.pay_rate}/{m.job.pay_unit === 'hourly' ? 'hr' : m.job.pay_unit} · {m.job.timings}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <div className="text-xs text-slate-500 dark:text-slate-400">Match Score</div>
                          <div className="text-lg font-mono-tabular font-bold text-indigo-600 dark:text-indigo-400">
                            {m.matchScore}%
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={alreadyApplied}
                          onClick={() => {
                            if (!user) {
                              onRequireAuth();
                              return;
                            }
                            setApplyingJob(m.job);
                            setAppError(null);
                          }}
                          className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-500 whitespace-nowrap"
                        >
                          {alreadyApplied ? 'Applied' : 'Apply Now'}
                        </button>
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-1.5">
                      <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        Why this job fits your profile
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {m.aiExplanation}
                      </p>
                      {m.matchFactors.length > 0 && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                          Factors: {m.matchFactors.join(' · ')}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Worker Profile, Skills & Availability */}
      {activeTab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
        >
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Worker Profile, Skills & Availability
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Saved directly to SQLite and used by business owners & the AI job matcher
              </p>
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {savingProfile ? 'Saving...' : user ? 'Save Worker Profile' : 'Sign In to Save'}
            </button>
          </div>

          {profileNotice && (
            <p className="text-xs text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900 rounded-lg px-3 py-2">
              {profileNotice}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Professional Headline
              </label>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Years Experience
                </label>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(Number(e.target.value) || 0)}
                  className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Min Hourly Rate ($)
                </label>
                <input
                  type="number"
                  min={10}
                  value={hourlyRateMin}
                  onChange={(e) => setHourlyRateMin(Number(e.target.value) || 15)}
                  className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Available Days
              </label>
              <input
                type="text"
                value={availabilityDays}
                onChange={(e) => setAvailabilityDays(e.target.value)}
                placeholder="Mon, Wed, Fri, Sat, Sun"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Preferred Hours / Shift Window
              </label>
              <input
                type="text"
                value={availabilityHours}
                onChange={(e) => setAvailabilityHours(e.target.value)}
                placeholder="Afternoons & Weekends (12-18 hrs/wk)"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Preferred Work Type
              </label>
              <select
                value={preferredWorkType}
                onChange={(e) =>
                  setPreferredWorkType(e.target.value as 'on-site' | 'remote' | 'hybrid' | 'flexible')
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="flexible">Flexible (Any)</option>
                <option value="on-site">On-site</option>
                <option value="hybrid">Hybrid</option>
                <option value="remote">Remote</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Preferred Location
              </label>
              <input
                type="text"
                value={preferredLocation}
                onChange={(e) => setPreferredLocation(e.target.value)}
                placeholder="Downtown East"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Experience Summary
            </label>
            <textarea
              rows={3}
              value={experienceSummary}
              onChange={(e) => setExperienceSummary(e.target.value)}
              placeholder="Summarize projects, local shop experience, tools, or certifications..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="space-y-2.5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Skills ({skills.length})
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={newSkillText}
                onChange={(e) => setNewSkillText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSkill();
                  }
                }}
                placeholder="Add a skill (e.g. Canva, Social Media, Espresso, Laptop Repair)"
                className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={addSkill}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {skills.map((s) => (
                <button
                  key={s.skill_name}
                  type="button"
                  onClick={() => removeSkill(s.skill_name)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 hover:border-red-400"
                  title="Click to remove skill"
                >
                  <span>{s.skill_name}</span>
                  <X className="w-3 h-3 text-slate-400" />
                </button>
              ))}
            </div>
          </div>
        </form>
      )}

      {/* TAB 4: Applications & Hired Shifts */}
      {activeTab === 'applications' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              My Job Applications ({applications.length})
            </h2>
            {!user ? (
              <div className="py-6 space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sign in to track your submitted job applications.
                </p>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white"
                >
                  Sign In
                </button>
              </div>
            ) : applications.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No applications submitted yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {applications.map((app) => (
                  <div key={app.id} className="py-3.5 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {app.job_title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {app.shop_name} · ${app.pay_rate}/{app.pay_unit === 'hourly' ? 'hr' : app.pay_unit}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold uppercase tracking-wide ${
                          app.status === 'accepted'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : app.status === 'shortlisted'
                              ? 'text-indigo-600 dark:text-indigo-400'
                              : app.status === 'rejected'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {app.status}
                      </span>
                    </div>
                    {app.cover_note && (
                      <p className="text-xs text-slate-600 dark:text-slate-400">{app.cover_note}</p>
                    )}
                    {app.owner_notes && (
                      <p className="text-[11px] text-indigo-700 dark:text-indigo-300">
                        Owner note: {app.owner_notes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Accepted Jobs & Active Shifts ({schedules.length})
            </h2>
            {schedules.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                When a business owner accepts your application, your shifts appear here automatically.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {schedules.map((sc) => (
                  <div key={sc.id} className="py-3.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {sc.role_title}
                      </span>
                      <span className="text-xs font-semibold uppercase text-emerald-700 dark:text-emerald-400">
                        {sc.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {sc.shop_name} · {sc.shop_address || 'Local'}
                    </div>
                    <div className="text-xs font-mono-tabular text-slate-700 dark:text-slate-300">
                      {sc.shift_day} · {sc.shift_time}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Apply Job Modal */}
      {applyingJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Apply for {applyingJob.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {applyingJob.shop_name} · ${applyingJob.pay_rate}/{applyingJob.pay_unit === 'hourly' ? 'hr' : applyingJob.pay_unit}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApplyingJob(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {appError && <p className="text-xs text-red-600 dark:text-red-400">{appError}</p>}

            <form onSubmit={submitApplication} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Why you’re a strong fit
                </label>
                <textarea
                  rows={3}
                  required
                  value={coverNote}
                  onChange={(e) => setCoverNote(e.target.value)}
                  placeholder="Highlight your relevant skills and experience..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Your Availability for this Role
                </label>
                <input
                  type="text"
                  value={availabilityNote}
                  onChange={(e) => setAvailabilityNote(e.target.value)}
                  placeholder={`${availabilityDays} (${availabilityHours})`}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setApplyingJob(null)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingApp}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {submittingApp ? 'Submitting...' : 'Submit Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
