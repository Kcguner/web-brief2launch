# Website Development Skill Set — universal entry

This repository contains a portable skill set for taking a website from idea to
launch and ongoing maintenance. It is Markdown skills plus optional Node.js
(>= 22) helper scripts under `skills/<name>/`. Nothing here depends on a
specific agent product, command syntax, or integration protocol.

## Request routing

For website or web app requests, use the website-master skill first.
To run the whole workflow in one session, use the start skill; it applies
stages 0 to 12 by opening the owning skill and enforcing each gate.
For read-only audits of an existing site or repository, use site-audit.

If skills are not auto-loaded, read the installed `website-master/SKILL.md`
first (`skills/website-master/SKILL.md` in a clone, then the skills directory for
your agent in the README compatibility table after a CLI install: `.agents/skills/`
for most agents, `.claude/skills/` for Claude Code), then the stage skill named
by the orchestrator.

## What is inside

- `skills/start/` — whole-run driver. Applies stages 0 to 12 in one session by
  opening the owning skill at each stage and enforcing every gate.
- `skills/website-master/` — orchestrator. Owns the 13-stage workflow, progress
  tracking, stage gates, and user approvals.
- `skills/website-intake/` — question bank that turns a request into
  `docs/brief.md`.
- `skills/site-audit/` — read-only audit of an existing site or repository;
  one severity-ranked report, fixes only after approval.
- `skills/seo/`, `skills/legal-compliance/`, `skills/monitoring-maintenance/` —
  web-specific stages that the dependency skill packs do not cover.
- `skills/final-quality-gate/` — the release gate. It reads every other output
  and produces one PASS / FAIL report.
- `README.md` — installation, dependency list, compatibility notes.

## How an agent should use this set

For a read-only audit of an existing site or repository (find gaps and
errors, no build or redesign), start with `skills/site-audit/SKILL.md`
instead of the orchestrator.

1. Read `skills/website-master/SKILL.md` first. It decides the current stage and
   names the skill file for that stage.
2. Open only the skill file for the current stage. Do not preload the whole set.
   If `stages.md` names no skill file for a stage, follow that row's reference
   instead: a `reference.md` section or an external skill.
3. Follow that skill's Steps and Checklist. Write the output file it names.
4. Return to `website-master` and check the stage completion criteria before
   moving on.
5. Run `skills/final-quality-gate/SKILL.md` before any release.

## If your agent does not auto-load skills

Read the files in this order and treat each one as active instructions for the
current task:

1. `skills/website-master/SKILL.md`
2. The stage skill named by the orchestrator
3. `skills/final-quality-gate/SKILL.md` before release

Never load two stage skills at once unless the orchestrator explicitly runs a
parallel phase. Keep the orchestrator's file as the source of truth for stage
order.

## Dependency skills

`website-master` delegates several engineering stages to external skill packs
instead of duplicating them. Those skills are referenced by name and repository,
never copied into this repo. See the dependency section of `README.md` for the
install commands and the verified skill folder names.

### Bootstrap per stage

Dependencies install per stage, so a request adds only the skills its stages
use. At the start of each stage run one dependency check:

1. Run `node <skill-folder>/scripts/bootstrap.mjs --stage <id>` with the working
   directory set to the target project; cwd determines install scope.
   `<skill-folder>` is the installed skill directory for the agent (see the
   README compatibility table). Stage ids and the skills each installs are in
   `skills/website-master/stages.md` §Bootstrap stages; `core` is the first-run
   set for stages 0-1. It only reports; it installs nothing.
2. Show the user the missing packages, the pinned commits, and the exact
   commands. Ask for approval.
3. On approval, run the same script with `--yes` added. It installs only the
   fixed list in that file, pinned to the commits written there, and only the
   skills the selected stage needs. It accepts no package source argument, and
   `--stage` can only select from that list. Without `--stage` the script covers
   every required skill.
4. Project scope is the default. Add `--global` only when the user asks for a
   user-wide install. Pass `--agent <id>` when the script reports none or several
   detected agents; never guess one.
5. On refusal or no network, continue the base flow. Record in `docs/progress.md`
   which stages run in limited mode and why.
6. Once per project, ask whether to add this line to the project's agent
   instruction file:
   `For website or web app requests, use the website-master skill first.`
   Never edit that file without approval; record the answer.

Exit codes: `0` all required packages present for the scope (a stage with no
external skill exits `0` immediately); `1` missing packages reported (report
mode exits `1` even when the target agent is still unknown), an install failed,
or an install could not be confirmed afterwards; `2` an install was requested
but the target agent is ambiguous, so pass `--agent <id>` (report-only mode
prints the detected list and exits `1` while required packages are missing,
`0` when none are), or Node.js is older than 22; `64` usage error, including an
unknown stage id.

The script never adds agent hooks, never edits agent configuration, and never
installs the optional `impeccable` package. Optional packages are reported with
their manual command.

If a required dependency skill is missing and the user does not want to install
it, tell the user which stage is limited and stop that stage. Do not imitate the
missing skill from memory.

## Language rules

- Skill files, code, commits, and file names: English.
- Reports, briefs, plans, and messages shown to the user: the user's language.
- Keep code, commands, paths, numbers, and error strings verbatim.

## Honesty rules

- If the agent has no terminal, browser, network, or deploy access, say so and
  give the user manual steps. Never claim a check ran when it did not.
- Every completion claim needs evidence: a command output, a report file, or a
  user confirmation.
- Do not invent metrics, test results, or legal approval.
