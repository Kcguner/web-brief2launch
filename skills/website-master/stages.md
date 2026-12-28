# Stage map — 13 stages

Read alongside `SKILL.md`. Routine stages auto-advance on a passing gate; the
orchestrator pauses only for the decision points listed in `SKILL.md` step 7
(missing dependency, brief/plan, scope change, double gate failure, irreversible
action, legal sign-off, release). Each stage names its skill, its depth by project type,
its output, and its gate. "ext:" means an external dependency skill; install
that stage's set with `scripts/bootstrap.mjs --stage <id>` (§Bootstrap stages)
and the pinned command it prints, or let the bootstrap run it. "optional ext:"
never blocks a stage: when it is missing, the stage records the fallback
evidence in `docs/progress.md`.

All 13 stages, including stages run by external dependency skills, follow
`ledger-rule.md` (shared ledger and safe-work rules).

| # | Stage | Skill (in repo / external) | Output | Gate (measurable) |
|---|-------|----------------------------|--------|-------------------|
| 0 | Intake & discovery | `../website-intake/SKILL.md` + ext: `brainstorming` | `docs/brief.md` | Brief approved by user |
| 1 | Planning & analysis | ext: `writing-plans`, `planning-and-task-breakdown` | `docs/plan.md` | Every task has owner role, files, and a verifiable criterion; the plan includes the Stage 6 SEO audit as an explicit task (criterion: the audit command plus zero errors on indexable pages) |
| 2 | Information architecture | `reference.md` §Information architecture (Stage 2) | `docs/ia.md` | Sitemap, nav model, URL scheme, and hierarchy recorded and consistent with the approved brief |
| 3 | UI/UX design | ext: `frontend-ui-engineering` + optional ext: `impeccable` | `docs/design.md` + `DESIGN.md` tokens | Responsive breakpoints defined; WCAG 2.1 AA contrast and focus states; every screen in the flow designed; when `impeccable` is installed, its `audit` runs and findings are resolved or recorded, otherwise the manual accessibility and design checklist evidence is recorded |
| 4 | Frontend development | ext: `frontend-ui-engineering`, `incremental-implementation` | working app + `docs/frontend-report.md` | Build passes; component inventory matches design; no console errors on primary routes |
| 5 | Backend & data | ext: `api-and-interface-design` + `reference.md` §Backend and data (Stage 5) | `docs/data-model.md` | Schema, auth, secrets, migrations, and backup plan documented and exercised |
| 6 | SEO | `../seo/SKILL.md` | `docs/seo-report.md` | Script and manual checks pass; see `../seo/SKILL.md` criteria |
| 7 | Performance | ext: `performance-optimization` | `docs/performance-report.md` | Lighthouse Performance ≥ 90 (mobile), LCP < 2.5 s, CLS < 0.1, INP < 200 ms |
| 8 | Security | ext: `security-and-hardening` | `docs/security-report.md` | Security headers present, no critical/high dependency findings, secret scan clean |
| 9 | Legal & compliance | `../legal-compliance/SKILL.md` | `docs/legal-review.md` | Privacy, cookie, KVKK/GDPR, terms pages published and linked; counsel sign-off recorded |
| 10 | Testing & QA | ext: `test-driven-development`, `browser-testing-with-devtools` | `docs/test-report.md` | Primary flows, 404/500, forms, and mobile viewport pass on staging |
| 11 | Deployment | ext: `ci-cd-and-automation`, `shipping-and-launch` | `docs/deployment.md` | DNS + SSL verified, staging→prod pipeline runs, rollback rehearsed |
| 12 | Monitoring & maintenance | `../monitoring-maintenance/SKILL.md` + ext: `observability-and-instrumentation` | `docs/monitoring.md` | Analytics, error tracking, uptime check live; monthly calendar owned; a test alert delivered and acknowledged; a backup restore test dated; search property verified and launch baseline recorded |
| — | Release gate | `../final-quality-gate/SKILL.md` | `docs/quality-gate.md` | PASS + user approval |

## Bootstrap stages

External skills install per stage, so a request adds only the skills its stages
use. Run `node <skill-folder>/scripts/bootstrap.mjs --stage <id>` from the
project root. Accept `--stage` only as the id or name below; the script rejects
anything else. The `/webmaster` command uses `core`. Without `--stage` the
script covers every required skill.

