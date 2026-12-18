import { describe, expect, it } from "vitest";
import { mapJobicyJobToResearchRecord } from "./jobicy-adapter.js";

const retrievedAt = "2026-12-18T12:00:00Z";
const listing = {
  id: 123,
  title: "Senior WordPress Developer",
  company: "Example Studio",
  location: "Worldwide",
  level: "Senior",
  industry: ["Software Engineering"],
  publishedAt: "2026-12-17T09:00:00Z",
  salary: "50000–70000 USD / yearly",
  excerpt: "Build WordPress sites.",
  description: "<p>Build WordPress sites.</p>",
  url: "https://jobicy.com/jobs/senior-wordpress",
  source: "Jobicy",
};

describe("Jobicy research adapter", () => {
  it("maps a normalized listing while preserving source evidence and attribution", () => {
    const record = mapJobicyJobToResearchRecord(listing, retrievedAt);
    expect(record?.recordType).toBe("job");
    expect(record?.recordId).toBe("123");
    expect(record?.organization).toBe("Example Studio");
    expect(record?.region).toBe("Worldwide");
    expect(record?.country).toBeNull();
    expect(record?.remoteStatus).toBeNull();
    expect(record?.sourceUrl).toBe(listing.url);
    expect(record?.attribution).toContain("Jobicy");
    expect(record?.evidence.map((item) => item.field)).toContain("salary");
    expect(record?.publishedAt).toBe("2026-12-17T09:00:00.000Z");
  });

  it("rejects invalid IDs and non-Jobicy URLs", () => {
    expect(mapJobicyJobToResearchRecord({ ...listing, id: -1 }, retrievedAt)).toBeNull();
    expect(mapJobicyJobToResearchRecord({ ...listing, url: "https://example.com/job" }, retrievedAt)).toBeNull();
  });

  it("does not infer missing country or remote eligibility", () => {
    const record = mapJobicyJobToResearchRecord({ ...listing, location: "Worldwide" }, retrievedAt);
    expect(record?.country).toBeNull();
    expect(record?.remoteStatus).toBeNull();
    expect(record?.limitations.length).toBeGreaterThan(0);
  });
});
