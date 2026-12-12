import path from "node:path";
import { isCredentialPath } from "./contract.ts";

/**
 * Resolve a learner/tool supplied path (Node backend only).
 * Relative paths resolve inside the configured workspace root (or the
 * process cwd when unset). When a workspace root is configured, escapes
 * are refused; credential files are always refused.
 */
export function resolveToolPath(workspaceRoot: string, target: string): string {
  if (typeof target !== "string" || !target.trim()) throw new Error("Expected a non-empty path");
  const trimmed = target.trim();
  const base = workspaceRoot.trim() ? path.resolve(workspaceRoot.trim()) : process.cwd();
  const resolved = path.isAbsolute(trimmed) ? path.resolve(trimmed) : path.resolve(base, trimmed);
  if (isCredentialPath(resolved)) throw new Error(`Refusing credential file: ${trimmed}`);
  if (workspaceRoot.trim()) {
    const rel = path.relative(base, resolved);
    if (rel.startsWith("..") || path.isAbsolute(rel)) {
      throw new Error(`Path escapes the configured workspace root: ${trimmed}`);
    }
  }
  return resolved;
}
