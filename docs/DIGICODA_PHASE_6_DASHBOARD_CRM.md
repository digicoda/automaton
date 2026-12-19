# DigiCoda Phase 6: Dashboard, CRM & Client Retention

## Status

Planned scope. This document adds a first-class Client Relationship Management (CRM) capability to the DigiCoda Automaton roadmap. The CRM is a local-first business workflow module, not an external messaging bot. It must work without paid services and must not send messages or contact clients without explicit owner approval.

## Product objective

Carry a prospect from first discovery through qualification, proposal, won/lost outcome, onboarding, delivery, repeat work and long-term account care. A lead must not disappear after one contact. The owner should be able to see who needs a follow-up, why, when, what was previously discussed and what the next safe action is.

## Delivery placement

### Phase 6 — Dashboard + CRM foundation

Deliver the usable CRM with the local dashboard:

1. **Unified people and organization records**
   - Organization/account and individual contact records with stable local IDs.
   - Store only owner-provided or lawfully obtained business contact data.
   - Company, role, email/phone, website, country/time zone, preferred channel, source and owner notes.
   - Multiple contacts per organization; mark a primary contact without assuming the contact is a decision-maker.
   - Link existing Phase 3 research records and Phase 4 leads/proposals/projects rather than duplicating evidence.

2. **Lead and relationship pipeline**
   - Configurable stages with safe defaults: New, Researching, Qualified, Contact Drafted, Contacted (owner-confirmed), Awaiting Reply, Conversation Active, Meeting, Proposal Drafted, Proposal Sent (owner-confirmed), Negotiation, Won, Lost, Nurture, Do Not Contact.
   - Convert a qualified lead to a client/account while retaining the complete history and source provenance.
   - Record lost/deferred reason and optional revisit date.
   - Won accounts link to Phase 4 projects, tasks, proposals and release/QA evidence.

3. **Interaction timeline**
   - Append-only interaction events for calls, meetings, email/WhatsApp conversations, platform messages, notes, proposals and project milestones.
   - Record date/time, channel, direction, outcome, summary, next step and optional evidence/reference.
   - Drafted is not sent; only an owner-confirmed event may be recorded as sent/contacted.
   - Correct mistakes through explicit correction events; do not silently rewrite history.

4. **Follow-up queue and reminders**
   - Every open relationship can have a next-action date, reason, priority and assigned owner.
   - Dashboard views: Due today, Overdue, Upcoming, Waiting for reply, Nurture, Active clients and Recently inactive.
   - Local scheduler/heartbeat creates reminders and queue entries; it does not send external communications.
   - Support one-off and recurring follow-up plans with bounded recurrence, pause, snooze, reschedule and completion.
   - Respect configured local time zone, business days, quiet hours and maximum follow-up frequency.
   - Detect duplicate or conflicting reminders and prevent repeated notifications on every heartbeat tick.
   - Surface stale leads for owner review; never label silence as consent or buying intent.

5. **Follow-up drafting and owner approval**
   - Generate context-aware email, WhatsApp and platform-message drafts from the interaction history, service scope and last agreed next step.
   - Show the previous contact, elapsed time, proposed reason and draft before any send action.
   - Sending remains disabled until a specific provider connector is explicitly enabled and the exact recipient + content + channel payload is approved.
   - Approval must be expiring, single-use, payload-bound and auditable, reusing the Phase 4 approval ledger pattern.
   - No bulk campaigns, unsolicited repeated messaging, automatic scraping of personal contacts or contact attempts after Do Not Contact.

6. **Client account management**
   - Account health/status: Prospect, Onboarding, Active, At Risk, Paused, Completed, Former Client.
   - Services purchased, agreed scope, contract/reference, milestones, renewal/review dates, support notes and linked projects.
   - Track invoices/payment status as owner-entered records only in the initial release; no payment collection or financial transaction.
   - Track recurring/retainer work, renewal opportunities, satisfaction check-ins and next review dates.
   - Show account activity and open tasks without inferring revenue or financial authority.

7. **Privacy, security and portability**
   - Local-first SQLite persistence with schema migrations, bounded audit history and export/delete controls.
   - Encrypt sensitive local data at rest where the supported platform permits; never log credentials or message bodies unnecessarily.
   - Workspace access controls and least-privilege tool policy; no unrestricted filesystem or shell access.
   - Backups must be explicit, local and restorable; exported CRM data must be clearly identified as sensitive.
   - Retention controls and Do Not Contact suppression must survive import/export and restore.
   - Hosted free inference is not permitted for private client messages, personal contact details, contracts or confidential project data; use local Ollama for such analysis.

