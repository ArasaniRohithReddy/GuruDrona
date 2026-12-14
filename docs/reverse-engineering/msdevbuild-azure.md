# REA teardown — azure.msdevbuild.com (MSDEVBUILD Azure)

Reverse-engineering notes produced with the REA (*Reverse Engineer
Anything*, morluto/rea) skill methodology: staged investigation of a live
browser target, finding ledger with evidence IDs, observations separated
from inferences and unknowns. The full REA MCP tool server (binary/ASAR
analysis engines) is not installed in this environment and is not needed
for a server-rendered website target; the REA skill's browser-target route
was followed with ordinary fetch/browser evidence instead
(`capture_browser_scenario` equivalents were approximated by server-rendered
page fetches — see Unknowns).

Target: <https://azure.msdevbuild.com/> — MSDEVBUILD (Multi-Stack Dev
Build) by Suthahar Jegatheesan. Independent learning site, explicitly
**not affiliated with Microsoft or GitHub** (its own footer). All findings
below are *observations of features and structure*. GuruDrona implements
original features inspired by them; no site text, questions, images or code
were copied.

## Evidence ledger

| ID | Observation (evidence) | Source |
|---|---|---|
| E1 | Positioning: "Learn Microsoft Technologies. Master Your Certification." Free, no account needed; 7 courses live, 298 lessons, 1460 practice questions, 151 guided labs. | Home page |
| E2 | Course catalogue: AZ-900, AI-901, AZ-104, AI-200, AI-103, AI-500, GH-300 live; GH-600/SC-500/AZ-305 coming soon; retired-exam replacements explained (AI-900→AI-901 etc.). | Home, `/certifications/` |
| E3 | Every course page: domains weighted like the real exam, objective-by-objective syllabus mapping to Microsoft's skills outline, lesson counts per domain, "How you'll learn" 10-step list, study-plan roadmap (week-by-week), exam-at-a-glance (passing 700/1000). | `/az-900/` |
| E4 | Lesson format is fixed five steps: (1) 30-second answer, (2) simulations (3D/portal/lab), (3) explanation (story → plain → technical), (4) exam tip, (5) quiz (≥75% marks complete). Lessons also carry XP-bearing activities (predict, quick-check, match, drag-sort, timed challenge, final mission) with per-activity XP caps. | Lesson page `/az-900/cloud-concepts/what-is-cloud-computing/` |
| E5 | Lesson extras: beginner/full view toggle, read-aloud (TTS) with speed control, highlights/notes/bookmarks saved locally, reading settings (text size/spacing/font), share links, interview prep questions by level, quick-revision (key points, terminology, common mistakes, 5 rapid questions). | Lesson page |
| E6 | Labs: 26 guided AZ-900 labs in a simulated Azure portal + Cloud Shell; tasks checked as you go; cost meter; free sandbox with no tasks. Labs are mapped back to exam objectives/sections. | `/az-900/labs/` |
| E7 | Simulators hub: "What happens if…?" scenarios (region down, zone power loss, traffic spike, forgotten VM, latency map, datacenter fire/power cut, hacker RDP, intruder), 3D explorer scenes (36), architecture drag-and-drop builder with design checking + traffic test + plain-English explanation, portal walkthroughs (256), Foundry simulator, VS Code/Copilot simulator, embeddable simulations. | `/simulator/`, home |
| E8 | Mock exam room: full-screen flow (welcome → agreement → features → sections), hideable countdown, zoom/high-contrast, mark-for-review, review grid, multiple item types (MCQ, multi-response, drag-drop, build-list, dropdown, final irreversible Yes/No section), 1–1000 scoring (700 pass), per-domain report, certificate at pass. Modes: full (45q/45m), quick (12q), per-domain (15q). | `/az-900/mock-exam/` |
| E9 | Question ethics stated on-site: all questions original, written from the official skills outline; explicitly anti-dumps. Disclaimer repeated in footers. | Mock exam page, footer |
| E10 | Games & XP: daily challenge (5 seeded questions/day, same for everyone), Sort It (tap cards into buckets, 5 rounds), Match the Pairs (memory), Lightning Round (60s combos), Who Am I? (guess service from clues, fewer clues = more points). XP economy shown: lesson +50, correct quiz answer +10, daily up to +70, games by score, mock +3/correct, interview +5. Levels Cloud Seed → Azure Legend; daily streak 🔥. | Home, `/az-900/games/` |
| E11 | Progress system: XP total, streak, topics completed, knowledge checks taken, best mock, exam-readiness %, mastery-by-domain bars (from quizzes + mocks), study plan (exam date → day-by-day), bookmarks/notes, achievement badges, shareable certificate at mock pass (~700/1000), optional sign-in sync (works fully signed-out). | `/progress/` |
| E12 | Platform traits: PWA install/offline, site search, currency selector, `llms.txt`/`llms-full.txt` for AI assistants, sitemap, glossary (272 terms), service reference (60-second explainers with AWS/GCP equivalents), comparison pages ("which service should I use"), cheat sheets, exam-day guide, revision flashcards, AI interviewer ("Nimbus" mascot with chat/TTS/companion modes), term-of-the-day, affiliate/ads disclosures, "buy me a coffee". | Home, llms.txt, AZ-900 page |
| E13 | Monetisation/ethos: free with no paid tier and no credit card; coffee donations fund underprivileged learners; AdSense + affiliate disclosures in privacy page. | Home, footer |

