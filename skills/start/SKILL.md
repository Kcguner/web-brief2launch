---
name: start
description: Use when the user wants the whole web-brief2launch pipeline run end to end in one session ("start the project", "run the full pipeline", "projeyi baştan sona yürüt", "13 aşamayı uygula"). Drives stages 0 to 12 by opening the owning skill at each stage, delegating the engineering stages to the external packs, enforcing every gate, and recording evidence. This skill wires the stages together and runs no stage itself; for one narrow stage use that stage's skill, and for a read-only check of an existing site use site-audit.
---

# Start — run the 13 stages in one session

## Purpose

Be the single entry that applies the whole workflow to a project. It is a
driver, not a stage skill: it decides which stage is next, opens the file that
owns that stage, hands the work to a subagent when the stage allows it, checks
the gate, writes the evidence, and moves on.

Never restate a stage's instructions here. Never invent a step a loaded skill
does not define. When this file and a stage skill disagree, the stage skill
wins, and `../website-master/stages.md` wins over both on stage order.

Supporting files: `../website-master/SKILL.md` (orchestrator contract),
`../website-master/stages.md` (stage map, depth by project type, progress
format, priority rules), `../website-master/ledger-rule.md` (ledger and safe work).

## Inputs

- The user's request, at any level of detail.
- An existing repository, site URL, brand assets, or analytics export, if any.
- Whether the user wants the full run or a named subset of stages.
- For a resumed project: `docs/progress.md` and `docs/ledger.md`.

## Steps

### 0. Preflight (do this yourself, never delegate)

1. Read `../website-master/SKILL.md` and `../website-master/stages.md`. Follow
   them; do not paraphrase them from memory.
2. Run the dependency bootstrap in report mode from the target project:
   `node <skill-folder>/scripts/bootstrap.mjs`. Show the missing packages and
   pinned commands, and ask for approval before installing. Without approval,
   continue and record which stages run in limited mode.
3. Create `docs/ledger.md` if absent, using the line format in
   `../website-master/ledger-rule.md`. A clean stage still writes one `no failures` line.
4. Create `docs/progress.md` with `Project type: <type>` and the per-stage depth
   column the type maps to. Formats are in `../website-master/stages.md`.
5. Announce the plan: the stage list, the depth per stage, and the approval
   points you will stop at. In the user's language.

### 1. Intake — stage 0

Open `../website-intake/SKILL.md`, with the external `brainstorming` skill for
open questions. Ask only its grouped questions. Write `docs/brief.md`.

Stop for explicit brief approval. Record the decision. Never plan without it.

### 2. Plan — stage 1

Delegate to one subagent with `writing-plans` and
`planning-and-task-breakdown`. It writes `docs/plan.md`: phases, tasks, owner
role, files, dependencies, and one measurable criterion per task. Stage 6 must
appear as an explicit task with its command and a zero-error criterion.

Check the plan against the stage gate yourself, then stop for approval.

### 3. Build — stages 2 to 5

Follow `subagent-driven-development`: one fresh subagent per task, no inherited
session history, one writer per file, no nested implementers. Give each one the
brief path, its single task, the interfaces from earlier tasks, its report path,
and the binding constraints as file paths, not pasted text.

Independent tasks in separate files may run together under
`dispatching-parallel-agents`. Never let two writers touch one file.

| Stage | Open | Writes |
|-------|------|--------|
| 2 Information architecture | `../website-master/reference.md` | `docs/ia.md` |
| 3 UI/UX design | `frontend-ui-engineering`, plus `impeccable` when installed | `docs/design.md`, `DESIGN.md` |
| 4 Frontend | `frontend-ui-engineering`, `incremental-implementation` | app, `docs/frontend-report.md` |
| 5 Backend and data | `api-and-interface-design`, `../website-master/reference.md` | `docs/data-model.md` |

After each implementer returns, run one reviewer pass with the brief, the
report, and a diff. Require a spec verdict and a quality verdict. Loop until
clean or the recorded cap, and write each ruling to the ledger.

Update `docs/progress.md` after every stage. Auto-advance on a passing gate.

### 4. Harden — stages 6 to 9

One subagent per stage, each owning only its own report file, each using the
three report headings from `../website-master/stages.md`.

- Stage 6 SEO — `../seo/SKILL.md` → `docs/seo-report.md`, `docs/seo-audit.json`
- Stage 7 Performance — `performance-optimization` → `docs/performance-report.md`
- Stage 8 Security — `security-and-hardening` → `docs/security-report.md`
- Stage 9 Legal — `../legal-compliance/SKILL.md` → `docs/legal-review.md`

Stop for counsel or user sign-off before anything legal is published. Security
and legal constraints override design and performance wishes.

### 5. Verify — stage 10

Delegate with `browser-testing-with-devtools` and `test-driven-development`.
Cover primary flows, 404 and 500, forms, and a mobile viewport on staging. Write
`docs/test-report.md`. A blocked status is not a pass.

### 6. Release — stage 11 and the release gate

Delegate with `ci-cd-and-automation` and `shipping-and-launch` to write
`docs/deployment.md`. DNS changes, deploys, migrations, and secret rotation are
irreversible: stop for explicit recorded approval before each one.

Then run `../final-quality-gate/SKILL.md` yourself. Its report must read PASS.
Stop again for release approval. Never publish on your own.

### 7. Operate — stage 12

Delegate with `../monitoring-maintenance/SKILL.md` and
`observability-and-instrumentation` to write `docs/monitoring.md`. Require
analytics, error tracking, an uptime check, one acknowledged test alert, a dated
backup restore test, and a monthly calendar with a named owner.

### 8. Stop rules

Stop and ask only for: dependency install approval; brief approval; plan
approval; a scope change that contradicts the brief; a gate that fails twice; an
irreversible action; legal sign-off; release approval. For everything else,
record the decision and continue. Never skip a gate, and never mark a stage done
without its evidence file.

## Checklist

- [ ] Both orchestrator files read before the first stage ran
- [ ] Dependency report shown, decision recorded, limited stages named
- [ ] `docs/ledger.md` exists and every stage wrote its line
- [ ] `docs/progress.md` names the project type and the per-stage depth
- [ ] Every stage ran from its owning skill file, never from memory
- [ ] Every stage has its output file and a measured gate result
- [ ] Approval recorded at brief, plan, legal, and release
- [ ] No stage marked done on opinion alone
- [ ] Nothing irreversible ran without recorded approval

## Completion criteria

- `docs/progress.md` shows all 13 stages as done, skipped with a reason, or
  `blocked-manual` with the manual checks spelled out.
- `docs/quality-gate.md` records a verdict.
- The user has either a live site or an accepted written deferral.
- `docs/monitoring.md` has an owner and a calendar.
- No unresolved blocker is left unrecorded.

## Output

`docs/brief.md`, `docs/plan.md`, `docs/progress.md`, `docs/ledger.md`, the stage
outputs each skill owns, `docs/quality-gate.md`, and a short summary in the
user's language that lists each stage with its evidence path.

## On failure

- Append the exact error and the lesson to `docs/ledger.md` before retrying.
- A failed gate retries once with the finding fixed. A second failure stops the
  run and asks the user, naming the gate and the finding.
- With no terminal, browser, network, or deploy access, mark the stage
  `blocked-manual`, write the manual steps, and say so plainly. Never claim a
  check ran when it did not, and never invent a metric, a test result, or a
  legal approval.
- Missing optional pack: record the fallback evidence and continue. Missing
  required pack without approval: stop that stage and name what is limited.
