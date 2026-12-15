import type { PluginFrontendContext, PluginSettingsSchema, PluginWidgetHandle } from "gurudrona-plugin-api";
import { DEFAULT_SETTINGS, parseSettings, type Settings } from "./contract.ts";

type AnswerValue = number | number[];
interface PublicQuestion { id: string; trackId: string; domainId: string; prompt: string; options: string[]; kind?: "single" | "multi" | "order" | "dropdown"; blanks?: string[][] }
interface GradedResult {
  id: string; prompt: string; options: string[]; yourAnswer: AnswerValue | null;
  correctAnswer: AnswerValue; correct: boolean; explanation: string; domainId: string;
  kind?: string; blanks?: string[][];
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
    missedDue: number; bookmarks: string[]; notes: Record<string, string>; flashcardsKnown: number;
    studyPlan: { trackId: string; examDate: string; minutesPerDay: number; createdAt: string; days: Array<{ date: string; items: string[] }> } | null;
    shell: { groups: number; vms: number; storageAccounts: number; meterHours: number };
  };
  tracks: Array<{
    id: string; code: string; title: string; subtitle: string; passScore: number;
    domains: Array<{ id: string; title: string; weight?: string; lessonIds: string[]; done: number; total: number; percent: number }>;
    lessons: Array<{ id: string; domainId: string; title: string }>;
    objectives?: string[];
    done: number; total: number; percent: number; bestMock: number | null;
  }>;
  termOfDay: { term: string; short: string; clue: string };
  mockAttempt: { trackId: string; questionIds: string[]; startedAt: string; minutes: number; answers: Record<string, AnswerValue>; flagged: string[] } | null;
}
interface LessonPayload {
  track: { id: string; code: string; title: string };
  lesson: {
    id: string; domainId: string; title: string; thirtySecond: string; explanation: string;
    examTip: string; handsOn: { text: string; flociLabId?: string }; quizIds: string[];
  };
  quiz: PublicQuestion[];
  completed: { score: number; at: string } | null;
  bookmarked: boolean;
  note: string;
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
  | { name: "whoami" }
  | { name: "smart"; trackId: string }
  | { name: "flashcards" }
  | { name: "interview"; trackId: string }
  | { name: "lightning"; trackId: string }
  | { name: "whatif" }
  | { name: "tours" }
  | { name: "scenes" }
  | { name: "shell" }
  | { name: "builder" }
  | { name: "reference" }
  | { name: "studyplan"; trackId: string }
  | { name: "certificate"; trackId: string };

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
        { value: "az-104", label: "AZ-104 · Azure Administrator (outline)" },
        { value: "ai-200", label: "AI-200 · Azure AI Cloud Developer (outline)" },
        { value: "ai-103", label: "AI-103 · Azure AI Apps and Agents (outline)" },
        { value: "ai-500", label: "AI-500 · Multi-Agent AI Solutions (outline)" },
        { value: "gh-300", label: "GH-300 · GitHub Copilot (outline)" },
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
      let flashSeed = 0;
      let interviewLevel = "";
      let interviewSeed = 0;
      let whatIfSelected = "";
      let tourSelected = "";
      let tourStepIdx = 0;
      let sceneSelected = "";
      let sceneStepIdx = 0;
      let builderSelected = "";
      let builderPlacements: Record<string, string> = {};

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

      function paintOptions(host: HTMLElement, q: PublicQuestion, get: () => AnswerValue | undefined, set: (v: AnswerValue) => void) {
        const kind = q.kind ?? "single";
        const refreshers: Array<() => void> = [];
        const asArray = (): number[] => {
          const v = get();
          return Array.isArray(v) ? v : v === undefined ? [] : [v];
        };
        const mkButton = (parent: HTMLElement, label: string, isSelected: () => boolean, onPick: () => void) => {
          const h = el("span", undefined, "display:block;margin:4px 0;");
          parent.append(h);
          const handle = ctx.ui.mountButton(h, { label, onClick: () => { onPick(); refreshers.forEach((f) => f()); } }, { signal });
          widgets.push(handle);
          refreshers.push(() => {
            const selected = isSelected();
            handle.update({
              variant: selected ? "custom" : undefined,
              colors: selected ? { normal: { background: "var(--accent, #2563eb)", text: "#ffffff", border: "var(--accent, #2563eb)" } } : undefined,
            } as never);
          });
        };
        if (kind === "dropdown" && q.blanks) {
          q.blanks.forEach((opts, bi) => {
            const row = el("div");
            row.append(el("p", `Blank ${bi + 1}:`));
            host.append(row);
            opts.forEach((opt, oi) => {
              mkButton(row, `${String.fromCharCode(65 + oi)}. ${opt}`, () => asArray()[bi] === oi, () => {
                const next = [...asArray()];
                while (next.length < q.blanks!.length) next.push(-1);
                next[bi] = oi;
                set(next);
              });
            });
          });
        } else if (kind === "order") {
          host.append(el("p", "Tap options in the correct order (tap again to remove):"));
          q.options.forEach((opt, oi) => {
            mkButton(host, opt, () => asArray().includes(oi), () => {
              const cur = asArray();
              set(cur.includes(oi) ? cur.filter((n) => n !== oi) : [...cur, oi]);
            });
          });
          const seq = el("p", "");
          host.append(seq);
          refreshers.push(() => {
            const cur = asArray();
            seq.textContent = cur.length ? `Your order: ${cur.map((n, i) => `${i + 1}. ${q.options[n]}`).join(" → ")}` : "Your order: (nothing yet)";
          });
        } else {
          const multi = kind === "multi";
          if (multi) host.append(el("p", "Select ALL correct options:"));
          q.options.forEach((opt, oi) => {
            mkButton(host, `${String.fromCharCode(65 + oi)}. ${opt}`, () => multi ? asArray().includes(oi) : get() === oi, () => {
              if (multi) {
                const cur = asArray();
                set(cur.includes(oi) ? cur.filter((n) => n !== oi) : [...cur, oi]);
              } else set(oi);
            });
          });
        }
        refreshers.forEach((f) => f());
      }

