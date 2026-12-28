---
name: website-intake
description: Use when the user directly asks for intake or brief creation for a website project and no approved brief exists yet. Turns a vague request into docs/brief.md through a short, grouped question bank with recommended defaults. For general website build or redesign requests, use website-master first.
---

# Website Intake

## Purpose

Collect the minimum information needed to plan a website without interrogating
the user. Produce an approved `docs/brief.md` that every later stage reads.
Entry to Phase 0 of `../website-master/SKILL.md`. Pairs with the external
`brainstorming` skill: this skill for structured facts, brainstorming for
open-ended exploration of goals and trade-offs.

## Inputs

- The user's request, in any level of detail; any site URL, repository, brand
  materials, or analytics exports provided.
- Answers from the question bank below.

## Steps

1. List what the request already tells you; do not re-ask a known fact.
2. Ask the question bank in groups of 5–7 questions maximum, never all at once;
   one round at a time, adapting the next to earlier answers.
3. Give every question a recommended default and a one-line reason, and offer a
   "you decide" option.
4. For "you decide", record the default in the brief and mark it
   `decided-by-agent: true`.
5. Detect the project type using the canonical list in
   `../website-master/stages.md` (static, portfolio, brochure, blog, corporate,
   e-commerce, SaaS, documentation, community, web app, other); record it
   verbatim.
6. Fill the brief template; keep it under two pages.
7. If `brainstorming` is available, run its open-ended exploration and fold the
   conclusions into the brief; never create a second competing document.
8. Ask the user to approve the brief; do not start planning before approval.

### Question bank

Each line: question (recommended default — reason).

**A — Goal and audience**
1. Goal for the next 6–12 months? (one primary + two secondary goals — priorities drive trade-offs)
2. Primary visitor and what they need in the first 10 seconds? (one primary persona — avoids design by committee)
3. The single most important visitor action? (one primary call to action — competing CTAs lower conversion)
4. What does success look like numerically? (one metric with a target — later stages need a measurable baseline)

**B — Site type and scope**
5. Which type fits: static, portfolio, brochure, blog, corporate, e-commerce, SaaS, documentation, community, web app, other? (inferred from answers — the orchestrator weights stages by type)
6. Which pages or sections are required at launch? (home, primary service or product page, about, contact, legal pages — launch scope)
7. What is out of scope for version one? (accounts, personalization, multi-language — prevents scope creep)
8. Is content ready, or must the project include copywriting and imagery? (content not ready — content blocks launch)

**C — Stack and hosting**
9. Existing stack, repository, or CMS to keep? (no constraint — migration cost dominates)
10. Backend, database, authentication, or payments? (static-first, add services only when required — lower cost, smaller attack surface)
11. Where will it be hosted, and who controls DNS? (unknown, decide in deployment — access is a launch blocker)
12. Budget or vendor constraints? (none stated — affects build and monitoring choices)

**D — Design and brand**
13. Brand assets, design system, or existing site to match? (minimal custom design system — consistency and speed)
14. Accessibility or language requirements? (WCAG 2.1 AA, single language — legal and usability baseline)
15. Reference sites or styles the user likes or dislikes? (none — reduces revision cycles)

**E — SEO and discoverability**
16. Which search terms or topics matter, and is there a CSV export from Google Search Console, Google Trends, or analytics to back them? Unbacked terms are recorded as assumptions in the brief. (derive from the primary service, no export assumed — drives structure and content; unverified terms must not read as facts)
17. New site, or replacement of an indexed site? (new — redirects and preserved rankings differ)
18. Multi-language or regional targeting? (no — URL and hreflang strategy depends on it)

**F — Data, payments, and legal**
19. Personal data collected: forms, accounts, analytics, payments? (contact form + privacy-friendly analytics — determines legal documents and consent UI)
20. Which jurisdictions apply: KVKK, GDPR, CCPA, other? (the user's stated country — disclosure and consent text differ)
21. Regulated claims, prices, or terms? (none — needs legal review before launch)

**G — Operations and maintenance**
22. Who updates content after launch, how often? (the user, monthly — decides CMS need and maintenance plan)
23. Acceptable downtime and response time? (best effort, business hours — sets monitoring depth)
24. Existing analytics, error-tracking, or uptime tool? (none — avoid duplicate tooling)

## Checklist

- [ ] Known facts were not re-asked; questions came in groups, not one list.
- [ ] Every question had a recommended default and a reason.
- [ ] "You decide" answers are recorded with `decided-by-agent: true`.
- [ ] Project type is recorded explicitly.
- [ ] Launch pages and out-of-scope items are listed.
- [ ] Legal jurisdiction and personal-data scope are recorded.
- [ ] `docs/brief.md` exists and follows the template.
- [ ] The user approved the brief in writing.

## Completion criteria

- `docs/brief.md` exists with every template section and no literal `TBD`;
  unresolved items go under `## Open questions` as
  `- question — asked YYYY-MM-DD — owner`.
- Project type, primary goal, primary action, launch scope, stack constraint,
  jurisdiction, and maintenance owner are all answered.
- The user has approved the brief; without approval, Phase 1 must not start.

## Output

`docs/brief.md`, using this structure:

```markdown
# Website Brief
## Snapshot
- Project type:
- One-line description:
- Primary goal:
- Primary visitor action:
- Success metric:
## Audience and content
## Scope (launch / later / out of scope)
## Stack, hosting, and access
## Design and accessibility
## SEO and languages
## Data, payments, and legal
## Operations and maintenance
## Open questions
## Decisions delegated to the agent
```

## On failure

- User refuses most questions: reduce to the five blocking facts (goal,
  audience, scope, stack, jurisdiction), record the rest as assumptions, mark
  the brief `provisional: true`.
- Project type unclear: propose the closest type, state why, ask yes/no.
- Answers contradict: list the contradiction under `## Open questions`, ask one
  resolving question; never silently pick a side.
- `brainstorming` unavailable: continue with the question bank and note in the
  brief that open-ended exploration was skipped.
- Approval withheld: stop and wait; do not produce a plan.
- Record failures and lessons in `docs/ledger.md` per `../website-master/ledger-rule.md`.
