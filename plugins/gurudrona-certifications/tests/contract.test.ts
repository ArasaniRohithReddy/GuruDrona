import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyProgress, levelForXp, parseProgress, pickSeeded, scoreAnswers, shiftDateISO, touchStreak,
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
