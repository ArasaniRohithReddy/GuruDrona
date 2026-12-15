import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyProgress, emptyShellState, execShellCommand, generateStudyPlan, isCorrectAnswer, levelForXp,
  parseProgress, parseSettings, pickSeeded, scoreAnswers, shiftDateISO, touchStreak, validateArchitecture,
  type Question,
} from "../src/contract.ts";

test("levels increase by XP thresholds", () => {
  assert.equal(levelForXp(0).name, "Seed");
  assert.equal(levelForXp(99).name, "Seed");
  assert.equal(levelForXp(100).name, "Explorer");
  assert.equal(levelForXp(300).name, "Practitioner");
  assert.equal(levelForXp(1500).name, "Guru");
  assert.equal(levelForXp(9999).nextMin, null);
  assert.equal(levelForXp(9999).progress, 1);
  assert.ok(levelForXp(200).progress > 0.4 && levelForXp(200).progress < 0.6);
});

test("streak: same day no-op, next day +1, gap resets to 1", () => {
  const s = emptyProgress();
  touchStreak(s, "2026-12-12");
  assert.deepEqual(s.streak, { lastDate: "2026-12-12", count: 1 });
  touchStreak(s, "2026-12-12");
  assert.equal(s.streak.count, 1);
  touchStreak(s, "2026-12-13");
  assert.equal(s.streak.count, 2);
  touchStreak(s, "2026-12-16");
  assert.deepEqual(s.streak, { lastDate: "2026-12-16", count: 1 });
  assert.equal(shiftDateISO("2026-12-31", 1), "2027-01-01");
  assert.equal(shiftDateISO("2026-01-01", -1), "2025-12-31");
});

test("seeded picks are deterministic and bounded", () => {
  const items = [1, 2, 3, 4, 5, 6, 7, 8];
  assert.deepEqual(pickSeeded(items, 3, "daily-x"), pickSeeded(items, 3, "daily-x"));
  assert.equal(pickSeeded(items, 99, "z").length, 8);
  assert.equal(new Set(pickSeeded(items, 4, "seed-a")).size, 4);
});

const qs: Question[] = [
  { id: "q1", trackId: "az-900", domainId: "d1", prompt: "p1", options: ["a", "b"], answer: 0, explanation: "e" },
  { id: "q2", trackId: "az-900", domainId: "d1", prompt: "p2", options: ["a", "b"], answer: 1, explanation: "e" },
  { id: "q3", trackId: "az-900", domainId: "d2", prompt: "p3", options: ["a", "b"], answer: 1, explanation: "e" },
  { id: "q4", trackId: "az-900", domainId: "d2", prompt: "p4", options: ["a", "b"], answer: 0, explanation: "e" },
];

test("mock scoring: percent, 1000-scale, per-domain breakdown", () => {
  const all = scoreAnswers(qs, { q1: 0, q2: 1, q3: 1, q4: 0 });
  assert.equal(all.scaled1000, 1000);
  assert.equal(all.byDomain.d1?.percent, 100);
  const half = scoreAnswers(qs, { q1: 0, q2: 0, q3: 1, q4: 1 });
  assert.equal(half.percent, 50);
  assert.equal(half.scaled1000, 500);
  assert.equal(half.byDomain.d1?.percent, 50);
  assert.equal(half.byDomain.d2?.percent, 50);
  const empty = scoreAnswers(qs, {});
  assert.equal(empty.scaled1000, 0);
});

test("item kinds: multi is set-based, order/dropdown are sequence-exact", () => {
  const multi: Question = { id: "m", trackId: "az-900", domainId: "d", prompt: "p", options: ["a", "b", "c"], answer: [0, 2], explanation: "e", kind: "multi" };
  assert.equal(isCorrectAnswer(multi, [2, 0]), true, "multi ignores order");
  assert.equal(isCorrectAnswer(multi, [0]), false);
  assert.equal(isCorrectAnswer(multi, [0, 2, 1]), false);
  const order: Question = { id: "o", trackId: "az-900", domainId: "d", prompt: "p", options: ["a", "b", "c"], answer: [2, 0, 1], explanation: "e", kind: "order" };
  assert.equal(isCorrectAnswer(order, [2, 0, 1]), true);
  assert.equal(isCorrectAnswer(order, [0, 2, 1]), false, "order matters");
  const dropdown: Question = { id: "dd", trackId: "az-900", domainId: "d", prompt: "p {{1}} q {{2}}", options: ["x"], answer: [0, 1], explanation: "e", kind: "dropdown", blanks: [["x", "y"], ["y", "x"]] };
  assert.equal(isCorrectAnswer(dropdown, [0, 1]), true);
  assert.equal(isCorrectAnswer(dropdown, [1, 0]), false);
  assert.equal(scoreAnswers([multi, order], { m: [0, 2], o: [2, 0, 1] }).scaled1000, 1000);
});

test("parseSettings accepts every track id and rejects junk", () => {
  assert.equal(parseSettings({ defaultTrack: "gh-300" }).defaultTrack, "gh-300");
  assert.equal(parseSettings({ defaultTrack: "ai-500" }).defaultTrack, "ai-500");
  assert.equal(parseSettings({ defaultTrack: "nope" }).defaultTrack, "az-900");
  assert.equal(parseSettings(null).defaultTrack, "az-900");
});

