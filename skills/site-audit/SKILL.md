---
name: site-audit
description: Use when the user asks to audit an existing website or repository for missing pieces and errors without building or redesigning it (e.g. "site audit", "audit this site", "check my site for problems", "site denetimi", "eksik ve hataları bul", "sitemde neler eksik"). Read-only; runs the SEO audit script plus a quick technical sweep and writes one severity-ranked report; fixes start only after explicit approval. For a full build, redesign, or relaunch, use website-master first.
---

# Site Audit

## Purpose

Find gaps and errors in an existing site or repository without building or
redesigning it. Produce `docs/site-audit.md`: one severity-ranked report with
evidence for every finding. A router: it runs the stage skills' checks and
collects results; it never reimplements their rules and never modifies project
source files.

## Inputs

- Repository path, live URL, or both (both is best: URL for live checks, repo
  for source-level findings).
- A runnable terminal; a browser is optional and only adds the console check.
- No brief needed. For fixes, a redesign, or a relaunch, hand off to
  `../website-master/SKILL.md` after the report is approved.

## Steps

1. **Confirm the target.** Record repository path, URL, and mode (url, dir,
   both) in the report header. Write only under `docs/`; treat source files as
   read-only. Create `docs/ledger.md` per `../website-master/ledger-rule.md`.
2. **Identify stack and build.** Read `package.json` scripts and framework
   config. Repo-only target without built HTML: run the project's own build
   (build artifacts are the only allowed side effect). A failing build is an
   error finding, not something to fix here.
3. **SEO, full depth.** Run
   `node <skills-dir>/seo/scripts/audit.mjs --url <site> --out docs/seo-audit.json`
   (prefer the live URL; without network use `--dir <build-dir>`). Then follow
   the manual steps in `../seo/SKILL.md` (JavaScript-off check, keyword data or
   assumption labels, schema validation, heading and link review); its rules
   stay the single source of truth. Copy findings into the report, do not
   restate rules.
4. **Security headers (live URL only).** `curl -sI <url>`: check the
   HTTP-to-HTTPS redirect, HSTS, Content-Security-Policy,
   `X-Content-Type-Options`, `Referrer-Policy`, frame protection against
   `../final-quality-gate/checklist.md` §4. Without a URL, list the command as
   a manual step.
5. **Dependencies.** With a lockfile run `npm audit --omit=dev` (or the
   package-manager equivalent); critical or high findings are errors. Without
   a lockfile, record the check as not performed.
6. **Links and structure.** From `site.linkGraph` (url mode) or a manual spot
   check (dir mode): orphan pages, broken internal links, click-depth. Check
   the 404 page: request a nonexistent URL (live) or confirm a 404 template
   (dir).
7. **Console check (optional).** With a browser, open home page and one nested
   page and record console errors; without one, mark not performed and do not
   claim it ran.
8. **Write `docs/site-audit.md`** in the user's language: target and mode,
   findings by severity (error, warning, info) with evidence path or command
   output, a "not performed" list with reasons and exact manual steps, and a
   suggested fix order. Apply no fixes.
9. **Record the ledger**: failures and lessons, or a no-failures line.
10. **Ask for the fix decision.** Fix now (direct fixes or handoff to
    `../website-master/SKILL.md`), or stop at the report. Fixes start only
    after explicit approval; record the decision in the report.

## Checklist

- [ ] `docs/site-audit.md` exists; every finding has a severity and evidence.
- [ ] SEO audit ran and `docs/seo-audit.json` exists, or the reason it could
      not run is recorded.
- [ ] Keyword claims cite a data source or carry the assumption label.
- [ ] Every check ran with evidence or is listed as not performed with a
      reason and a manual step (live-only checks included).
- [ ] No project source file changed (confirm with the repo status command in
      a git checkout); only `docs/` outputs were written.
- [ ] `docs/ledger.md` updated; fix decision (approved, declined, deferred)
      recorded.

## Completion criteria

- `docs/site-audit.md` exists with severity-tagged findings and evidence, or a
  no-findings result naming every check that ran.
- `docs/seo-audit.json` exists, or the SEO step is `blocked-manual` with exact
  commands for the user.
- No source file changed; the user received the report and the fix decision is
  recorded.

## Output

- `docs/site-audit.md`; `docs/seo-audit.json` (from the SEO audit script);
  `docs/ledger.md` entries.

## On failure

- Build fails: record the error verbatim, continue source-level checks, do not
  fix the build without approval.
- No network: run the SEO audit with `--dir`; list live-only checks (headers,
  redirects, HTTP statuses) as manual steps.
- Site behind auth or CDN block: ask for a staging URL or bypass token; never
  report a false pass.
- No terminal: give exact commands, mark affected checks `blocked-manual`.
- Record failures and lessons in `docs/ledger.md` per `../website-master/ledger-rule.md`.
