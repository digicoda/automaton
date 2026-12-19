import { afterEach, describe, expect, it, vi } from "vitest";
import { createJobicySearchTool } from "./jobicy.js";

const sample = {
  success: true,
  nextCursor: "next-page-token",
  hasMore: true,
  lastUpdate: "2026-12-16T10:00:00Z",
  jobs: [{
    id: 12345,
    jobTitle: "Senior WordPress Developer",
    companyName: "Example Studio",
    jobGeo: "Worldwide",
    jobLevel: "Senior",
    jobType: ["Full-Time"],
    jobIndustry: ["Software Engineering"],
    pubDate: "2026-12-16T10:00:00Z",
    expiryDate: null,
    salaryMin: 50000,
    salaryMax: 70000,
    salaryCurrency: "USD",
    salaryPeriod: "yearly",
    jobExcerpt: "Build WordPress sites.",
    jobDescription: "<p>Build <strong>WordPress</strong> sites.</p><script>alert(1)</script>",
    url: "https://jobicy.com/jobs/example-role",
  }],
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Jobicy free job-search connector", () => {
  it("is disabled until the owner explicitly opts in", async () => {
    const fetcher = vi.fn();
    const tool = createJobicySearchTool(fetcher as unknown as typeof fetch, () => false);
    const result = await tool.execute({ keyword: "wordpress" }, {} as never);
    expect(result).toContain("AUTOMATON_ENABLE_JOBICY=1");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("queries the public endpoint without credentials and normalizes attributed results", async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toContain("https://jobicy.com/api/jobs?");
      expect(String(input)).toContain("tag=wordpress");
      expect(init?.method).toBe("GET");
      expect(init?.headers).toEqual({ Accept: "application/json" });
      expect(init?.headers).not.toHaveProperty("Authorization");
      return new Response(JSON.stringify(sample), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    const tool = createJobicySearchTool(fetcher as unknown as typeof fetch, () => true);
    const result = JSON.parse(await tool.execute({ keyword: "wordpress", count: 5 }, {} as never));
    expect(result.source).toBe("Jobicy");
    expect(result.resultCount).toBe(1);
    expect(result.jobs[0].title).toBe("Senior WordPress Developer");
    expect(result.jobs[0].description).not.toContain("<script>");
    expect(result.jobs[0].url).toBe("https://jobicy.com/jobs/example-role");
    expect(result.nextCursor).toBe("next-page-token");
    expect(result.hasMore).toBe(true);
    expect(result.jobs[0].industry).toEqual(["Software Engineering"]);
  });

  it("rejects invalid filters without making a request", async () => {
    const fetcher = vi.fn();
    const tool = createJobicySearchTool(fetcher as unknown as typeof fetch, () => true);
    const result = await tool.execute({ keyword: "x" }, {} as never);
    expect(result).toContain("2–140 characters");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects non-Jobicy URLs from untrusted API payloads", async () => {
    const payload = structuredClone(sample);
    payload.jobs[0].url = "https://example.com/phishing";
    const fetcher = vi.fn(async () => new Response(JSON.stringify(payload), {
      status: 200, headers: { "content-type": "application/json" },
    }));
    const tool = createJobicySearchTool(fetcher as unknown as typeof fetch, () => true);
    const result = JSON.parse(await tool.execute({}, {} as never));
    expect(result.resultCount).toBe(0);
  });

  it("caches identical requests for five minutes", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify(sample), {
      status: 200, headers: { "content-type": "application/json" },
    }));
    const tool = createJobicySearchTool(fetcher as unknown as typeof fetch, () => true);
    await tool.execute({ keyword: "wordpress" }, {} as never);
    await tool.execute({ keyword: "wordpress" }, {} as never);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("supports canonical employer slugs", async () => {
    let requestedUrl = "";
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      requestedUrl = String(input);
      return new Response(JSON.stringify({ success: true, jobs: [], nextCursor: null }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });
    const tool = createJobicySearchTool(fetcher as unknown as typeof fetch, () => true);
    await tool.execute({ employer: "example-studio" }, {} as never);
    expect(requestedUrl).toContain("employer=example-studio");
  });

  it("rejects jobId combined with feed filters", async () => {
    const fetcher = vi.fn();
    const tool = createJobicySearchTool(fetcher as unknown as typeof fetch, () => true);
    const result = await tool.execute({ jobId: 12345, keyword: "wordpress" }, {} as never);
    expect(result).toContain("jobId cannot be combined");
    expect(fetcher).not.toHaveBeenCalled();
  });

});
