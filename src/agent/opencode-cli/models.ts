import { spawnSync } from "node:child_process";

import type { Api, Model } from "@earendil-works/pi-ai";

import { externalCliEnv } from "../../core/auth-env.ts";
import { getOpenCodeBinary } from "./binary.ts";
import { OPENCODE_CLI_API, OPENCODE_CLI_PROVIDER } from "./constants.ts";

const SHARED_MODEL_FIELDS = {
	api: OPENCODE_CLI_API,
	provider: OPENCODE_CLI_PROVIDER,
	baseUrl: "",
	input: ["text"],
	// Pi-required placeholders, not prices: the CLI's own auth/routing
	// determines charges. Server pricing and the client catalog report unpriced.
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	reasoning: false,
	contextWindow: 1_000_000,
	maxTokens: 128_000,
} satisfies Omit<Model<Api>, "id" | "name">;

/** Parse `opencode models` output: one `provider/model` id per line. */
export function parseOpenCodeModelList(text: string): string[] {
	const seen = new Set<string>();
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim();
		if (!/^[^\s/]+\/[^\s]+$/.test(line) || line.startsWith("-")) continue;
		seen.add(line);
	}
	return [...seen];
}

export function openCodeModel(id: string): Model<Api> {
	return { ...SHARED_MODEL_FIELDS, id, name: id };
}

const CACHE_TTL_MS = 60_000;
let cache: { at: number; models: Model<Api>[] } | undefined;

/**
 * Discover the models the installed OpenCode CLI advertises (`opencode
 * models`), cached briefly so catalog renders don't spawn a CLI per call.
 * Returns [] when the CLI is missing or discovery fails — availability is
 * binary + a non-empty list, never a guess.
 */
export function discoverOpenCodeModels(now = Date.now()): Model<Api>[] {
	if (cache && now - cache.at < CACHE_TTL_MS) return cache.models;
	const binary = getOpenCodeBinary();
	if (!binary) {
		cache = { at: now, models: [] };
		return cache.models;
	}
	try {
		const result = spawnSync(binary.file, [...binary.prefixArgs, "models"], {
			encoding: "utf8",
			timeout: 15_000,
			maxBuffer: 1024 * 1024,
			env: { ...externalCliEnv(), ...(binary.viaNode ? { ELECTRON_RUN_AS_NODE: "1" } : {}) },
			windowsHide: true,
		});
		const models = result.status === 0
			? parseOpenCodeModelList(result.stdout ?? "").map(openCodeModel)
			: [];
		cache = { at: now, models };
	} catch {
		cache = { at: now, models: [] };
	}
	return cache.models;
}

/** Test hook: drop the discovery cache. */
export function resetOpenCodeModelCache(): void {
	cache = undefined;
}
