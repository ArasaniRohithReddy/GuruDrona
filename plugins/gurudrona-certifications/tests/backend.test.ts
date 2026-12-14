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

function correctAnswers(questions: Array<{ id: string }>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const q of questions) {
    out[q.id] = QUESTIONS.find((x) => x.id === q.id)!.answer;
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
