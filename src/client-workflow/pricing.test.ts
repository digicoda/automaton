import { describe, expect, it } from "vitest";
import { listPricingBenchmarks, listInternationalPricingBenchmarks, suggestMarketPricing } from "./pricing.js";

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
    expect(result.pricingBasis).toBe("pakistan_local_benchmark");
  });

  it("anchors a US client to US market rates but applies an offshore competitive band", () => {
    const result = suggestMarketPricing({ service: "wordpress_business_site", location: "Austin, United States", estimatedHours: 40 });
    expect(result.status).toBe("suggested");
    expect(result.market).toBe("United States");
    expect(result.currency).toBe("USD");
    expect(result.localMarketHourlyBenchmark).toMatchObject({ minimum: 40, maximum: 150 });
    expect(result.competitiveHourlyRange).toMatchObject({ minimum: 20, maximum: 112.5 });
    expect(result.estimatedProjectRange).toMatchObject({ minimum: 800, maximum: 4500, estimatedHours: 40 });
    expect(result.pricingBasis).toBe("client_market_anchor");
  });

  it("uses UK local GBP benchmarks without converting to USD or PKR", () => {
    const result = suggestMarketPricing({ service: "wordpress_business_site", location: "London, UK" });
    expect(result.status).toBe("suggested");
    expect(result.market).toBe("United Kingdom");
    expect(result.currency).toBe("GBP");
    expect(result.localMarketHourlyBenchmark).toMatchObject({ minimum: 30, maximum: 80 });
    expect(result.competitiveHourlyRange).toMatchObject({ minimum: 15, maximum: 60 });
    expect(result.unit).toBe("hour");
  });

  it("raises a cost-plus-margin floor and flags when it exceeds the market ceiling", () => {
    const feasible = suggestMarketPricing({
      service: "wordpress_business_site", location: "London, UK",
      deliveryCostPerHourInClientCurrency: 20, overheadPerHourInClientCurrency: 5,
      targetGrossMarginPercent: 40,
    });
    expect(feasible.costFloorPerHour).toBeCloseTo(41.6667, 3);
    expect(feasible.minimum).toBeCloseTo(41.6667, 3);
    expect(feasible.marginFeasible).toBe(true);
    const conflict = suggestMarketPricing({
      service: "wordpress_business_site", location: "London, UK",
      deliveryCostPerHourInClientCurrency: 70, targetGrossMarginPercent: 40,
    });
    expect(conflict.status).toBe("margin_floor_exceeds_market_ceiling");
    expect(conflict.marginFeasible).toBe(false);
    expect(conflict.minimum).toBeGreaterThan(conflict.maximum!);
  });

  it("does not convert or invent prices for unsupported markets", () => {
    const result = suggestMarketPricing({ service: "woocommerce_store", location: "Dubai, UAE" });
    expect(result.status).toBe("unsupported_market");
    expect(result.minimum).toBeNull();
    expect(result.currency).toBeNull();
  });

  it("does not extrapolate unsupported international service categories", () => {
    const result = suggestMarketPricing({ service: "technical_seo_monthly", location: "New York, USA" });
    expect(result.status).toBe("insufficient_evidence");
    expect(result.minimum).toBeNull();
  });

  it("returns defensive copies of benchmark evidence", () => {
    const first = listPricingBenchmarks();
    first[0].evidence[0].url = "https://invalid.example";
    expect(listPricingBenchmarks()[0].evidence[0].url).not.toBe("https://invalid.example");
    const intl = listInternationalPricingBenchmarks();
    intl[0].evidence[0].url = "https://invalid.example";
    expect(listInternationalPricingBenchmarks()[0].evidence[0].url).not.toBe("https://invalid.example");
  });

  it("rejects blank locations and invalid margin inputs", () => {
    expect(() => suggestMarketPricing({ service: "technical_seo_monthly", location: " " })).toThrow();
    expect(() => suggestMarketPricing({ service: "wordpress_business_site", location: "London, UK", targetGrossMarginPercent: 90 })).toThrow();
  });
});
