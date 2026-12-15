import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { activate } from "../src/backend.ts";
import { QUESTIONS, lessonById } from "../src/data.ts";

type Handler = (input: unknown) => unknown;

function harness() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gd-cert-test-"));
  const handlers = new Map<string, Handler>();
  let toolsFactory: ((ctx: unknown) => Array<{
    name: string;
    execute: (id: string, args: unknown, signal?: AbortSignal) => Promise<{ content: Array<{ text: string }>; details: Record<string, unknown> }>;
  }>) | null = null;
  const ctx = {
    dataDirectory: dir,
    directory: dir,
    signal: new AbortController().signal,
    handle(name: string, fn: Handler) { handlers.set(name, fn); return () => { handlers.delete(name); }; },
    registerInstructions() { return () => {}; },
    registerTools(contribution: { create: (c: unknown) => never }) {
      toolsFactory = contribution.create as never;
      return () => {};
    },
    cleanup() {},
    events: { emit() {} },
  } as never;
  const cleanup = activate(ctx);
  const call = async (name: string, input?: unknown) => {
    const fn = handlers.get(name);
    assert.ok(fn, `handler ${name}`);
    return fn(input);
  };
  return { dir, call, tools: () => (toolsFactory ? toolsFactory({ chatId: "t", agent: "teacher" }) : []), cleanup };
}

function correctAnswers(questions: Array<{ id: string }>): Record<string, number | number[]> {
  const out: Record<string, number | number[]> = {};
  for (const q of questions) {
    out[q.id] = QUESTIONS.find((x) => x.id === q.id)!.answer;
  }
  return out;
}

function wrongAnswers(questions: Array<{ id: string }>): Record<string, number | number[]> {
  const out: Record<string, number | number[]> = {};
  for (const q of questions) {
    const full = QUESTIONS.find((x) => x.id === q.id)!;
    out[q.id] = (full.kind ?? "single") === "single"
      ? (Number(full.answer) + 1) % full.options.length
      : [];
  }
  return out;
}

test("lesson quiz pass completes the lesson and awards XP once", async () => {
  const h = harness();
  try {
    const lesson = lessonById("az-900", "cloud-computing")!;
    const answers = correctAnswers(lesson.quizIds.map((id) => ({ id })));
    const first = await h.call("submit-lesson-quiz", { trackId: "az-900", lessonId: "cloud-computing", answers }) as { passed: boolean; awarded: number; xp: number };
    assert.equal(first.passed, true);
    assert.ok(first.awarded >= 30, `awarded ${first.awarded}`);
    const again = await h.call("submit-lesson-quiz", { trackId: "az-900", lessonId: "cloud-computing", answers }) as { awarded: number };
    assert.ok(again.awarded < first.awarded, "completion bonus only once");
    const state = await h.call("get-state") as { progress: { xp: number; badges: Array<{ id: string }> } };
    assert.ok(state.progress.xp > 0);
    assert.ok(state.progress.badges.some((b) => b.id === "first-steps"));
    assert.ok(fs.existsSync(path.join(h.dir, "progress.json")));
  } finally { h.cleanup(); fs.rmSync(h.dir, { recursive: true, force: true }); }
});

test("mock exam: start, resume questions, submit all-correct passes at 1000", async () => {
  const h = harness();
  try {
    const started = await h.call("start-mock", { trackId: "az-900", mode: "full" }) as { total: number; questions: Array<{ id: string }> };
    assert.ok(started.total > 0 && started.total <= 20);
    const served = await h.call("get-mock-questions") as { questions: Array<{ id: string }> };
    assert.equal(served.questions.length, started.total);
    const answers = correctAnswers(served.questions);
    await h.call("save-mock-progress", { answers, flagged: [served.questions[0]!.id] });
    const submitted = await h.call("submit-mock", {}) as { scaled1000: number; passed: boolean; bestMock: number | null };
    assert.equal(submitted.scaled1000, 1000);
    assert.equal(submitted.passed, true);
    assert.equal(submitted.bestMock, 1000);
    await assert.rejects(async () => h.call("get-mock-questions"), /No mock attempt/);
  } finally { h.cleanup(); fs.rmSync(h.dir, { recursive: true, force: true }); }
});