test("practice Cloud Shell: group -> vm lifecycle, errors, cost meter", () => {
  const shell = emptyShellState();
  const missing = execShellCommand(shell, "az vm create -g rg-missing -n web01").output;
  assert.match(missing, /not found/);
  execShellCommand(shell, "az group create -n rg-learn -l westeurope");
  assert.deepEqual(shell.resourceGroups, ["rg-learn"]);
  const created = execShellCommand(shell, "az vm create -g rg-learn -n web01 --image Ubuntu2204").output;
  assert.match(created, /VM running/);
  assert.equal(shell.meterHours, 1);
  execShellCommand(shell, "az vm deallocate -g rg-learn -n web01");
  assert.equal(shell.vms[0]!.powerState, "deallocated");
  execShellCommand(shell, "az vm start -g rg-learn -n web01");
  assert.equal(shell.meterHours, 2);
  const storage = execShellCommand(shell, "az storage account create -n store01 -g rg-learn -l westeurope").output;
  assert.match(storage, /blob\.core\.windows\.net/);
  assert.match(execShellCommand(shell, "az frobnicate").output, /not part of this practice shell/);
  assert.match(execShellCommand(shell, "rm -rf /").output, /command not found/);
});

test("architecture builder rules flag unsound designs and pass sound ones", () => {
  assert.ok(validateArchitecture({ vm: "compute" }).length >= 2, "bare VM is unsound");
  assert.ok(validateArchitecture({ "private-endpoint": "data" }).some((i) => i.includes("VNet")));
  const sound = validateArchitecture({
    vnet: "network", "subnet-web": "network", "subnet-data": "network", nsg: "network",
    vm: "compute", lb: "edge", storage: "data", "private-endpoint": "data", sql: "data",
  });
  assert.deepEqual(sound, []);
  assert.ok(validateArchitecture({ "app-service": "data" }).some((i) => i.includes("Compute lane")));
});

test("study plan spreads lessons and schedules mocks in the final week", () => {
  const days = generateStudyPlan({
    today: "2026-12-15", examDate: "2026-12-25", minutesPerDay: 40,
    lessonTitles: ["L1", "L2", "L3", "L4", "L5"], mockLabel: "AZ-900 mock exam",
  });
  assert.equal(days.length, 10);
  assert.equal(days[0]!.date, "2026-12-15");
  assert.ok(days[0]!.items.filter((i) => i.startsWith("Lesson:")).length === 2, "40min/day = 2 lessons");
  assert.ok(days[days.length - 1]!.items.some((i) => i.includes("Exam-day")));
  assert.ok(days.some((d) => d.items.some((i) => i.includes("mock exam"))), "mock scheduled");
});

test("parseProgress keeps new fields (missed, bookmarks, notes, plan, shell)", () => {
  const p = parseProgress({
    version: 1,
    missedQuestions: { q1: 2, q2: "x" },
    bookmarks: ["l1", 7],
    notes: { l1: "remember this", l2: 5 },
    flashcardsKnown: ["Region", "Region", "Zone"],
    studyPlan: { trackId: "az-900", examDate: "2027-01-15", minutesPerDay: 30, createdAt: "x", days: [{ date: "2026-12-15", items: ["Lesson: A", 1] }] },
    shell: { resourceGroups: ["rg"], vms: [{ name: "v", rg: "rg", powerState: "running" }], storageAccounts: ["s"], meterHours: 3 },
    mockAttempt: { trackId: "az-900", questionIds: ["q1"], startedAt: "", minutes: 45, answers: { q1: [0, 2] }, flagged: [] },
  });
  assert.equal(p.missedQuestions.q1, 2);
  assert.equal(p.missedQuestions.q2, undefined);
  assert.deepEqual(p.bookmarks, ["l1"]);
  assert.equal(p.notes.l1, "remember this");
  assert.deepEqual(p.flashcardsKnown, ["Region", "Zone"]);
  assert.equal(p.studyPlan?.days[0]?.items.length, 1);
  assert.deepEqual(p.shell.vms, [{ name: "v", rg: "rg", powerState: "running" }]);
  assert.deepEqual(p.mockAttempt?.answers.q1, [0, 2]);
});

test("parseProgress tolerates junk and keeps valid fields", () => {
  assert.equal(parseProgress(null).xp, 0);
  assert.equal(parseProgress({ version: 2 }).xp, 0);
  const p = parseProgress({
    version: 1, xp: 250,
    streak: { lastDate: "2026-12-12", count: 3 },
    badges: ["first-steps", 42],
    lessons: { a: { score: 80, at: "x" }, b: { score: "hi" } },
    bestMock: { "az-900": 720 },
  });
  assert.equal(p.xp, 250);
  assert.equal(p.streak.count, 3);
  assert.deepEqual(p.badges, ["first-steps"]);
  assert.equal(p.lessons.a?.score, 80);
  assert.equal(p.lessons.b, undefined);
  assert.equal(p.bestMock["az-900"], 720);
});
