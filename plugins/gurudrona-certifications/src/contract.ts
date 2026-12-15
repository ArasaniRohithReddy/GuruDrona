/** GuruDrona certifications — pure types, XP/levels/streaks, seeded picks.
 *  Browser-safe (no Node built-ins): shared by frontend, backend and tests. */

export type QuestionKind = "single" | "multi" | "order" | "dropdown";

export interface Question {
  id: string;
  trackId: string;
  domainId: string;
  prompt: string;
  options: string[];
  /** single: index · multi: index set · order: correct sequence of option indices · dropdown: choice index per blank. */
  answer: number | number[];
  explanation: string;
  kind?: QuestionKind;
  /** dropdown only: option list per blank (prompt contains {{1}}, {{2}}, …). */
  blanks?: string[][];
}

export type AnswerValue = number | number[];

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

export const TRACK_IDS = ["az-900", "ai-901", "az-104", "ai-200", "ai-103", "ai-500", "gh-300"] as const;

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
  lightningCorrect: 2,
  interview: 5,
  flashcardKnown: 2,
  agentLessonComplete: 10,
  whatifComplete: 10,
  tourComplete: 15,
  builderPass: 20,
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

export interface ShellState {
  resourceGroups: string[];
  vms: Array<{ name: string; rg: string; powerState: string }>;
  storageAccounts: string[];
  meterHours: number;
}

export interface StudyPlanDay {
  date: string;
  items: string[];
}

export interface ProgressState {
  version: 1;
  xp: number;
  streak: { lastDate: string | null; count: number };
  badges: string[];
  lessons: Record<string, { score: number; at: string }>;
  quizzesTaken: number;
  bestMock: Record<string, number>;
  mockAttempts: number;
  games: { plays: number; dailyLast: string | null; whatifDone: Record<string, string>; interviewDone: Record<string, string>; tourDone: Record<string, string>; builderDone: boolean };
  seenQuestions: Record<string, number>;
  missedQuestions: Record<string, number>;
  bookmarks: string[];
  notes: Record<string, string>;
  flashcardsKnown: string[];
  studyPlan: { trackId: string; examDate: string; minutesPerDay: number; createdAt: string; days: StudyPlanDay[] } | null;
  shell: ShellState;
  mockAttempt: {
    trackId: string;
    questionIds: string[];
    startedAt: string;
    minutes: number;
    answers: Record<string, AnswerValue>;
    flagged: string[];
  } | null;
}

