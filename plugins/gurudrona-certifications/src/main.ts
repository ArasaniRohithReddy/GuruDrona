import type { PluginFrontendContext, PluginSettingsSchema, PluginWidgetHandle } from "gurudrona-plugin-api";
import { DEFAULT_SETTINGS, parseSettings, type Settings } from "./contract.ts";

interface PublicQuestion { id: string; trackId: string; domainId: string; prompt: string; options: string[] }
interface GradedResult {
  id: string; prompt: string; options: string[]; yourAnswer: number | null;
  correctAnswer: number; correct: boolean; explanation: string; domainId: string;
}
interface QuizOutcome {
  correct: number; total: number; percent: number; passed: boolean;
  awarded?: number; newBadges?: string[]; xp?: number; results: GradedResult[];
}
interface MockOutcome extends QuizOutcome {
  scaled1000: number; passScore: number; bestMock: number | null;
  byDomain: Record<string, { correct: number; total: number; percent: number }>;
}
interface StatePayload {
  settings: Settings;
  progress: {
    xp: number; level: { name: string; min: number; nextMin: number | null; progress: number };
    streak: { lastDate: string | null; count: number };
    badges: Array<{ id: string; label: string; desc: string }>;
    allBadges: Array<{ id: string; label: string; desc: string }>;
    quizzesTaken: number; mockAttempts: number; gamesPlays: number; dailyDoneToday: boolean;
  };
  tracks: Array<{
    id: string; code: string; title: string; subtitle: string; passScore: number;
    domains: Array<{ id: string; title: string; weight?: string; lessonIds: string[]; done: number; total: number; percent: number }>;
    lessons: Array<{ id: string; domainId: string; title: string }>;
    objectives?: string[];
    done: number; total: number; percent: number; bestMock: number | null;
  }>;
  termOfDay: { term: string; short: string; clue: string };
  mockAttempt: { trackId: string; questionIds: string[]; startedAt: string; minutes: number; answers: Record<string, number>; flagged: string[] } | null;
}
interface LessonPayload {
  track: { id: string; code: string; title: string };
  lesson: {
    id: string; domainId: string; title: string; thirtySecond: string; explanation: string;
    examTip: string; handsOn: { text: string; flociLabId?: string }; quizIds: string[];
  };
  quiz: PublicQuestion[];
  completed: { score: number; at: string } | null;
}

type Screen =
  | { name: "home" }
  | { name: "track"; trackId: string }
  | { name: "lesson"; trackId: string; lessonId: string }
  | { name: "mock-setup"; trackId: string }
  | { name: "mock-run"; trackId: string }
  | { name: "mock-results"; trackId: string; outcome: MockOutcome; minutes: number }
  | { name: "games" }
  | { name: "daily"; trackId: string }
  | { name: "sort" }
  | { name: "match" }
  | { name: "whoami" };

