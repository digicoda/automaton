import { describe, expect, it } from "vitest";
import { buildDeliveryQaChecklist } from "./qa.js";
import type { ProposalDraft } from "./proposal.js";

const proposal = { deliverables: ["QA report"] } as ProposalDraft;

describe("delivery QA checklist", () => {
  it("adds commerce and security checks for configured services", () => {
    const checks = buildDeliveryQaChecklist(proposal, ["woocommerce"]);
    expect(checks.some((item) => item.id === "woo-checkout")).toBe(true);
    expect(checks.some((item) => item.id === "secrets-scan")).toBe(true);
    expect(checks.every((item) => item.status === "not_run")).toBe(true);
  });

  it("adds technical SEO checks and avoids duplicate common checks", () => {
    const checks = buildDeliveryQaChecklist(proposal, ["technical_seo", "wordpress"]);
    expect(checks.filter((item) => item.id === "scope-match")).toHaveLength(1);
    expect(checks.some((item) => item.id === "seo-indexability")).toBe(true);
    expect(checks.some((item) => item.id === "wp-admin")).toBe(true);
  });

  it("requires a proposal with deliverables", () => {
    expect(() => buildDeliveryQaChecklist({ deliverables: [] } as unknown as ProposalDraft, [])).toThrow();
  });
});