      function renderQuiz(parent: HTMLElement, questions: PublicQuestion[], submitLabel: string, onSubmit: (answers: Record<string, AnswerValue>) => Promise<{ outcomeText: HTMLElement }>) {
        const answers: Record<string, AnswerValue> = {};
        const resultHost = el("div");
        for (const q of questions) {
          const qBox = el("div", undefined, sectionStyle);
          md(qBox, `**${q.prompt}**`);
          const optHost = el("div");
          qBox.append(optHost);
          paintOptions(optHost, q, () => answers[q.id], (v) => { answers[q.id] = v; });
          parent.append(qBox);
        }
        parent.append(resultHost);
        btn(parent, submitLabel, async () => {
          resultHost.replaceChildren();
          const { outcomeText } = await onSubmit(answers);
          resultHost.append(outcomeText);
        });
      }

      function formatAnswer(r: GradedResult, v: AnswerValue | null): string {
        if (v === null) return "(no answer)";
        const kind = r.kind ?? "single";
        if (kind === "dropdown" && r.blanks) {
          return r.blanks.map((opts, i) => {
            const n = Array.isArray(v) ? v[i] : undefined;
            return `Blank ${i + 1}: ${n === undefined || n < 0 ? "—" : opts[n] ?? n}`;
          }).join(" · ");
        }
        if (Array.isArray(v)) return v.map((n) => r.options[n] ?? String(n)).join(kind === "order" ? " → " : " + ");
        return r.options[v] ?? String(v);
      }

