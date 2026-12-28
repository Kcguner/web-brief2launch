---
name: monitoring-maintenance
description: Use when the user directly asks for post-launch monitoring, analytics, error tracking, uptime checks, or a maintenance calendar. Produces docs/monitoring.md. For a full website build or redesign, use website-master first.
---

# Monitoring & Maintenance

## Purpose

Know when the site is broken, slow, or losing traffic; keep it healthy with a
repeatable monthly routine. Produce `docs/monitoring.md` and a maintenance
calendar the user owns. Supporting files: `checklist.md` (monthly and
quarterly routines).

## Inputs

- Production URL and hosting account access.
- `docs/brief.md` (success metric); `docs/deployment.md` (environments,
  rollback procedure).
- The user's budget and privacy constraints.

## Steps

1. **Analytics.** One tool: privacy-friendly when the brief needs consent-light
   tracking, else the user's existing tool. Define events for the primary
   action and the two secondary actions; verify data in real time.
2. **Error tracking.** Client runtime errors and server error logs where a
   backend exists; group by release version. Alert on a new error type and on
   an error-rate spike.
3. **Uptime.** External check on home page and primary conversion path, every
   1–5 minutes, from at least two regions; set alert channels. Status page only
   for SLA-bearing users.
4. **Performance watch.** Real-user Core Web Vitals reporting, or a weekly
   synthetic check. Record LCP, CLS, INP thresholds from the performance report.
5. **SEO watch.** Verify the site in Google Search Console or equivalent.
   Record a launch baseline (clicks, impressions, indexed pages for the first
   available period) in `docs/monitoring.md`. Within one week of each
   production deploy check index coverage of changed URLs and sitemap errors;
   monthly compare with the baseline and track target queries. A CSV export or
   manual console reading suffices, no API access needed. Without tool access
   mark this `blocked-manual` with exact steps: add the property, verify
   ownership, submit the sitemap URL, read Performance and Page indexing.
6. **Security watch.** Dependency alerts, certificate-expiry alerts, monthly
   secret scan.
7. **Backups.** Confirm schedule, retention, restore-test date; record the last
   successful restore.
8. **Maintenance calendar.** Monthly: dependency updates, backup restore test,
   broken-link scan, analytics review, error review, certificate and domain
   expiry, content freshness. Quarterly: accessibility spot check, performance
   re-audit, security review, cost review.
9. **Runbooks.** Short procedures: site down, certificate expired, deploy
   rollback, spam or abuse, data breach first response.
10. **Ownership.** Name the owner of each alert and the escalation path; no
    owner means monitoring is decoration.

## Checklist

- [ ] One analytics tool installed; primary conversion event verified.
- [ ] Error tracking captures client and server errors with release tags.
- [ ] Uptime check on home and conversion path, two regions, alert tested.
- [ ] Certificate and domain expiry alerts; dependency vulnerability alerts.
- [ ] Real-user or weekly synthetic Core Web Vitals tracking live.
- [ ] Backups scheduled; restore test performed and dated.
- [ ] Monthly calendar with owners written; quarterly items scheduled.
- [ ] Runbooks for the five common incidents; alert routing tested end to end
      (a real notification was received).
- [ ] Privacy review: analytics respects consent settings.

## Completion criteria

- `docs/monitoring.md` names tool, owner, and alert channel for analytics,
  errors, uptime, performance, security, and backups.
- A test alert was delivered to a human and acknowledged.
- A restore from backup succeeded on a non-production environment, dated.
- The monthly calendar covers the next three months with owners.
- The search property is verified and the launch baseline recorded in
  `docs/monitoring.md`, or the item is `blocked-manual` with exact console
  steps.
- No monitoring item depends on a tool the user has not authorized.

## Output

- `docs/monitoring.md`; `docs/runbooks/*.md`; configuration in the chosen tools.

## On failure

- No budget for paid monitoring: propose free tiers and local alternatives,
  state their limits (retention, regions, alert delay).
- No hosting or DNS access: give exact checks, mark the stage `blocked-manual`;
  do not claim alerts are live.
- Analytics blocked by consent settings: confirm this is intended, record the
  measurement gap; never bypass consent to collect data.
- Restore test impossible: record why, escalate as a launch risk, keep the
  backup policy unverified.
- Alert delivery untestable: leave the item open and name who will confirm it.
- Record failures and lessons in `docs/ledger.md` per `../website-master/ledger-rule.md`.
