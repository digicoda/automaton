import type { ResearchRecord } from "../research/types.js";

export interface ExtractedJobRequirement {
  skill: string;
  matchedTerms: string[];
  fields: Array<"title" | "summary" | "roleOrCategory" | "industry">;
  evidence: string;
  strength: "explicit" | "mentioned";
}
export interface JobRequirementExtraction {
  requirements: ExtractedJobRequirement[];
  confidence: "low" | "medium" | "high";
  fieldsAnalyzed: string[];
  limitations: string[];
}

const SKILL_TERMS: Array<{ skill: string; terms: string[] }> = [
  { skill: "WordPress", terms: ["wordpress", "wp development"] },
  { skill: "WooCommerce", terms: ["woocommerce"] },
  { skill: "PrestaShop", terms: ["prestashop"] },
  { skill: "Magento", terms: ["magento", "adobe commerce"] },
  { skill: "Shopify", terms: ["shopify"] },
  { skill: "Technical SEO", terms: ["technical seo", "seo audit", "search engine optimization"] },
  { skill: "JavaScript", terms: ["javascript", "ecmascript"] },
  { skill: "TypeScript", terms: ["typescript"] },
  { skill: "Python", terms: ["python"] },
  { skill: "PHP", terms: ["php"] },
  { skill: "React", terms: ["react", "react.js", "reactjs"] },
  { skill: "Node.js", terms: ["node.js", "nodejs"] },
  { skill: "HTML/CSS", terms: ["html", "css", "responsive design"] },
  { skill: "SQL", terms: ["sql", "mysql", "postgresql", "postgres"] },
  { skill: "API integration", terms: ["api integration", "rest api", "graphql"] },
  { skill: "Workflow automation", terms: ["workflow automation", "n8n", "make.com", "zapier"] },
  { skill: "AI/LLM", terms: ["large language model", "llm", "generative ai", "artificial intelligence", "openai api"] },
  { skill: "Prompt engineering", terms: ["prompt engineering", "prompt design"] },
  { skill: "RAG", terms: ["retrieval augmented generation", "rag pipeline"] },
  { skill: "Chatbot development", terms: ["chatbot", "conversational ai"] },
  { skill: "QA testing", terms: ["quality assurance", "qa testing", "test automation", "software testing"] },
  { skill: "Accessibility", terms: ["accessibility", "wcag", "aria"] },
  { skill: "Security", terms: ["application security", "web security", "owasp"] },
  { skill: "Figma", terms: ["figma"] },
];

export function extractJobRequirements(job: ResearchRecord): JobRequirementExtraction {
  const fields = [
    ["title", job.title],
    ["summary", job.summary ?? ""],
    ["roleOrCategory", job.roleOrCategory ?? ""],
    ["industry", job.industry ?? ""],
  ] as const;
  const requirements: ExtractedJobRequirement[] = [];
  for (const item of SKILL_TERMS) {
    const matched: string[] = [];
    const matchedFields: Array<"title" | "summary" | "roleOrCategory" | "industry"> = [];
    const evidenceParts: string[] = [];
    let explicitMatched = false;
    for (const [field, raw] of fields) {
      const value = raw.slice(0, 12_000);
      const terms = item.terms.filter((term) => containsTerm(value, term));
      if (terms.length) {
        matched.push(...terms);
        matchedFields.push(field);
        evidenceParts.push(`${field}: ${excerpt(value, terms[0])}`);
        explicitMatched ||= isExplicitRequirement(value, terms[0]);
      }
    }
    if (matched.length) {
      const evidence = evidenceParts.join(" | ").slice(0, 600);
      requirements.push({
        skill: item.skill, matchedTerms: [...new Set(matched)], fields: matchedFields,
        evidence, strength: explicitMatched ? "explicit" : "mentioned",
      });
    }
  }
  const analyzed = fields.filter(([, value]) => value.trim()).map(([field]) => field);
  const confidence = requirements.length === 0 || analyzed.length < 2 ? "low"
    : requirements.some((item) => item.strength === "explicit") ? "medium" : "low";
  return {
    requirements,
    confidence,
    fieldsAnalyzed: analyzed,
    limitations: [
      "Deterministic phrase extraction can miss synonyms, context and requirements in unparsed listing sections.",
      "A mentioned technology is not necessarily mandatory; only explicit wording is marked explicit.",
      "Missing from the available text is unknown, not proof that a skill is unnecessary or absent.",
      "Human review of the original listing is required before deciding whether to apply.",
    ],
  };
}

function isExplicitRequirement(text: string, term: string): boolean {
  const index = text.toLowerCase().indexOf(term.toLowerCase());
  if (index < 0) return false;
  const beforeWindow = text.slice(Math.max(0, index - 100), index);
  const sentenceStart = Math.max(beforeWindow.lastIndexOf("."), beforeWindow.lastIndexOf("!"), beforeWindow.lastIndexOf("?"), beforeWindow.lastIndexOf(";"), beforeWindow.lastIndexOf("\\n")) + 1;
  const before = beforeWindow.slice(sentenceStart).toLowerCase();
  const afterWindow = text.slice(index + term.length, index + term.length + 100);
  const sentenceEndCandidates = [afterWindow.indexOf("."), afterWindow.indexOf("!"), afterWindow.indexOf("?"), afterWindow.indexOf(";"), afterWindow.indexOf("\\n")].filter((value) => value >= 0);
  const after = (sentenceEndCandidates.length ? afterWindow.slice(0, Math.min(...sentenceEndCandidates)) : afterWindow).toLowerCase();
  const markers = ["required", "must have", "must-have", "essential", "minimum", "need to", "experience with", "proven experience", "proficiency in"];
  return markers.some((marker) => before.includes(marker) || after.includes(marker));
}

function containsTerm(text: string, term: string): boolean {
  const escaped = term.replaceAll(".", "\\.");
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(text);
}
function excerpt(text: string, term: string): string {
  const index = text.toLowerCase().indexOf(term.toLowerCase());
  if (index < 0) return text.slice(0, 180).trim();
  return text.slice(Math.max(0, index - 70), Math.min(text.length, index + term.length + 110)).replace(/\s+/g, " ").trim();
}
