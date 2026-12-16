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
const ALWAYS_BLOCKED_NAMES = new Set(["install_skill", "install_skill_from_git", "install_skill_from_url", "create_skill", "remove_skill"]);

export function isToolAllowedInRuntime(
  category: ToolCategory,
  localOnly: boolean,
  remoteActionsApproved: boolean,
  toolName?: string,
): boolean {
  if (toolName && ALWAYS_BLOCKED_NAMES.has(toolName)) return false;
  if (ALWAYS_BLOCKED.has(category)) return false;
  if (REMOTE_ACTIONS.has(category)) {
    return !localOnly && remoteActionsApproved;
  }
  return true;
}