### Inferences (labelled as such)

- I1: The portal/Cloud Shell "simulators" are simulated front-ends over a
  client-side state model (cost meter, provisioning states in canned JSON),
  not real Azure calls — the site says so ("nothing is created in Azure").
- I2: Progress/XP persistence is browser-local by default with optional
  account sync (sign-in copy says progress is kept on device; sync "follows
  you" when signed in). Mechanism not inspected (no account created).
- I3: The 3D explorer is step-based scenes (named steps per scene) rather
  than free-form 3D manipulation; counts are published per scene.

### Unknowns (not established by fetched evidence)

- U1: Exact drag-drop/architecture-builder mechanics (canvas model, rule
  checker internals) — described, not exercised interactively here.
- U2: Account/sync backend, anti-cheat on mock exams, and any server APIs
  beyond the public pages (no authenticated session was used; REA browser
  capture with actions was out of scope for this pass).
- U3: Whether simulator state persists across pages within a session.

## Adoption mapping → GuruDrona (`gurudrona-certifications` plugin)

| MSDEVBUILD feature (evidence) | GuruDrona implementation | Notes |
|---|---|---|
| Certification tracks mapped to exam domains/objectives (E2, E3) | Tracks with domains + lessons (AZ-900 starter set; AI-901 outline) | Original lesson/question content written for GuruDrona; domains/weights follow Microsoft's published outlines (facts, not site copy) |
| Five-step lesson flow (E4) | Lesson view: 30-second answer → hands-on → explanation → exam tip → quiz | GuruDrona's agent can also teach any track topic live in a session |
| Guided labs checked as you go (E6) | Hands-on step links to real **Floci labs** (real CLIs vs emulators) + lab checkers | Stronger than a simulated portal for API/CLI skills; not a portal click-through clone |
| Mock exam room (E8) | Timed mock with flag-for-review, review grid, per-domain score report on 1000-pt scale, pass ≥700 | Single-choice item type initially; original question bank |
| Daily challenge + streak (E10, E11) | Seeded daily 5-question challenge, streak counter | Same-for-everyone seeding by date+track |
| Sorting/matching/who-am-I games (E10) | Sort-the-bucket, memory match, guess-the-service games with XP | Small original data sets (glossary-driven) |
| XP/levels/badges/readiness (E10, E11) | XP store, levels Seed→Guru, badges, per-domain mastery from quizzes/mocks | Local-first (plugin data dir); no account/sync |
| Term of the day (E12) | Glossary term-of-the-day card (seeded by date) | Original definitions |
| Simulated portal/3D/what-if (E7) | **Not adopted** | GuruDrona's real Floci labs + agent-led teaching cover the skill; a fake portal would teach less. Recorded as a deliberate non-goal |
| Nimbus AI buddy/TTS (E12) | **Not adopted as a mascot** | GuruDrona's teacher agents already converse; dictation exists upstream |
| PWA/offline install, ads, coffee (E12, E13) | **Not adopted** | Desktop app is already installed/offline-capable; no ads/donations in GuruDrona |

## Ethics / IP boundaries applied

- No text, questions, images, branding or code copied from the site.
- Inspiration credited: this document + the plugin README/NOTICE entries.
- Exam codes/domain weights are Microsoft-published facts; all practice
  questions and explanations are original GuruDrona content, labelled as
  practice material (not real exam questions), mirroring E9's stance.

## Verification obligations (from REA reconstruction practice)

- Every adopted feature maps to evidence IDs above (E1–E13).
- Plugin behaviours are unit-tested (data integrity, XP/streak/level
  logic, deterministic daily seeding, mock scoring by domain).
- Live smoke (stub-host harness) exercises handlers end-to-end before release.
