import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

import {
	createAssistantMessageEventStream,
	type Api,
	type AssistantMessage,
	type Model,
	type SimpleStreamOptions,
	type StreamFunction,
	type TranscriptContext,
} from "@earendil-works/pi-ai";
import { getCurrentSystemPrompt } from "@earendil-works/pi-ai/utils/transcript";

import { externalCliEnv } from "../../core/auth-env.ts";
import { getOpenCodeBinary } from "./binary.ts";
import { OpenCodeCliError } from "./constants.ts";

const MAX_PROMPT_CHARS = 900_000;
const RUN_TIMEOUT_MS = 15 * 60_000;
const ABORT_MESSAGE = "Request was aborted";

export type OpenCodeRunner = (args: string[], options: { cwd: string; signal?: AbortSignal }) => ChildProcess;

function defaultRunner(args: string[], options: { cwd: string; signal?: AbortSignal }): ChildProcess {
	const binary = getOpenCodeBinary();
	if (!binary) throw new Error(OpenCodeCliError.CliNotFound);
	return spawn(binary.file, [...binary.prefixArgs, ...args], {
		cwd: options.cwd,
		env: { ...externalCliEnv(), ...(binary.viaNode ? { ELECTRON_RUN_AS_NODE: "1" } : {}) },
		shell: false,
		windowsHide: true,
		// `opencode run` waits for stdin EOF on an open pipe; never feed it.
		stdio: ["ignore", "pipe", "pipe"],
	});
}