test("daily challenge grades once per day and tools cap XP awards", async () => {
  const h = harness();
  try {
    const daily = await h.call("get-daily", { trackId: "az-900" }) as { questions: Array<{ id: string }>; doneToday: boolean };
    assert.equal(daily.questions.length, 5);
    assert.equal(daily.doneToday, false);
    const answers = correctAnswers(daily.questions);
    const first = await h.call("submit-daily", { trackId: "az-900", answers }) as { alreadyDone?: boolean; awarded: number };
    assert.ok(first.awarded > 0);
    const second = await h.call("submit-daily", { trackId: "az-900", answers }) as { alreadyDone?: boolean; awarded: number };
    assert.equal(second.alreadyDone, true);
    assert.equal(second.awarded, 0);

    const awardTool = h.tools().find((t) => t.name === "gurudrona_award_xp")!;
    const capped = await awardTool.execute("c1", { amount: 999, reason: "teach-back" });
    assert.equal(capped.details.awarded, 50);
  } finally { h.cleanup(); fs.rmSync(h.dir, { recursive: true, force: true }); }
});

test("smart practice puts missed questions first and clears them when answered right", async () => {
  const h = harness();
  try {
    const first = await h.call("get-smart-practice", { trackId: "az-900" }) as { questions: Array<{ id: string }>; missedCount: number };
    assert.ok(first.questions.length > 0);
    assert.equal(first.missedCount, 0);
    const wrong = wrongAnswers(first.questions);
    await h.call("submit-smart", { questionIds: first.questions.map((q) => q.id), answers: wrong });
    const state = await h.call("get-state") as { progress: { missedDue: number } };
    assert.ok(state.progress.missedDue > 0);
    const again = await h.call("get-smart-practice", { trackId: "az-900" }) as { questions: Array<{ id: string }>; missedCount: number };
    assert.ok(again.missedCount > 0);
    assert.equal(again.questions[0]!.id, first.questions[0]!.id, "most-missed leads the queue");
    await h.call("submit-smart", { questionIds: again.questions.map((q) => q.id), answers: correctAnswers(again.questions) });
    const cleared = await h.call("get-state") as { progress: { missedDue: number } };
    assert.equal(cleared.progress.missedDue, 0);
  } finally { h.cleanup(); fs.rmSync(h.dir, { recursive: true, force: true }); }
});

test("agent-taught stub lesson completes once via complete-lesson", async () => {
  const h = harness();
  try {
    const data = await h.call("get-lesson", { trackId: "az-900", lessonId: "stub-elasticity" }) as { lesson: { quizIds: string[] }; quiz: unknown[]; bookmarked: boolean; note: string };
    assert.equal(data.lesson.quizIds.length, 0);
    assert.equal(data.quiz.length, 0);
    assert.equal(data.bookmarked, false);
    const done = await h.call("complete-lesson", { trackId: "az-900", lessonId: "stub-elasticity" }) as { alreadyCompleted: boolean; awarded: number };
    assert.equal(done.alreadyCompleted, false);
    assert.ok(done.awarded > 0);
    const again = await h.call("complete-lesson", { trackId: "az-900", lessonId: "stub-elasticity" }) as { alreadyCompleted: boolean; awarded: number };
    assert.equal(again.alreadyCompleted, true);
    assert.equal(again.awarded, 0);
  } finally { h.cleanup(); fs.rmSync(h.dir, { recursive: true, force: true }); }
});

