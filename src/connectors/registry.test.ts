import { describe, expect, it } from "vitest";
import { createTaskConnectorTools, getTaskConnectorManifests } from "./registry.js";
import { isTaskConnectorAllowed, JOBICY_CONNECTOR_MANIFEST } from "./policy.js";

describe("task connector policy and registry", () => {
  it("keeps connectors disabled until explicit owner opt-in", () => {
    expect(createTaskConnectorTools({})).toEqual([]);
    const manifests = getTaskConnectorManifests();
    expect(manifests.map((item) => item.id)).toContain("jobicy");
    const jobicy = manifests.find((item) => item.id === "jobicy");
    expect(jobicy?.pricing).toBe("free");
    expect(jobicy?.authentication).toBe("none");
    expect(jobicy?.quota.maxRequestsPerSecond).toBe(30);
    expect(jobicy?.attributionRequired).toBe(true);
    expect(jobicy?.sensitiveDataAllowed).toBe(false);
  });

  it("registers the free, read-only Jobicy tool after explicit opt-in", () => {
    expect(createTaskConnectorTools({ AUTOMATON_ENABLE_JOBICY: "1" }).map((tool) => tool.name))
      .toEqual(["opportunity_search", "job_search"]);
  });

  it("blocks free-tier, metered, and paid services until quota and approval controls exist", () => {
    for (const pricing of ["free_tier", "metered", "paid"] as const) {
      expect(isTaskConnectorAllowed({ ...JOBICY_CONNECTOR_MANIFEST, pricing }, {
        AUTOMATON_ENABLE_JOBICY: "1",
      })).toBe(false);
    }
  });

  it("blocks write-capable connectors and any connector with a paid fallback", () => {
    expect(isTaskConnectorAllowed({ ...JOBICY_CONNECTOR_MANIFEST, readOnly: false }, {
      AUTOMATON_ENABLE_JOBICY: "1",
    })).toBe(false);
    expect(isTaskConnectorAllowed({ ...JOBICY_CONNECTOR_MANIFEST, noPaidFallback: false }, {
      AUTOMATON_ENABLE_JOBICY: "1",
    })).toBe(false);
  });
});
