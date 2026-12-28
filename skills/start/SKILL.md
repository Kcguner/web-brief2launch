---
name: start
description: Use when the user wants the whole web-brief2launch pipeline run end to end in one session ("start the project", "run the full pipeline", "projeyi baştan sona yürüt", "13 aşamayı uygula"). Drives stages 0 to 12 by opening the owning skill at each stage, delegating the engineering stages to the external packs, enforcing every gate, and recording evidence. This skill wires the stages together and runs no stage itself; for one narrow stage use that stage's skill, and for a read-only check of an existing site use site-audit.
---

# Start — run the 13 stages in one session

## Purpose

Be the single entry that applies the whole workflow to a project: pick the
next stage, open its owning file, delegate when the stage allows it, check the
gate, write the evidence, move on. Never restate a stage's instructions or
invent a step a loaded skill does not define. On conflict the stage skill wins;
`../website-master/stages.md` wins over both on stage order.

Supporting files: `../website-master/SKILL.md` (orchestrator, First run rules),
`../website-master/stages.md` (stage map, `--stage` table, phase rules, depth,
progress format, priority rules, gate criteria),
`../website-master/ledger-rule.md`.

## Inputs

- The user's request, at any level of detail; existing repo, site URL, brand
  assets, or analytics export if any.
- Full run or a named subset of stages.
- For a resumed project: `docs/progress.md` and `docs/ledger.md`.

## Steps

### 0. Preflight (yourself, never delegated)

1. Read `../website-master/SKILL.md`; open `../website-master/stages.md` for its
   stage map and format sections when needed. Never paraphrase from memory.
2. Run `node <skill-folder>/scripts/bootstrap.mjs --stage core` from the project
   root; show the pinned commands and ask approval before installing. At each
   later stage use `--stage <id>` from `stages.md` §Bootstrap stages so only
   that stage's skills are added. Without approval, continue and record limited
   stages.
3. Create `docs/ledger.md` if absent (format in
   `../website-master/ledger-rule.md`); a clean stage writes one no-failures
   line.
4. Create `docs/progress.md` with `Project type: <type>` and the per-stage
   depth column its type maps to (format in `../website-master/stages.md`).
5. Announce the plan in the user's language: stage list, depth per stage,
   approval points.

### Stage loop

For stages 0 to 12 in order: verify the stage's external skills with
`bootstrap.mjs --stage <id>` (ask approval only if something is missing); open
the owning skill for the stage from the stage map in
`../website-master/stages.md` and follow it (stages 2 and 5 also open
`../website-master/reference.md`; stage 3 adds `impeccable` when installed);
check its gate in `stages.md`; update `docs/progress.md` and append the ledger
line; auto-advance on a passing gate. Before stage 11 run
`../final-quality-gate/SKILL.md`.

### Delegation and stop rules

- Get `subagent-driven-development`, `dispatching-parallel-agents`, and
  `requesting-code-review` with `--stage delegation` before the first delegated
  stage. One fresh subagent per task, one writer per file, no nested
  implementers; give each the brief path, its one task, earlier interfaces,
  its report path, and constraints as file paths. Independent tasks in
  separate files may run together. Phase 2 rules are in `stages.md`.
- After each implementer run one reviewer pass with the brief, the report, and
  a diff: a spec verdict and a quality verdict; loop until clean or the
  recorded cap; write each ruling to the ledger.
- Mechanical reports (Stages 4, 7, 8, 10, 12) use the three headings from
  `../website-master/stages.md`. Stage 10 covers primary flows, 404 and 500,
  forms, and a mobile viewport on staging; a blocked status is not a pass.
- DNS changes, deploys, migrations, and secret rotation are irreversible: get
  explicit recorded approval before each one. Counsel or user sign-off comes
  before anything legal is published. Security and legal constraints override
  design and performance wishes.
- Release: the final gate's report must read PASS; stop again for release
  approval and never publish on your own. Then
  `../monitoring-maintenance/SKILL.md` with `observability-and-instrumentation`.
- Stop and ask only for: dependency install approval, brief approval, plan
  approval, a scope change that contradicts the brief, a gate that fails twice,
  an irreversible action, legal sign-off, release approval. Otherwise record
  the decision and continue. Never skip a gate, and never mark a stage done
  without its evidence file.

## Checklist

- [ ] Orchestrator read before the first stage ran
- [ ] Each stage's dependency check shown, decision recorded, limited stages named
- [ ] `docs/ledger.md` exists and every stage wrote its line
- [ ] `docs/progress.md` names the project type and per-stage depth
- [ ] Every stage ran from its owning skill file, never from memory
- [ ] Every stage has its output file and a measured gate result
- [ ] Approval recorded at brief, plan, legal, and release
- [ ] No stage marked done on opinion alone; nothing irreversible ran without approval

## Completion criteria

- `docs/progress.md` shows all 13 stages as done, skipped with a reason, or
  `blocked-manual` with manual checks spelled out.
- `docs/quality-gate.md` records a verdict; the user has a live site or an
  accepted written deferral; `docs/monitoring.md` has an owner and a calendar.
- No unresolved blocker is left unrecorded.

## Output

The stage outputs each skill owns, `docs/progress.md`, `docs/ledger.md`,
`docs/quality-gate.md`, and a short summary in the user's language listing each
stage with its evidence path.

## On failure

- Append the exact error and the lesson to `docs/ledger.md` before retrying.
- A failed gate retries once with the finding fixed; a second failure stops the
  run and asks the user, naming the gate and the finding.
- Without terminal, browser, network, or deploy access mark the stage
  `blocked-manual`, write the manual steps, and say so plainly. Never claim a
  check ran when it did not; never invent a metric, test result, or legal
  approval.
- Missing optional pack: record the fallback evidence and continue. Missing
  required pack without approval: stop that stage and name what is limited.
