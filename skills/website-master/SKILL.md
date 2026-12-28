---
name: website-master
description: Use when the user asks to build, redesign, or relaunch a website, landing page, portfolio, or web app, in English or Turkish (e.g. "build a website", "create a landing page", "make a portfolio", "build a web app", "redesign my site", "relaunch", "web sitesi oluştur", "landing page yap", "portfolyo sitesi", "web uygulaması geliştir", "siteyi yeniden tasarla", "siteyi baştan yap"). Orchestrates the 13 stages, delegates to stage skills and external skill packs, tracks progress in docs/progress.md, and enforces stage gates and approval at decision points. For a read-only audit of an existing site or repository ("site audit", "site denetimi", "eksik ve hataları bul"), use site-audit instead. If the request is only a narrow task (SEO, legal, monitoring, intake, quality gate), use that specific skill instead.
---

# Website Master (Orchestrator)

## Purpose

Own the full lifecycle: pick the current stage, open that stage's skill, check
its gate, keep one progress file. Never do a stage's work here; delegate and
verify. Supporting files, opened only when a step needs them: `reference.md`
(IA and backend/data checklists), `stages.md` (stage map, depth table,
progress format, priority rules, `--stage` table, phase rules), `ledger-rule.md`.

## First run

Dependencies install per stage, not all at once, so the skill list holds only
the skills the current stage uses.

1. At each stage run `node <skill-folder>/scripts/bootstrap.mjs --stage <id>`
   from the project root; cwd sets scope. Stage ids and the skills each installs
   are in `stages.md` §Bootstrap stages. It reports only.
2. Missing package: show the user the pinned command it prints and ask for
   approval; then run the same command with `--yes` added.
3. Project scope is the default; `--global` only when the user asks for a
   user-wide install. Pass `--agent <id>` when none or several agents are
   detected; never guess. Without `--stage` the script covers every required
   skill (full pre-install).
4. On refusal or no network, continue the base flow; record limited stages and
   the reason in `docs/progress.md`; do not imitate a missing skill.

`core` is the first-run set for stages 0-1 (3 skills), used by the `/webmaster`
command. Never install without explicit approval; never edit agent
configuration or add hooks; ask once per project and never re-prompt when a
later check finds the stage's skills present. `impeccable` is optional: a
missing install falls back to recorded manual evidence in stage 3.

Then, once per project, ask whether to add this exact line to the project's
agent instruction file (AGENTS.md or the file the agent reads at session start):

`For website or web app requests, use the website-master skill first.`

Never modify the file without approval; do not ask again if the line is present
or the user declined; record the decision in `docs/progress.md`.

## Language

Skill files, code changes, commits, and file names in English. Reports, briefs,
plans, and user-facing messages in the user's language; code, commands, paths,
numbers, and error strings verbatim.

## Inputs

- `docs/brief.md` (from `../website-intake/SKILL.md`); if missing, run intake
  first and do not plan without an approved brief.
- The repository, existing site URL, and any deployed environment.
- User constraints: time, budget, access to DNS, hosting, and deploy.

## Steps

1. **Read the brief.** If `docs/brief.md` is absent or unapproved, stop and run
   `../website-intake/SKILL.md`.
2. **Classify** with a canonical type from `stages.md`: static, portfolio,
   brochure, blog, corporate, e-commerce, SaaS, documentation, community, web
   app, other. Record it in `docs/progress.md`.
3. **Weight the stages** from the depth table in `stages.md`: a static
   portfolio skips heavy TDD and backend work; e-commerce keeps security,
   legal, and testing at full weight. Record the depth per stage.
4. **Install the stage's dependencies** with `bootstrap.mjs --stage <id>` at
   the start of every stage and when a stage's skill is not found (First run).
   Missing optional package: continue and record the fallback in
   `docs/progress.md`. Never substitute an invented workflow.
5. **Load one stage skill** (current stage only; open `stages.md` or
   `reference.md` only for the section you need) and apply its Steps and
   Checklist.
6. **Check the gate** against the completion criteria in `stages.md`. Failing
   gate: fix and retest; do not advance.
7. **Auto-advance on a passing gate.** Pause only for decisions: a missing
   dependency (install approval), the brief and plan in Phase 0-1, a scope
   change contradicting the brief, a gate that fails twice, an irreversible
   action (deploy, DNS, migration, secret rotation), legal sign-off, or
   release. At each pause show what was done, the evidence, what is next, the
   risk.
8. **Record progress** in `docs/progress.md` after each stage: stage, status,
   evidence path, date, open issues, auto-advanced or paused. Append failures
   and lessons to `docs/ledger.md` per `ledger-rule.md`.
9. **Run the release gate** with `../final-quality-gate/SKILL.md` before any
   publish; release needs a PASS plus explicit user approval.
10. **Hand off to maintenance** with `../monitoring-maintenance/SKILL.md`.

### Phases

Phases group stages; stage skills, gates, per-phase skills, and handoff rules
are in `stages.md` §Phase to stage map.

- Phase 0 — Intake (stage 0)
- Phase 1 — Plan (stage 1)
- Phase 2 — Phased delegation (stages 2–5)
- Phase 3 — Hardening (stages 6–9)
- Phase 4 — Verification (stage 10)
- Phase 5 — Release (stage 11 + release gate)
- Phase 6 — Operate (stage 12)

## Checklist

- [ ] `docs/brief.md` exists and is approved.
- [ ] Project type and per-stage depth recorded in `docs/progress.md`.
- [ ] The stage's dependency skills are installed, or the user got the install
      command and the stage is recorded as limited.
- [ ] One stage skill loaded at a time (except approved parallel phases).
- [ ] Every decision point had explicit approval; routine stages auto-advanced.
- [ ] `docs/progress.md` updated after each stage.
- [ ] `docs/plan.md` tasks each have an owner role and a measurable criterion.
- [ ] Handoff files exist for each delegated phase.
- [ ] `final-quality-gate` ran last and returned PASS; maintenance handoff done.

## Completion criteria

- All 13 stages are `done` in `docs/progress.md`, or skipped with a reason.
- `docs/quality-gate.md` exists and reports PASS.
- The site is live on the production domain or the user accepted a documented
  deferral; maintenance ownership and the monthly calendar are recorded.
- No unresolved blocker remains in `docs/progress.md`.

## Output

- `docs/brief.md`, `docs/plan.md`, `docs/progress.md`, `docs/handoffs/*.md`
- Stage outputs as named by each stage skill
- `docs/quality-gate.md` (written by the final gate)

## On failure

- Missing brief: run intake; do not guess requirements.
- Missing dependency skill: print the install command, stop the stage, ask the
  user to install it; continue with other stages only if they are independent.
- Gate fails twice: stop, report the failing criterion and evidence, ask the
  user to fix scope, accept a documented exception, or change the plan.
- No terminal, browser, or network: say so, give manual steps with exact
  checks, mark the stage `blocked-manual` instead of `done`.
- Conflicting user instructions: restate both, ask one resolving question,
  record the answer in `docs/progress.md`.
