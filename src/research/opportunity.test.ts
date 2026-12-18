import { describe, expect, it } from "vitest";
import { assessOpportunity } from "./opportunity.js";

describe("evidence-based opportunity assessment", () => {
  it("ranks explicit service requests with verified fit above weak signals", () => {
    const high = assessOpportunity({
      explicitServiceRequest: true,
      observedTechnicalIssue: true,
      configuredServiceFit: true,
      verifiedOrganization: true,
      recentPublicActivity: true,
    });
    expect(high.score).toBe(90);
    expect(high.band).toBe("high");
    expect(high.reasons.length).toBe(5);
  });

  it("does not invent budget, buying intent, or conversion probability", () => {
    const result = assessOpportunity({ verifiedWebsite: true });
    expect(result.score).toBe(5);
    expect(result.band).toBe("low");
    expect(result.limitations.join(" ")).toContain("No budget");
  });

  it("treats absent or false evidence as no score", () => {
    const result = assessOpportunity({ explicitServiceRequest: false });
    expect(result.score).toBe(0);
    expect(result.band).toBe("low");
    expect(result.reasons[0]).toContain("No positive evidence");
  });

  it("caps scores at 100 and returns transparent reasons", () => {
    const result = assessOpportunity({
      explicitServiceRequest: true,
      observedTechnicalIssue: true,
      configuredServiceFit: true,
      verifiedOrganization: true,
      recentPublicActivity: true,
      verifiedWebsite: true,
      relevantHiringOrRfp: true,
    });
    expect(result.score).toBe(100);
    expect(result.band).toBe("high");
    expect(result.reasons).toHaveLength(7);
  });
});
