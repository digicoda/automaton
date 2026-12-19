import type { ResearchRecord } from "../research/types.js";
import { extractJobRequirements, type JobRequirementExtraction } from "./job-requirements.js";

export interface FullListingExtraction extends JobRequirementExtraction {
  listingTextAnalyzed: true;
  charactersAnalyzed: number;
  truncated: boolean;
}

/**
 * Parses the actual public listing text when a connector or owner supplies it.
 * Hard cap is 12,000 characters; the original record is not mutated or stored.
 */
export function extractJobRequirementsFromFullListing(
  job: ResearchRecord,
  fullListingText: string,
): FullListingExtraction {
  if (typeof fullListingText !== "string" || !fullListingText.trim()) {
    throw new Error("Full listing text is required.");
  }
  const bounded = fullListingText.trim().slice(0, 12_000);
  const extraction = extractJobRequirements({
    ...job,
    summary: [job.summary ?? "", bounded].filter(Boolean).join("\n"),
  });
  return {
    ...extraction,
    listingTextAnalyzed: true,
    charactersAnalyzed: bounded.length,
    truncated: fullListingText.trim().length > bounded.length,
    limitations: [
      ...extraction.limitations,
      "Full listing text is supplied by the connector or owner; verify it against the original listing URL.",
      ...(fullListingText.trim().length > bounded.length
        ? ["Only the first 12,000 characters were analyzed; review the remaining listing manually."] : []),
    ],
  };
}
