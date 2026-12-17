import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

/**
 * opencode CLI resolution for the local provider. Mirrors the Claude Code
 * provider's no-shell discipline: a bare `opencode` name is resolved to a
 * real executable (Windows: the native opencode.exe the npm shim launches;
 * POSIX: an X_OK PATH/known-dir hit). JS-entry shims fall back to running
 * the entry with the current Node (ELECTRON_RUN_AS_NODE is set by callers
 * via `viaNode`).
 */
export interface OpenCodeBinary {
	file: string;
	/** Arguments prepended before the opencode CLI arguments. */
	prefixArgs: string[];
	/** True when `file` is a Node/Electron runtime executing a JS entry. */
	viaNode: boolean;
}

type BinaryLookup = {
	env: Record<string, string | undefined>;
	platform: NodeJS.Platform;
	homeDir: string;
	cwd?: string;
	execPath: string;
	isExecutable: (candidate: string) => boolean;
	readText: (candidate: string) => string | null;
};

function isExecutableFile(filePath: string): boolean {
	try {
		fs.accessSync(filePath, fs.constants.X_OK);
		return fs.statSync(filePath).isFile();
	} catch {
		return false;
	}
}

function readTextFile(filePath: string): string | null {
	try {
		return fs.readFileSync(filePath, "utf8");
	} catch {
		return null;
	}
}

function getLookup(): BinaryLookup {
	return {
		env: process.env,
		platform: process.platform,
		homeDir: os.homedir(),
		execPath: process.execPath,
		isExecutable: isExecutableFile,
		readText: readTextFile,
	};
}

/** Parse an npm `.cmd`/extensionless shim for its node_modules entry point. */
function shimEntryPoint(lookup: BinaryLookup, shimPath: string, paths: path.PlatformPath): OpenCodeBinary | null {
	const text = lookup.readText(shimPath);
	if (!text) return null;
	const match = /node_modules[\\/][^\s"'`]+/.exec(text.slice(0, 16_384));
	if (!match) return null;
	const candidate = paths.resolve(paths.dirname(shimPath), match[0].replaceAll("/", paths.sep)).replace(/["';]+$/, "");
	const ext = paths.extname(candidate).toLowerCase();
	if (ext === ".exe" || ext === ".com") {
		return lookup.isExecutable(candidate) ? { file: candidate, prefixArgs: [], viaNode: false } : null;
	}
	return lookup.isExecutable(candidate) || lookup.readText(candidate) !== null
		? { file: lookup.execPath, prefixArgs: [candidate], viaNode: true }
		: null;
}

export function resolveOpenCodeBinary(lookup: BinaryLookup): OpenCodeBinary | null {
	const { env, platform, homeDir } = lookup;
	const paths = platform === "win32" ? path.win32 : path.posix;
	const delimiter = platform === "win32" ? ";" : ":";
	const searchPath = env.PATH ?? (platform === "win32" ? env.Path : undefined) ?? "";
	const pathDirs = searchPath.split(delimiter).filter(Boolean);
	const npmPrefix = env.npm_config_prefix;

	if (platform === "win32") {
		const appData = env.APPDATA ?? paths.join(homeDir, "AppData", "Roaming");
		const prefix = npmPrefix ?? paths.join(appData, "npm");
		const knownDirs = [
			paths.join(homeDir, ".opencode", "bin"),
			paths.join(prefix, "node_modules", "@opencode-ai", "opencode", "bin"),
			paths.join(prefix, "node_modules", "@opencode", "cli", "bin"),
			prefix,
		];
		for (const dir of [...pathDirs, ...knownDirs]) {
			const candidate = paths.resolve(lookup.cwd ?? paths.parse(homeDir).root, dir, "opencode.exe");
			if (lookup.isExecutable(candidate)) return { file: candidate, prefixArgs: [], viaNode: false };
		}
		// Shim fallback: opencode.cmd / opencode in PATH dirs -> package entry.
		for (const dir of pathDirs) {
			for (const name of ["opencode.cmd", "opencode.ps1", "opencode"]) {
				const shim = paths.resolve(lookup.cwd ?? paths.parse(homeDir).root, dir, name);
				const resolved = shimEntryPoint(lookup, shim, paths);
				if (resolved) return resolved;
			}
		}
		return null;
	}

	const knownDirs = [
		paths.join(homeDir, ".opencode", "bin"),
		paths.join(homeDir, ".local", "bin"),
		...(npmPrefix ? [paths.join(npmPrefix, "bin")] : []),
		"/opt/homebrew/bin",
		"/usr/local/bin",
		...(env.USER ? [paths.join("/etc/profiles/per-user", env.USER, "bin")] : []),
		paths.join(homeDir, ".nix-profile", "bin"),
	];
	for (const dir of [...pathDirs, ...knownDirs]) {
		const candidate = paths.resolve(lookup.cwd ?? "/", dir, "opencode");
		if (lookup.isExecutable(candidate)) return { file: candidate, prefixArgs: [], viaNode: false };
	}
	return null;
}

export function getOpenCodeBinary(): OpenCodeBinary | null {
	return resolveOpenCodeBinary(getLookup());
}
