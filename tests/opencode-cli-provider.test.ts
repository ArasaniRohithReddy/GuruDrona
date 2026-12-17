/**
 * Local OpenCode CLI provider (src/agent/opencode-cli/*): model discovery
 * parsing, transcript serialization, stream event translation against a
 * fake CLI runner, binary resolution, and the catalog surface.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import test from "node:test";

import { createAssistantMessageEventStream, createModels, getSupportedThinkingLevels, type TranscriptContext } from "@earendil-works/pi-ai";

import { resolveOpenCodeBinary } from "../src/agent/opencode-cli/binary.ts";
import { OPENCODE_CLI_PROVIDER } from "../src/agent/opencode-cli/constants.ts";
import { openCodeModel, parseOpenCodeModelList } from "../src/agent/opencode-cli/models.ts";
import { createOpenCodeCliProvider } from "../src/agent/opencode-cli/provider.ts";
import { createOpenCodeCliStream, extractTextDelta, serializeTranscript } from "../src/agent/opencode-cli/stream.ts";

test("parseOpenCodeModelList keeps provider/model lines, dedupes, drops junk", () => {
	const text = [
		"opencode/big-pickle",
		"  opencode/deepseek-v4.1-flash-free  ",
		"opencode/big-pickle",
		"",
		"not a model line",
		"no-slash-here",
		"- dashed",
		"ollama/llama3.1",
	].join("\n");
	assert.deepEqual(parseOpenCodeModelList(text), [
		"opencode/big-pickle",
		"opencode/deepseek-v4.1-flash-free",
		"ollama/llama3.1",
	]);
});

test("extractTextDelta returns text parts and ignores everything else", () => {
	assert.equal(extractTextDelta('{"type":"text","part":{"type":"text","text":"hi"}}'), "hi");
	assert.equal(extractTextDelta('{"type":"step_start","part":{"type":"step-start"}}'), undefined);
	assert.equal(extractTextDelta("plain log line"), undefined);
	assert.equal(extractTextDelta("{broken json"), undefined);
});

test("serializeTranscript renders system, turns, tool calls and results as text", () => {
	const context = {
		messages: [
			{ role: "system", content: [{ type: "text", text: "SYS-PROMPT" }], timestamp: 0 },
			{ role: "user", content: "teach me zones", timestamp: 1 },
			{ role: "assistant", content: [{ type: "toolCall", id: "c1", name: "lookup", arguments: { q: "zone" } }], timestamp: 2 },
			{ role: "toolResult", toolCallId: "c1", toolName: "lookup", content: [{ type: "text", text: "a zone is…" }], timestamp: 3 },
			{ role: "user", content: [{ type: "image", data: "x", mimeType: "image/png" }], timestamp: 4 },
		],
	} as unknown as TranscriptContext;
	const prompt = serializeTranscript(context);
	assert.match(prompt, /SYS-PROMPT/);
	assert.match(prompt, /teach me zones/);
	assert.match(prompt, /\[tool call lookup:/);
	assert.match(prompt, /\[tool result lookup\]/);
	assert.match(prompt, /image omitted/);
	assert.match(prompt, /Answer directly in text/);
});

test("binary resolution finds opencode.exe on PATH and in known dirs (win32)", () => {
	const lookup = {
		env: { PATH: "C:\\tools;C:\\other", APPDATA: "C:\\Users\\t\\AppData\\Roaming" },
		platform: "win32" as NodeJS.Platform,
		homeDir: "C:\\Users\\t",
		execPath: "C:\\node\\node.exe",
		isExecutable: (candidate: string) => candidate === "C:\\tools\\opencode.exe",
		readText: () => null,
	};
	const resolved = resolveOpenCodeBinary(lookup);
	assert.equal(resolved?.file, "C:\\tools\\opencode.exe");
	assert.deepEqual(resolved?.prefixArgs, []);
	assert.equal(resolved?.viaNode, false);
});

test("binary resolution parses npm shims to the package entry (win32)", () => {
	const shimPath = "C:\\npm\\opencode.cmd";
	const lookup = {
		env: { PATH: "C:\\npm", APPDATA: "C:\\Users\\t\\AppData\\Roaming" },
		platform: "win32" as NodeJS.Platform,
		homeDir: "C:\\Users\\t",
		execPath: "C:\\node\\node.exe",
		isExecutable: (candidate: string) => candidate === "C:\\npm\\node_modules\\@opencode\\cli\\bin\\opencode.exe",
		readText: (candidate: string) => candidate === shimPath
			? "@ECHO off\r\n\"C:\\node\\node.exe\" \"C:\\npm\\node_modules\\@opencode\\cli\\bin\\opencode.exe\" %*\r\n"
			: null,
	};
	const resolved = resolveOpenCodeBinary(lookup);
	assert.equal(resolved?.file, "C:\\npm\\node_modules\\@opencode\\cli\\bin\\opencode.exe");
	assert.equal(resolved?.viaNode, false);
});

test("provider shape: keyless auth, zero cost placeholders, text-only, thinking off", async () => {
	const collection = createModels();
	collection.setProvider(createOpenCodeCliProvider(
		() => createAssistantMessageEventStream(),
		[openCodeModel("opencode/big-pickle"), openCodeModel("opencode/muse-ember-1.1-free")],
	));
	const models = collection.getModels(OPENCODE_CLI_PROVIDER);
	assert.deepEqual(models.map((m) => m.id), ["opencode/big-pickle", "opencode/muse-ember-1.1-free"]);
	for (const model of models) {
		assert.deepEqual(model.input, ["text"]);
		assert.deepEqual(model.cost, { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
		assert.deepEqual(getSupportedThinkingLevels(model), ["off"]);
	}
	assert.ok(await collection.checkAuth(OPENCODE_CLI_PROVIDER));
});

function fakeRunner(script: string) {
	return () => spawn(process.execPath, ["-e", script], { stdio: ["ignore", "pipe", "pipe"] });
}

async function collect(runner: ReturnType<typeof fakeRunner>) {
	const stream = createOpenCodeCliStream(runner)(openCodeModel("opencode/big-pickle"), {
		messages: [{ role: "user", content: "ping", timestamp: 1 }],
	} as unknown as TranscriptContext, {});
	const events = [];
	for await (const event of stream) events.push(event);
	return events;
}

test("stream translates CLI JSON lines into text deltas and a stop", async () => {
	const script = [
		"console.log(JSON.stringify({type:'step_start',part:{type:'step-start'}}))",
		"console.log(JSON.stringify({type:'text',part:{type:'text',text:'po'}}))",
		"console.log('noise line')",
		"console.log(JSON.stringify({type:'text',part:{type:'text',text:'ng'}}))",
	].join(";");
	const events = await collect(fakeRunner(script));
	const deltas = events.filter((e) => e.type === "text_delta").map((e) => (e as { delta: string }).delta);
	assert.deepEqual(deltas, ["po", "ng"]);
	const done = events.find((e) => e.type === "done") as { message: { stopReason: string; content: Array<{ type: string; text?: string }> } } | undefined;
	assert.equal(done?.message.stopReason, "stop");
	assert.equal(done?.message.content[0]?.text, "pong");
});

test("stream surfaces a non-zero CLI exit as an error event with stderr", async () => {
	const script = "console.error('boom-config'); process.exit(3)";
	const events = await collect(fakeRunner(script));
	const error = events.find((e) => e.type === "error") as { error: { stopReason: string; errorMessage?: string } } | undefined;
	assert.equal(error?.error.stopReason, "error");
	assert.match(error?.error.errorMessage ?? "", /boom-config/);
});

test("stream surfaces empty CLI output as an error, never a silent stop", async () => {
	const events = await collect(fakeRunner("process.exit(0)"));
	const error = events.find((e) => e.type === "error") as { error: { errorMessage?: string } } | undefined;
	assert.match(error?.error.errorMessage ?? "", /no text/);
});

test("catalog exposes the opencode-local provider row (keyPresent mirrors availability)", async () => {
	const { catalogProviders } = await import("../src/server/model-catalog.ts");
	const row = catalogProviders().find((p) => p.id === OPENCODE_CLI_PROVIDER);
	assert.ok(row, "opencode-local row present in catalog providers");
	assert.equal(typeof row.keyPresent, "boolean");
});
