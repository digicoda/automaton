# Phase 4 — DigiCoda Skills & AI Opportunity Intelligence

## Purpose

Maintain an owner-controlled, editable inventory of DigiCoda skills and assess how AI changes the amount of learning and human capability required to deliver work. Use that inventory to create cautious job-skill shortlists.

## Owner-controlled skill registry

- Add, update, disable, list, and delete up to 250 skills.
- Each skill has a stable ID, category, description, current proficiency, enabled state, and searchable tags.
- The owner is the source of truth for proficiency. AI must not silently promote a skill level.
- Beginner/basic/working profiles cannot receive a "no learning required" recommendation; a guard enforces at least foundations.
- Future UI can expose CRUD without changing the registry contract.

## AI assessment dimensions

For each skill, local AI inference returns:
- **AI assistability:** low, medium, high — the extent to which AI can help with tasks.
- **Learning depth:** none, foundations, working knowledge, professional depth — a recommendation, not an exemption from learning.
- **AI-assistable tasks** and **human-critical tasks** kept separate.
- Prerequisites, practice suggestions, relevant job signals, limitations, and confidence.
- Mandatory human review.

Assessments use the Phase 2 `coding` workload classification, which forces local Ollama and excludes hosted free-provider routing. Skill profiles and descriptions therefore do not go to Groq/OpenRouter. The model output is parsed and schema-validated; invalid or incomplete output is rejected, not trusted.

## Job fit

Initial matching is conservative whole-term keyword/tag triage over Phase 3 job title, summary, role and industry. It does not infer qualifications, missing requirements, AI-assistable gaps, country eligibility, salary, or hiring likelihood. Optional AI job analysis extracts stated requirements, compares them with the owner registry, and separates learning gaps from AI-assistable and human-critical gaps. It is limited to five jobs per search, runs locally, and requires human review. Skill-fit summaries are included in JSON, CSV and Markdown exports. No job applications or messages are sent.

## Safety and quality

- AI cannot mark a skill as mastered or change owner proficiency.
- AI assistability is not a promise that a beginner can safely perform the job.
- Human-critical tasks include verification, security, accessibility, privacy, client communication, legal and commercial responsibility where applicable.
- Job descriptions are untrusted external input; the matching layer treats them as text, not instructions.
- No new paid provider or connector is added.
- Registry size and record size are bounded; malformed records are ignored.
- The owner must review job requirements and verify the source before acting.

## Current implementation

`src/client-workflow/skills.ts` provides the editable local registry, validated local-only AI skill assessment, AI job-skill gap analysis, and a conservative keyword shortlist. `manage_digicoda_skills` exposes add/list/update/remove/assess_skill/assess_job to the Automaton agent. `skills.test.ts` and `src/agent/skills-tool.test.ts` cover CRUD, invalid inputs, local inference routing, schema validation, job-gap boundaries, and agent-tool integration.