test("study tools: interview, flashcards, study plan, certificate gate, shell, builder, games", async () => {
  const h = harness();
  try {
    const interview = await h.call("get-interview", { trackId: "az-900", level: "Beginner" }) as { question: { id: string; level: string } };
    assert.equal(interview.question.level, "Beginner");
    const iv1 = await h.call("submit-interview", { questionId: interview.question.id }) as { awarded: number; alreadyDone: boolean };
    assert.ok(iv1.awarded > 0 && iv1.alreadyDone === false);
    const iv2 = await h.call("submit-interview", { questionId: interview.question.id }) as { awarded: number; alreadyDone: boolean };
    assert.equal(iv2.alreadyDone, true);
    assert.equal(iv2.awarded, 0);

    const cards = await h.call("get-flashcards", { seed: "test-seed" }) as { terms: Array<{ term: string }>; known: string[] };
    assert.ok(cards.terms.length > 0);
    const known1 = await h.call("flashcard-known", { term: cards.terms[0]!.term }) as { awarded: number; known: number };
    assert.ok(known1.awarded > 0);
    const known2 = await h.call("flashcard-known", { term: cards.terms[0]!.term }) as { awarded: number };
    assert.equal(known2.awarded, 0);

    const in30 = new Date(Date.now() + 30 * 86_400_000);
    const examDate = `${in30.getFullYear()}-${String(in30.getMonth() + 1).padStart(2, "0")}-${String(in30.getDate()).padStart(2, "0")}`;
    const plan = await h.call("set-study-plan", { trackId: "az-900", examDate, minutesPerDay: 40 }) as { plan: { days: unknown[]; examDate: string } };
    assert.equal(plan.plan.examDate, examDate);
    assert.ok(plan.plan.days.length >= 29);
    await assert.rejects(async () => h.call("set-study-plan", { trackId: "az-900", examDate: "2020-01-01" }), /past/);

    await assert.rejects(async () => h.call("get-certificate", { trackId: "az-900" }), /No certificate yet/);

    const noRg = await h.call("shell-exec", { command: "az vm create -g rg-x -n web01" }) as { output: string };
    assert.match(noRg.output, /not found/);
    await h.call("shell-exec", { command: "az group create -n rg-x -l westeurope" });
    const made = await h.call("shell-exec", { command: "az vm create -g rg-x -n web01" }) as { output: string; shell: { vms: unknown[] } };
    assert.match(made.output, /VM running/);
    assert.equal(made.shell.vms.length, 1);

    const badBuild = await h.call("builder-check", { placements: { vm: "compute" } }) as { issues: string[]; awarded: number };
    assert.ok(badBuild.issues.length > 0);
    assert.equal(badBuild.awarded, 0);
    const goodBuild = await h.call("builder-check", { placements: { vnet: "network", "subnet-web": "network", nsg: "network", vm: "compute" } }) as { issues: string[]; awarded: number };
    assert.deepEqual(goodBuild.issues, []);
    assert.ok(goodBuild.awarded > 0);
    const againBuild = await h.call("builder-check", { placements: { vnet: "network", "subnet-web": "network", nsg: "network", vm: "compute" } }) as { awarded: number };
    assert.equal(againBuild.awarded, 0);

    const lightning = await h.call("game-check", { game: "lightning", correct: 7, total: 10 }) as { awarded: number };
    assert.equal(lightning.awarded, 14);
    const whatif = await h.call("game-check", { game: "whatif", scenarioId: "traffic-spike" }) as { awarded: number };
    assert.ok(whatif.awarded > 0);
    const whatif2 = await h.call("game-check", { game: "whatif", scenarioId: "traffic-spike" }) as { awarded: number };
    assert.equal(whatif2.awarded, 0);
    const tour = await h.call("game-check", { game: "tour", tourId: "vm-and-cost" }) as { awarded: number };
    assert.ok(tour.awarded > 0);

    const ref = await h.call("get-reference") as { services: unknown[]; comparisons: unknown[]; glossary: unknown[] };
    assert.ok(ref.services.length >= 15 && ref.comparisons.length >= 5 && ref.glossary.length >= 20);
    const sim = await h.call("get-simulator") as { whatif: unknown[]; tours: unknown[]; scenes: unknown[]; builderComponents: unknown[] };
    assert.ok(sim.whatif.length >= 5 && sim.tours.length >= 3 && sim.scenes.length >= 5 && sim.builderComponents.length >= 8);

    await h.call("toggle-bookmark", { lessonId: "cloud-computing" });
    await h.call("set-note", { lessonId: "cloud-computing", note: "OpEx trap: deallocated vs stopped" });
    const lesson = await h.call("get-lesson", { trackId: "az-900", lessonId: "cloud-computing" }) as { bookmarked: boolean; note: string };
    assert.equal(lesson.bookmarked, true);
    assert.match(lesson.note, /deallocated/);
  } finally { h.cleanup(); fs.rmSync(h.dir, { recursive: true, force: true }); }
});
