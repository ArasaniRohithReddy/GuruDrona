import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Type } from "typebox";
import type { PluginBackendContext } from "gurudrona-plugin-api";
import {
  BADGES, BUILDER_COMPONENTS, BUILDER_LANES, XP, emptyProgress, execShellCommand, generateStudyPlan,
  isCorrectAnswer, levelForXp, parseProgress, parseSettingChange, parseSettings, pickSeeded,
  scoreAnswers, todayLocalISO, touchStreak, validateArchitecture, type AnswerValue,
  type ProgressState, type Question, type Settings,
} from "./contract.ts";
import { GLOSSARY, QUESTIONS, SORT_ROUNDS, TRACKS, lessonById, questionsForTrack, trackById } from "./data.ts";
import { COMPARISONS, INTERVIEW, PORTAL_TOURS, SCENES, SERVICES, WHATIF_SCENARIOS } from "./data2.ts";

const INSTRUCTIONS = `GuruDrona certifications: exam-track learning inside GuruDrona (AZ-900 starter track, AI-901 outline track).
- Teach exam topics in the five-step flow: (1) 30-second answer, (2) hands-on first (a Floci lab step, an online-coding snippet, or a do-it-now prompt), (3) explanation (story -> plain -> technical), (4) exam tip (the trap to spot), (5) quiz with explanations. Never present practice questions as real exam questions — all GuruDrona questions are original practice material.
- gurudrona_cert_progress shows XP, level, streak, badges and per-track/domain mastery. gurudrona_cert_question serves a bank question (least-seen first in its scope) for you to ask conversationally; check the answer yourself against its explanation before revealing. Question kinds: single (one correct option), multi (select all correct), order (put in correct sequence), dropdown (choose per blank).
- Learner tools in the Certifications view: smart practice (missed-first), flashcards, interview practice, lightning round, practice Cloud Shell, Architecture Builder, what-if scenarios, portal tours, scene explorer, service/comparison/glossary reference with search, study-plan generator (exam date -> day-by-day), and a certificate once a mock reaches the pass score. Agent-taught stub lessons are completed with the complete-lesson flow after a teaching session — never mark them complete for mere attendance.
- Award XP with gurudrona_award_xp only for demonstrated mastery evidence (a correct explanation in their own words, a passed hands-on check, a completed teach-back) — 5-15 XP typical, never for mere agreement or attendance. Say what earned it.
- Floci labs remain the hands-on truth for cloud skills: point learners at the lab steps in the Floci labs plugin instead of simulating portals from memory.`;

function textResult(text: string, details: Record<string, unknown> = {}) {
  return { content: [{ type: "text" as const, text }], details };
}

export function parseAnswers(raw: Record<string, unknown>): Record<string, number | number[]> {
  const out: Record<string, number | number[]> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "number") out[k] = v;
    else if (Array.isArray(v) && v.every((n) => typeof n === "number")) out[k] = v as number[];
  }
  return out;
}

function recordOf(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Expected input object");
  return value as Record<string, unknown>;
}

function publicQuestion(q: Question) {
  return {
    id: q.id, trackId: q.trackId, domainId: q.domainId, prompt: q.prompt, options: q.options,
    ...(q.kind ? { kind: q.kind } : {}),
    ...(q.blanks ? { blanks: q.blanks } : {}),
  };
}