export function activate(ctx: PluginFrontendContext): () => void {
  let disposed = false;
  let current: Settings = { ...DEFAULT_SETTINGS };
  let registration: PluginWidgetHandle<PluginSettingsSchema> | undefined;

  const rows = (settings: Settings): PluginSettingsSchema["rows"] => [
    {
      key: "defaultTrack", type: "dropdown", label: "Default certification track",
      value: settings.defaultTrack,
      options: [
        { value: "az-900", label: "AZ-900 · Azure Fundamentals" },
        { value: "ai-901", label: "AI-901 · Azure AI Fundamentals (outline)" },
      ],
      async onChange(value: string) {
        const accepted = parseSettings(await ctx.call("set-setting", { key: "defaultTrack", value }));
        if (!disposed && !ctx.signal.aborted) { current = accepted; registration?.update({ rows: rows(accepted) }); }
      },
    },
  ];
  registration = ctx.registerSettings({ rows: rows(current) });
  void ctx.call<Settings>("get-settings").then((loaded) => {
    if (disposed || ctx.signal.aborted) return;
    current = parseSettings(loaded);
    registration?.update({ rows: rows(current) });
  }).catch(() => { /* defaults stand */ });

  const unregisterView = ctx.registerView({
    id: "certifications",
    name: "GuruDrona · Certifications",
    mount(container, signal) {
      let widgets: Array<{ dispose(): void }> = [];
      let timer: ReturnType<typeof setInterval> | undefined;
      let screen: Screen = { name: "home" };
      let cachedState: StatePayload | null = null;

      const el = (tag: string, text?: string, style?: string) => {
        const node = document.createElement(tag);
        if (text !== undefined) node.textContent = text;
        if (style) node.style.cssText = style;
        return node;
      };
      const sectionStyle = "border:1px solid var(--border);border-radius:8px;padding:12px;margin:12px 0;";
      const clearAll = () => {
        widgets.forEach((w) => { try { w.dispose(); } catch { /* gone */ } });
        widgets = [];
        if (timer) { clearInterval(timer); timer = undefined; }
        container.replaceChildren();
      };
      const btn = (parent: HTMLElement, label: string, onClick: () => void | Promise<void>) => {
        const host = el("span", undefined, "display:inline-block;margin:2px 4px 2px 0;");
        parent.append(host);
        widgets.push(ctx.ui.mountButton(host, { label, onClick }, { signal }));
      };
      const badge = (parent: HTMLElement, text: string, color?: string) => {
        const host = el("span", undefined, "display:inline-block;margin:2px 4px 2px 0;");
        parent.append(host);
        widgets.push(ctx.ui.mountBadge(host, { text, ...(color ? { color } : {}) }, { signal }));
      };
      const md = (parent: HTMLElement, text: string) => {
        const host = el("div");
        parent.append(host);
        widgets.push(ctx.ui.mountMarkdown(host, { text }, { signal }));
      };
      const bar = (parent: HTMLElement, percent: number) => {
        const outer = el("div", undefined, "height:8px;border-radius:4px;background:var(--border);overflow:hidden;margin:6px 0;");
        const inner = el("div", undefined, `height:100%;width:${Math.max(0, Math.min(100, percent))}%;background:var(--accent,#2563eb);`);
        outer.append(inner);
        parent.append(outer);
      };
      const back = (label: string, target: Screen) => {
        const row = el("div");
        container.append(row);
        btn(row, label, () => { screen = target; void render(); });
      };

      async function refreshState(): Promise<StatePayload> {
        cachedState = await ctx.call<StatePayload>("get-state");
        return cachedState;
      }

      function renderQuiz(parent: HTMLElement, questions: PublicQuestion[], submitLabel: string, onSubmit: (answers: Record<string, number>) => Promise<{ outcomeText: HTMLElement }>) {
        const answers: Record<string, number> = {};
        const resultHost = el("div");
        for (const q of questions) {
          const qBox = el("div", undefined, sectionStyle);
          md(qBox, `**${q.prompt}**`);
          const optHost = el("div");
          qBox.append(optHost);
          const optionButtons: Array<() => void> = [];
          q.options.forEach((opt, idx) => {
            const host = el("span", undefined, "display:block;margin:4px 0;");
            optHost.append(host);
            const handle = ctx.ui.mountButton(host, {
              label: `${String.fromCharCode(65 + idx)}. ${opt}`,
              onClick: () => {
                answers[q.id] = idx;
                optionButtons.forEach((refresh, i) => refresh());
              },
            }, { signal });
            widgets.push(handle);
            optionButtons.push(() => {
              const selected = answers[q.id] === idx;
              handle.update({
                variant: selected ? "custom" : undefined,
                colors: selected ? { normal: { background: "var(--accent, #2563eb)", text: "#ffffff", border: "var(--accent, #2563eb)" } } : undefined,
              } as never);
            });
          });
          parent.append(qBox);
        }
        parent.append(resultHost);
        btn(parent, submitLabel, async () => {
          resultHost.replaceChildren();
          const { outcomeText } = await onSubmit(answers);
          resultHost.append(outcomeText);
        });
      }

      function gradedText(outcome: QuizOutcome): string {
        const lines = outcome.results.map((r, i) =>
          `${r.correct ? "✓" : "✗"} Q${i + 1}. ${r.prompt}\n   Your answer: ${r.yourAnswer === null ? "(no answer)" : r.options[r.yourAnswer] ?? r.yourAnswer}\n   Correct: ${r.options[r.correctAnswer]}\n   ${r.explanation}`,
        );
        return `${outcome.percent}% (${outcome.correct}/${outcome.total})${outcome.passed ? " — passed ✓" : ""}${outcome.awarded ? `\n+${outcome.awarded} XP` : ""}${outcome.newBadges?.length ? `\nNew badge: ${outcome.newBadges.join(", ")}` : ""}\n\n${lines.join("\n\n")}`;
      }

      async function render() {
        clearAll();
        try {
          if (screen.name === "home") renderHome();
          else if (screen.name === "track") renderTrack(screen.trackId);
          else if (screen.name === "lesson") await renderLesson(screen.trackId, screen.lessonId);
          else if (screen.name === "mock-setup") await renderMockSetup(screen.trackId);
          else if (screen.name === "mock-run") await renderMockRun(screen.trackId);
          else if (screen.name === "mock-results") renderMockResults(screen);
          else if (screen.name === "games") renderGames();
          else if (screen.name === "daily") await renderDaily(screen.trackId);
          else if (screen.name === "sort") await renderSort();
          else if (screen.name === "match") await renderMatch();
          else if (screen.name === "whoami") await renderWhoAmI(0);
        } catch (error) {
          container.replaceChildren(el("p", `Could not load: ${error instanceof Error ? error.message : String(error)}`));
        }
      }

      function renderHome() {
        const state = cachedState!;
        const p = state.progress;
        container.append(el("h2", "GuruDrona · Certifications"));
        const head = el("div", undefined, sectionStyle);
        const titleRow = el("div");
        head.append(titleRow);
        badge(titleRow, `${p.level.name} · ${p.xp} XP`, "#2563eb");
        badge(titleRow, `🔥 ${p.streak.count}-day streak`, p.streak.count > 0 ? "#d97706" : undefined);
        if (p.level.nextMin) badge(titleRow, `${p.level.nextMin - p.xp} XP to ${levelName(p.level.nextMin)}`);
        bar(head, Math.round(p.level.progress * 100));
        head.append(el("p", `${p.quizzesTaken} knowledge checks taken · best mock: ${bestMockText(state)} · games played: ${p.gamesPlays}`));
        const earned = p.allBadges.filter((b) => p.badges.some((e) => e.id === b.id));
        const locked = p.allBadges.filter((b) => !p.badges.some((e) => e.id === b.id));
        if (earned.length) {
          const row = el("div");
          head.append(row);
          for (const b of earned) badge(row, `🏆 ${b.label}`, "#ca8a04");
        }
        if (locked.length) head.append(el("p", `Badges to earn: ${locked.map((b) => `${b.label} — ${b.desc}`).join(" · ")}`));
        container.append(head);

        const termCard = el("div", undefined, sectionStyle);
        termCard.append(el("h3", "Term of the day"));
        md(termCard, `**${state.termOfDay.term}** — ${state.termOfDay.short}`);
        container.append(termCard);

        const dailyCard = el("div", undefined, sectionStyle);
        dailyCard.append(el("h3", "Daily challenge"));
        dailyCard.append(el("p", p.dailyDoneToday ? "Done today ✓ — a fresh set arrives tomorrow. Keep the streak alive." : "5 quick questions, the same for everyone today. Pass them to keep your streak."));
        if (!p.dailyDoneToday) btn(dailyCard, "Play today's challenge", () => { screen = { name: "daily", trackId: current.defaultTrack }; void render(); });
        container.append(dailyCard);

        for (const track of state.tracks) {
          const card = el("div", undefined, sectionStyle);
          card.append(el("h3", `${track.code} — ${track.title}`));
          card.append(el("p", track.subtitle));
          bar(card, track.percent);
          card.append(el("p", `${track.percent}% of lessons completed${track.bestMock !== null ? ` · best mock ${track.bestMock}/1000` : ""}`));
          if (track.objectives?.length) card.append(el("p", `Outline: ${track.objectives.join(" · ")}`));
          btn(card, track.done > 0 ? "Continue track" : "Open track", () => { screen = { name: "track", trackId: track.id }; void render(); });
          container.append(card);
        }

        const gamesCard = el("div", undefined, sectionStyle);
        gamesCard.append(el("h3", "Play & learn"));
        btn(gamesCard, "Daily challenge", () => { screen = { name: "daily", trackId: current.defaultTrack }; void render(); });
        btn(gamesCard, "Sort It!", () => { screen = { name: "sort" }; void render(); });
        btn(gamesCard, "Match the Pairs", () => { screen = { name: "match" }; void render(); });
        btn(gamesCard, "Who Am I?", () => { screen = { name: "whoami" }; void render(); });
        container.append(gamesCard);
      }

      function levelName(min: number): string {
        const names: Record<number, string> = { 100: "Explorer", 300: "Practitioner", 600: "Builder", 1000: "Architect", 1500: "Guru" };
        return names[min] ?? "next level";
      }
      function bestMockText(state: StatePayload): string {
        const vals = state.tracks.map((t) => t.bestMock).filter((v): v is number => v !== null);
        return vals.length ? `${Math.max(...vals)}/1000` : "—";
      }

      function renderTrack(trackId: string) {
        const state = cachedState!;
        const track = state.tracks.find((t) => t.id === trackId);
        if (!track) throw new Error(`Unknown track ${trackId}`);
        back("← All tracks", { name: "home" });
        container.append(el("h2", `${track.code} — ${track.title}`));
        container.append(el("p", track.subtitle));
        bar(container, track.percent);
        if (track.objectives?.length) {
          const card = el("div", undefined, sectionStyle);
          card.append(el("h3", "Agent-taught track"));
          card.append(el("p", "This track's lessons are taught live by your GuruDrona agent in the five-step flow (30-second answer → hands-on → explanation → exam tip → quiz). Start a session with a goal like:"));
          card.append(el("pre", `"Teach me ${track.code} topic by topic — start with: ${track.objectives[0]}"`, "white-space:pre-wrap;"));
          const list = el("ul");
          for (const o of track.objectives) list.append(el("li", o));
          card.append(list);
          container.append(card);
        }
        for (const domain of track.domains) {
          const card = el("div", undefined, sectionStyle);
          card.append(el("h3", `${domain.title}${domain.weight ? ` (${domain.weight})` : ""} — ${domain.done}/${domain.total}`));
          for (const lid of domain.lessonIds) {
            const lesson = track.lessons.find((l) => l.id === lid);
            if (!lesson) continue;
            const row = el("div");
            card.append(row);
            btn(row, lesson.title, () => { screen = { name: "lesson", trackId, lessonId: lid }; void render(); });
          }
          container.append(card);
        }
        const mockCard = el("div", undefined, sectionStyle);
        mockCard.append(el("h3", "Mock exam"));
        mockCard.append(el("p", `Timed practice weighted by domain. Pass mark ${track.passScore}/1000.${track.bestMock !== null ? ` Best so far: ${track.bestMock}/1000.` : ""}`));
        btn(mockCard, "Start mock exam", () => { screen = { name: "mock-setup", trackId }; void render(); });
        container.append(mockCard);
      }

      async function renderLesson(trackId: string, lessonId: string) {
        back("← Back to track", { name: "track", trackId });
        const data = await ctx.call<LessonPayload>("get-lesson", { trackId, lessonId });
        const { lesson, track } = data;
        container.append(el("h2", lesson.title));
        container.append(el("p", `${track.code} · ${track.title}${data.completed ? ` · completed (${data.completed.score}%) ✓` : ""}`));
        const s1 = el("div", undefined, sectionStyle);
        s1.append(el("h3", "1 · 30-second answer"));
        md(s1, lesson.thirtySecond);
        container.append(s1);
        const s2 = el("div", undefined, sectionStyle);
        s2.append(el("h3", "2 · Feel it first"));
        s2.append(el("p", lesson.handsOn.text));
        if (lesson.handsOn.flociLabId) s2.append(el("p", `Floci lab: ${lesson.handsOn.flociLabId} — open GuruDrona · Floci labs and run it there.`));
        container.append(s2);
        const s3 = el("div", undefined, sectionStyle);
        s3.append(el("h3", "3 · Explanation"));
        md(s3, lesson.explanation);
        container.append(s3);
        const s4 = el("div", undefined, sectionStyle);
        s4.append(el("h3", "4 · Exam tip"));
        md(s4, lesson.examTip);
        container.append(s4);
        const s5 = el("div", undefined, sectionStyle);
        s5.append(el("h3", "5 · Quiz — score 75%+ to complete"));
        container.append(s5);
        renderQuiz(s5, data.quiz, "Check my answers", async (answers) => {
          const outcome = await ctx.call<QuizOutcome>("submit-lesson-quiz", { trackId, lessonId, answers });
          const pre = el("pre", gradedText(outcome), "white-space:pre-wrap;");
          await refreshState().catch(() => undefined);
          return { outcomeText: pre };
        });
      }

      async function renderMockSetup(trackId: string) {
        back("← Back to track", { name: "track", trackId });
        const state = cachedState!;
        const track = state.tracks.find((t) => t.id === trackId);
        container.append(el("h2", `${track?.code ?? trackId} mock exam`));
        container.append(el("p", "Original practice questions written for GuruDrona — not real exam questions. Timed, flag-for-review, scored by domain on the 1000-point scale (700 to pass)."));
        let mode = "full";
        let domainId = track?.domains[0]?.id ?? "";
        const modeHost = el("div");
        container.append(modeHost);
        widgets.push(ctx.ui.mountSelect(modeHost, {
          label: "Exam mode",
          value: mode,
          options: [
            { value: "full", label: "Full exam — 20 questions · 45 minutes" },
            { value: "quick", label: "Quick practice — 10 questions · 15 minutes" },
            ...(track?.domains.map((d) => ({ value: `domain:${d.id}`, label: `Domain: ${d.title}` })) ?? []),
          ],
          onChange(value: string) {
            if (value.startsWith("domain:")) { mode = "domain"; domainId = value.slice("domain:".length); }
            else mode = value;
          },
        }, { signal }));
        const resumed = state.mockAttempt && state.mockAttempt.trackId === trackId;
        if (resumed) container.append(el("p", `You have an unfinished mock (${state.mockAttempt!.questionIds.length} questions). Starting again replaces it.`));
        btn(container, "Enter exam room", async () => {
          await ctx.call("start-mock", { trackId, mode, domainId: mode === "domain" ? domainId : undefined });
          screen = { name: "mock-run", trackId };
          await render();
        });
      }

      async function renderMockRun(trackId: string) {
        const data = await ctx.call<{
          trackId: string; minutes: number; startedAt: string;
          answers: Record<string, number>; flagged: string[]; questions: PublicQuestion[];
        }>("get-mock-questions");
        const questions = data.questions;
        if (!questions.length) {
          container.append(el("p", "No mock exam in progress."));
          btn(container, "Set up a mock exam", () => { screen = { name: "mock-setup", trackId }; void render(); });
          return;
        }
        const answers: Record<string, number> = { ...data.answers };
        const flagged = new Set(data.flagged);
        let index = 0;
        let submitted = false;
        const startedMs = Date.parse(data.startedAt);
        const endsAt = (Number.isFinite(startedMs) ? startedMs : Date.now()) + data.minutes * 60_000;

        const timerHost = el("p", "");
        container.append(el("h3", `Mock exam — ${trackId}`), timerHost);
        const questionHost = el("div");
        container.append(questionHost);
        const gridHost = el("div");
        container.append(gridHost);

        const saveSoon = () => {
          void ctx.call("save-mock-progress", { answers, flagged: [...flagged] }).catch(() => undefined);
        };

        const submit = async () => {
          if (submitted) return;
          submitted = true;
          if (timer) { clearInterval(timer); timer = undefined; }
          const outcome = await ctx.call<MockOutcome>("submit-mock", { answers });
          await refreshState().catch(() => undefined);
          screen = { name: "mock-results", trackId, outcome, minutes: data.minutes };
          void render();
        };

        const paintTimer = () => {
          const left = Math.max(0, endsAt - Date.now());
          const mm = Math.floor(left / 60_000);
          const ss = Math.floor((left % 60_000) / 1000);
          timerHost.textContent = `Time left ${mm}:${String(ss).padStart(2, "0")} · answered ${Object.keys(answers).length}/${questions.length}`;
          if (left <= 0 && !submitted) void submit();
        };
        paintTimer();
        timer = setInterval(paintTimer, 1000);

        const paint = () => {
          const mark = widgets.length;
          const clearFrom = () => {
            widgets.splice(mark).forEach((w) => { try { w.dispose(); } catch { /* gone */ } });
            questionHost.replaceChildren();
            gridHost.replaceChildren();
          };
          clearFrom();
          const q = questions[index]!;
          const qBox = el("div", undefined, sectionStyle);
          md(qBox, `**Q${index + 1} of ${questions.length}.** ${q.prompt}`);
          const optHost = el("div");
          qBox.append(optHost);
          const refreshOpts: Array<() => void> = [];
          q.options.forEach((opt, oi) => {
            const host = el("span", undefined, "display:block;margin:4px 0;");
            optHost.append(host);
            const handle = ctx.ui.mountButton(host, {
              label: `${String.fromCharCode(65 + oi)}. ${opt}`,
              onClick: () => {
                answers[q.id] = oi;
                saveSoon();
                paintTimer();
                refreshOpts.forEach((fn) => fn());
              },
            }, { signal });
            widgets.push(handle);
            refreshOpts.push(() => {
              const selected = answers[q.id] === oi;
              handle.update({
                variant: selected ? "custom" : undefined,
                colors: selected ? { normal: { background: "var(--accent, #2563eb)", text: "#ffffff", border: "var(--accent, #2563eb)" } } : undefined,
              } as never);
            });
          });
          refreshOpts.forEach((fn) => fn());
          questionHost.append(qBox);
          const nav = el("div");
          questionHost.append(nav);
          if (index > 0) btn(nav, "← Previous", () => { index--; paint(); });
          if (index < questions.length - 1) btn(nav, "Next →", () => { index++; paint(); });
          btn(nav, flagged.has(q.id) ? "Unflag for review" : "Flag for review", () => {
            if (flagged.has(q.id)) flagged.delete(q.id); else flagged.add(q.id);
            saveSoon();
            paint();
          });
          btn(nav, "Submit exam", () => void submit());
          questions.forEach((qq, qi) => {
            const label = `${qi + 1}${flagged.has(qq.id) ? " 🚩" : ""}${answers[qq.id] !== undefined ? " ✓" : ""}`;
            btn(gridHost, label, () => { index = qi; paint(); });
          });
        };
        paint();
      }

      function renderMockResults(scr: Extract<Screen, { name: "mock-results" }>) {
        const o = scr.outcome;
        container.append(el("h2", o.passed ? "Mock exam passed ✓" : "Mock exam complete"));
        container.append(el("p", `Score ${o.scaled1000}/1000 (pass mark ${o.passScore}) · ${o.correct}/${o.total} correct${o.awarded ? ` · +${o.awarded} XP` : ""}${o.bestMock !== null ? ` · best ${o.bestMock}/1000` : ""}`));
        for (const [domainId, s] of Object.entries(o.byDomain)) {
          const row = el("div", undefined, sectionStyle);
          row.append(el("h3", `${domainId} — ${s.percent}% (${s.correct}/${s.total})`));
          bar(row, s.percent);
          container.append(row);
        }
        const pre = el("pre", gradedText(o), "white-space:pre-wrap;");
        container.append(pre);
        btn(container, "Back to track", () => { screen = { name: "track", trackId: scr.trackId }; void render(); });
        btn(container, "Home", () => { screen = { name: "home" }; void render(); });
      }

      function renderGames() {
        back("← Home", { name: "home" });
        container.append(el("h2", "Play & learn"));
        container.append(el("p", "Short games that make the material stick. XP is awarded by the backend per completion."));
        const card = el("div", undefined, sectionStyle);
        btn(card, "Daily challenge (5 questions)", () => { screen = { name: "daily", trackId: current.defaultTrack }; void render(); });
        btn(card, "Sort It!", () => { screen = { name: "sort" }; void render(); });
        btn(card, "Match the Pairs", () => { screen = { name: "match" }; void render(); });
        btn(card, "Who Am I?", () => { screen = { name: "whoami" }; void render(); });
        container.append(card);
      }

      async function renderDaily(trackId: string) {
        back("← Games", { name: "games" });
        const daily = await ctx.call<{ trackId: string; date: string; doneToday: boolean; questions: PublicQuestion[] }>("get-daily", { trackId });
        container.append(el("h2", `Daily challenge — ${daily.date}`));
        if (daily.doneToday) {
          container.append(el("p", "Done today ✓ — come back tomorrow to keep the streak."));
          return;
        }
        renderQuiz(container, daily.questions, "Submit daily challenge", async (answers) => {
          const outcome = await ctx.call<QuizOutcome & { alreadyDone?: boolean }>("submit-daily", { trackId, answers });
          const pre = el("pre", outcome.alreadyDone ? "Already completed today ✓" : gradedText(outcome), "white-space:pre-wrap;");
          await refreshState().catch(() => undefined);
          return { outcomeText: pre };
        });
      }

      async function renderSort() {
        back("← Games", { name: "games" });
        const data = await ctx.call<{ rounds: Array<{ id: string; title: string; buckets: string[]; items: Array<{ label: string; bucket: string }> }> }>("get-sort-rounds");
        container.append(el("h2", "Sort It!"));
        container.append(el("p", "Tap a card, then tap its bucket. Check when every card is placed."));
        for (const round of data.rounds) {
          const card = el("div", undefined, sectionStyle);
          card.append(el("h3", round.title));
          const assignments: Record<string, string> = {};
          const itemsHost = el("div");
          card.append(itemsHost);
          let selected: string | null = null;
          const itemButtons = new Map<string, { host: HTMLElement }>();
          const shuffled = [...round.items].sort(() => Math.random() - 0.5);
          for (const item of shuffled) {
            const host = el("span", undefined, "display:inline-block;margin:2px;");
            itemsHost.append(host);
            const handle = ctx.ui.mountButton(host, {
              label: item.label,
              onClick: () => { selected = item.label; },
            }, { signal });
            widgets.push(handle);
            itemButtons.set(item.label, { host });
          }
          const bucketsRow = el("div");
          card.append(bucketsRow);
          for (const bucket of round.buckets) {
            btn(bucketsRow, `→ ${bucket}`, () => {
              if (!selected) return;
              assignments[selected] = bucket;
              const entry = itemButtons.get(selected);
              if (entry) entry.host.style.opacity = "0.45";
              selected = null;
            });
          }
          const result = el("pre", "", "white-space:pre-wrap;");
          card.append(result);
          btn(card, "Check sorting", async () => {
            const out = await ctx.call<{ detail: string; awarded: number; newBadges?: string[]; xp: number }>("game-check", { game: "sort", roundId: round.id, assignments });
            result.textContent = `${out.detail} · +${out.awarded} XP${out.newBadges?.length ? ` · New badge: ${out.newBadges.join(", ")}` : ""}`;
            await refreshState().catch(() => undefined);
          });
          container.append(card);
        }
      }

      async function renderMatch() {
        back("← Games", { name: "games" });
        const seed = `${new Date().toISOString().slice(0, 10)}-${Math.floor(Math.random() * 1e9)}`;
        const deck = await ctx.call<{ terms: Array<{ term: string; short: string }> }>("get-match-deck", { seed });
        container.append(el("h2", "Match the Pairs"));
        container.append(el("p", "Flip two cards: match each term with its meaning. Fewer moves, more XP."));
        interface Card { id: number; term: string; text: string; pair: number }
        const cards: Card[] = [];
        deck.terms.forEach((t, i) => {
          cards.push({ id: cards.length, term: t.term, text: t.term, pair: i });
          cards.push({ id: cards.length, term: t.term, text: t.short, pair: i });
        });
        const shuffled = [...cards].sort(() => Math.random() - 0.5);
        const grid = el("div", undefined, "display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px;margin:12px 0;");
        container.append(grid);
        const status = el("p", "Moves: 0");
        container.append(status);
        const result = el("pre", "", "white-space:pre-wrap;");
        container.append(result);
        let first: Card | null = null;
        let moves = 0;
        let lock = false;
        let matched = 0;
        let awarded = false;
        const face = new Map<number, HTMLButtonElement>();
        const paint = (card: Card, elBtn: HTMLButtonElement, up: boolean, done: boolean) => {
          elBtn.textContent = up || done ? card.text : "• • •";
          elBtn.disabled = done;
          elBtn.style.opacity = done ? "0.55" : "1";
        };
        for (const card of shuffled) {
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = "• • •";
          b.style.cssText = "padding:12px;border:1px solid var(--border);border-radius:8px;background:var(--surface);color:var(--foreground);cursor:pointer;text-align:left;";
          face.set(card.id, b);
          b.addEventListener("click", () => {
            if (lock || b.disabled) return;
            paint(card, b, true, false);
            if (!first) { first = card; return; }
            moves++;
            status.textContent = `Moves: ${moves}`;
            const a = first;
            first = null;
            if (a.pair === card.pair && a.id !== card.id) {
              matched++;
              paint(a, face.get(a.id)!, true, true);
              paint(card, b, true, true);
              if (matched === deck.terms.length && !awarded) {
                awarded = true;
                void (async () => {
                  const out = await ctx.call<{ detail: string; awarded: number; newBadges?: string[] }>("game-check", { game: "match", moves });
                  result.textContent = `${out.detail} · +${out.awarded} XP${out.newBadges?.length ? ` · New badge: ${out.newBadges.join(", ")}` : ""}`;
                  await refreshState().catch(() => undefined);
                })();
              }
            } else {
              lock = true;
              const fa = face.get(a.id)!;
              setTimeout(() => {
                paint(a, fa, false, false);
                paint(card, b, false, false);
                lock = false;
              }, 700);
            }
          });
          grid.append(b);
        }
      }

      async function renderWhoAmI(attempt: number) {
        back("← Games", { name: "games" });
        const seed = `${new Date().toISOString().slice(0, 10)}-who-${attempt}-${Math.floor(Math.random() * 1e9)}`;
        const data = await ctx.call<{ clue: string; choices: string[]; answerTerm: string; short: string }>("get-whoami", { seed });
        container.append(el("h2", "Who Am I?"));
        container.append(el("p", "Guess the term from the clue. Fewer clues, more XP."));
        const clueBox = el("div", undefined, sectionStyle);
        clueBox.append(el("p", `Clue 1: ${data.clue}`));
        const clue2 = el("p", "");
        clueBox.append(clue2);
        container.append(clueBox);
        let cluesUsed = 1;
        btn(container, "Another clue (fewer points)", () => {
          if (cluesUsed === 1) { clue2.textContent = `Clue 2: ${data.short}`; cluesUsed = 2; }
          else if (cluesUsed === 2) { clue2.textContent += ` Clue 3: starts with “${data.answerTerm[0]}”.`; cluesUsed = 3; }
        });
        const result = el("pre", "", "white-space:pre-wrap;");
        container.append(result);
        for (const choice of data.choices) {
          btn(container, choice, async () => {
            const correct = choice === data.answerTerm;
            const out = await ctx.call<{ detail: string; awarded: number; newBadges?: string[] }>("game-check", { game: "whoami", correct, cluesUsed });
            result.textContent = correct
              ? `✓ Correct — ${data.answerTerm}. ${out.detail} · +${out.awarded} XP${out.newBadges?.length ? ` · New badge: ${out.newBadges.join(", ")}` : ""}`
              : `✗ Not quite — it was ${data.answerTerm}. ${data.short}`;
            await refreshState().catch(() => undefined);
          });
        }
        btn(container, "Next riddle", () => { void renderWhoAmI(attempt + 1); });
      }

      void (async () => {
        try {
          await refreshState();
          if (!signal.aborted) renderHome();
        } catch (error) {
          if (!signal.aborted) container.replaceChildren(el("p", `Could not load certifications: ${error instanceof Error ? error.message : String(error)}`));
        }
      })();

      return () => {
        clearAll();
      };
    },
  });

  const unregisterAction = ctx.registerAction({
    id: "open-certifications",
    name: "Open GuruDrona · Certifications",
    run: () => ctx.app.openView("certifications"),
  });
  const unregisterPlacement = ctx.placeAction({ id: "sidebar-certifications", actionId: "open-certifications", location: "sidebar" });

  return () => {
    disposed = true;
    unregisterPlacement();
    unregisterAction();
    unregisterView();
    registration?.dispose();
  };
}
