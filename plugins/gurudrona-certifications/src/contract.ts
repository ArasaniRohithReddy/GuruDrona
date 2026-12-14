/** GuruDrona certifications — pure types, XP/levels/streaks, seeded picks.
 *  Browser-safe (no Node built-ins): shared by frontend, backend and tests. */

export interface Question {
  id: string;
  trackId: string;
  domainId: string;
  prompt: string;
  options: string[];
  answer: number;
  explanation: string;
}

export interface Lesson {
  id: string;
  domainId: string;
  title: string;
  /** Step 1 of the five-step lesson: the idea in two lines. */
  thirtySecond: string;
  /** Step 3: explanation (markdown). */
  explanation: string;
  /** Step 4: the trap to spot. */
  examTip: string;
  /** Step 2: try it yourself — a Floci lab or a do-it-now prompt. */
  handsOn: { text: string; flociLabId?: string };
  quizIds: string[];
}

export interface Domain {
  id: string;
  title: string;
  weight?: string;
  lessonIds: string[];
}

export interface Track {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  passScore: number;
  domains: Domain[];
  lessons: Lesson[];
  /** Outline objectives for agent-taught tracks (AI-901 starter). */
  objectives?: string[];
}

export interface GlossaryTerm {
  term: string;
  short: string;
  clue: string;
}

export interface Settings {
  defaultTrack: string;
}

export const DEFAULT_SETTINGS: Settings = { defaultTrack: "az-900" };

export const LEVELS = [
  { name: "Seed", min: 0 },
  { name: "Explorer", min: 100 },
  { name: "Practitioner", min: 300 },
  { name: "Builder", min: 600 },
  { name: "Architect", min: 1000 },
  { name: "Guru", min: 1500 },
] as const;

export function levelForXp(xp: number): { name: string; min: number; nextMin: number | null; progress: number } {
  let idx = 0;
  for (let i = 0; i < LEVELS.length; i++) if (xp >= LEVELS[i]!.min) idx = i;
  const current = LEVELS[idx]!;
  const next = LEVELS[idx + 1] ?? null;
  return {
    name: current.name,
    min: current.min,
    nextMin: next?.min ?? null,
    progress: next ? Math.min(1, Math.max(0, (xp - current.min) / (next.min - current.min))) : 1,
  };
}

export const XP = {
  lessonComplete: 30,
  quizCorrect: 5,
  mockCorrect: 3,
  mockPassBonus: 20,
  dailyCorrect: 10,
  sortComplete: 15,
  matchComplete: 15,
  whoAmICorrect: 10,
} as const;

export interface BadgeContext {
  lessonsCompleted: number;
  bestLessonScore: number;
  streakCount: number;
  xp: number;
  mockPassed: boolean;
  gamePlays: number;
  domainCleared: boolean;
}

export const BADGES: Array<{ id: string; label: string; desc: string; test: (c: BadgeContext) => boolean }> = [
  { id: "first-steps", label: "First Steps", desc: "Complete your first lesson quiz (75%+)", test: (c) => c.lessonsCompleted >= 1 },
  { id: "sharp-shooter", label: "Sharp Shooter", desc: "Score 80% or more on a lesson quiz", test: (c) => c.bestLessonScore >= 80 },
  { id: "domain-clear", label: "Domain Clear", desc: "Complete every lesson in one domain", test: (c) => c.domainCleared },
  { id: "mock-pass", label: "Mock Pass", desc: "Score 700+ on a mock exam", test: (c) => c.mockPassed },
  { id: "streak-3", label: "On a Roll", desc: "Keep a 3-day study streak", test: (c) => c.streakCount >= 3 },
  { id: "practitioner", label: "Practitioner", desc: "Reach Practitioner level (300 XP)", test: (c) => c.xp >= 300 },
  { id: "game-on", label: "Game On", desc: "Play 5 learning games", test: (c) => c.gamePlays >= 5 },
];

export interface ProgressState {
  version: 1;
  xp: number;
  streak: { lastDate: string | null; count: number };
  badges: string[];
  lessons: Record<string, { score: number; at: string }>;
  quizzesTaken: number;
  bestMock: Record<string, number>;
  mockAttempts: number;
  games: { plays: number; dailyLast: string | null };
  seenQuestions: Record<string, number>;
  mockAttempt: {
    trackId: string;
    questionIds: string[];
    startedAt: string;
    minutes: number;
    answers: Record<string, number>;
    flagged: string[];
  } | null;
}