export function activate(ctx: PluginBackendContext): () => void {
  const settingsFile = path.join(ctx.dataDirectory, "settings.json");
  const progressFile = path.join(ctx.dataDirectory, "progress.json");
  let settings: Settings = parseSettings(null);
  try { settings = parseSettings(JSON.parse(fs.readFileSync(settingsFile, "utf8"))); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  let progress: ProgressState = emptyProgress();
  try { progress = parseProgress(JSON.parse(fs.readFileSync(progressFile, "utf8"))); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }

  const assertActive = () => { if (ctx.signal.aborted) throw new Error("GuruDrona certifications is disabled."); };
  const save = (file: string, value: unknown) => {
    fs.mkdirSync(ctx.dataDirectory, { recursive: true });
    const temporary = path.join(ctx.dataDirectory, `.state-${randomUUID()}.tmp`);
    try {
      fs.writeFileSync(temporary, JSON.stringify(value, null, 2) + "\n", { flag: "wx", mode: 0o600 });
      fs.renameSync(temporary, file);
    } finally { fs.rmSync(temporary, { force: true }); }
  };
  const saveProgress = () => save(progressFile, progress);

  const domainCleared = (): boolean => TRACKS.some((track) =>
    track.domains.some((d) => d.lessonIds.length > 0 && d.lessonIds.every((id) => progress.lessons[id])),
  );

  const evaluateBadges = () => {
    const scores = Object.values(progress.lessons).map((l) => l.score);
    const context = {
      lessonsCompleted: Object.keys(progress.lessons).length,
      bestLessonScore: scores.length ? Math.max(...scores) : 0,
      streakCount: progress.streak.count,
      xp: progress.xp,
      mockPassed: Object.values(progress.bestMock).some((s) => s >= 700),
      gamePlays: progress.games.plays,
      domainCleared: domainCleared(),
    };
    let changed = false;
    for (const badge of BADGES) {
      if (!progress.badges.includes(badge.id) && badge.test(context)) {
        progress.badges.push(badge.id);
        changed = true;
      }
    }
    return changed;
  };

  const award = (amount: number, reason: string) => {
    const capped = Math.max(0, Math.min(100, Math.round(amount)));
    if (capped === 0) return { awarded: 0, reason, xp: progress.xp, newBadges: [] as string[] };
    const before = new Set(progress.badges);
    progress.xp += capped;
    touchStreak(progress, todayLocalISO());
    evaluateBadges();
    saveProgress();
    return { awarded: capped, reason, xp: progress.xp, newBadges: progress.badges.filter((b) => !before.has(b)) };
  };

  const trackProgress = (trackId: string) => {
    const track = trackById(trackId);
    if (!track) throw new Error(`Unknown track: ${trackId}`);
    const domains = track.domains.map((d) => {
      const done = d.lessonIds.filter((id) => progress.lessons[id]).length;
      return { ...d, done, total: d.lessonIds.length, percent: d.lessonIds.length ? Math.round((done / d.lessonIds.length) * 100) : 0 };
    });
    const done = track.lessons.filter((l) => progress.lessons[l.id]).length;
    return {
      ...track,
      domains,
      done,
      total: track.lessons.length,
      percent: track.lessons.length ? Math.round((done / track.lessons.length) * 100) : 0,
      bestMock: progress.bestMock[trackId] ?? null,
    };
  };

  const masteryByDomain = (trackId: string) => {
    // From lesson best scores + mock history is complex; use lesson scores per domain (0 when none).
    const track = trackById(trackId)!;
    const out: Record<string, number> = {};
    for (const d of track.domains) {
      const scores = d.lessonIds.map((id) => progress.lessons[id]?.score).filter((s): s is number => typeof s === "number");
      out[d.id] = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    }
    return out;
  };

  const getState = () => {
    const today = todayLocalISO();
    const termIndex = pickSeeded(GLOSSARY, 1, `term-${today}`)[0]!;
    return {
      settings,
      progress: {
        xp: progress.xp,
        level: levelForXp(progress.xp),
        streak: progress.streak,
        badges: BADGES.filter((b) => progress.badges.includes(b.id)),
        allBadges: BADGES,
        quizzesTaken: progress.quizzesTaken,
        mockAttempts: progress.mockAttempts,
        gamesPlays: progress.games.plays,
        dailyDoneToday: progress.games.dailyLast === today,
        missedDue: Object.keys(progress.missedQuestions).length,
        bookmarks: progress.bookmarks,
        notes: progress.notes,
        flashcardsKnown: progress.flashcardsKnown.length,
        studyPlan: progress.studyPlan,
        shell: { groups: progress.shell.resourceGroups.length, vms: progress.shell.vms.length, storageAccounts: progress.shell.storageAccounts.length, meterHours: progress.shell.meterHours },
      },
      tracks: TRACKS.map((t) => trackProgress(t.id)),
      termOfDay: termIndex,
      mockAttempt: progress.mockAttempt,
    };
  };

  const getLesson = (input: unknown) => {
    const a = recordOf(input);
    const trackId = typeof a.trackId === "string" ? a.trackId : settings.defaultTrack;
    const lessonId = typeof a.lessonId === "string" ? a.lessonId : "";
    const lesson = lessonById(trackId, lessonId);
    if (!lesson) throw new Error(`Unknown lesson ${trackId}/${lessonId}`);
    const track = trackById(trackId)!;
    const quiz = lesson.quizIds
      .map((id) => QUESTIONS.find((q) => q.id === id))
      .filter((q): q is Question => Boolean(q))
      .map(publicQuestion);
    return {
      track: { id: track.id, code: track.code, title: track.title }, lesson, quiz,
      completed: progress.lessons[lesson.id] ?? null,
      bookmarked: progress.bookmarks.includes(lesson.id), note: progress.notes[lesson.id] ?? "",
    };
  };

  const gradeAgainst = (questions: Question[], answers: Record<string, AnswerValue>) => {
    const scored = scoreAnswers(questions, answers);
    for (const q of questions) {
      progress.seenQuestions[q.id] = (progress.seenQuestions[q.id] ?? 0) + 1;
      if (isCorrectAnswer(q, answers[q.id])) delete progress.missedQuestions[q.id];
      else progress.missedQuestions[q.id] = (progress.missedQuestions[q.id] ?? 0) + 1;
    }
    return {
      ...scored,
      passed: scored.percent >= 75,
      results: questions.map((q) => ({
        id: q.id,
        prompt: q.prompt,
        options: q.options,
        kind: q.kind ?? "single",
        yourAnswer: answers[q.id] ?? null,
        correctAnswer: q.answer,
        correct: isCorrectAnswer(q, answers[q.id]),
        explanation: q.explanation,
        domainId: q.domainId,
        ...(q.blanks ? { blanks: q.blanks } : {}),
      })),
    };
  };

  const submitLessonQuiz = (input: unknown) => {
    const a = recordOf(input);
    const trackId = typeof a.trackId === "string" ? a.trackId : settings.defaultTrack;
    const lessonId = typeof a.lessonId === "string" ? a.lessonId : "";
    const lesson = lessonById(trackId, lessonId);
    if (!lesson) throw new Error(`Unknown lesson ${trackId}/${lessonId}`);
    const answers = parseAnswers(recordOf(a.answers ?? {}));
    const questions = lesson.quizIds
      .map((id) => QUESTIONS.find((q) => q.id === id))
      .filter((q): q is Question => Boolean(q));
    const graded = gradeAgainst(questions, answers);
    progress.quizzesTaken++;
    let awarded = graded.correct * XP.quizCorrect;
    const previous = progress.lessons[lesson.id];
    if (graded.passed) {
      if (!previous) awarded += XP.lessonComplete;
      progress.lessons[lesson.id] = { score: Math.max(previous?.score ?? 0, graded.percent), at: new Date().toISOString() };
    }
    const awardResult = award(Math.min(awarded, 60), graded.passed ? `Lesson quiz passed: ${lesson.title}` : "Lesson quiz answers");
    return { ...graded, awarded: awardResult.awarded, newBadges: awardResult.newBadges, xp: progress.xp, level: levelForXp(progress.xp).name };
  };

  const startMock = (input: unknown) => {
    const a = recordOf(input);
    const trackId = typeof a.trackId === "string" ? a.trackId : settings.defaultTrack;
    const track = trackById(trackId);
    if (!track) throw new Error(`Unknown track: ${trackId}`);
    const mode = a.mode === "quick" || a.mode === "domain" ? a.mode : "full";
    const domainId = typeof a.domainId === "string" ? a.domainId : undefined;
    let pool = questionsForTrack(trackId);
    if (mode === "domain") {
      if (!domainId || !track.domains.some((d) => d.id === domainId)) throw new Error("Domain mode needs a valid domainId");
      pool = pool.filter((q) => q.domainId === domainId);
    }
    const count = mode === "quick" ? 10 : mode === "domain" ? 15 : 20;
    const minutes = mode === "quick" ? 15 : mode === "domain" ? 18 : 45;
    const seed = `${Date.now()}-${Math.random()}`;
    const chosen = pickSeeded(pool, count, seed);
    if (!chosen.length) throw new Error("No questions available for this track/domain yet");
    progress.mockAttempt = {
      trackId,
      questionIds: chosen.map((q) => q.id),
      startedAt: new Date().toISOString(),
      minutes,
      answers: {},
      flagged: [],
    };
    saveProgress();
    return {
      trackId, minutes, total: chosen.length,
      questions: chosen.map(publicQuestion),
      startedAt: progress.mockAttempt.startedAt,
    };
  };

  const saveMockProgress = (input: unknown) => {
    const a = recordOf(input);
    const attempt = progress.mockAttempt;
    if (!attempt) throw new Error("No mock attempt in progress");
    const parsed = parseAnswers(recordOf(a.answers ?? {}));
    for (const [k, v] of Object.entries(parsed)) {
      if (attempt.questionIds.includes(k)) attempt.answers[k] = v;
    }
    if (Array.isArray(a.flagged)) {
      attempt.flagged = a.flagged.filter((f): f is string => typeof f === "string" && attempt.questionIds.includes(f));
    }
    saveProgress();
    return { saved: true, answered: Object.keys(attempt.answers).length, total: attempt.questionIds.length };
  };

  const submitMock = (input: unknown) => {
    const a = recordOf(input);
    const attempt = progress.mockAttempt;
    if (!attempt) throw new Error("No mock attempt in progress");
    const answers: Record<string, number | number[]> = { ...attempt.answers, ...parseAnswers(recordOf(a.answers ?? {})) };
    const questions = attempt.questionIds
      .map((id) => QUESTIONS.find((q) => q.id === id))
      .filter((q): q is Question => Boolean(q));
    const graded = gradeAgainst(questions, answers);
    const passed = graded.scaled1000 >= 700;
    progress.mockAttempts++;
    progress.bestMock[attempt.trackId] = Math.max(progress.bestMock[attempt.trackId] ?? 0, graded.scaled1000);
    progress.mockAttempt = null;
    const awardResult = award(
      graded.correct * XP.mockCorrect + (passed ? XP.mockPassBonus : 0),
      passed ? "Mock exam passed (700+)" : "Mock exam attempt",
    );
    return {
      ...graded,
      passed,
      passScore: trackById(attempt.trackId)?.passScore ?? 700,
      awarded: awardResult.awarded,
      newBadges: awardResult.newBadges,
      xp: progress.xp,
      bestMock: progress.bestMock[attempt.trackId] ?? null,
    };
  };

  const dailyQuestions = (trackId: string) => {
    const pool = questionsForTrack(trackId);
    if (!pool.length) throw new Error(`No questions for track ${trackId} yet`);
    return pickSeeded(pool, 5, `daily-${trackId}-${todayLocalISO()}`);
  };

  const disposers: Array<() => void> = [];
  disposers.push(ctx.registerInstructions({ agents: ["prober", "teacher", "practice"], text: INSTRUCTIONS }));
  disposers.push(ctx.registerTools({
    agents: ["prober", "teacher", "practice"],
    create: () => [
      {
        name: "gurudrona_cert_progress",
        description: "Report the learner's certification progress: XP, level, streak, badges, per-track/domain mastery and best mock scores. Check before claiming readiness or awarding XP.",
        parameters: Type.Object({}),
        execute: async () => {
          assertActive();
          const state = getState();
          const summary = TRACKS.map((t) => {
            const tp = trackProgress(t.id);
            return `${t.code}: ${tp.percent}% lessons (${tp.done}/${tp.total}), best mock ${tp.bestMock ?? "—"}, mastery ${JSON.stringify(masteryByDomain(t.id))}`;
          }).join("\n");
          return textResult(
            `XP ${state.progress.xp} (level ${state.progress.level.name}), streak ${state.progress.streak.count}d, badges: ${state.progress.badges.map((b) => b.label).join(", ") || "none yet"}.\n${summary}`,
            { progress: state },
          );
        },
      },
      {
        name: "gurudrona_cert_question",
        description: "Serve one original practice question (least-seen first in scope) for conversational quizzing. The answer and explanation are in details for you to check against — reveal only after the learner answers.",
        parameters: Type.Object({
          trackId: Type.Optional(Type.String({ description: "Track id: az-900 (default), ai-901, az-104, ai-200, ai-103, ai-500 or gh-300" })),
          domainId: Type.Optional(Type.String({ description: "Optional domain filter" })),
        }),
        execute: async (_id: string, args: unknown) => {
          assertActive();
          const a = recordOf(args ?? {});
          const trackId = typeof a.trackId === "string" && trackById(a.trackId) ? a.trackId : settings.defaultTrack;
          let pool = questionsForTrack(trackId);
          if (typeof a.domainId === "string" && a.domainId) pool = pool.filter((q) => q.domainId === a.domainId);
          if (!pool.length) throw new Error("No questions in that scope yet");
          const sorted = [...pool].sort((x, y) => (progress.seenQuestions[x.id] ?? 0) - (progress.seenQuestions[y.id] ?? 0));
          const pick = sorted[0]!;
          const kind = pick.kind ?? "single";
          let body = pick.prompt;
          if (kind === "multi") body += "\n(Select ALL correct options.)";
          if (kind === "order") body += "\n(Put these in the correct order.)";
          if (kind === "dropdown") {
            body += "\n" + (pick.blanks ?? []).map((opts, i) => `Blank ${i + 1}: ${opts.map((o, j) => `${String.fromCharCode(65 + j)}. ${o}`).join(" | ")}`).join("\n");
          } else {
            body += "\n" + pick.options.map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`).join("\n");
          }
          return textResult(body, {
            question: publicQuestion(pick), answer: pick.answer, explanation: pick.explanation,
          });
        },
      },
      {
        name: "gurudrona_award_xp",
        description: "Award XP (1-50) for demonstrated mastery only — a correct explanation in the learner's own words, a passed hands-on check, or a completed teach-back. State the evidence in reason.",
        parameters: Type.Object({
          amount: Type.Number({ description: "XP to award (1-50)" }),
          reason: Type.String({ description: "What mastery evidence earned it" }),
        }),
        execute: async (_id: string, args: unknown) => {
          assertActive();
          const a = recordOf(args ?? {});
          const amount = typeof a.amount === "number" ? a.amount : 0;
          const reason = typeof a.reason === "string" && a.reason.trim() ? a.reason.trim() : "Teacher-awarded XP";
          const result = award(Math.min(50, Math.max(1, Math.round(amount))), reason);
          return textResult(`Awarded ${result.awarded} XP (${reason}). Total ${result.xp} XP, level ${levelForXp(result.xp).name}${result.newBadges.length ? `. New badge: ${result.newBadges.join(", ")}` : ""}.`, { ...result });
        },
      },
    ] as never,
  }));

  const handle = (name: string, fn: (input: unknown) => unknown) => { disposers.push(ctx.handle(name, fn)); };

  handle("get-settings", () => { assertActive(); return { ...settings }; });
  handle("set-setting", (input) => {
    assertActive();
    const { key, value } = parseSettingChange(input);
    settings = parseSettings({ ...settings, [key]: value });
    save(settingsFile, settings);
    return { ...settings };
  });
  handle("get-state", () => { assertActive(); return getState(); });
  handle("get-lesson", (input) => { assertActive(); return getLesson(input); });
  handle("submit-lesson-quiz", (input) => { assertActive(); return submitLessonQuiz(input); });
  handle("start-mock", (input) => { assertActive(); return startMock(input); });
  handle("save-mock-progress", (input) => { assertActive(); return saveMockProgress(input); });
  handle("get-mock-questions", () => {
    assertActive();
    const attempt = progress.mockAttempt;
    if (!attempt) throw new Error("No mock attempt in progress");
    return {
      trackId: attempt.trackId,
      minutes: attempt.minutes,
      startedAt: attempt.startedAt,
      answers: { ...attempt.answers },
      flagged: [...attempt.flagged],
      questions: attempt.questionIds
        .map((id) => QUESTIONS.find((q) => q.id === id))
        .filter((q): q is Question => Boolean(q))
        .map(publicQuestion),
    };
  });
  handle("submit-mock", (input) => { assertActive(); return submitMock(input); });
  handle("get-daily", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const trackId = typeof a.trackId === "string" && trackById(a.trackId) ? a.trackId : settings.defaultTrack;
    return {
      trackId,
      date: todayLocalISO(),
      doneToday: progress.games.dailyLast === todayLocalISO(),
      questions: dailyQuestions(trackId).map(publicQuestion),
    };
  });
  handle("submit-daily", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const trackId = typeof a.trackId === "string" && trackById(a.trackId) ? a.trackId : settings.defaultTrack;
    const today = todayLocalISO();
    if (progress.games.dailyLast === today) {
      return { alreadyDone: true, awarded: 0, xp: progress.xp };
    }
    const answers = parseAnswers(recordOf(a.answers ?? {}));
    const graded = gradeAgainst(dailyQuestions(trackId), answers);
    progress.games.dailyLast = today;
    progress.games.plays++;
    const awardResult = award(graded.correct * XP.dailyCorrect, "Daily Challenge");
    return { ...graded, alreadyDone: false, awarded: awardResult.awarded, newBadges: awardResult.newBadges, xp: progress.xp };
  });
  handle("game-check", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const game = typeof a.game === "string" ? a.game : "";
    let awarded = 0;
    let detail = "";
    if (game === "sort") {
      const roundId = typeof a.roundId === "string" ? a.roundId : "";
      const round = SORT_ROUNDS.find((r) => r.id === roundId);
      if (!round) throw new Error(`Unknown sort round: ${roundId}`);
      const assignments = recordOf(a.assignments ?? {});
      let correct = 0;
      for (const item of round.items) if (assignments[item.label] === item.bucket) correct++;
      const allRight = correct === round.items.length;
      awarded = allRight ? XP.sortComplete : Math.round((correct / round.items.length) * XP.sortComplete);
      detail = `${correct}/${round.items.length} sorted correctly`;
    } else if (game === "match") {
      const moves = typeof a.moves === "number" ? a.moves : 999;
      awarded = moves <= 12 ? XP.matchComplete + 5 : moves <= 18 ? XP.matchComplete : 10;
      detail = `Matched all pairs in ${moves} moves`;
    } else if (game === "whoami") {
      const correct = a.correct === true;
      const cluesUsed = typeof a.cluesUsed === "number" ? a.cluesUsed : 3;
      awarded = correct ? (cluesUsed <= 1 ? XP.whoAmICorrect + 5 : cluesUsed === 2 ? XP.whoAmICorrect : Math.max(3, XP.whoAmICorrect - 4)) : 0;
      detail = correct ? `Identified the service with ${cluesUsed} clue(s)` : "Not this time";
    } else if (game === "lightning") {
      const correctN = typeof a.correct === "number" ? a.correct : 0;
      const total = typeof a.total === "number" ? a.total : 0;
      awarded = Math.min(30, correctN * XP.lightningCorrect);
      detail = `${correctN}/${total} correct in 60 seconds`;
    } else if (game === "whatif") {
      const scenarioId = typeof a.scenarioId === "string" ? a.scenarioId : "";
      const today = todayLocalISO();
      if (progress.games.whatifDone[scenarioId] === today) {
        awarded = 0;
        detail = "Scenario already completed today";
      } else {
        progress.games.whatifDone[scenarioId] = today;
        awarded = XP.whatifComplete;
        detail = "Scenario completed";
      }
    } else if (game === "tour") {
      const tourId = typeof a.tourId === "string" ? a.tourId : "";
      if (progress.games.tourDone[tourId]) {
        awarded = 0;
        detail = "Tour already completed";
      } else {
        progress.games.tourDone[tourId] = todayLocalISO();
        awarded = XP.tourComplete;
        detail = "Portal tour completed";
      }
    } else {
      throw new Error(`Unknown game: ${game}`);
    }
    progress.games.plays++;
    const awardResult = award(awarded, `Game: ${game} — ${detail}`);
    return { game, detail, awarded: awardResult.awarded, newBadges: awardResult.newBadges, xp: progress.xp };
  });
  handle("get-reference", () => {
    assertActive();
    return { services: SERVICES, comparisons: COMPARISONS, glossary: GLOSSARY };
  });
  handle("get-simulator", () => {
    assertActive();
    return {
      whatif: WHATIF_SCENARIOS, tours: PORTAL_TOURS, scenes: SCENES,
      builderComponents: BUILDER_COMPONENTS, builderLanes: BUILDER_LANES,
    };
  });
  handle("get-sort-rounds", () => { assertActive(); return { rounds: SORT_ROUNDS }; });
  handle("get-match-deck", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const seed = typeof a.seed === "string" && a.seed ? a.seed : todayLocalISO();
    const terms = pickSeeded(GLOSSARY, 8, `match-${seed}`);
    return { terms };
  });
  handle("get-whoami", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const seed = typeof a.seed === "string" && a.seed ? a.seed : `${todayLocalISO()}-${progress.games.plays}`;
    const answer = pickSeeded(GLOSSARY, 1, `whoami-${seed}`)[0]!;
    const distractors = pickSeeded(GLOSSARY.filter((g) => g.term !== answer.term), 3, `whoami-distract-${seed}`).map((g) => g.term);
    const choices = pickSeeded([answer.term, ...distractors], 4, `whoami-order-${seed}`);
    // answerTerm is for the frontend's self-check only (local app); it is never rendered.
    return { clue: answer.clue, choices, answerTerm: answer.term, short: answer.short };
  });
  handle("complete-lesson", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const trackId = typeof a.trackId === "string" ? a.trackId : settings.defaultTrack;
    const lessonId = typeof a.lessonId === "string" ? a.lessonId : "";
    const lesson = lessonById(trackId, lessonId);
    if (!lesson) throw new Error(`Unknown lesson ${trackId}/${lessonId}`);
    if (progress.lessons[lessonId]) return { alreadyCompleted: true, awarded: 0, xp: progress.xp };
    progress.lessons[lessonId] = { score: 75, at: new Date().toISOString() };
    const awardResult = award(XP.agentLessonComplete, `Agent-taught lesson completed: ${lesson.title}`);
    return { alreadyCompleted: false, awarded: awardResult.awarded, newBadges: awardResult.newBadges, xp: progress.xp };
  });
  handle("get-smart-practice", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const trackId = typeof a.trackId === "string" && trackById(a.trackId) ? a.trackId : settings.defaultTrack;
    const pool = questionsForTrack(trackId);
    const missed = pool.filter((q) => (progress.missedQuestions[q.id] ?? 0) > 0)
      .sort((x, y) => (progress.missedQuestions[y.id] ?? 0) - (progress.missedQuestions[x.id] ?? 0));
    const rest = pool.filter((q) => !missed.includes(q))
      .sort((x, y) => (progress.seenQuestions[x.id] ?? 0) - (progress.seenQuestions[y.id] ?? 0));
    const chosen = [...missed, ...rest].slice(0, 10);
    return { trackId, questions: chosen.map(publicQuestion), missedCount: missed.length };
  });
  handle("submit-smart", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const ids = Array.isArray(a.questionIds) ? a.questionIds.filter((x): x is string => typeof x === "string") : [];
    const questions = ids.map((id) => QUESTIONS.find((q) => q.id === id)).filter((q): q is Question => Boolean(q));
    if (!questions.length) throw new Error("No questions to grade");
    const graded = gradeAgainst(questions, parseAnswers(recordOf(a.answers ?? {})));
    const awardResult = award(Math.min(60, graded.correct * XP.quizCorrect), "Smart practice");
    return { ...graded, awarded: awardResult.awarded, newBadges: awardResult.newBadges, xp: progress.xp };
  });
  handle("get-interview", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const trackId = typeof a.trackId === "string" && a.trackId ? a.trackId : settings.defaultTrack;
    const level = typeof a.level === "string" ? a.level : "";
    let pool = INTERVIEW.filter((q) => q.trackId === trackId);
    if (level) pool = pool.filter((q) => q.level === level);
    if (!pool.length) pool = INTERVIEW;
    const seed = typeof a.seed === "string" && a.seed ? a.seed : `interview-${todayLocalISO()}-${progress.games.plays}`;
    const pick = pickSeeded(pool, 1, seed)[0]!;
    return { question: pick };
  });
  handle("submit-interview", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const questionId = typeof a.questionId === "string" ? a.questionId : "";
    const today = todayLocalISO();
    if (progress.games.interviewDone[questionId] === today) return { awarded: 0, xp: progress.xp, alreadyDone: true };
    progress.games.interviewDone[questionId] = today;
    progress.games.plays++;
    const awardResult = award(XP.interview, "Interview practice answer");
    return { awarded: awardResult.awarded, newBadges: awardResult.newBadges, xp: progress.xp, alreadyDone: false };
  });
  handle("get-flashcards", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const seed = typeof a.seed === "string" && a.seed ? a.seed : todayLocalISO();
    return { terms: pickSeeded(GLOSSARY, 12, `cards-${seed}`), known: progress.flashcardsKnown };
  });
  handle("flashcard-known", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const term = typeof a.term === "string" ? a.term : "";
    if (!term || progress.flashcardsKnown.includes(term)) return { awarded: 0, xp: progress.xp, known: progress.flashcardsKnown.length };
    progress.flashcardsKnown.push(term);
    const awardResult = award(XP.flashcardKnown, `Flashcard known: ${term}`);
    return { awarded: awardResult.awarded, newBadges: awardResult.newBadges, xp: progress.xp, known: progress.flashcardsKnown.length };
  });
  handle("get-study-plan", () => { assertActive(); return { plan: progress.studyPlan }; });
  handle("set-study-plan", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const trackId = typeof a.trackId === "string" && trackById(a.trackId) ? a.trackId : settings.defaultTrack;
    const examDate = typeof a.examDate === "string" ? a.examDate : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(examDate)) throw new Error("examDate must be YYYY-MM-DD");
    const today = todayLocalISO();
    if (examDate < today) throw new Error("Exam date cannot be in the past");
    const minutesPerDay = typeof a.minutesPerDay === "number" ? Math.min(180, Math.max(10, Math.round(a.minutesPerDay))) : 20;
    const track = trackById(trackId)!;
    const days = generateStudyPlan({
      today, examDate, minutesPerDay,
      lessonTitles: track.lessons.length ? track.lessons.map((l) => l.title) : (track.objectives ?? []),
      mockLabel: `${track.code} mock exam`,
    });
    progress.studyPlan = { trackId, examDate, minutesPerDay, createdAt: new Date().toISOString(), days };
    saveProgress();
    return { plan: progress.studyPlan };
  });
  handle("get-certificate", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const trackId = typeof a.trackId === "string" && trackById(a.trackId) ? a.trackId : settings.defaultTrack;
    const track = trackById(trackId)!;
    const best = progress.bestMock[trackId] ?? 0;
    if (best < track.passScore) throw new Error(`No certificate yet for ${track.code}: pass a mock exam at ${track.passScore}+ (best ${best || "none"}).`);
    const name = typeof a.name === "string" && a.name.trim() ? a.name.trim().slice(0, 60) : "Learner";
    return {
      name, trackCode: track.code, trackTitle: track.title, score: best, passScore: track.passScore,
      date: todayLocalISO(), credentialId: `GD-${track.code}-${best}`,
    };
  });
  handle("toggle-bookmark", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const lessonId = typeof a.lessonId === "string" ? a.lessonId : "";
    if (!lessonId) throw new Error("lessonId required");
    progress.bookmarks = progress.bookmarks.includes(lessonId)
      ? progress.bookmarks.filter((b) => b !== lessonId)
      : [...progress.bookmarks, lessonId];
    saveProgress();
    return { bookmarks: progress.bookmarks };
  });
  handle("set-note", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const lessonId = typeof a.lessonId === "string" ? a.lessonId : "";
    const note = typeof a.note === "string" ? a.note.slice(0, 4000) : "";
    if (!lessonId) throw new Error("lessonId required");
    if (note.trim()) progress.notes[lessonId] = note;
    else delete progress.notes[lessonId];
    saveProgress();
    return { notes: progress.notes };
  });
  handle("shell-exec", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const command = typeof a.command === "string" ? a.command.slice(0, 500) : "";
    const before = progress.shell.resourceGroups.length + progress.shell.vms.length + progress.shell.storageAccounts.length;
    const { output } = execShellCommand(progress.shell, command);
    const after = progress.shell.resourceGroups.length + progress.shell.vms.length + progress.shell.storageAccounts.length;
    let awarded = 0;
    if (after > before) {
      const result = award(5, "Cloud Shell practice: created a resource");
      awarded = result.awarded;
    } else {
      saveProgress();
    }
    return { output, awarded, shell: progress.shell, xp: progress.xp };
  });
  handle("builder-check", (input) => {
    assertActive();
    const a = recordOf(input ?? {});
    const placementsRaw = recordOf(a.placements ?? {});
    const placements: Record<string, string> = {};
    for (const [k, v] of Object.entries(placementsRaw)) if (typeof v === "string") placements[k] = v;
    const issues = validateArchitecture(placements);
    let awarded = 0;
    let newBadges: string[] = [];
    if (!issues.length && !progress.games.builderDone) {
      progress.games.builderDone = true;
      const result = award(XP.builderPass, "Architecture Builder: sound design");
      awarded = result.awarded;
      newBadges = result.newBadges;
    }
    return { issues, awarded, newBadges, xp: progress.xp };
  });


  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    disposers.splice(0).forEach((d) => { try { d(); } catch { /* already gone */ } });
  };
}
