import type { ToolCategory } from "../types.js";

const ALWAYS_BLOCKED = new Set<ToolCategory>([
  "financial",
  "replication",
  "self_mod",
  "transfer",
  "x402",
]);

const REMOTE_ACTIONS = new Set<ToolCategory>([
  "conway",
  "vm",
  "git",
  "registry",
  "orchestration",
]);

/**
 * Central deny-by-default gate for tools with financial, self-modifying,
 * replication, or remote side effects.
 */
export function isToolAllowedInRuntime(
  category: ToolCategory,
  localOnly: boolean,
  remoteActionsApproved: boolean,
): boolean {
  if (ALWAYS_BLOCKED.has(category)) return false;
  if (REMOTE_ACTIONS.has(category)) {
    return !localOnly && remoteActionsApproved;
  }
  return true;
}
