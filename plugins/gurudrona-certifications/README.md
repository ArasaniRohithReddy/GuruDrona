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

- **Tracks** — AZ-900 (Azure Fundamentals) full outline: 3 exam domains,
  12 authored five-step lessons (30-second answer → hands-on → explanation
  → exam tip → quiz) plus the remaining topics as agent-taught lessons
  taught live in a GuruDrona session. AI-901, AZ-104, AI-200, AI-103,
  AI-500 and GH-300 are outline tracks with objectives the agent teaches.
- **Mock exam room** — timed exams (full/quick/per-domain) with
  flag-for-review, a review grid, resume-after-reload, per-domain score
  reports on the 1000-point scale (700 to pass), best-scores kept, and
  four item kinds: single-choice, multi-response (select all), build-a-list
  (ordering), and dropdown (fill the blank).
- **Study tools** — smart practice (missed questions first, then
  least-seen), revision flashcards, interview practice by level with model
  answers, a study-plan generator (exam date → day-by-day schedule with
  mocks in the final week), read-aloud lessons, bookmarks and per-lesson
  notes, and a practice certificate once a mock reaches the pass score.
- **Simulators** (labelled, invented data — never a real account) —
  practice Cloud Shell (a fake `az` CLI with a cost meter), Architecture
  Builder (place components in lanes, get rule-based design feedback),
  What-If Scenarios, stepped Portal Tours, and a Scene Explorer.
- **Reference** — searchable service catalogue with AWS/GCP equivalents,
  exam-style comparison tables (LRS vs ZRS vs GRS, IaaS/PaaS/SaaS, RBAC vs
  Policy vs locks, load-balancer layers, …) and the glossary.
- **Games** — daily challenge (5 seeded questions/day, same for everyone),
  Lightning Round, Sort It! (bucket sorting), Match the Pairs (memory),
  Who Am I? (guess the term from clues, fewer clues = more XP).
- **Progress** — XP, levels (Seed → Guru), daily streaks, badges, term of
  the day, per-domain mastery and a "next best step" hint on Home. Stored
  locally in the plugin data directory; no account, no sync, deletable
  anytime.
- **Agent tools** — `gurudrona_cert_progress`, `gurudrona_cert_question`
  (least-seen-first practice questions in every item kind, for
  conversational quizzing), and `gurudrona_award_xp` (capped,
  evidence-based XP the teacher can award).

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
