# GuruDrona · Certifications

Part of [GuruDrona](https://github.com/ArasaniRohithReddy/GuruDrona), a fork of
[LearnHarness](https://github.com/amosblomqvist/learnharness) by Amos Blomqvist (AGPL-3.0).
Plugin by Arasani Rohith Reddy; also AGPL-3.0.

Exam tracks inside GuruDrona, inspired by the free certification-learning
patterns of [MSDEVBUILD Azure](https://azure.msdevbuild.com) (independent
site by Suthahar Jegatheesan — see `docs/reverse-engineering/msdevbuild-azure.md`
in the GuruDrona repo for the teardown). All lesson text and questions here
are **original GuruDrona practice material** — not real exam questions, and
the plugin is not affiliated with Microsoft or MSDEVBUILD.

## What's inside

- **Tracks** — AZ-900 (Azure Fundamentals) starter curriculum: 3 domains,
  12 lessons in the five-step flow (30-second answer → hands-on → explanation
  → exam tip → quiz). AI-901 is an outline track taught live by the agent.
- **Mock exam room** — timed exams (full/quick/per-domain) with
  flag-for-review, a review grid, resume-after-reload, per-domain score
  reports on the 1000-point scale (700 to pass), and best-scores kept.
- **Games** — daily challenge (5 seeded questions/day, same for everyone),
  Sort It! (bucket sorting), Match the Pairs (memory), Who Am I? (guess the
  term from clues, fewer clues = more XP).
- **Progress** — XP, levels (Seed → Guru), daily streaks, badges, term of
  the day, and per-domain mastery from quizzes and mocks. Stored locally in
  the plugin data directory; no account, no sync, deletable anytime.
- **Agent tools** — `gurudrona_cert_progress`, `gurudrona_cert_question`
  (least-seen-first practice questions for conversational quizzing), and
  `gurudrona_award_xp` (capped, evidence-based XP the teacher can award).

Hands-on steps use the real thing where it matters: Floci labs for cloud
skills (`aws-s3`, `azure-blob`, …) and Online coding for snippets — not
simulated portals.

## Development

```bash
npm run sdk        # generate .sdk types from the host checkout
npm install
npm run build      # -> dist/
npm test
npm run typecheck
```
