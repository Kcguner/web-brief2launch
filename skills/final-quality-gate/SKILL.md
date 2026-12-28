---
name: final-quality-gate
description: Use when the user directly asks for a final release readiness check or quality gate before publishing. Merges every prior stage output into one PASS/FAIL release report at docs/quality-gate.md and blocks release on any critical failure. For a full website build or redesign, use website-master first.
---

# Final Quality Gate

## Purpose

Be the single release decision: read every stage output, verify each criterion
independently, and produce one report, **PASS** or **FAIL**. Never trust a
stage's self-assessment; re-check the evidence. Last file in the set; nothing
ships without it. Supporting files: `checklist.md` (full release checklist).

## Inputs

Stage outputs from `../website-master/stages.md` plus `docs/progress.md`:
`docs/brief.md`, `docs/plan.md`, `docs/progress.md`, `docs/ia.md`,
`docs/design.md`, `docs/frontend-report.md`, `docs/data-model.md`,
`docs/seo-report.md`, `docs/seo-audit.json` (Stage 6 output),
`docs/performance-report.md`, `docs/security-report.md`, `docs/legal-review.md`,
`docs/test-report.md`, `docs/deployment.md`, `docs/monitoring.md`, and
`docs/ledger.md` (per `../website-master/ledger-rule.md`).
`docs/quality-gate.json` is this gate's own output, not an input.

Also: staging or production URL, deploy access, a runnable terminal. A missing
capability alone downgrades affected rows to `manual-required`, not FAIL. The
gate does not parse `## Open questions` in `docs/brief.md`; every item there
must be resolved or accepted in writing before release.

## Steps

1. Run the structural check from the user's project:
   `node <skill-folder>/scripts/gate.mjs --docs ./docs --out docs/quality-gate.json`.
   `<skill-folder>` is the installed `final-quality-gate` skill folder for your
   agent (e.g. `.agents/skills/final-quality-gate`; see the README compatibility
   table, or this folder in a clone). It reports missing files, empty outputs,
   and unresolved markers across `docs/**/*.md` (except `quality-gate.md` and
   `ledger.md`); any stage status other than `done` or `skip` with a recorded
   reason fails the structure. Exit codes: `1` structural FAIL or recorded
   release FAIL; `2` usage or write error; `3` structural PASS, no release
   verdict yet, so continue with the checklist. After step 8 replaces
   `PASS | FAIL` with the one verdict and re-runs it, the `Verdict:` line is
   read into `quality-gate.json` and a recorded PASS exits `0`. An unfilled
   `PASS | FAIL` template is not a verdict. When `quality-gate.md` records a
   verdict, the gate also checks the report body: the five template sections
   (`Blockers`, `Stage results`, `Accepted risks`, `Manual steps still open`,
   `Release approval`) must exist, and a PASS needs a recorded `Approved by:`
   value that is not `pending` or the unfilled placeholder. A missing section or
   a pending approval is a structural FAIL (exit `1`).
2. Load `checklist.md`; walk every item in order. Record `pass`, `fail`,
   `manual-required`, or `accepted-risk`.
3. Verify evidence, not prose: open each referenced report and confirm its
   number or artifact. A claim without an artifact is a `fail`.
4. Re-run live checks against the release candidate. For SEO run
   `node <skills-dir>/seo/scripts/audit.mjs --url <release-candidate> --out docs/seo-audit-release.json`
   (`<skills-dir>` is the installed skills root, e.g. `.agents/skills`). Read
   both `docs/seo-audit.json` and the fresh `docs/seo-audit-release.json`. The
   SEO row is `fail` if the stage artifact is missing or unreadable; if the
   fresh audit has any error-level finding, including `site.errors` (robots,
   sitemap, orphan pages, click depth); or if `site.noindexPages` lists a URL
   not recorded as intentionally noindexed in `docs/seo-report.md`. Title and
   description length warnings are fixed or accepted in writing there, not
   ignored. Attach both JSON paths. Without network, mark the row
   `manual-required` and give the exact command. Also re-check main-route status
   codes, security headers, robots and sitemap, mobile Core Web Vitals, and the
   primary conversion flow in a browser.
