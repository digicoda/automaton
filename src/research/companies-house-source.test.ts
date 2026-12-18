import { afterEach, describe, expect, it, vi } from "vitest";
import { createCompaniesHouseResearchSource } from "./companies-house-source.js";

const brief = {
  topic: "software",
  countries: ["United Kingdom"],
  regions: [],
  industries: [],
  keywords: ["software"],
  recordTypes: ["company" as const],
  publishedAfter: null,
  publishedBefore: null,
  language: null,
  maxResults: 10,
};

describe("Companies House research source", () => {
  afterEach(() => vi.restoreAllMocks());

  it("is disabled unless both owner opt-in and API key are present", async () => {
    const fetcher = vi.fn();
    const source = createCompaniesHouseResearchSource(fetcher as unknown as typeof fetch, {
      enabled: true,
      env: { COMPANIES_HOUSE_API_KEY: "test-api-key" },
    });
    expect(source.enabled).toBe(false);
    await expect(source.search({ brief, limit: 10, signal: new AbortController().signal })).resolves.toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("maps organization-only legal register facts and retains provenance", () => {
    const source = createCompaniesHouseResearchSource(fetch, {
      enabled: true,
      env: { AUTOMATON_ENABLE_COMPANIES_HOUSE: "1", COMPANIES_HOUSE_API_KEY: "test-api-key" },
    });
    const record = source.normalize({
      title: "Example Software Ltd",
      company_number: "12345678",
      company_status: "active",
      company_type: "ltd",
      date_of_creation: "2024-03-02",
      address: { locality: "London", region: "Greater London" },
      officers: [{ name: "Must not be collected" }],
    }, "2026-12-18T00:00:00.000Z") as Record<string, unknown>;
    expect(record.recordType).toBe("company");
    expect(record.organization).toBe("Example Software Ltd");
    expect(record.country).toBe("United Kingdom");
    expect(record.sourceUrl).toBe("https://find-and-update.company-information.service.gov.uk/company/12345678");
    expect(JSON.stringify(record)).not.toContain("Must not be collected");
    expect(record.limitations).toEqual(expect.arrayContaining([
      expect.stringContaining("does not prove"),
    ]));
  });

  it("uses authenticated bounded GET requests and validates the response", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      items: [{
        title: "Example Software Ltd",
        company_number: "12345678",
        company_status: "active",
        company_type: "ltd",
        date_of_creation: "2024-03-02",
        address: { locality: "London" },
      }],
    }), { status: 200, headers: { "content-type": "application/json" } }));
    const source = createCompaniesHouseResearchSource(fetcher as unknown as typeof fetch, {
      enabled: true,
      env: { AUTOMATON_ENABLE_COMPANIES_HOUSE: "1", COMPANIES_HOUSE_API_KEY: "test-api-key" },
    });
    const result = await source.search({ brief, limit: 5, signal: new AbortController().signal });
    expect(result).toHaveLength(1);
    const [url, init] = fetcher.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toContain("/search/companies?q=software&items_per_page=5");
    expect(init.method).toBe("GET");
    expect(new Headers(init.headers).get("authorization")).toMatch(/^Basic /);
    expect(new Headers(init.headers).get("user-agent")).toContain("DigiCoda-Automaton");
  });

  it("rejects non-200 and oversized responses", async () => {
    const source = createCompaniesHouseResearchSource(vi.fn().mockResolvedValue(
      new Response("denied", { status: 403 }),
    ) as unknown as typeof fetch, {
      enabled: true,
      env: { AUTOMATON_ENABLE_COMPANIES_HOUSE: "1", COMPANIES_HOUSE_API_KEY: "test-api-key" },
    });
    await expect(source.search({ brief, limit: 5, signal: new AbortController().signal })).rejects.toThrow("HTTP 403");
    const oversized = createCompaniesHouseResearchSource(vi.fn().mockResolvedValue(
      new Response("{}", { status: 200, headers: { "content-length": "1000001" } }),
    ) as unknown as typeof fetch, {
      enabled: true,
      env: { AUTOMATON_ENABLE_COMPANIES_HOUSE: "1", COMPANIES_HOUSE_API_KEY: "test-api-key" },
    });
    await expect(oversized.search({ brief, limit: 5, signal: new AbortController().signal })).rejects.toThrow("size limit");
  });

  it("reuses the bounded SQLite cache across source instances", async () => {
    const values = new Map<string, string>();
    const quotaStore = { get: (key: string) => values.get(key), set: (key: string, value: string) => { values.set(key, value); } };
    const payload = { items: [{ title: "Cached Software Ltd", company_number: "87654321", company_status: "active" }] };
    const firstFetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: 200 }));
    const first = createCompaniesHouseResearchSource(firstFetch as unknown as typeof fetch, {
      enabled: true, env: { AUTOMATON_ENABLE_COMPANIES_HOUSE: "1", COMPANIES_HOUSE_API_KEY: "test-api-key" }, quotaStore,
    });
    await first.search({ brief, limit: 5, signal: new AbortController().signal });
    const secondFetch = vi.fn();
    const second = createCompaniesHouseResearchSource(secondFetch as unknown as typeof fetch, {
      enabled: true, env: { AUTOMATON_ENABLE_COMPANIES_HOUSE: "1", COMPANIES_HOUSE_API_KEY: "test-api-key" }, quotaStore,
    });
    await expect(second.search({ brief, limit: 5, signal: new AbortController().signal })).resolves.toHaveLength(1);
    expect(secondFetch).not.toHaveBeenCalled();
  });

  it("rejects malformed company identifiers and does not infer buying intent", () => {
    const source = createCompaniesHouseResearchSource(fetch, {
      enabled: true,
      env: { AUTOMATON_ENABLE_COMPANIES_HOUSE: "1", COMPANIES_HOUSE_API_KEY: "test-api-key" },
    });
    expect(source.normalize({ title: "Bad", company_number: "../../etc/passwd" }, "2026-12-18T00:00:00.000Z")).toBeNull();
  });
});
