"use client";
import { useEffect, useState } from "react";
import { OPENCODE_CLI_PROVIDER, type ModelCatalogHttpResponse } from "@/src/core";

/**
 * Local OpenCode CLI provider status (Settings → Providers → External CLI).
 * Availability rides the model catalog: the row exists exactly when the
 * server found the `opencode` CLI and `opencode models` returned models.
 * No toggle and no key to save — the CLI owns its auth and routing.
 */
export function OpenCodeCliStatus() {
	const [state, setState] = useState<"checking" | "ready" | "not-found" | "error">("checking");
	const [modelCount, setModelCount] = useState(0);

	useEffect(() => {
		const controller = new AbortController();
		void (async () => {
			try {
				const response = await fetch("/api/models", { cache: "no-store", signal: controller.signal });
				if (!response.ok) throw new Error("catalog unavailable");
				const catalog = await response.json() as ModelCatalogHttpResponse;
				if (controller.signal.aborted) return;
				const row = catalog.providers.find((p) => p.id === OPENCODE_CLI_PROVIDER);
				setModelCount(catalog.models.filter((m) => m.provider === OPENCODE_CLI_PROVIDER).length);
				setState(row?.keyPresent ? "ready" : "not-found");
			} catch {
				if (!controller.signal.aborted) setState("error");
			}
		})();
		return () => controller.abort();
	}, []);

	const label = state === "checking" ? "Checking…" : state === "ready" ? `Found · ${modelCount} model(s)` : state === "error" ? "Catalog could not be loaded" : "Not found";
	return <div className="space-y-2" data-testid="opencode-cli-installation">
		<div className="flex items-center justify-between gap-3">
			<span className="font-prose text-(length:--lh-prose-size) text-foreground">OpenCode (local CLI)</span>
			<span className="font-ui text-xs text-muted-foreground">{label}</span>
		</div>
		<p className="text-xs leading-relaxed text-muted-foreground"><strong className="font-medium">Install OpenCode in your terminal, configure its providers/models there, then select an OpenCode (local) model in the picker.</strong> GuruDrona runs <span className="font-mono">opencode run</span> per turn — no API key is stored in GuruDrona, and its own configuration decides billing and limits. Text turns for now; agent tool bridging is not included in this provider yet. Checks `opencode models` discovery only — not auth or quota.</p>
	</div>;
}
