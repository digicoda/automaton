import type { AutomatonTool } from "../types.js";
import { createJobicySearchTool } from "./jobicy.js";
import { createOpportunitySearchTool } from "./opportunities.js";
import {
  GITHUB_ISSUES_CONNECTOR_MANIFEST,
  COMPANIES_HOUSE_CONNECTOR_MANIFEST,
  JOBICY_CONNECTOR_MANIFEST,
  REMOTIVE_CONNECTOR_MANIFEST,
  isTaskConnectorAllowed,
  type TaskConnectorManifest,
} from "./policy.js";

const manifests: TaskConnectorManifest[] = [
  JOBICY_CONNECTOR_MANIFEST,
  REMOTIVE_CONNECTOR_MANIFEST,
  GITHUB_ISSUES_CONNECTOR_MANIFEST,
  COMPANIES_HOUSE_CONNECTOR_MANIFEST,
];

/** Connector metadata for settings UI and diagnostics. */
export function getTaskConnectorManifests(): TaskConnectorManifest[] {
  return manifests.map((manifest) => ({ ...manifest, quota: { ...manifest.quota } }));
}

/** Expose only the combined search tool when at least one source is explicitly enabled. */
export function createTaskConnectorTools(
  env: Readonly<Record<string, string | undefined>> = process.env,
): AutomatonTool[] {
  const enabled = manifests.filter((manifest) => isTaskConnectorAllowed(manifest, env));
  if (enabled.length === 0) return [];
  const tools: AutomatonTool[] = [createOpportunitySearchTool(fetch, env)];
  if (isTaskConnectorAllowed(JOBICY_CONNECTOR_MANIFEST, env)) {
    tools.push(createJobicySearchTool(fetch, () => isTaskConnectorAllowed(JOBICY_CONNECTOR_MANIFEST, env)));
  }
  return tools;
}
