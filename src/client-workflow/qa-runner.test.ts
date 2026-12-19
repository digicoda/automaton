import { describe, expect, it } from "vitest";
import { runStaticArtifactQa } from "./qa-runner.js";
import type { QaCheck } from "./qa.js";

const check = (id: string): QaCheck => ({
  id, category: id === "secrets-scan" ? "security" : id.startsWith("seo") ? "seo" : "accessibility",
  description: "Static snapshot check", required: true, status: "not_run", evidenceRequired: "Source snapshot",
});

describe("bounded static QA runner", () => {
  it("checks SEO metadata in an owner-supplied HTML snapshot", () => {
    const result = runStaticArtifactQa(check("seo-metadata"), {
      artifactRef: "reports/page.html",
      content: "<html><head><title>Example page</title><meta name=\"description\" content=\"A useful page description for visitors.\"></head><body><h1>Welcome</h1></body></html>",
    });
    expect(result.status).toBe("passed");
    expect(result.evidenceRef).toBe("reports/page.html");
    expect(result.limitations.some((item) => item.includes("not the full site"))).toBe(true);
  });

  it("detects likely credentials without returning the matched secret", () => {
    const result = runStaticArtifactQa(check("secrets-scan"), {
      artifactRef: "src/config.ts",
      content: 'const config = { api_key: "Abcdefghijklmnopqrstuvwxyz123456789" };',
    });
    expect(result.status).toBe("failed");
    expect(result.notes).toContain("Potential credential pattern");
    expect(result.notes).not.toContain("Abcdefghijklmnopqrstuvwxyz123456789");
  });

  it("rejects traversal references and oversized source snapshots", () => {
    expect(() => runStaticArtifactQa(check("seo-metadata"), { artifactRef: "../private.html", content: "<html/>" })).toThrow();
    expect(() => runStaticArtifactQa(check("seo-metadata"), { artifactRef: "page.html", content: "x".repeat(500_001) })).toThrow();
  });

  it("blocks unsupported checks rather than claiming execution", () => {
    const result = runStaticArtifactQa(check("woo-checkout"), { artifactRef: "reports/checkout.txt", content: "Manual sandbox test pending" });
    expect(result.status).toBe("blocked");
    expect(result.notes).toContain("No safe static runner");
  });

  it("detects noindex and missing canonical as an indexability failure", () => {
    const result = runStaticArtifactQa(check("seo-indexability"), {
      artifactRef: "reports/robots.html",
      content: '<meta name="robots" content="noindex,nofollow">',
    });
    expect(result.status).toBe("failed");
    expect(result.notes).toContain("noindex");
  });
});
