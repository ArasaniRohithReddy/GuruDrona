import test from "node:test";
import assert from "node:assert/strict";
import { GLOSSARY, QUESTIONS, SORT_ROUNDS, TRACKS } from "../src/data.ts";

test("question bank integrity: unique ids, valid answers, explanations", () => {
  const ids = QUESTIONS.map((q) => q.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const q of QUESTIONS) {
    assert.ok(q.options.length >= 2 && q.options.length <= 5, q.id);
    assert.ok(q.answer >= 0 && q.answer < q.options.length, q.id);
    assert.ok(q.explanation.length > 10, q.id);
    assert.ok(TRACKS.some((t) => t.id === q.trackId), q.id);
  }
  assert.ok(QUESTIONS.filter((q) => q.trackId === "az-900").length >= 30);
  assert.ok(QUESTIONS.filter((q) => q.trackId === "ai-901").length >= 6);
});

test("tracks and lessons are internally consistent", () => {
  for (const track of TRACKS) {
    const lessonIds = new Set(track.lessons.map((l) => l.id));
    for (const domain of track.domains) {
      for (const lid of domain.lessonIds) assert.ok(lessonIds.has(lid), `${track.id}/${domain.id}/${lid}`);
    }
    for (const lesson of track.lessons) {
      assert.ok(lesson.thirtySecond.length > 20, lesson.id);
      assert.ok(lesson.examTip.length > 10, lesson.id);
      assert.ok(lesson.quizIds.length >= 2, lesson.id);
      for (const qid of lesson.quizIds) {
        const q = QUESTIONS.find((x) => x.id === qid);
        assert.ok(q, `${lesson.id} quiz ref ${qid}`);
        assert.equal(q.trackId, track.id);
        assert.equal(q.domainId, lesson.domainId);
      }
    }
  }
  const az = TRACKS.find((t) => t.id === "az-900")!;
  assert.equal(az.domains.length, 3);
  assert.equal(az.lessons.length, 12);
});

test("glossary and sort rounds are coherent", () => {
  assert.equal(new Set(GLOSSARY.map((g) => g.term)).size, GLOSSARY.length);
  assert.ok(GLOSSARY.length >= 20);
  for (const g of GLOSSARY) {
    assert.ok(g.short.length > 15 && g.clue.length > 15, g.term);
    const termPattern = new RegExp(`(^|[^a-z])${g.term.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`);
    assert.ok(!termPattern.test(g.clue.toLowerCase()), `${g.term} clue leaks the answer`);
  }
  for (const round of SORT_ROUNDS) {
    assert.ok(round.items.length >= 4, round.id);
    for (const item of round.items) assert.ok(round.buckets.includes(item.bucket), `${round.id}/${item.label}`);
    assert.deepEqual([...new Set(round.items.map((i) => i.bucket))].sort(), [...round.buckets].sort());
  }
});
