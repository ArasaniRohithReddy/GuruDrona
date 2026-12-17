# OpenCode (local CLI) provider

GuruDrona can use your **installed OpenCode CLI** as an LLM provider —
separately from the OpenCode bridge *plugin's* tools. When `opencode` is
found where the GuruDrona server runs, a provider named
**OpenCode (local CLI)** (`opencode-local`) appears in the model picker
(Settings → Providers → External CLI shows its status) with the models
your OpenCode advertises (`opencode models`, e.g. `opencode/big-pickle`,
`opencode/deepseek-v4.1-flash-free`). No API key is saved in GuruDrona:
OpenCode owns its auth, routing, quotas and billing, exactly like the
Claude Code provider.

This is distinct from the upstream Pi **OpenCode Zen / OpenCode Go**
cloud providers, which appear in the picker once `OPENCODE_API_KEY` is
saved (Settings → Providers). Those call `opencode.ai` directly; the
local CLI provider calls your binary.

## How it works

- **Discovery** — the binary is resolved without a shell (PATH, then
  well-known install dirs; on Windows the npm shim's package entry,
  e.g. `@opencode/cli/bin/opencode.exe`). `opencode models` output is
  parsed into the provider's model list (60 s cache). No binary or an
  empty list ⇒ the provider is gated out of the picker entirely.
- **Turns** — each assistant turn runs
  `opencode run --format json --archived --model <provider/model> "<prompt>"`
  in a fresh temporary directory (archived session: nothing lands in your
  project sessions, no project instructions/agents are loaded; your
  global OpenCode config applies). JSON `text` events stream back as
  token deltas. Abort signals kill the child; a 15-minute ceiling
  bounds runaway runs.
- **Phase 1 limits (honest ones)** — turns are *text-only*: the Pi
  transcript (system prompt, turns, past tool calls/results) is
  serialized into the prompt, and the model answers directly. GuruDrona
  tools (knowledge graph, `send_to_user`, plugins) are **not** callable
  through this provider yet — that needs an MCP tool bridge like the
  Claude Code provider's, which is future work. Images are omitted.
  Cost/context read as unpriced/unknown in the catalog (the CLI's own
  config determines charges), and there is no thinking-level control.

## Setup

1. Install OpenCode and configure at least one provider/model with it
   (`opencode models` should list models).
2. Confirm `opencode --version` works in the environment the GuruDrona
   server runs (same PATH discipline as the [bridge](gurudrona.md#opencode-bridge)).
3. Settings → Providers → External CLI shows the discovery result;
   pick an **OpenCode (local)** model in any model slot.

Tests: `tests/opencode-cli-provider.test.ts` (discovery parsing,
transcript serialization, stream translation against a fake CLI,
binary resolution, catalog surface). The stream was also verified live
against OpenCode v2.4.4 free models.
