import { describe, expect, it } from "vitest";
import { listPricingBenchmarks, suggestMarketPricing } from "./pricing.js";

describe("market pricing suggestions", () => {
  it("returns a Pakistan/Islamabad WordPress benchmark with evidence and a timeline", () => {
    const result = suggestMarketPricing({ service: "wordpress_business_site", location: "Islamabad, Pakistan" });
    expect(result.status).toBe("suggested");
    expect(result.minimum).toBe(30000);
    expect(result.maximum).toBe(120000);
    expect(result.currency).toBe("PKR");
    expect(result.suggestedTimeline).toEqual({ minimum: 2, maximum: 4, unit: "weeks" });
    expect(result.evidence.length).toBeGreaterThanOrEqual(2);
    expect(result.ownerAction).toBe("enter_final_price_and_timeline");
  });

  it("does not convert or invent prices for unsupported markets", () => {
    const result = suggestMarketPricing({ service: "woocommerce_store", location: "London, United Kingdom" });
    expect(result.status).toBe("unsupported_market");
    expect(result.minimum).toBeNull();
    expect(result.currency).toBeNull();
    expect(result.warnings.join(" ")).toContain("Do not reuse Pakistan");
  });

  it("returns no fabricated range for services without a benchmark", () => {
    const result = suggestMarketPricing({ service: "custom_web_application", location: "Pakistan" });
    expect(result.status).toBe("suggested");
    expect(result.minimum).toBe(200000);
    expect(result.maximum).toBe(600000);
  });

  it("returns defensive copies of benchmark evidence", () => {
    const first = listPricingBenchmarks();
    first[0].evidence[0].url = "https://invalid.example";
    expect(listPricingBenchmarks()[0].evidence[0].url).not.toBe("https://invalid.example");
  });

  it("rejects blank locations", () => {
    expect(() => suggestMarketPricing({ service: "technical_seo_monthly", location: " " })).toThrow();
  });
});