| Stage | `--stage` | External skills installed |
|---|---|---|
| 0 Intake | `0`, `intake` | `brainstorming` |
| 1 Plan | `1`, `plan` | `writing-plans`, `planning-and-task-breakdown` |
| First run (stages 0-1) | `core` | `brainstorming`, `writing-plans`, `planning-and-task-breakdown` |
| Phase 2 helpers | `delegation` | `subagent-driven-development`, `dispatching-parallel-agents`, `requesting-code-review` |
| 2 IA | `2`, `ia` | none, local `reference.md` |
| 3 UI/UX | `3`, `design` | `frontend-ui-engineering` (optional `impeccable` is never auto-installed) |
| 4 Frontend | `4`, `frontend` | `frontend-ui-engineering`, `incremental-implementation` |
| 5 Backend | `5`, `backend` | `api-and-interface-design` |
| 6 SEO | `6`, `seo` | none, local `../seo/SKILL.md` |
| 7 Performance | `7`, `performance` | `performance-optimization` |
| 8 Security | `8`, `security` | `security-and-hardening` |
| 9 Legal | `9`, `legal` | none, local `../legal-compliance/SKILL.md` |
| 10 Testing | `10`, `testing` | `test-driven-development`, `browser-testing-with-devtools` |
| 11 Deploy | `11`, `deploy` | `ci-cd-and-automation`, `shipping-and-launch` |
| 12 Monitoring | `12`, `monitoring` | `observability-and-instrumentation` |

Install approval rules are in `SKILL.md` §First run: report first, install with
`--yes` only after the user agrees. On refusal the stage runs in limited mode
and the reason is recorded in `docs/progress.md`.

This table is a copy of the `STAGES` list in `bootstrap.mjs` beside this file;
the repository self-check (`node scripts/validate.mjs`, check 13) fails when a
row and the script disagree. The README dependency table's `--stage` column is
checked against the same list.

## Phase to stage map

`SKILL.md` groups work into phases. Stage numbers are finer, so the two systems
never share a number meaning. Use this map.

| Phase | Name | Stages | Skills and rules |
|-------|------|--------|------------------|
| 0 | Intake | 0 | `../website-intake/SKILL.md` plus `brainstorming`; gate: user-approved `docs/brief.md` |
| 1 | Plan | 1 | `writing-plans`, `planning-and-task-breakdown`; gate: every task has an owner role, a file target, and a verifiable criterion; the Stage 6 SEO audit task is listed (command, zero errors); plan approved |
| 2 | Phased delegation | 2–5 | `subagent-driven-development` and `dispatching-parallel-agents` when subagents exist, else one agent per role in sequence. One writer per file; parallel agents never edit the same file. Each phase writes `docs/handoffs/<phase>-task.md` and `docs/handoffs/<phase>-result.md`; `<phase>` is one of `intake`, `plan`, `delegation`, `hardening`, `verification`, `release`, `operate`. A separate reviewer pass checks each phase against `docs/plan.md`. Stage 2 IA uses `reference.md`; stage 3 `frontend-ui-engineering` plus optional `impeccable` (`audit` pass); stage 4 `frontend-ui-engineering`, `incremental-implementation`; stage 5 `api-and-interface-design`, `reference.md` |
| 3 | Hardening | 6–9 | `../seo/SKILL.md`, `performance-optimization`, `security-and-hardening`, `../legal-compliance/SKILL.md`; gate: each skill's completion criteria plus its own output file |
| 4 | Verification | 10 | `browser-testing-with-devtools`, `test-driven-development`; Stage 10 flows (404/500, forms, mobile) are in this file and `../final-quality-gate/checklist.md` §6; gate: all listed flows pass on staging |
| 5 | Release | 11 + release gate | `ci-cd-and-automation`, `shipping-and-launch`, Stage 11 checks above, then `../final-quality-gate/SKILL.md`; gate: PASS report plus user approval |
| 6 | Operate | 12 | `../monitoring-maintenance/SKILL.md`; gate: analytics, error tracking, uptime, and a monthly calendar owned; test alert, dated restore test, and search baseline in `docs/monitoring.md` |

## Report file structure

Every mechanical stage report uses the same three headings, in the user's
language: `## What ran`, `## Results`, and `## Evidence` (commands, output
excerpt, date). This applies to `docs/frontend-report.md` (Stage 4),
`docs/performance-report.md` (Stage 7), `docs/security-report.md` (Stage 8),
`docs/test-report.md` (Stage 10), and `docs/monitoring.md` (Stage 12).

## `docs/progress.md` format

`../final-quality-gate/scripts/gate.mjs` parses only these patterns:

- One line `Project type: <type>` (plain or Markdown-decorated, such as
  `- **Project type:** static`). Canonical types: `static`, `portfolio`,
  `brochure`, `blog`, `corporate`, `e-commerce`, `saas`, `documentation`,
  `community`, `web app`, `other`. Matched by exact token, case-insensitive;
  a composite phrase such as `Next.js static export` is not the `static` type.
  For `static`, `portfolio`, `brochure`, and `blog`, `docs/data-model.md` is
  optional; every other type must provide it.
