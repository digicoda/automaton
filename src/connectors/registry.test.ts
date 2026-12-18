import { describe, expect, it } from "vitest";
import { createTaskConnectorTools, getTaskConnectorManifests } from "./registry.js";
import {
  GITHUB_ISSUES_CONNECTOR_MANIFEST,
  COMPANIES_HOUSE_CONNECTOR_MANIFEST,
  isTaskConnectorAllowed,
  JOBICY_CONNECTOR_MANIFEST,
  REMOTIVE_CONNECTOR_MANIFEST,
} from "./policy.js";

describe("task connector policy and registry", () => {
  it("keeps all sources disabled until explicit owner opt-in", () => {
    expect(createTaskConnectorTools({})).toEqual([]);
    const manifests = getTaskConnectorManifests();
    expect(manifests.map((item) => item.id)).toEqual(["jobicy", "remotive", "github-starter-issues", "companies-house"]);
    expect(manifests.every((item) => item.enabledByDefault === false)).toBe(true);
    expect(manifests.filter((item) => item.id !== "companies-house").every((item) => item.pricing === "free" && item.authentication === "none")).toBe(true);
    expect(COMPANIES_HOUSE_CONNECTOR_MANIFEST.authentication).toBe("required");
    expect(COMPANIES_HOUSE_CONNECTOR_MANIFEST.commercialUseAllowed).toBe(true);
    expect(manifests.every((item) => item.readOnly && item.noPaidFallback && item.sensitiveDataAllowed === false)).toBe(true);
    expect(manifests.every((item) => item.attributionRequired)).toBe(true);
    expect(manifests.find((item) => item.id === "remotive")?.quota.recommendedScheduledSyncsPerDay).toBe(4);
  });

  it("registers the combined opportunity tool and Jobicy search only when Jobicy is enabled", () => {
    expect(createTaskConnectorTools({ AUTOMATON_ENABLE_JOBICY: "1" }).map((tool) => tool.name))
      .toEqual(["opportunity_search", "job_search"]);
  });

  it("registers the combined tool for company registry opt-in only with an API key", () => {
    expect(createTaskConnectorTools({ AUTOMATON_ENABLE_COMPANIES_HOUSE: "1" })).toEqual([]);
    expect(createTaskConnectorTools({ AUTOMATON_ENABLE_COMPANIES_HOUSE: "1", COMPANIES_HOUSE_API_KEY: "test-api-key" }).map((tool) => tool.name)).toEqual(["opportunity_search"]);
  });

  it("registers the combined tool for Remotive or GitHub-only opt-ins", () => {
    expect(createTaskConnectorTools({ AUTOMATON_ENABLE_REMOTIVE: "1" }).map((tool) => tool.name))
      .toEqual(["opportunity_search"]);
    expect(createTaskConnectorTools({ AUTOMATON_ENABLE_GITHUB_ISSUES: "1" }).map((tool) => tool.name))
      .toEqual(["opportunity_search"]);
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

  it("keeps Remotive and GitHub opt-ins independent", () => {
    expect(isTaskConnectorAllowed(REMOTIVE_CONNECTOR_MANIFEST, { AUTOMATON_ENABLE_JOBICY: "1" })).toBe(false);
    expect(isTaskConnectorAllowed(GITHUB_ISSUES_CONNECTOR_MANIFEST, { AUTOMATON_ENABLE_REMOTIVE: "1" })).toBe(false);
  });
});