5. Legal: if `docs/legal-review.md` says counsel review is pending, the item is
   `fail` for regulated projects and `accepted-risk` only with the user's
   written acceptance.
6. Cross-stage contradictions (SEO says HTTPS but security reports mixed
   content; performance passes but testing shows a time-out; IA lists missing
   pages) make the item `fail`; name both reports.
7. Score: **PASS** = zero `fail`, every `manual-required` completed with
   recorded evidence, every `accepted-risk` accepted in writing (machine
   evidence or recorded user confirmation counts). **FAIL** = any `fail`, or a
   `manual-required` row without user confirmation.
8. Write `docs/quality-gate.md` in the user's language: verdict first, then
   blockers, full table, accepted risks, manual steps still open.
9. Present the verdict and ask for explicit release approval. Approval is
   separate from PASS: PASS means eligible, approval means go.
10. On FAIL, hand the blocker list to `../website-master/SKILL.md` and re-run
    this gate after the fixes.

## Checklist

Full list in `checklist.md`.

- [ ] Every required output exists and is non-empty; every stage in
      `docs/progress.md` is `done` or a recorded `skip`.
- [ ] SEO: zero errors on titles, descriptions, canonicals, H1s, social tags,
      and site-level checks; every `site.noindexPages` entry is intentional
      and recorded.
- [ ] Performance: mobile Lighthouse Performance ≥ 90, LCP < 2.5 s,
      CLS < 0.1, INP < 200 ms.
- [ ] Security: HTTPS and HSTS live, headers present, no critical or high
      dependency findings, secret scan clean, no secrets in repo, bundle, or
      error reports.
- [ ] Legal: required policy pages published and linked; counsel review
      recorded or risk explicitly accepted in writing.
- [ ] Testing: primary flows, forms, 404, 500, and mobile viewport verified on
      the release candidate; accessibility WCAG 2.1 AA spot check passes
      (keyboard, contrast, focus, alt text).
- [ ] Deployment: DNS and SSL verified, pipeline reproducible, rollback
      rehearsed and documented.
- [ ] Monitoring: uptime, errors, analytics, backup restore verified with an
      owner and a tested alert.
- [ ] No `TBD`, placeholder copy, or lorem ipsum in shipped pages; no
      cross-stage contradiction unexplained.
- [ ] User gave explicit release approval after reading the report.

## Completion criteria

- `docs/quality-gate.md` exists with a PASS or FAIL verdict, the five template
  sections, and a dated evidence reference per row; `docs/quality-gate.json`
  exists, and on PASS it records a named approver (never `pending`).
- On PASS: release eligibility stated, accepted risks listed with owner and
  expiry, user approval recorded.
- On FAIL: every blocker has a stage owner, a fix, and a re-check command.

## Output

- `docs/quality-gate.md` — the single release report
- `docs/quality-gate.json` — structured results
- `docs/seo-audit-release.json` — fresh audit from step 4 (evidence only;
  `gate.mjs` checks the Stage 6 `docs/seo-audit.json`)
- Blocker list handed to the orchestrator when the verdict is FAIL

```markdown
# Release Quality Gate

**Verdict: PASS | FAIL**  (generated <date>, commit <sha>)

## Blockers
## Stage results
| Stage | Output | Result | Evidence |
## Accepted risks
| Risk | Owner | Reason | Expiry |
## Manual steps still open
## Release approval
- Requested: <date>
- Approved by: <name / pending>
```

## On failure

- Required output missing: FAIL with the file name and owning stage; do not
  reconstruct the work here.
- File without evidence: FAIL; ask the stage for command output, a screenshot,
  or a metric.
- Live checks impossible: mark those rows `manual-required`, list exact steps,
  and never return PASS until the user reports evidence.
- User asks to skip a blocker: record `accepted-risk` only with a written
  reason and an owner. Never silently downgrade a security, legal, or data-loss
  blocker.
- Contradictory evidence between stages: FAIL the item, name both reports, ask
  for one authoritative re-check.
- This file was modified to make a failing site pass: a process violation;
  report it and restore the criteria from version control.
- Record failures and lessons in `docs/ledger.md` per `../website-master/ledger-rule.md`.
  A missing ledger entry for a known failed gate is a process gap worth noting.
