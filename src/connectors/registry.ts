import type { AutomatonTool } from "../types.js";
import { createJobicySearchTool } from "./jobicy.js";
import { createOpportunitySearchTool } from "./opportunities.js";
import {
  JOBICY_CONNECTOR_MANIFEST,
  isTaskConnectorAllowed,
  type TaskConnectorManifest,
} from "./policy.js";

interface TaskConnectorRegistration {
  manifest: TaskConnectorManifest;
  create: () => AutomatonTool;
}

const registrations: TaskConnectorRegistration[] = [
  {
    manifest: JOBICY_CONNECTOR_MANIFEST,
    create: () => createOpportunitySearchTool(fetch, process.env),
  },
  {
    manifest: JOBICY_CONNECTOR_MANIFEST,
    create: () => createJobicySearchTool(fetch, () => true),
  },
];

/** Connector metadata for settings UI and diagnostics. */
export function getTaskConnectorManifests(): TaskConnectorManifest[] {
  return registrations.map(({ manifest }) => ({ ...manifest }));
}

/** Only explicitly enabled, public, free, read-only connectors are exposed. */
export function createTaskConnectorTools(
  env: Readonly<Record<string, string | undefined>> = process.env,
): AutomatonTool[] {
  return registrations
    .filter(({ manifest }) => isTaskConnectorAllowed(manifest, env))
    .map(({ create }) => create());
}
