import type { QaCheck, QaOutcomeStatus } from "./qa.js";

export interface StaticQaArtifact {
  /** Safe relative reference used in the report; the runner never opens this path. */
  artifactRef: string;
  /** Owner-supplied source snapshot, not fetched or executed by the runner. */
  content: string;
}
export interface StaticQaResult {
  checkId: string;
  status: QaOutcomeStatus;
  evidenceRef: string | null;
  notes: string;
  limitations: string[];
}

const MAX_ARTIFACT_CHARS = 500_000;

/**
 * Deterministic, non-executing QA checks over owner-supplied source snapshots.
 * This runner never reads local files, makes network calls, executes code, or changes a site.
 */
export function runStaticArtifactQa(check: QaCheck, artifact: StaticQaArtifact, now = new Date()): StaticQaResult {
  if (!artifact || typeof artifact.content !== "string" || artifact.content.length === 0 ||
      artifact.content.length > MAX_ARTIFACT_CHARS || !isSafeArtifactRef(artifact.artifactRef)) {
    throw new Error("QA artifact must be a bounded source snapshot with a safe relative reference.");
  }
  const content = artifact.content;
  const checks: Record<string, () => { passed: boolean; notes: string }> = {
    "secrets-scan": () => {
      const patterns = [
        /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
        /\b(?:api[_-]?key|access[_-]?token|client[_-]?secret)\s*[:=]\s*["'][A-Za-z0-9_\-/+=]{16,}["']/i,
        /\bgh[pousr]_[A-Za-z0-9]{30,}\b/,
        /\bsk-[A-Za-z0-9_-]{24,}\b/,
      ];
      const found = patterns.some((pattern) => pattern.test(content));
      return { passed: !found, notes: found
        ? "Potential credential pattern found in the supplied snapshot; inspect securely and redact before sharing."
        : "No configured high-confidence credential patterns found in this supplied snapshot; this is not a repository-wide secret scan." };
    },
    "seo-indexability": () => {
      const noindex = /<meta\b(?=[^>]*name\s*=\s*["']robots["'])(?=[^>]*content\s*=\s*["'][^"']*noindex)[^>]*>/i.test(content);
      const canonical = /<link\b(?=[^>]*rel\s*=\s*["']canonical["'])(?=[^>]*href\s*=\s*["']https:\/\s*\/)[^>]*>/i.test(content);
      return { passed: !noindex && canonical, notes: noindex
        ? "A robots noindex directive was found."
        : canonical ? "No noindex directive found and an HTTPS canonical link is present in the supplied HTML."
        : "No noindex directive found, but an HTTPS canonical link was not detected." };
    },
    "seo-metadata": () => {
      const title = /<title\b[^>]*>\s*[^<\s][\s\S]*?<\/title>/i.test(content);
      const description = /<meta\b(?=[^>]*name\s*=\s*["']description["'])(?=[^>]*content\s*=\s*["'][^"']{20,})[^>]*>/i.test(content);
      const h1 = /<h1\b[^>]*>\s*[^<\s][\s\S]*?<\/h1>/i.test(content);
      const passed = title && description && h1;
      return { passed, notes: `Title: ${title ? "present" : "missing"}; meta description (20+ chars): ${description ? "present" : "missing"}; H1: ${h1 ? "present" : "missing"}.` };
    },
    "keyboard": () => {
      const hasFormControls = /<(?:input|select|textarea|button)\b/i.test(content);
      const hasLabels = /<label\b[^>]*for\s*=|<(?:button|a)\b[^>]*aria-label\s*=/i.test(content);
      const positiveTabIndex = /tabindex\s*=\s*["']([1-9]\d*)["']/i.test(content);
      const passed = !hasFormControls || (hasLabels && !positiveTabIndex);
      return { passed, notes: hasFormControls
        ? `Accessible label/aria-label detected: ${hasLabels ? "yes" : "no"}; positive tabindex: ${positiveTabIndex ? "yes" : "no"}. Keyboard behavior still needs manual/interactive testing.`
        : "No form controls found in the supplied snapshot; keyboard behavior still needs manual/interactive testing." };
    },
  };
  const evaluator = checks[check.id];
  if (!evaluator) {
    return {
      checkId: check.id, status: "blocked", evidenceRef: artifact.artifactRef,
      notes: "No safe static runner exists for this check; complete it with the documented human or environment-specific procedure.",
      limitations: ["Static runner deliberately does not execute code, access production systems, submit forms, or modify client sites."],
    };
  }
  const result = evaluator();
  return {
    checkId: check.id, status: result.passed ? "passed" : "failed",
    evidenceRef: artifact.artifactRef,
    notes: result.notes.slice(0, 500),
    limitations: [
      "Result applies only to the exact owner-supplied snapshot, not the full site, repository, runtime, or production environment.",
      "A passed static check does not replace human review or service-specific end-to-end testing.",
      `Evaluated at ${now.toISOString()}.`,
    ],
  };
}

export function qaOutcomeFromStaticResult(result: StaticQaResult) {
  return {
    checkId: result.checkId,
    status: result.status,
    evidenceRef: result.evidenceRef,
    notes: result.notes,
    recordedAt: new Date().toISOString(),
  };
}

function isSafeArtifactRef(value: string): boolean {
  if (typeof value !== "string" || value.length < 1 || value.length > 200 ||
      !/^[a-zA-Z0-9._/-]+$/.test(value) || value.startsWith("/")) return false;
  return !value.split("/").some((part) => part === "." || part === "..");
}