/** Extract a streamed text delta from one `opencode run --format json` line. */
export function extractTextDelta(line: string): string | undefined {
	const trimmed = line.trim();
	if (!trimmed.startsWith("{")) return undefined;
	try {
		const event = JSON.parse(trimmed) as { part?: { type?: string; text?: string } };
		return event.part?.type === "text" && typeof event.part.text === "string" ? event.part.text : undefined;
	} catch {
		return undefined;
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function partText(part: unknown): string {
	if (!isRecord(part)) return "";
	if (part.type === "text" && typeof part.text === "string") return part.text;
	if (part.type === "image") return "[image omitted — the OpenCode local provider is text-only]";
	if (part.type === "toolCall") {
		const name = typeof part.name === "string" ? part.name : "tool";
		let args = "";
		try { args = JSON.stringify(part.arguments ?? {}); } catch { args = "(unserializable)"; }
		return `[tool call ${name}: ${args.slice(0, 4000)}]`;
	}
	return "";
}

function messageText(message: unknown): string {
	if (!isRecord(message)) return "";
	const role = typeof message.role === "string" ? message.role : "message";
	if (role === "system") return ""; // rendered once, from getCurrentSystemPrompt
	if (typeof message.content === "string") return message.content;
	if (!Array.isArray(message.content)) return "";
	const body = message.content.map(partText).filter(Boolean).join("\n").trim();
	if (!body) return "";
	if (role === "toolResult") {
		const name = typeof message.toolName === "string" ? message.toolName : "tool";
		return `[tool result ${name}]:\n${body}`;
	}
	return body;
}

/**
 * Serialize a Pi transcript context into the single prompt the CLI run
 * receives. Phase 1 is text-only: GuruDrona tools cannot be called back
 * through this provider yet (no MCP tool bridge), so tool calls/results in
 * the history are rendered as transcript text and the model is told to
 * answer directly.
 */
export function serializeTranscript(context: TranscriptContext): string {
	const sections: string[] = [
		"You are answering inside GuruDrona, a learning app. Answer directly in text; calling tools is not available in this session.",
	];
	const systemPrompt = getCurrentSystemPrompt(context.messages);
	if (systemPrompt) sections.push(`# Instructions\n${systemPrompt}`);
	for (const message of context.messages) {
		const text = messageText(message);
		if (text) sections.push(text);
	}
	const prompt = sections.join("\n\n");
	if (prompt.length <= MAX_PROMPT_CHARS) return prompt;
	const head = prompt.slice(0, 200_000);
	const tail = prompt.slice(-(MAX_PROMPT_CHARS - 200_000));
	return `${head}\n\n[…earlier conversation omitted to fit the OpenCode prompt…]\n\n${tail}`;
}

function emptyMessage(model: Model<Api>): AssistantMessage {
	return {
		role: "assistant",
		api: model.api,
		provider: model.provider,
		model: model.id,
		content: [],
		stopReason: "error",
		timestamp: Date.now(),
		usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
	};
}

/**
 * Phase-1 local OpenCode provider stream: one `opencode run` invocation per
 * assistant turn in a fresh temp directory (archived session, so nothing
 * leaks into the user's project session lists and no project instructions
 * or agents are loaded; the user's global OpenCode config/auth applies).
 * Text parts stream as text deltas; the turn ends when the CLI exits.
 */
export function createOpenCodeCliStream(runner: OpenCodeRunner = defaultRunner): StreamFunction<Api, SimpleStreamOptions> {
	return (model, context, options) => {
		const stream = createAssistantMessageEventStream();
		void (async () => {
			const partial = emptyMessage(model);
			let cwd: string | undefined;
			let child: ChildProcess | undefined;
			let timer: ReturnType<typeof setTimeout> | undefined;
			const stopReason = (): "error" | "aborted" => (options?.signal?.aborted ? "aborted" : "error");
			try {
				if (options?.signal?.aborted) throw new Error(ABORT_MESSAGE);
				// Binary presence is enforced by the default runner; injected
				// runners (tests) spawn their own fake CLI.
				stream.push({ type: "start", partial });
				cwd = await mkdtemp(join(tmpdir(), "gurudrona-opencode-"));
				const prompt = serializeTranscript(context);
				child = runner(
					["run", "--format", "json", "--archived", "--title", "GuruDrona", "--model", model.id, prompt],
					{ cwd, signal: options?.signal },
				);
				const onAbort = () => { try { child?.kill(); } catch { /* already gone */ } };
				options?.signal?.addEventListener("abort", onAbort, { once: true });
				timer = setTimeout(() => { try { child?.kill(); } catch { /* already gone */ } }, RUN_TIMEOUT_MS);
				let stderr = "";
				child.stderr?.on("data", (chunk: Buffer) => { stderr = (stderr + chunk.toString("utf8")).slice(-4000); });
				let text = "";
				let started = false;
				if (!child.stdout) throw new Error("opencode CLI produced no stdout");
				const lines = createInterface({ input: child.stdout });
				for await (const line of lines) {
					if (options?.signal?.aborted) throw new Error(ABORT_MESSAGE);
					const delta = extractTextDelta(line);
					if (delta === undefined) continue;
					if (!started) {
						started = true;
						partial.content.push({ type: "text", text: "" });
						stream.push({ type: "text_start", contentIndex: 0, partial });
					}
					text += delta;
					const block = partial.content[0];
					if (block?.type === "text") block.text = text;
					stream.push({ type: "text_delta", contentIndex: 0, delta, partial });
				}
				const code = await new Promise<number | null>((resolve) => {
					child?.on("close", resolve);
					child?.on("error", () => resolve(null));
				});
				options?.signal?.removeEventListener("abort", onAbort);
				if (timer) clearTimeout(timer);
				if (options?.signal?.aborted) throw new Error(ABORT_MESSAGE);
				if (code !== 0) throw new Error(stderr.trim() ? `opencode CLI failed: ${stderr.trim().slice(-1000)}` : `opencode CLI exited with code ${code}`);
				if (!text.trim()) throw new Error(OpenCodeCliError.NoText);
				if (started) stream.push({ type: "text_end", contentIndex: 0, content: text, partial });
				partial.stopReason = "stop";
				stream.push({ type: "done", reason: "stop", message: partial });
			} catch (error) {
				const reason = stopReason();
				partial.stopReason = reason;
				partial.errorMessage = error instanceof Error ? error.message : String(error);
				stream.push({ type: "error", reason, error: partial });
			} finally {
				if (timer) clearTimeout(timer);
				stream.end();
				if (cwd) await rm(cwd, { recursive: true, force: true }).catch(() => undefined);
			}
		})();
		return stream;
	};
}

export const streamOpenCodeCli: StreamFunction<Api, SimpleStreamOptions> = createOpenCodeCliStream();
