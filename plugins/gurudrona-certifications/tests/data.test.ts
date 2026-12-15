import test from "node:test";
import assert from "node:assert/strict";
import { GLOSSARY, QUESTIONS, SORT_ROUNDS, TRACKS } from "../src/data.ts";
import { COMPARISONS, INTERVIEW, PORTAL_TOURS, SCENES, SERVICES, WHATIF_SCENARIOS } from "../src/data2.ts";

test("question bank integrity: unique ids, valid answers, explanations", () => {
  const ids = QUESTIONS.map((q) => q.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const q of QUESTIONS) {
    assert.ok(q.options.length >= 2 && q.options.length <= 5, q.id);
    const answerList = Array.isArray(q.answer) ? q.answer : [q.answer];
    assert.ok(answerList.every((a) => a >= 0 && a < q.options.length), q.id);
    if ((q.kind ?? "single") === "dropdown") assert.ok(q.blanks && q.blanks.length === answerList.length, q.id);
    assert.ok(q.explanation.length > 10, q.id);
    assert.ok(TRACKS.some((t) => t.id === q.trackId), q.id);
  }
  assert.ok(QUESTIONS.filter((q) => q.trackId === "az-900").length >= 50);
  assert.ok(QUESTIONS.filter((q) => q.trackId === "ai-901").length >= 10);
  for (const kind of ["multi", "order", "dropdown"] as const) {
    assert.ok(QUESTIONS.some((q) => q.kind === kind), `bank has a ${kind} item`);
  }
});

test("tracks and lessons are internally consistent", () => {
  for (const track of TRACKS) {
    const lessonIds = new Set(track.lessons.map((l) => l.id));
    for (const domain of track.domains) {
      for (const lid of domain.lessonIds) assert.ok(lessonIds.has(lid), `${track.id}/${domain.id}/${lid}`);
    }
    for (const lesson of track.lessons) {
      if (lesson.quizIds.length === 0) {
        // Agent-taught stub lesson: no static text/quiz, but the hands-on
        // instructions must tell the learner+agent how to teach it.
        assert.ok(lesson.thirtySecond === "" && lesson.explanation === "" && lesson.examTip === "", lesson.id);
        assert.ok(lesson.handsOn.text.length > 20, lesson.id);
        continue;
      }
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
  assert.equal(az.lessons.length, az.domains.reduce((n, d) => n + d.lessonIds.length, 0));
  assert.ok(az.lessons.length >= 70, `AZ-900 full outline, got ${az.lessons.length}`);
  assert.deepEqual(
    TRACKS.map((t) => t.id).sort(),
    ["ai-103", "ai-200", "ai-500", "ai-901", "az-104", "az-900", "gh-300"],
  );
});

test("extended reference + simulator data is coherent", () => {
  assert.equal(new Set(SERVICES.map((s) => s.name)).size, SERVICES.length);
  assert.ok(SERVICES.length >= 15);
  for (const s of SERVICES) assert.ok(s.summary.length > 20 && s.category.length >= 2, s.name);
  for (const c of COMPARISONS) {
    assert.ok(c.rows.length >= 2 && c.verdict.length > 20, c.id);
    for (const row of c.rows) assert.ok(row.left.length > 3 && row.right.length > 3, `${c.id}/${row.aspect}`);
  }
  for (const w of WHATIF_SCENARIOS) {
    assert.ok(w.choices.filter((ch) => ch.best).length === 1, w.id);
    assert.ok(w.lesson.length > 20, w.id);
  }
  for (const tour of PORTAL_TOURS) assert.ok(tour.steps.length >= 3, tour.id);
  for (const scene of SCENES) assert.ok(scene.steps.length >= 3, scene.id);
  assert.ok(INTERVIEW.length >= 10);
  for (const q of INTERVIEW) {
    assert.ok(q.modelAnswer.length > 30 && q.followUp.length > 10, q.id);
    assert.ok(TRACKS.some((t) => t.id === q.trackId), q.id);
  }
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
