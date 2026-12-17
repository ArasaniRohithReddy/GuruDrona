import { getOpenCodeBinary } from "../agent/opencode-cli/binary.ts";
import { discoverOpenCodeModels } from "../agent/opencode-cli/models.ts";

/**
 * Local OpenCode CLI provider availability: installation + a non-empty
 * `opencode models` discovery, never authenticated readiness (the CLI owns
 * its auth/routing, like Claude Code). Fresh admission state only —
 * discovery itself is cached briefly in the models module.
 */
export function openCodeCliAvailable(): boolean {
	return getOpenCodeBinary() !== null && discoverOpenCodeModels().length > 0;
}