export function emptyShellState(): ShellState {
  return { resourceGroups: [], vms: [], storageAccounts: [], meterHours: 0 };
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
    games: { plays: 0, dailyLast: null, whatifDone: {}, interviewDone: {}, tourDone: {}, builderDone: false },
    seenQuestions: {},
    missedQuestions: {},
    bookmarks: [],
    notes: {},
    flashcardsKnown: [],
    studyPlan: null,
    shell: emptyShellState(),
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
    const whatif = record(games.whatifDone);
    if (whatif) {
      for (const [k, v] of Object.entries(whatif)) if (typeof v === "string") state.games.whatifDone[k] = v;
    }
    const interview = record(games.interviewDone);
    if (interview) {
      for (const [k, v] of Object.entries(interview)) if (typeof v === "string") state.games.interviewDone[k] = v;
    }
    const tours = record(games.tourDone);
    if (tours) {
      for (const [k, v] of Object.entries(tours)) if (typeof v === "string") state.games.tourDone[k] = v;
    }
    if (typeof games.builderDone === "boolean") state.games.builderDone = games.builderDone;
  }
  const seen = record(r.seenQuestions);
  if (seen) {
    for (const [k, v] of Object.entries(seen)) if (typeof v === "number") state.seenQuestions[k] = Math.max(0, Math.floor(v));
  }
  const missed = record(r.missedQuestions);
  if (missed) {
    for (const [k, v] of Object.entries(missed)) if (typeof v === "number") state.missedQuestions[k] = Math.max(0, Math.floor(v));
  }
  if (Array.isArray(r.bookmarks)) state.bookmarks = r.bookmarks.filter((b): b is string => typeof b === "string");
  const notes = record(r.notes);
  if (notes) {
    for (const [k, v] of Object.entries(notes)) if (typeof v === "string") state.notes[k] = v.slice(0, 4000);
  }
  if (Array.isArray(r.flashcardsKnown)) {
    state.flashcardsKnown = [...new Set(r.flashcardsKnown.filter((b): b is string => typeof b === "string"))];
  }
  const plan = record(r.studyPlan);
  if (plan && typeof plan.trackId === "string" && typeof plan.examDate === "string" && Array.isArray(plan.days)) {
    state.studyPlan = {
      trackId: plan.trackId,
      examDate: plan.examDate,
      minutesPerDay: typeof plan.minutesPerDay === "number" ? plan.minutesPerDay : 20,
      createdAt: typeof plan.createdAt === "string" ? plan.createdAt : "",
      days: plan.days.flatMap((d) => {
        const day = record(d);
        if (!day || typeof day.date !== "string" || !Array.isArray(day.items)) return [];
        return [{ date: day.date, items: day.items.filter((i): i is string => typeof i === "string") }];
      }),
    };
  }
  const shell = record(r.shell);
  if (shell) {
    state.shell = {
      resourceGroups: Array.isArray(shell.resourceGroups) ? shell.resourceGroups.filter((s): s is string => typeof s === "string") : [],
      vms: Array.isArray(shell.vms)
        ? shell.vms.flatMap((v) => {
            const vm = record(v);
            return vm && typeof vm.name === "string" && typeof vm.rg === "string"
              ? [{ name: vm.name, rg: vm.rg, powerState: typeof vm.powerState === "string" ? vm.powerState : "running" }]
              : [];
          })
        : [],
      storageAccounts: Array.isArray(shell.storageAccounts) ? shell.storageAccounts.filter((s): s is string => typeof s === "string") : [],
      meterHours: typeof shell.meterHours === "number" && shell.meterHours >= 0 ? shell.meterHours : 0,
    };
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
      for (const [k, v] of Object.entries(answers)) {
        if (typeof v === "number") state.mockAttempt.answers[k] = v;
        else if (Array.isArray(v) && v.every((n) => typeof n === "number")) state.mockAttempt.answers[k] = v as number[];
      }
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

export function isCorrectAnswer(q: Question, value: AnswerValue | undefined): boolean {
  if (value === undefined) return false;
  const kind = q.kind ?? "single";
  if (kind === "single") return value === q.answer;
  if (!Array.isArray(value) || !Array.isArray(q.answer)) return false;
  const want = q.answer;
  if (kind === "multi") {
    const wantSet = new Set(want);
    return value.length === wantSet.size && value.every((v) => wantSet.has(v));
  }
  // order + dropdown: exact sequence match
  return value.length === want.length && value.every((v, i) => v === want[i]);
}

export function scoreAnswers(
  questions: readonly Question[],
  answers: Record<string, AnswerValue>,
): { correct: number; total: number; percent: number; scaled1000: number; byDomain: Record<string, DomainScore> } {
  const byDomain: Record<string, DomainScore> = {};
  let correct = 0;
  for (const q of questions) {
    const bucket = (byDomain[q.domainId] ??= { correct: 0, total: 0, percent: 0 });
    bucket.total++;
    if (isCorrectAnswer(q, answers[q.id])) {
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
  return {
    defaultTrack:
      typeof r.defaultTrack === "string" && (TRACK_IDS as readonly string[]).includes(r.defaultTrack)
        ? r.defaultTrack
        : DEFAULT_SETTINGS.defaultTrack,
  };
}

export function parseSettingChange(value: unknown): { key: "defaultTrack"; value: string } {
  const r = record(value);
  if (!r || r.key !== "defaultTrack" || typeof r.value !== "string") {
    throw new Error('Expected {key:"defaultTrack", value:string}');
  }
  return { key: "defaultTrack", value: parseSettings({ defaultTrack: r.value }).defaultTrack };
}

/* ---------------- study plan ---------------- */

/**
 * Spread lessons across the days left before the exam (mock exams in the
 * final week). Pure: same inputs → same plan.
 */
export function generateStudyPlan(opts: {
  today: string;
  examDate: string;
  minutesPerDay: number;
  lessonTitles: string[];
  mockLabel: string;
}): StudyPlanDay[] {
  const days: StudyPlanDay[] = [];
  const totalDays = Math.max(1, Math.round((Date.parse(opts.examDate) - Date.parse(opts.today)) / 86_400_000));
  const perDay = Math.max(1, Math.floor(opts.minutesPerDay / 20));
  const queue = [...opts.lessonTitles];
  for (let d = 0; d < totalDays; d++) {
    const date = shiftDateISO(opts.today, d);
    const items: string[] = [];
    const isFinalWeek = d >= totalDays - 7;
    if (isFinalWeek && d % 2 === 1) {
      items.push(`${opts.mockLabel} (timed)`);
    }
    for (let i = 0; i < perDay && queue.length; i++) {
      items.push(`Lesson: ${queue.shift()}`);
    }
    if (!items.length) items.push("Revision: missed questions + flashcards");
    if (d === totalDays - 1) items.push("Exam-day guide + cheat sheet review");
    days.push({ date, items });
  }
  return days;
}

/* ---------------- practice Cloud Shell (fake az) ---------------- */

function flagValue(args: string[], names: string[]): string | undefined {
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    for (const n of names) {
      if (a === n) return args[i + 1];
      if (a.startsWith(`${n}=`)) return a.slice(n.length + 1);
    }
  }
  return undefined;
}

/**
 * Execute one line in the practice Cloud Shell against a simulated state.
 * Supports the az subset the labs teach: group create/list, vm create/list/
 * deallocate/start, storage account create/list, account show, help, clear.
 * Returns transcript text; state is mutated (caller persists).
 */
export function execShellCommand(state: ShellState, rawInput: string): { output: string; state: ShellState } {
  const input = rawInput.trim();
  const lines: string[] = [`learner@Azure:~$ ${input}`];
  if (!input) return { output: lines.join("\n"), state };
  const parts = input.split(/\s+/);
  const [cmd, sub, action] = parts as [string, string?, string?, ...string[]];
  const rest = parts.slice(3);
  const json = (v: unknown) => JSON.stringify(v, null, 2);

  if (cmd === "help" || cmd === "az" && !sub) {
    lines.push("Practice Cloud Shell — try:",
      "  az group create -n rg-learn -l westeurope",
      "  az vm create -g rg-learn -n web01 --image Ubuntu2204",
      "  az vm list",
      "  az vm deallocate -g rg-learn -n web01",
      "  az storage account create -n mystore01 -g rg-learn -l westeurope --sku Standard_LRS",
      "  az account show");
    return { output: lines.join("\n"), state };
  }
  if (cmd !== "az") {
    lines.push(`bash: ${cmd}: command not found (this practice shell understands az commands — try "help")`);
    return { output: lines.join("\n"), state };
  }
  if (sub === "account" && action === "show") {
    lines.push(json({ cloudName: "AzureCloud", id: "00000000-0000-0000-0000-000000000001", name: "Practice Subscription", state: "Enabled", tenantId: "00000000-0000-0000-0000-000000000002", user: { name: "learner@practice.local", type: "user" } }));
  } else if (sub === "group" && action === "create") {
    const name = flagValue(parts, ["-n", "--name"]);
    const location = flagValue(parts, ["-l", "--location"]) ?? "westeurope";
    if (!name) lines.push("ERROR: --name/-n is required");
    else if (state.resourceGroups.includes(name)) lines.push(json({ name, location, properties: { provisioningState: "Succeeded" } }));
    else {
      state.resourceGroups.push(name);
      lines.push(json({ name, location, properties: { provisioningState: "Succeeded" } }));
    }
  } else if (sub === "group" && action === "list") {
    lines.push(state.resourceGroups.length ? json(state.resourceGroups.map((name) => ({ name, location: "westeurope", properties: { provisioningState: "Succeeded" } }))) : "[]");
  } else if (sub === "vm" && action === "create") {
    const rg = flagValue(parts, ["-g", "--resource-group"]);
    const name = flagValue(parts, ["-n", "--name"]);
    if (!rg || !name) lines.push("ERROR: -g/--resource-group and -n/--name are required");
    else if (!state.resourceGroups.includes(rg)) lines.push(`ERROR: Resource group '${rg}' not found. Create it first: az group create -n ${rg} -l westeurope`);
    else if (state.vms.some((v) => v.name === name)) lines.push(`ERROR: VM '${name}' already exists in '${rg}'`);
    else {
      state.vms.push({ name, rg, powerState: "running" });
      state.meterHours += 1;
      lines.push(json({ name, resourceGroup: rg, powerState: "VM running", publicIpAddress: "20.61.8.42", location: "westeurope" }));
    }
  } else if (sub === "vm" && action === "list") {
    lines.push(state.vms.length ? json(state.vms.map((v) => ({ name: v.name, resourceGroup: v.rg, powerState: v.powerState === "running" ? "VM running" : "VM deallocated" }))) : "[]");
  } else if (sub === "vm" && (action === "deallocate" || action === "stop" || action === "start")) {
    const rg = flagValue(parts, ["-g", "--resource-group"]);
    const name = flagValue(parts, ["-n", "--name"]);
    const vm = state.vms.find((v) => v.name === name && (!rg || v.rg === rg));
    if (!vm) lines.push(`ERROR: VM '${name ?? "?"}' not found`);
    else {
      vm.powerState = action === "start" ? "running" : "deallocated";
      if (vm.powerState === "running") state.meterHours += 1;
      lines.push(json({ name: vm.name, resourceGroup: vm.rg, powerState: vm.powerState === "running" ? "VM running" : "VM deallocated" }));
    }
  } else if (sub === "storage" && action === "account") {
    const tail = parts[3];
    if (tail === "create") {
      const name = flagValue(parts, ["-n", "--name"]);
      const rg = flagValue(parts, ["-g", "--resource-group"]);
      if (!name || !rg) lines.push("ERROR: -g/--resource-group and -n/--name are required");
      else if (!state.resourceGroups.includes(rg)) lines.push(`ERROR: Resource group '${rg}' not found.`);
      else if (state.storageAccounts.includes(name)) lines.push(`ERROR: Storage account '${name}' already exists`);
      else {
        state.storageAccounts.push(name);
        lines.push(json({ name, resourceGroup: rg, location: "westeurope", provisioningState: "Succeeded", primaryEndpoints: { blob: `https://${name}.blob.core.windows.net/` } }));
      }
    } else if (tail === "list") {
      lines.push(state.storageAccounts.length ? json(state.storageAccounts.map((name) => ({ name, provisioningState: "Succeeded" }))) : "[]");
    } else {
      lines.push("ERROR: try: az storage account create -n <name> -g <rg> -l westeurope --sku Standard_LRS");
    }
  } else {
    lines.push(`ERROR: '${parts.join(" ")}' is not part of this practice shell. Try "help".`);
  }
  void rest;
  return { output: lines.join("\n"), state };
}

/* ---------------- architecture builder rules ---------------- */

export interface BuilderComponent { id: string; label: string; lane: string }

export const BUILDER_LANES = ["Internet", "Edge", "Network", "Compute", "Data"] as const;

export const BUILDER_COMPONENTS: BuilderComponent[] = [
  { id: "vnet", label: "Virtual Network", lane: "network" },
  { id: "subnet-web", label: "Web Subnet", lane: "network" },
  { id: "subnet-data", label: "Data Subnet", lane: "network" },
  { id: "nsg", label: "Network Security Group", lane: "network" },
  { id: "vm", label: "Virtual Machine", lane: "compute" },
  { id: "app-service", label: "App Service", lane: "compute" },
  { id: "lb", label: "Load Balancer", lane: "edge" },
  { id: "storage", label: "Storage Account", lane: "data" },
  { id: "private-endpoint", label: "Private Endpoint", lane: "data" },
  { id: "sql", label: "Azure SQL Database", lane: "data" },
];

/** Validate a placed architecture (componentId → lane). Returns findings (empty = sound). */
export function validateArchitecture(placements: Record<string, string>): string[] {
  const issues: string[] = [];
  const has = (id: string) => placements[id] !== undefined;
  const laneOf = (id: string) => placements[id];
  if (has("vm") && !has("vnet")) issues.push("VM has no Virtual Network to live in — add a VNet.");
  if (has("vm") && !has("subnet-web")) issues.push("VM should sit in a subnet (for example a Web Subnet).");
  if ((has("vm") || has("app-service")) && !has("nsg")) issues.push("No NSG: your subnets have no firewall rules. Add a Network Security Group.");
  if (has("private-endpoint") && !has("vnet")) issues.push("Private endpoint needs a VNet to take a private IP from.");
  if (has("private-endpoint") && !has("storage")) issues.push("Private endpoint is placed but protects nothing — add the Storage Account it fronts.");
  if (has("storage") && has("private-endpoint") && laneOf("storage") !== laneOf("private-endpoint")) {
    issues.push("Storage account and its private endpoint should sit together in the Data lane.");
  }
  if (has("lb") && !has("vm") && !has("app-service")) issues.push("Load balancer has no backends — add a VM or App Service behind it.");
  if (has("sql") && !has("subnet-data")) issues.push("SQL Database should sit behind the Data Subnet — add it and restrict access from the web tier only.");
  if (has("app-service") && laneOf("app-service") !== "compute") issues.push("App Service belongs in the Compute lane.");
  if (has("vnet") && laneOf("vnet") !== "network") issues.push("Virtual Network belongs in the Network lane.");
  return issues;
}
