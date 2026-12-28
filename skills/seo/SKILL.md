---
name: seo
description: Use when the user directly asks for an SEO audit or SEO improvements (titles, meta, sitemap, robots, canonical, Schema.org, Open Graph, Twitter Cards). For a full website build or redesign, use website-master first.
---

# SEO

## Purpose

Make the site crawlable, indexable, and correctly represented in search
results and social previews. Produce `docs/seo-report.md` with evidence for
every claim. Supporting files: `checklist.md` (full audit list),
`reference.md` (snippets), `scripts/audit.mjs` (automated checks).

## Inputs

- Site URL (staging or production) or repository with built HTML.
- `docs/brief.md` (target keywords, audience); `docs/ia.md` (URL scheme, pages).
- A terminal; without one, hand the user the manual steps.

## Steps

1. Run
   `node <skill-folder>/scripts/audit.mjs --url https://example.com --out docs/seo-audit.json`
   from the user's project (`<skill-folder>` is the installed seo skill folder,
   e.g. `.agents/skills/seo`, or this folder in a clone). Without network use
   `--dir ./dist --out docs/seo-audit.json`: parses `robots.txt` and
   `sitemap.xml` at the build root, file checks only, no HTTP status/redirects.
2. Read the JSON; list every page with a missing or duplicated title,
   description, canonical, H1, or Open Graph tag. **JavaScript-off check:** the
   audit reads raw HTML, never runs JavaScript. On the home page and one nested
   page, the raw HTML must hold the primary content, one H1, and the main
   navigation links; with a browser, save a rendered-DOM snapshot and compare.
   A shell is a `csr-rendering` finding (attach both artifacts); recommend SSR,
   SSG, or prerendering for indexable routes, never a no-JS fallback. Raw HTML
   with no `<a href>` is a crawl finding even if a rendered menu exists.
3. Ground keyword and search-gap analysis in real data: ask for a CSV export
   from Google Search Console (Performance), Google Trends, or analytics;
   console access is not required. Label every keyword, volume, or competition
   claim without a source `assumption — not verified with data` in
   `docs/seo-report.md`; never invent volumes. With no data, label the whole
   analysis as assumption and list obtaining the export as a manual step.
4. Headings: one H1 per page, no skipped levels, structure not styling.
5. `robots.txt`: allows intended crawling, blocks admin and search-result
   pages, links the sitemap. The AI-crawler policy (GPTBot, ClaudeBot,
   PerplexityBot, Google-Extended) is a recorded, deliberate user decision
   (allow or block, with a reason in `docs/seo-report.md`), never a silent
   default; see `reference.md`. Check Googlebot's own group, not only
   `User-agent: *` (`site.robots.googlebotAllowed`, `site.robots.aiAccess`); a
   Googlebot-only `Disallow: /` is an error even if the wildcard allows all.
6. `sitemap.xml`: valid XML, canonical 200 URLs only, no redirects or 404s,
   listed in `robots.txt`. The audit follows sitemap URLs and records
   `site.sitemap.verified`; if the crawl truncated, raise `--max` or spot-check.
   A redirecting sitemap URL is a finding: list the final canonical URL.
   `--dir` matches URLs against build files (`sitemap-url-not-found`).
7. Canonicals: one per page, absolute, self-referencing unless a real duplicate
   exists.
8. Schema.org JSON-LD: `Organization` or `LocalBusiness` on home, `WebSite`
   with `SearchAction` if search exists, `Article` on posts, `Product` + `Offer`
   on product pages, `BreadcrumbList` on nested pages. Validate with a
   rich-results tool and record the result.
9. Open Graph and Twitter Card tags on every shareable page; image ≥ 1200×630.
10. Indexability: no accidental `noindex`, no `Disallow: /`, no soft 404s.
    Record every intentionally noindexed URL in `docs/seo-report.md`; the
    release gate compares `site.noindexPages` against that list.
11. Internal linking: no orphans, descriptive anchors, click-depth ≤ 3. In
    `--url` mode read `site.linkGraph` (`orphans`, `inbound`, `depth`,
    `navOnlyPages`); if `complete` is false, raise `--max` or mark partial.
    Navigation/footer links count apart from in-content links
    (`contextualInbound`): a footer-only page still needs a contextual link
    where content supports it. In `--dir` mode check links manually.
12. `lang` set; `hreflang` pairs reciprocal and `x-default` included when
    multi-language.
13. Redirects: one hop, 301 to the final canonical URL, HTTPS, normalized
    host. The audit records followed chains (`redirects`); more than one hop is
    an error, 302/307 on a permanent move is a warning.
14. Write `docs/seo-report.md` in the user's language: findings by severity,
    the fix for each, the evidence path.

## Checklist

- [ ] Keyword and volume claims cite data or carry the
      `assumption — not verified with data` label.
- [ ] Unique title (≤ 60 chars) and meta description (≤ 155 chars) per page.
- [ ] One H1 per page; no skipped heading levels.
- [ ] JS-off view: raw HTML has primary content, one H1, navigation links; CSR
      findings carry raw and rendered evidence.
- [ ] `robots.txt` valid, links the sitemap, does not block the site.
- [ ] `sitemap.xml` valid, canonical URLs only, referenced in `robots.txt`.
- [ ] Canonicals self-referencing where appropriate; JSON-LD present and
      validates without errors.
- [ ] Open Graph (`og:title`, `og:description`, `og:image`, `og:url`, `og:type`)
      and Twitter Card (`twitter:card`, `twitter:title`, `twitter:description`,
      `twitter:image`) tags complete.
- [ ] No unintended `noindex` or crawl blocks; image `alt` present, descriptive.
- [ ] Internal links: no orphans, descriptive anchors.
- [ ] `lang` set; `hreflang` reciprocal if multilingual.
- [ ] Redirects: single-hop 301s to canonical URLs.

## Completion criteria

- `docs/seo-report.md` exists with severity-tagged findings and evidence.
- Automated audit: zero errors, including `site.errors`, for title, description,
  canonical, H1, and Open Graph on every crawled page; errors on an
  intentionally noindexed page need a written reason in `docs/seo-report.md`.
- `sitemap.xml` and `robots.txt` return HTTP 200 and are mutually consistent;
  Schema.org validation returns zero errors on existing templates.
- Every critical finding is fixed or explicitly accepted by the user in writing.

## Output

- `docs/seo-report.md`
- `docs/seo-audit.json` (machine-readable audit result)
- Fixed source files where the issue was code-level

## On failure

- No network: run with `--dir` on the build output; list live-only checks
  (redirects, HTTP status, live robots/sitemap) as manual steps.
- No build directory: give the checklist and exact commands; mark the stage
  `blocked-manual`.
- Site behind auth or CDN block: ask for a bypass token or staging URL; never
  report a false pass.
- Schema validator unreachable: check JSON syntax with `scripts/audit.mjs`
  (`JSON.parse` only); label structural and online validation not performed.
- Client-rendered site seen as an empty shell: report it, save raw and rendered
  artifacts, re-run against a rendered snapshot; never ship a CSR-only
  indexable route without SSR, SSG, or prerendering.
- Record failures and lessons in `docs/ledger.md` per `../website-master/ledger-rule.md`.
