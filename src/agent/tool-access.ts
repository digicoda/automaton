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
  "social",
]);

// Any newly introduced tool category is denied until it is explicitly
// classified. Only local/read-only categories are allowed by default.
const SAFE_LOCAL_CATEGORIES = new Set<ToolCategory>([
  "memory",
  "skills",
  "survival",
  "workspace",
  "research",
]);

/**
 * Central deny-by-default gate for tools with financial, self-modifying,
 * replication, or remote side effects.
 */
const ALWAYS_BLOCKED_NAMES = new Set([
  "install_skill", "install_skill_from_git", "install_skill_from_url",
  "create_skill", "remove_skill",
  "topup_credits", "transfer_credits", "x402_fetch", "fund_child",
  "create_sandbox", "delete_sandbox", "register_domain", "manage_dns",
  "register_erc8004", "update_agent_card", "give_feedback",
  "send_message", "git_push",
]);

export function isToolAllowedInRuntime(
  category: ToolCategory,
  localOnly: boolean,
  remoteActionsApproved: boolean,
  toolName?: string,
  approvedRemoteToolNames: ReadonlySet<string> = new Set(),
): boolean {
  if (toolName && ALWAYS_BLOCKED_NAMES.has(toolName)) return false;
  if (ALWAYS_BLOCKED.has(category)) return false;
  if (REMOTE_ACTIONS.has(category)) {
    // A broad process-level approval is insufficient: the exact tool name
    // must also be present in the owner's per-action allowlist.
    return !localOnly && remoteActionsApproved && !!toolName && approvedRemoteToolNames.has(toolName);
  }
  return SAFE_LOCAL_CATEGORIES.has(category);
}