## Phase 7 — Advanced relationship automation (optional, gated)

Only after Phase 6 is stable and accepted:

- Owner-approved email/WhatsApp/CRM provider connectors with exact-payload approvals.
- Calendar/meeting integration and owner-approved meeting reminders.
- Contract and renewal workflow helpers.
- Client portal or multi-user team access if justified.
- Carefully governed automation rules (e.g. create a reminder after an owner-recorded proposal event), with dry-run preview and audit trail.
- Optional analytics for response time, follow-up completion, pipeline aging and client retention; metrics must be descriptive, not fabricated predictions.

## Core data model (proposed)

- `crm_accounts`: organization identity, status, source, owner, timezone, preferences and timestamps.
- `crm_contacts`: account link, name, role, business contact channels, preferred channel and Do Not Contact state.
- `crm_relationships`: linked Phase 3/4 lead, stage, qualification state, priority and next action.
- `crm_interactions`: append-only event history with channel, direction, outcome, occurred-at timestamp, summary and optional reference.
- `crm_follow_ups`: due time, recurrence rule, reason, priority, state, snooze/completion and idempotency key.
- `crm_services`: agreed service catalogue items, scope reference and account link.
- `crm_contracts`: owner-entered agreement metadata, status and renewal dates; no legal interpretation.
- `crm_account_tasks`: client-specific tasks linked to Phase 4 project/task IDs.
- `crm_audit_events`: bounded audit events for changes, approvals, exports and deletions.

All records use stable IDs, UTC timestamps plus an explicit IANA timezone for display/scheduling, validated bounded fields and foreign-key constraints. Avoid storing full message contents when a concise owner-authored summary is sufficient.

## Acceptance criteria

- A Phase 3 lead can be promoted to a CRM relationship/account without losing evidence or creating duplicate records.
- Multiple contacts can be linked to one organization and one marked primary.
- Every interaction appears in a chronological timeline and distinguishes draft from owner-confirmed sent/contacted.
- A follow-up due today appears exactly once in the queue; completing, snoozing or rescheduling it is persisted and idempotent.
- Recurrence is bounded and respects quiet hours, configured timezone and maximum contact frequency.
- A stale/overdue lead is surfaced for review without automatically sending a message.
- Do Not Contact blocks future draft-send execution and suppresses scheduled contact reminders unless the owner explicitly reopens the relationship.
- A Won client links to Phase 4 proposal/project/task records and can have active, paused, completed or at-risk status.
- Owner-entered invoice and renewal metadata never initiates payment or contract actions.
- Exact-payload approval expires, cannot be replayed and cannot be reused after recipient or content changes.
- Export/import preserves IDs, relationship links, event order, timezone, audit history and suppression preferences.
- Tests cover migration, validation, permissions, duplicate reminders, recurrence bounds, timezone/quiet hours, DNC, retention, export/import and approval replay/tampering.

## Non-goals and safety boundaries

- No automatic sending, cold outreach, mass messaging, spam or contact scraping.
- No inference of private contact details, budget, intent, revenue or probability of conversion.
- No automatic payment, purchase, contract signature or legal advice.
- No hosted inference for confidential client data.
- No CRM cloud sync or multi-user access until the security model is separately reviewed.
- No paid dependency or service by default.

## Dependencies

- Phase 3 normalized research records and saved-search archive.
- Phase 4 lead/proposal/project workflow and approval ledger.
- Phase 6 local dashboard, notification preferences, backup/restore and access controls.
- Local scheduler/heartbeat with idempotent task execution.

## Delivery order

1. CRM schema, migrations, validation and repository tests.
2. Account/contact/relationship CRUD and Phase 3/4 linking.
3. Interaction timeline and append-only audit events.
4. Follow-up queue, recurrence engine and local reminders.
5. Dashboard views and filters.
6. Draft generation with approval preview (no sending).
7. Client account health, services, project links, renewal/review tracking.
8. Export/restore, privacy controls and end-to-end acceptance tests.
9. Phase 7 connectors only after explicit owner approval and a separate security review.