- Stage status lines, one per stage: only `status: done` and
  `status: skip` with a recorded reason after the value pass the structure.
  Every other value fails the gate: `pending`, `in progress`, `not started`,
  `todo`, `wip`, `complete`, `skipped`, `blocked`, `blocked-manual`, `fail`,
  `failed`, or a bare `skip` with nothing recorded after it. The status may
  start the line or appear inside a list item, as in the example below. Table
  rows (lines starting with `|`) and fenced code blocks are ignored.
- Checkboxes. Every unchecked item outside fenced code blocks fails the gate:
  `- [ ]`, `* [ ]`, `+ [ ]`, and `1. [ ]` all count. Write `- [x]` for finished
  items.
- No unresolved markers anywhere in `docs/`: `TBD` and `lorem ipsum` in any
  case; template markers in uppercase only: `TODO:`, `PLACEHOLDER`, `FIXME`,
  `XXX:`. Lowercase "placeholder" or "todo:" is ordinary design or prose
  vocabulary, not a marker. The scan covers every
  Markdown file under `docs/` (including `handoffs/`, `runbooks/`, and
  `site-audit.md`) except `docs/quality-gate.md` and `docs/ledger.md`, which
  may quote findings and errors verbatim. Fenced code blocks are skipped, so a
  report may quote a marker inside ``` without failing.
- The release verdict is read back from the `Verdict:` line of
  `docs/quality-gate.md` after the manual checklist walk: a recorded PASS
  exits `0`, a recorded FAIL exits `1`, no verdict yet exits `3`. Plain and
  Markdown-decorated forms pass: `Verdict: PASS`, `**Verdict: PASS**`,
  `**Verdict:** PASS`, `- **Verdict:** PASS`, `Verdict: **PASS**`, and a
  `| Verdict | PASS |` table row. An unfilled template that still contains
  both options (`**Verdict: PASS | FAIL**`) is not a recorded verdict.

The gate also requires `docs/seo-audit.json` (parseable, with a `pages` array)
and a non-empty `docs/ledger.md`; a missing or empty one fails the structure.

Minimal example:

```markdown
# Progress

Project type: web app

- Stage 0 Intake — status: done — evidence: docs/brief.md
- Stage 1 Planning — status: in progress — evidence: docs/plan.md

- [x] Brief approved
```

## Depth by project type

| Stage | Portfolio / brochure | Blog | Corporate | SaaS | E-commerce |
|-------|---------------------|------|-----------|------|------------|
| 1 Planning | light | light | standard | full | full |
| 2 IA | light | standard | standard | full | full |
| 3 UI/UX | standard | standard | standard | full | full |
| 4 Frontend | standard | standard | standard | full | full |
| 5 Backend | skip (static) | light (CMS) | light (CMS) | full | full |
| 6 SEO | full | full | full | full | full |
| 7 Performance | full | full | full | full | full |
| 8 Security | standard | standard | standard | full | full |
| 9 Legal | standard | standard | full | full | full |
| 10 Testing | light (smoke) | light | standard | full | full |
| 11 Deployment | standard | standard | standard | full | full |
| 12 Monitoring | light | light | standard | full | full |

"full" = apply the skill as written. "standard" = all checklist items except
those marked optional. "light" = smoke-level checks and a written rationale for
anything skipped. "skip" = record the reason in `docs/progress.md`.

Project types not listed (static, documentation, community, web app, other):
pick the closest column, apply it, and record which column you chose and why in
`docs/progress.md`. Static sites usually take the portfolio/brochure column.
Do not leave the depth undefined.

## Priority when skills conflict

1. Security and legal constraints override design and performance wishes.
2. Accessibility (WCAG 2.1 AA) overrides visual preference.
3. The approved brief overrides mid-project feature requests until the user
   re-approves a scope change.
4. Measured evidence overrides opinion. A gate passes only on evidence.
5. `final-quality-gate` overrides every stage's self-assessment.

## Parallel-phase rules

- Safe to parallelize: design exploration, content drafting, SEO research,
  test authoring in separate files.
- Never parallelize: two writers on the same file, migration plus schema change,
  deploy plus DNS change.
- Bulk edits (a shared template, or more than five pages in one pass) follow the
  safe-work rules in `ledger-rule.md`: branch or backup first, then
  batch and verify.
- Every parallel phase ends with one reviewer pass and one merged handoff file.