      function gradedText(outcome: QuizOutcome): string {
        const lines = outcome.results.map((r, i) =>
          `${r.correct ? "✓" : "✗"} Q${i + 1}. ${r.prompt}\n   Your answer: ${formatAnswer(r, r.yourAnswer)}\n   Correct: ${formatAnswer(r, r.correctAnswer)}\n   ${r.explanation}`,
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
          else if (screen.name === "smart") await renderSmart(screen.trackId);
          else if (screen.name === "flashcards") await renderFlashcards();
          else if (screen.name === "interview") await renderInterview(screen.trackId);
          else if (screen.name === "lightning") await renderLightning(screen.trackId);
          else if (screen.name === "whatif") await renderWhatIf();
          else if (screen.name === "tours") await renderTours();
          else if (screen.name === "scenes") await renderScenes();
          else if (screen.name === "shell") await renderShell();
          else if (screen.name === "builder") await renderBuilder();
          else if (screen.name === "reference") await renderReference();
          else if (screen.name === "studyplan") await renderStudyPlan(screen.trackId);
          else if (screen.name === "certificate") await renderCertificate(screen.trackId);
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
        head.append(el("p", `${p.quizzesTaken} knowledge checks taken · best mock: ${bestMockText(state)} · games played: ${p.gamesPlays} · ${p.missedDue} missed question(s) due for smart practice · ${p.flashcardsKnown} flashcard(s) known`));
        const earned = p.allBadges.filter((b) => p.badges.some((e) => e.id === b.id));
        const locked = p.allBadges.filter((b) => !p.badges.some((e) => e.id === b.id));
        if (earned.length) {
          const row = el("div");
          head.append(row);
          for (const b of earned) badge(row, `🏆 ${b.label}`, "#ca8a04");
        }
        if (locked.length) head.append(el("p", `Badges to earn: ${locked.map((b) => `${b.label} — ${b.desc}`).join(" · ")}`));
        container.append(head);

        const nextCard = el("div", undefined, sectionStyle);
        nextCard.append(el("h3", "Next best step"));
        if (p.missedDue > 0) {
          nextCard.append(el("p", `${p.missedDue} missed question(s) are waiting — clearing those beats learning new material on a shaky base.`));
          btn(nextCard, "Clear my missed questions", () => { screen = { name: "smart", trackId: current.defaultTrack }; void render(); });
        } else if (p.studyPlan) {
          const now = new Date();
          const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
          const todayPlan = p.studyPlan.days.find((d) => d.date >= todayIso);
          nextCard.append(el("p", todayPlan ? `Today (${todayPlan.date}): ${todayPlan.items.join(" · ")}` : "Your study plan's exam date has passed — generate a fresh one when you're ready."));
          btn(nextCard, "Open my study plan", () => { screen = { name: "studyplan", trackId: p.studyPlan!.trackId }; void render(); });
        } else if (!p.dailyDoneToday) {
          nextCard.append(el("p", "Ten minutes, five questions — today's daily challenge keeps the streak alive."));
          btn(nextCard, "Play today's challenge", () => { screen = { name: "daily", trackId: current.defaultTrack }; void render(); });
        } else {
          const continueTrack = state.tracks.find((tp) => tp.percent < 100 && tp.total > 0) ?? state.tracks[0];
          nextCard.append(el("p", continueTrack ? `Keep going with ${continueTrack.code} (${continueTrack.percent}% done), or raise the bar with a timed mock.` : "Pick a track below to begin."));
          if (continueTrack) btn(nextCard, `Continue ${continueTrack.code}`, () => { screen = { name: "track", trackId: continueTrack.id }; void render(); });
        }
        container.append(nextCard);

        const termCard = el("div", undefined, sectionStyle);
        termCard.append(el("h3", "Term of the day"));
        md(termCard, `**${state.termOfDay.term}** — ${state.termOfDay.short}`);
        container.append(termCard);

        const dailyCard = el("div", undefined, sectionStyle);
        dailyCard.append(el("h3", "Daily challenge"));
        dailyCard.append(el("p", p.dailyDoneToday ? "Done today ✓ — a fresh set arrives tomorrow. Keep the streak alive." : "5 quick questions, the same for everyone today. Pass them to keep your streak."));
        if (!p.dailyDoneToday) btn(dailyCard, "Play today's challenge", () => { screen = { name: "daily", trackId: current.defaultTrack }; void render(); });
        container.append(dailyCard);

        const studyCard = el("div", undefined, sectionStyle);
        studyCard.append(el("h3", "Study tools"));
        studyCard.append(el("p", `Smart practice revisits missed questions first (${p.missedDue} due). Flashcards, interview practice, a study plan and your certificate live here too.`));
        btn(studyCard, "Smart practice", () => { screen = { name: "smart", trackId: current.defaultTrack }; void render(); });
        btn(studyCard, "Flashcards", () => { screen = { name: "flashcards" }; void render(); });
        btn(studyCard, "Interview practice", () => { screen = { name: "interview", trackId: current.defaultTrack }; void render(); });
        btn(studyCard, "Study plan", () => { screen = { name: "studyplan", trackId: current.defaultTrack }; void render(); });
        btn(studyCard, "Certificate", () => { screen = { name: "certificate", trackId: current.defaultTrack }; void render(); });
        container.append(studyCard);

        const simCard = el("div", undefined, sectionStyle);
        simCard.append(el("h3", "Simulators & reference"));
        simCard.append(el("p", "Practice shells and planners — labelled simulations with invented data, never a real portal or account."));
        btn(simCard, "Practice Cloud Shell", () => { screen = { name: "shell" }; void render(); });
        btn(simCard, "Architecture Builder", () => { screen = { name: "builder" }; void render(); });
        btn(simCard, "What-If Scenarios", () => { screen = { name: "whatif" }; void render(); });
        btn(simCard, "Portal Tours", () => { screen = { name: "tours" }; void render(); });
        btn(simCard, "Scene Explorer", () => { screen = { name: "scenes" }; void render(); });
        btn(simCard, "Service Reference", () => { screen = { name: "reference" }; void render(); });
        container.append(simCard);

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
        btn(gamesCard, "Lightning Round", () => { screen = { name: "lightning", trackId: current.defaultTrack }; void render(); });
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
        const toolsCard = el("div", undefined, sectionStyle);
        toolsCard.append(el("h3", "Study tools"));
        btn(toolsCard, "Smart practice (missed questions first)", () => { screen = { name: "smart", trackId }; void render(); });
        btn(toolsCard, "Study plan", () => { screen = { name: "studyplan", trackId }; void render(); });
        btn(toolsCard, "Certificate", () => { screen = { name: "certificate", trackId }; void render(); });
        btn(toolsCard, "Interview practice", () => { screen = { name: "interview", trackId }; void render(); });
        container.append(toolsCard);
        for (const domain of track.domains) {
          const card = el("div", undefined, sectionStyle);
          card.append(el("h3", `${domain.title}${domain.weight ? ` (${domain.weight})` : ""} — ${domain.done}/${domain.total}`));
          if (domain.total === 0) card.append(el("p", "Agent-taught domain for this track — work through the objectives above with your GuruDrona agent, then build skill with smart practice below."));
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
        const tools = el("div");
        container.append(tools);
        btn(tools, data.bookmarked ? "★ Bookmarked — tap to remove" : "☆ Bookmark lesson", async () => {
          await ctx.call("toggle-bookmark", { lessonId });
          await refreshState().catch(() => undefined);
          void render();
        });
        if ("speechSynthesis" in window) {
          btn(tools, "Listen to this lesson", () => {
            const plain = `${lesson.title}. ${lesson.thirtySecond} ${lesson.explanation}`.replace(/[#>*`_~-]/g, " ").replace(/\s+/g, " ");
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(new SpeechSynthesisUtterance(plain.slice(0, 4000)));
          });
        }
        const agentTaught = !lesson.thirtySecond;
        if (agentTaught) {
          const card = el("div", undefined, sectionStyle);
          card.append(el("h3", "Agent-taught lesson"));
          card.append(el("p", lesson.handsOn.text));
          card.append(el("pre", `"Teach me ${track.code}: ${lesson.title} — 30-second answer, hands-on step, explanation, exam tip, then quiz me."`, "white-space:pre-wrap;"));
          const result = el("pre", "", "white-space:pre-wrap;");
          card.append(result);
          if (!data.completed) {
            btn(card, "Mark complete (agent taught me this)", async () => {
              const out = await ctx.call<{ alreadyCompleted: boolean; awarded: number; xp: number }>("complete-lesson", { trackId, lessonId });
              result.textContent = out.alreadyCompleted ? "Already completed ✓" : `Completed ✓ +${out.awarded} XP (total ${out.xp})`;
              await refreshState().catch(() => undefined);
            });
          }
          container.append(card);
        } else {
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
        }
        const notesCard = el("div", undefined, sectionStyle);
        notesCard.append(el("h3", "My notes"));
        const noteBox = document.createElement("textarea");
        noteBox.value = data.note;
        noteBox.rows = 4;
        noteBox.placeholder = "Your own words — the exam trap to remember…";
        noteBox.style.cssText = "width:100%;box-sizing:border-box;padding:8px;border:1px solid var(--border);border-radius:8px;background:var(--surface);color:var(--foreground);";
        notesCard.append(noteBox);
        const noteResult = el("p", "");
        notesCard.append(noteResult);
        btn(notesCard, "Save note", async () => {
          await ctx.call("set-note", { lessonId, note: noteBox.value });
          noteResult.textContent = "Saved ✓";
          await refreshState().catch(() => undefined);
        });
        container.append(notesCard);
        if (data.quiz.length > 0) {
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
          answers: Record<string, AnswerValue>; flagged: string[]; questions: PublicQuestion[];
        }>("get-mock-questions");
        const questions = data.questions;
        if (!questions.length) {
          container.append(el("p", "No mock exam in progress."));
          btn(container, "Set up a mock exam", () => { screen = { name: "mock-setup", trackId }; void render(); });
          return;
        }
        const answers: Record<string, AnswerValue> = { ...data.answers };
        const isAnswered = (q: PublicQuestion): boolean => {
          const v = answers[q.id];
          if (v === undefined) return false;
          if ((q.kind ?? "single") === "dropdown") return Array.isArray(v) && v.every((n) => n >= 0);
          if (Array.isArray(v)) return v.length > 0;
          return true;
        };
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
          timerHost.textContent = `Time left ${mm}:${String(ss).padStart(2, "0")} · answered ${questions.filter(isAnswered).length}/${questions.length}`;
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
          paintOptions(optHost, q, () => answers[q.id], (v) => {
            answers[q.id] = v;
            saveSoon();
            paintTimer();
          });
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
            const label = `${qi + 1}${flagged.has(qq.id) ? " 🚩" : ""}${isAnswered(qq) ? " ✓" : ""}`;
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

      async function renderSmart(trackId: string) {
        back("← Games", { name: "games" });
        const data = await ctx.call<{ trackId: string; questions: PublicQuestion[]; missedCount: number }>("get-smart-practice", { trackId });
        container.append(el("h2", "Smart practice"));
        if (!data.questions.length) {
          container.append(el("p", "No practice questions for this track yet — agent-taught topics build the question bank as you learn."));
          return;
        }
        container.append(el("p", `${data.missedCount} missed question(s) due — missed items always come first, least-seen after that.`));
        renderQuiz(container, data.questions, "Check my answers", async (answers) => {
          const outcome = await ctx.call<QuizOutcome>("submit-smart", { questionIds: data.questions.map((q) => q.id), answers });
          const pre = el("pre", gradedText(outcome), "white-space:pre-wrap;");
          await refreshState().catch(() => undefined);
          return { outcomeText: pre };
        });
      }

      async function renderFlashcards() {
        back("← Games", { name: "games" });
        const seed = `${new Date().toISOString().slice(0, 10)}-${flashSeed}`;
        const data = await ctx.call<{ terms: Array<{ term: string; short: string }>; known: string[] }>("get-flashcards", { seed });
        container.append(el("h2", "Revision flashcards"));
        container.append(el("p", `${data.known.length} term(s) marked known. Reveal each card, then grade yourself — honest "still learning" beats fake-known.`));
        btn(container, "Shuffle deck", () => { flashSeed++; void render(); });
        for (const term of data.terms) {
          const known = data.known.includes(term.term);
          const card = el("div", undefined, sectionStyle);
          md(card, `**${term.term}**${known ? " · known ✓" : ""}`);
          const answer = el("p", "");
          card.append(answer);
          const result = el("p", "");
          card.append(result);
          btn(card, "Reveal", () => { answer.textContent = term.short; });
          if (!known) {
            btn(card, "I knew this (+2 XP)", async () => {
              const out = await ctx.call<{ awarded: number; known: number }>("flashcard-known", { term: term.term });
              result.textContent = out.awarded > 0 ? `Marked known ✓ +${out.awarded} XP` : "Already known";
              await refreshState().catch(() => undefined);
            });
          }
          container.append(card);
        }
      }

      async function renderInterview(trackId: string) {
        back("← Games", { name: "games" });
        const row = el("div");
        container.append(row);
        for (const level of ["", "Beginner", "Intermediate", "Experienced"]) {
          btn(row, level === "" ? "All levels" : level, () => { interviewLevel = level; interviewSeed = 0; void render(); });
        }
        const data = await ctx.call<{ question: { id: string; level: string; domainId: string; question: string; modelAnswer: string; followUp: string } }>(
          "get-interview", { trackId, level: interviewLevel || undefined, seed: `ui-${trackId}-${interviewLevel}-${interviewSeed}` },
        );
        const q = data.question;
        container.append(el("h2", "Interview practice"));
        container.append(el("p", `${q.level} · ${q.domainId} — answer out loud or in the box, then compare with the model answer.`));
        const card = el("div", undefined, sectionStyle);
        card.append(el("h3", q.question));
        const box = document.createElement("textarea");
        box.rows = 5;
        box.placeholder = "Your answer in your own words…";
        box.style.cssText = "width:100%;box-sizing:border-box;padding:8px;border:1px solid var(--border);border-radius:8px;background:var(--surface);color:var(--foreground);";
        card.append(box);
        const reveal = el("div");
        card.append(reveal);
        btn(card, "Reveal model answer", () => {
          reveal.replaceChildren(el("p", `Model answer: ${q.modelAnswer}`));
          reveal.append(el("p", `Likely follow-up: ${q.followUp}`));
        });
        const result = el("p", "");
        card.append(result);
        btn(card, "Mark answered (+5 XP)", async () => {
          const out = await ctx.call<{ awarded: number; xp: number; alreadyDone: boolean }>("submit-interview", { questionId: q.id });
          result.textContent = out.alreadyDone ? "Already answered today ✓" : `Nice ✓ +${out.awarded} XP`;
          await refreshState().catch(() => undefined);
        });
        btn(card, "Next question", () => { interviewSeed++; void render(); });
        container.append(card);
      }

      async function renderLightning(trackId: string) {
        back("← Games", { name: "games" });
        const data = await ctx.call<{ questions: PublicQuestion[] }>("get-smart-practice", { trackId });
        container.append(el("h2", "Lightning Round"));
        if (!data.questions.length) {
          container.append(el("p", "No questions available for this track yet."));
          return;
        }
        container.append(el("p", "Race the clock: answer the set, then submit — a speed bonus is awarded on top of the normal grading."));
        const started = Date.now();
        const timerHost = el("p", "Time: 0s");
        container.append(timerHost);
        timer = setInterval(() => { timerHost.textContent = `Time: ${Math.floor((Date.now() - started) / 1000)}s`; }, 500);
        renderQuiz(container, data.questions, "Submit lightning round", async (answers) => {
          if (timer) { clearInterval(timer); timer = undefined; }
          const outcome = await ctx.call<QuizOutcome>("submit-smart", { questionIds: data.questions.map((q) => q.id), answers });
          const bonus = await ctx.call<{ awarded: number; detail: string }>("game-check", { game: "lightning", correct: outcome.correct, total: outcome.total });
          const secs = Math.floor((Date.now() - started) / 1000);
          const pre = el("pre", `${secs} second(s).\nLightning bonus: +${bonus.awarded} XP (${bonus.detail})\n\n${gradedText(outcome)}`, "white-space:pre-wrap;");
          await refreshState().catch(() => undefined);
          return { outcomeText: pre };
        });
      }

      interface WhatIfData { id: string; title: string; setup: string; choices: Array<{ label: string; outcome: string; best?: boolean }>; lesson: string }
      interface TourData { id: string; title: string; steps: Array<{ target: string; text: string }> }
      interface SceneData { id: string; title: string; icon: string; steps: Array<{ heading: string; text: string }> }
      async function loadSimulator(): Promise<{ whatif: WhatIfData[]; tours: TourData[]; scenes: SceneData[]; builderComponents: Array<{ id: string; label: string; lane: string }>; builderLanes: string[] }> {
        return ctx.call("get-simulator");
      }

      async function renderWhatIf() {
        back("← Games", { name: "games" });
        const data = await loadSimulator();
        container.append(el("h2", "What-If Scenarios"));
        container.append(el("p", "Pick a situation, commit to a choice, then see what actually happens — and the lesson to keep."));
        const list = el("div");
        container.append(list);
        for (const sc of data.whatif) {
          btn(list, `${sc.title}${whatIfSelected === sc.id ? " ●" : ""}`, () => { whatIfSelected = sc.id; void render(); });
        }
        const sc = data.whatif.find((w) => w.id === whatIfSelected);
        if (!sc) { container.append(el("p", "Choose a scenario above.")); return; }
        const card = el("div", undefined, sectionStyle);
        card.append(el("h3", sc.title));
        card.append(el("p", sc.setup));
        const outcome = el("pre", "", "white-space:pre-wrap;");
        for (const choice of sc.choices) {
          btn(card, choice.label, () => {
            outcome.textContent = `${choice.outcome}${choice.best ? "\n\n✓ Best choice." : ""}\n\nLesson: ${sc.lesson}`;
          });
        }
        card.append(outcome);
        const result = el("p", "");
        card.append(result);
        btn(card, "Complete scenario (+10 XP once a day)", async () => {
          const out = await ctx.call<{ awarded: number; detail: string }>("game-check", { game: "whatif", scenarioId: sc.id });
          result.textContent = `${out.detail} · +${out.awarded} XP`;
          await refreshState().catch(() => undefined);
        });
        container.append(card);
      }

      async function renderTours() {
        back("← Games", { name: "games" });
        const data = await loadSimulator();
        container.append(el("h2", "Portal Tours"));
        container.append(el("p", "Stepped walkthroughs of the Azure portal experience — text tours with invented data, labelled as simulation."));
        const list = el("div");
        container.append(list);
        for (const tour of data.tours) {
          btn(list, `${tour.title}${tourSelected === tour.id ? " ●" : ""}`, () => { tourSelected = tour.id; tourStepIdx = 0; void render(); });
        }
        const tour = data.tours.find((tp) => tp.id === tourSelected);
        if (!tour) { container.append(el("p", "Choose a tour above.")); return; }
        const step = tour.steps[tourStepIdx]!;
        const card = el("div", undefined, sectionStyle);
        card.append(el("h3", `${tour.title} — step ${tourStepIdx + 1}/${tour.steps.length}`));
        card.append(el("p", `Focus: ${step.target}`));
        card.append(el("p", step.text));
        const nav = el("div");
        card.append(nav);
        if (tourStepIdx > 0) btn(nav, "← Previous", () => { tourStepIdx--; void render(); });
        if (tourStepIdx < tour.steps.length - 1) btn(nav, "Next →", () => { tourStepIdx++; void render(); });
        const result = el("p", "");
        card.append(result);
        btn(card, "Finish tour (+15 XP)", async () => {
          const out = await ctx.call<{ awarded: number; detail: string }>("game-check", { game: "tour", tourId: tour.id });
          result.textContent = `${out.detail} · +${out.awarded} XP`;
          await refreshState().catch(() => undefined);
        });
        container.append(card);
      }

      async function renderScenes() {
        back("← Games", { name: "games" });
        const data = await loadSimulator();
        container.append(el("h2", "Scene Explorer"));
        container.append(el("p", "Guided step-throughs of how Azure pieces fit together — a calm, stepped alternative to a 3D fly-through."));
        const list = el("div");
        container.append(list);
        for (const sc of data.scenes) {
          btn(list, `${sc.title}${sceneSelected === sc.id ? " ●" : ""}`, () => { sceneSelected = sc.id; sceneStepIdx = 0; void render(); });
        }
        const scene = data.scenes.find((s) => s.id === sceneSelected);
        if (!scene) { container.append(el("p", "Choose a scene above.")); return; }
        const step = scene.steps[sceneStepIdx]!;
        const card = el("div", undefined, sectionStyle);
        card.append(el("h3", `${scene.title} — ${step.heading} (${sceneStepIdx + 1}/${scene.steps.length})`));
        card.append(el("p", step.text));
        const nav = el("div");
        card.append(nav);
        if (sceneStepIdx > 0) btn(nav, "← Previous", () => { sceneStepIdx--; void render(); });
        if (sceneStepIdx < scene.steps.length - 1) btn(nav, "Next →", () => { sceneStepIdx++; void render(); });
        container.append(card);
      }

      async function renderShell() {
        back("← Games", { name: "games" });
        container.append(el("h2", "Practice Cloud Shell"));
        container.append(el("p", "A simulated `az` shell with invented data — teaches the commands and their order (resource group before VM!), with a mini cost meter for running VMs. Labelled simulation: no real Azure account."));
        const state = cachedState!;
        const meter = el("p", `Practice resources — groups: ${state.progress.shell.groups} · VMs: ${state.progress.shell.vms} · storage accounts: ${state.progress.shell.storageAccounts} · meter: ${state.progress.shell.meterHours} VM-hour(s)`);
        container.append(meter);
        const transcript = el("pre", "Type \"help\" or tap a quick command below.\n", "white-space:pre-wrap;background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:10px;max-height:320px;overflow:auto;");
        container.append(transcript);
        const runCmd = async (command: string) => {
          const out = await ctx.call<{ output: string; awarded: number; shell: { meterHours: number } }>("shell-exec", { command });
          transcript.textContent += `\n${out.output}${out.awarded > 0 ? `\n(+${out.awarded} XP for creating a resource)` : ""}\n`;
          transcript.scrollTop = transcript.scrollHeight;
          meter.textContent = `Practice resources — meter: ${out.shell.meterHours} VM-hour(s) (running VMs bill by the hour; deallocate to stop)`;
          await refreshState().catch(() => undefined);
        };
        const input = document.createElement("input");
        input.type = "text";
        input.placeholder = "az group create -n rg-learn -l westeurope";
        input.style.cssText = "width:70%;padding:8px;border:1px solid var(--border);border-radius:8px;background:var(--surface);color:var(--foreground);";
        input.addEventListener("keydown", (ev) => { if (ev.key === "Enter" && input.value.trim()) { const cmd = input.value; input.value = ""; void runCmd(cmd); } });
        container.append(input);
        btn(container, "Run", () => { const cmd = input.value.trim(); input.value = ""; if (cmd) void runCmd(cmd); });
        const quick = el("div");
        container.append(quick);
        for (const cmd of [
          "help",
          "az account show",
          "az group create -n rg-learn -l westeurope",
          "az vm create -g rg-learn -n web01 --image Ubuntu2204",
          "az vm list",
          "az storage account create -n mystore01 -g rg-learn -l westeurope --sku Standard_LRS",
          "az vm deallocate -g rg-learn -n web01",
        ]) btn(quick, cmd, () => void runCmd(cmd));
      }

      async function renderBuilder() {
        back("← Games", { name: "games" });
        const data = await loadSimulator();
        container.append(el("h2", "Architecture Builder"));
        container.append(el("p", "Tap a component, then tap a lane to place it. Check design applies the rules: VMs need a VNet/subnet/NSG, private endpoints need a VNet and the thing they front, a load balancer needs backends."));
        const lanes = data.builderLanes.map((l) => ({ key: l.toLowerCase(), label: l }));
        const compHost = el("div");
        container.append(compHost);
        for (const comp of data.builderComponents) {
          btn(compHost, `${comp.label}${builderSelected === comp.id ? " ● selected" : ""}${builderPlacements[comp.id] ? ` → ${builderPlacements[comp.id]}` : ` (suggested: ${comp.lane})`}`,
            () => { builderSelected = comp.id; void render(); });
        }
        const laneHost = el("div");
        container.append(laneHost);
        laneHost.append(el("p", builderSelected ? `Placing: ${builderSelected} — choose a lane:` : "Select a component first, then a lane:"));
        for (const lane of lanes) {
          btn(laneHost, `Place in ${lane.label}`, () => {
            if (!builderSelected) return;
            builderPlacements[builderSelected] = lane.key;
            void render();
          });
        }
        const placed = Object.entries(builderPlacements);
        if (placed.length) {
          const placedCard = el("div", undefined, sectionStyle);
          placedCard.append(el("h3", "Placed so far"));
          for (const [id, lane] of placed) {
            const comp = data.builderComponents.find((c) => c.id === id);
            const row = el("div");
            row.append(el("span", `${comp?.label ?? id} → ${lane} lane  `));
            placedCard.append(row);
            btn(row, "Remove", () => { delete builderPlacements[id]; void render(); });
          }
          container.append(placedCard);
        }
        const result = el("pre", "", "white-space:pre-wrap;");
        container.append(result);
        btn(container, "Check my design", async () => {
          const out = await ctx.call<{ issues: string[]; awarded: number }>("builder-check", { placements: builderPlacements });
          result.textContent = out.issues.length
            ? `Issues to fix:\n${out.issues.map((i) => `• ${i}`).join("\n")}`
            : `Sound design ✓${out.awarded > 0 ? ` +${out.awarded} XP` : " (bonus already earned)"}`;
          await refreshState().catch(() => undefined);
        });
        btn(container, "Clear all", () => { builderPlacements = {}; builderSelected = ""; void render(); });
      }

      async function renderReference() {
        back("← Home", { name: "home" });
        const data = await ctx.call<{
          services: Array<{ name: string; category: string; summary: string; equivalent?: string }>;
          comparisons: Array<{ id: string; title: string; leftName: string; rightName: string; verdict: string; rows: Array<{ aspect: string; left: string; right: string }> }>;
          glossary: Array<{ term: string; short: string; clue: string }>;
        }>("get-reference");
        container.append(el("h2", "Service Reference"));
        container.append(el("p", "What each service is for, exam-style comparisons, and the glossary — all original GuruDrona reference text. Search filters everything at once."));
        const input = document.createElement("input");
        input.type = "search";
        input.placeholder = "Search services, comparisons, terms…";
        input.style.cssText = "width:100%;box-sizing:border-box;padding:8px;border:1px solid var(--border);border-radius:8px;background:var(--surface);color:var(--foreground);";
        container.append(input);
        const results = el("div");
        container.append(results);
        const paint = (filterRaw: string) => {
          const f = filterRaw.trim().toLowerCase();
          results.replaceChildren();
          const svc = data.services.filter((s) => !f || `${s.name} ${s.category} ${s.summary} ${s.equivalent ?? ""}`.toLowerCase().includes(f));
          if (svc.length) {
            results.append(el("h3", `Services (${svc.length})`));
            for (const s of svc) {
              const card = el("div", undefined, sectionStyle);
              card.append(el("p", `${s.name} — ${s.category}: ${s.summary}${s.equivalent ? ` (≈ ${s.equivalent})` : ""}`));
              results.append(card);
            }
          }
          const comps = data.comparisons.filter((c) => !f || `${c.title} ${c.verdict} ${c.rows.map((r) => `${r.aspect} ${r.left} ${r.right}`).join(" ")}`.toLowerCase().includes(f));
          if (comps.length) {
            results.append(el("h3", `Comparisons (${comps.length})`));
            for (const c of comps) {
              const card = el("div", undefined, sectionStyle);
              card.append(el("h3", c.title));
              card.append(el("p", c.verdict));
              for (const row of c.rows) card.append(el("p", `${row.aspect} — ${c.leftName}: ${row.left} | ${c.rightName}: ${row.right}`));
              results.append(card);
            }
          }
          const terms = data.glossary.filter((g) => !f || `${g.term} ${g.short} ${g.clue}`.toLowerCase().includes(f));
          if (terms.length) {
            results.append(el("h3", `Glossary (${terms.length})`));
            for (const g of terms) {
              const card = el("div", undefined, sectionStyle);
              card.append(el("p", `${g.term} — ${g.short}`));
              results.append(card);
            }
          }
          if (!svc.length && !comps.length && !terms.length) results.append(el("p", `No matches for "${filterRaw}".`));
        };
        paint("");
        btn(container, "Search", () => paint(input.value));
        input.addEventListener("keydown", (ev) => { if (ev.key === "Enter") paint(input.value); });
      }

      function isoPlusDays(days: number): string {
        const d = new Date(Date.now() + days * 86_400_000);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      }

      async function renderStudyPlan(trackId: string) {
        back("← Back to track", { name: "track", trackId });
        container.append(el("h2", "Study Plan"));
        container.append(el("p", "Pick your exam date and daily minutes — lessons spread across the days left, with timed mocks in the final week and an exam-day review on the last day."));
        const state = cachedState!;
        const form = el("div", undefined, sectionStyle);
        const dateInput = document.createElement("input");
        dateInput.type = "date";
        dateInput.value = state.progress.studyPlan?.examDate ?? isoPlusDays(30);
        dateInput.style.cssText = "padding:8px;border:1px solid var(--border);border-radius:8px;background:var(--surface);color:var(--foreground);";
        form.append(el("p", "Exam date:"), dateInput);
        const minutes = document.createElement("select");
        minutes.style.cssText = "padding:8px;border:1px solid var(--border);border-radius:8px;background:var(--surface);color:var(--foreground);margin-left:8px;";
        for (const m of [10, 20, 30, 45, 60, 90, 120]) {
          const opt = document.createElement("option");
          opt.value = String(m);
          opt.textContent = `${m} min/day`;
          if (m === 30) opt.selected = true;
          minutes.append(opt);
        }
        form.append(minutes);
        const result = el("pre", "", "white-space:pre-wrap;");
        form.append(result);
        btn(form, "Generate my plan", async () => {
          try {
            const out = await ctx.call<{ plan: { examDate: string; minutesPerDay: number; days: Array<{ date: string; items: string[] }> } }>(
              "set-study-plan", { trackId, examDate: dateInput.value, minutesPerDay: Number(minutes.value) },
            );
            const shown = out.plan.days.slice(0, 14).map((d) => `${d.date}: ${d.items.join(" · ")}`).join("\n");
            result.textContent = `Plan until ${out.plan.examDate} (${out.plan.days.length} days, ${out.plan.minutesPerDay} min/day) — first 14 days:\n${shown}${out.plan.days.length > 14 ? "\n…" : ""}`;
            await refreshState().catch(() => undefined);
          } catch (error) {
            result.textContent = `Could not generate plan: ${error instanceof Error ? error.message : String(error)}`;
          }
        });
        container.append(form);
        if (state.progress.studyPlan) {
          const plan = state.progress.studyPlan;
          const card = el("div", undefined, sectionStyle);
          card.append(el("h3", `Current plan — exam ${plan.examDate} (${plan.minutesPerDay} min/day)`));
          for (const day of plan.days.slice(0, 14)) card.append(el("p", `${day.date}: ${day.items.join(" · ")}`));
          if (plan.days.length > 14) card.append(el("p", `…and ${plan.days.length - 14} more day(s).`));
          container.append(card);
        }
      }

      async function renderCertificate(trackId: string) {
        back("← Back to track", { name: "track", trackId });
        container.append(el("h2", "Certificate"));
        container.append(el("p", "Pass a mock exam at 700+ and GuruDrona issues a practice certificate you can show off — it records your best GuruDrona mock score, not a Microsoft credential."));
        const state = cachedState!;
        const track = state.tracks.find((tp) => tp.id === trackId);
        container.append(el("p", `Best mock so far: ${track?.bestMock ?? "—"}/1000 (pass mark ${track?.passScore ?? 700}).`));
        const nameInput = document.createElement("input");
        nameInput.type = "text";
        nameInput.placeholder = "Name for the certificate";
        nameInput.style.cssText = "width:100%;box-sizing:border-box;padding:8px;border:1px solid var(--border);border-radius:8px;background:var(--surface);color:var(--foreground);";
        container.append(nameInput);
        const result = el("pre", "", "white-space:pre-wrap;");
        container.append(result);
        btn(container, "View my certificate", async () => {
          try {
            const cert = await ctx.call<{ name: string; trackCode: string; trackTitle: string; score: number; passScore: number; date: string; credentialId: string }>(
              "get-certificate", { trackId, name: nameInput.value },
            );
            result.textContent = `🏅 GuruDrona Practice Certificate\n\nAwarded to ${cert.name}\n${cert.trackCode} — ${cert.trackTitle}\nBest mock score: ${cert.score}/1000 (pass mark ${cert.passScore})\nDate: ${cert.date}\nCredential: ${cert.credentialId}\n\nOriginal GuruDrona practice material — not a Microsoft certification.`;
          } catch (error) {
            result.textContent = error instanceof Error ? error.message : String(error);
          }
        });
      }

      function renderGames() {
        back("← Home", { name: "home" });
        container.append(el("h2", "Play & learn"));
        container.append(el("p", "Short games and practice modes that make the material stick. XP is awarded by the backend per completion."));
        const card = el("div", undefined, sectionStyle);
        btn(card, "Daily challenge (5 questions)", () => { screen = { name: "daily", trackId: current.defaultTrack }; void render(); });
        btn(card, "Smart practice (missed first)", () => { screen = { name: "smart", trackId: current.defaultTrack }; void render(); });
        btn(card, "Lightning Round", () => { screen = { name: "lightning", trackId: current.defaultTrack }; void render(); });
        btn(card, "Flashcards", () => { screen = { name: "flashcards" }; void render(); });
        btn(card, "Interview practice", () => { screen = { name: "interview", trackId: current.defaultTrack }; void render(); });
        btn(card, "Sort It!", () => { screen = { name: "sort" }; void render(); });
        btn(card, "Match the Pairs", () => { screen = { name: "match" }; void render(); });
        btn(card, "Who Am I?", () => { screen = { name: "whoami" }; void render(); });
        btn(card, "What-If Scenarios", () => { screen = { name: "whatif" }; void render(); });
        btn(card, "Portal Tours", () => { screen = { name: "tours" }; void render(); });
        container.append(card);
        const simCard = el("div", undefined, sectionStyle);
        btn(simCard, "Practice Cloud Shell", () => { screen = { name: "shell" }; void render(); });
        btn(simCard, "Architecture Builder", () => { screen = { name: "builder" }; void render(); });
        btn(simCard, "Scene Explorer", () => { screen = { name: "scenes" }; void render(); });
        btn(simCard, "Service Reference", () => { screen = { name: "reference" }; void render(); });
        container.append(simCard);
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