export function emptyProgress(): ProgressState {
  return {
    version: 1,
    xp: 0,
    streak: { lastDate: null, count: 0 },
    badges: [],
    lessons: {},
    quizzesTaken: 0,
    bestMock: {},
    mockAttempts: 0,
    games: { plays: 0, dailyLast: null },
    seenQuestions: {},
    mockAttempt: null,
  };
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

export function parseProgress(value: unknown): ProgressState {
  const state = emptyProgress();
  const r = record(value);
  if (!r || r.version !== 1) return state;
  if (typeof r.xp === "number" && Number.isFinite(r.xp) && r.xp >= 0) state.xp = Math.floor(r.xp);
  const streak = record(r.streak);
  if (streak && typeof streak.lastDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(streak.lastDate) && typeof streak.count === "number") {
    state.streak = { lastDate: streak.lastDate, count: Math.max(0, Math.floor(streak.count)) };
  }
  if (Array.isArray(r.badges)) state.badges = r.badges.filter((b): b is string => typeof b === "string");
  const lessons = record(r.lessons);
  if (lessons) {
    for (const [id, v] of Object.entries(lessons)) {
      const entry = record(v);
      if (entry && typeof entry.score === "number") {
        state.lessons[id] = { score: Math.max(0, Math.min(100, entry.score)), at: typeof entry.at === "string" ? entry.at : "" };
      }
    }
  }
  if (typeof r.quizzesTaken === "number") state.quizzesTaken = Math.max(0, Math.floor(r.quizzesTaken));
  const bestMock = record(r.bestMock);
  if (bestMock) {
    for (const [k, v] of Object.entries(bestMock)) if (typeof v === "number") state.bestMock[k] = v;
  }
  if (typeof r.mockAttempts === "number") state.mockAttempts = Math.max(0, Math.floor(r.mockAttempts));
  const games = record(r.games);
  if (games) {
    state.games.plays = typeof games.plays === "number" ? Math.max(0, Math.floor(games.plays)) : 0;
    state.games.dailyLast = typeof games.dailyLast === "string" ? games.dailyLast : null;
  }
  const seen = record(r.seenQuestions);
  if (seen) {
    for (const [k, v] of Object.entries(seen)) if (typeof v === "number") state.seenQuestions[k] = Math.max(0, Math.floor(v));
  }
  const attempt = record(r.mockAttempt);
  if (attempt && typeof attempt.trackId === "string" && Array.isArray(attempt.questionIds)) {
    state.mockAttempt = {
      trackId: attempt.trackId,
      questionIds: attempt.questionIds.filter((q): q is string => typeof q === "string"),
      startedAt: typeof attempt.startedAt === "string" ? attempt.startedAt : "",
      minutes: typeof attempt.minutes === "number" ? attempt.minutes : 20,
      answers: {},
      flagged: Array.isArray(attempt.flagged) ? attempt.flagged.filter((f): f is string => typeof f === "string") : [],
    };
    const answers = record(attempt.answers);
    if (answers) {
      for (const [k, v] of Object.entries(answers)) if (typeof v === "number") state.mockAttempt.answers[k] = v;
    }
  }
  return state;
}

export function todayLocalISO(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function shiftDateISO(iso: string, deltaDays: number): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

/** Advance the streak for "today". Mutates and returns the streak record. */
export function touchStreak(state: ProgressState, today: string): ProgressState["streak"] {
  if (state.streak.lastDate === today) return state.streak;
  if (state.streak.lastDate === shiftDateISO(today, -1)) {
    state.streak = { lastDate: today, count: state.streak.count + 1 };
  } else {
    state.streak = { lastDate: today, count: 1 };
  }
  return state.streak;
}

export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic seeded pick (same seed → same selection, everywhere). */
export function pickSeeded<T>(items: readonly T[], count: number, seedText: string): T[] {
  const rand = mulberry32(hashSeed(seedText));
  const pool = [...items];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, Math.max(0, Math.min(count, pool.length)));
}

export interface DomainScore { correct: number; total: number; percent: number }

export function scoreAnswers(
  questions: readonly Question[],
  answers: Record<string, number>,
): { correct: number; total: number; percent: number; scaled1000: number; byDomain: Record<string, DomainScore> } {
  const byDomain: Record<string, DomainScore> = {};
  let correct = 0;
  for (const q of questions) {
    const bucket = (byDomain[q.domainId] ??= { correct: 0, total: 0, percent: 0 });
    bucket.total++;
    if (answers[q.id] === q.answer) {
      correct++;
      bucket.correct++;
    }
  }
  for (const bucket of Object.values(byDomain)) {
    bucket.percent = bucket.total ? Math.round((bucket.correct / bucket.total) * 100) : 0;
  }
  const total = questions.length;
  const percent = total ? Math.round((correct / total) * 100) : 0;
  return { correct, total, percent, scaled1000: total ? Math.round((correct / total) * 1000) : 0, byDomain };
}

export function parseSettings(value: unknown): Settings {
  const r = record(value) ?? {};
  return { defaultTrack: r.defaultTrack === "ai-901" || r.defaultTrack === "az-900" ? (r.defaultTrack as string) : DEFAULT_SETTINGS.defaultTrack };
}

export function parseSettingChange(value: unknown): { key: "defaultTrack"; value: string } {
  const r = record(value);
  if (!r || r.key !== "defaultTrack" || typeof r.value !== "string") {
    throw new Error('Expected {key:"defaultTrack", value:string}');
  }
  return { key: "defaultTrack", value: parseSettings({ defaultTrack: r.value }).defaultTrack };
}
