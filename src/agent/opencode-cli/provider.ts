import { createProvider, type Api, type Model, type Provider, type SimpleStreamOptions, type StreamFunction } from "@earendil-works/pi-ai";

import { OPENCODE_CLI_PROVIDER } from "./constants.ts";

export function createOpenCodeCliProvider(
	streamSimple: StreamFunction<Api, SimpleStreamOptions>,
	models: readonly Model<Api>[],
): Provider {
	return createProvider({
		id: OPENCODE_CLI_PROVIDER,
		name: "OpenCode (local CLI)",
		auth: { apiKey: { name: "OpenCode CLI", resolve: async () => ({ auth: {}, source: "opencode CLI" }) } },
		models: [...models],
		api: { stream: streamSimple, streamSimple },
	});
}
