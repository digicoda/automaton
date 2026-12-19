import { describe, expect, it } from "vitest";
import { buildDeliveryQaChecklist, recordQaOutcome, summarizeQaReadiness } from "./qa.js";
import type { ProposalDraft } from "./proposal.js";

const proposal = { deliverables: ["QA report"] } as ProposalDraft;

describe("QA outcomes and release gate", () => {
  it("requires evidence for pass/fail and explanation for blocked/not applicable", () => {
    const check = buildDeliveryQaChecklist(proposal, [])[0];
    expect(() => recordQaOutcome(check, "passed", null, "")).toThrow();
    expect(() => recordQaOutcome(check, "blocked", null, "x")).toThrow();
    expect(() => recordQaOutcome(check, "passed", "local-artifact:../secrets.txt", "Reviewed")).toThrow();
    expect(recordQaOutcome(check, "passed", "local-artifact:reports/qa.json", "Verified")).toMatchObject({ status: "passed" });
    expect(recordQaOutcome(check, "not_applicable", null, "Out of approved scope")).toMatchObject({ status: "not_applicable" });
  });

  it("does not mark a project release-ready while required checks are missing or failed", () => {
    const checks = buildDeliveryQaChecklist(proposal, ["technical_seo"]);
    const outcomes = checks.filter((check) => check.id !== "owner-acceptance").map((check) =>
      recordQaOutcome(check, "passed", "local-artifact:reports/" + check.id + ".json", "Reviewed"),
    );
    let summary = summarizeQaReadiness(checks, outcomes);
    expect(summary.releaseReady).toBe(false);
    expect(summary.notRun).toBe(1);
    outcomes.push(recordQaOutcome(checks.find((check) => check.id === "owner-acceptance")!, "passed", "local-artifact:reports/acceptance.txt", "Owner accepted"));
    summary = summarizeQaReadiness(checks, outcomes);
    expect(summary.releaseReady).toBe(true);
    expect(summary.passed).toBe(checks.length);
  });

  it("treats failed and blocked required checks as release blockers", () => {
    const checks = buildDeliveryQaChecklist(proposal, []);
    const outcomes = checks.map((check, index) => recordQaOutcome(
      check, index === 0 ? "failed" : index === 1 ? "blocked" : "passed",
      "local-artifact:reports/" + check.id + ".json", index === 0 ? "Defect found" : "Reviewed",
    ));
    const summary = summarizeQaReadiness(checks, outcomes);
    expect(summary.releaseReady).toBe(false);
    expect(summary.failed).toBe(1);
    expect(summary.blocked).toBe(1);
  });
});
