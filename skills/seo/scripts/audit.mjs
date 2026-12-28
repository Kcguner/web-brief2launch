#!/usr/bin/env node
// SEO audit. No dependencies. Node.js >= 22 (uses global fetch).
//
// Usage (run from any directory; <skill-folder> is where this skill is installed,
// for example .agents/skills/seo):
//   node <skill-folder>/scripts/audit.mjs --url https://example.com --out docs/seo-audit.json
//   node <skill-folder>/scripts/audit.mjs --dir ./dist --out docs/seo-audit.json
//   node <skill-folder>/scripts/audit.mjs --url https://example.com --max 25
//
// Checks per page: title, meta description, canonical (count and absolute),
// H1 count, heading order, lang, Open Graph (incl. image size), Twitter Card,
// JSON-LD parse. Site-level: robots.txt, sitemap.xml, duplicate titles.
// In --dir mode robots.txt and sitemap.xml are parsed as files at the build
// root; HTTP status and redirect checks remain live-only (--url).
// Discovery: home page links plus sitemap.xml URLs, then breadth-first through
// discovered same-origin links up to --max pages. Redirects are followed
// manually and every hop is re-checked against the private-host blocklist.
// In --url mode the crawl also builds an internal-link graph (site.linkGraph):
// inbound counts, contextual vs navigation/footer links, click depth from the
// home page, orphan pages, and navigation-only pages. Orphan and depth errors
// are raised only when the crawl completed within --max.
// Writes JSON and prints a summary. Exit 1 if errors exist.

import { readFile, writeFile, readdir, mkdir, rename, unlink } from "node:fs/promises";
import { lookup } from "node:dns/promises";
import { join, extname, dirname, relative, resolve } from "node:path";

if (Number(process.versions.node.split(".")[0]) < 22) {
  console.error(`Node.js 22 or newer is required (found ${process.versions.node}).`);
  process.exit(2);
}

const args = process.argv.slice(2);

if (args.includes("--help") || args.includes("-h")) {
  console.log(`Usage: node <skill-folder>/scripts/audit.mjs --url <site> | --dir <build-dir> [options]

Options:
  --url <site>       Audit a live site (http: or https:). Reads robots.txt and
                     sitemap.xml, seeds discovery from both, then crawls
                     same-origin pages breadth-first. Redirects are followed
                     manually; every hop is re-checked against the blocklist.
  --dir <build-dir>  Audit HTML files in a local directory instead. Also parses
                     robots.txt and sitemap.xml at the directory root; HTTP
                     status and redirect checks stay live-only (--url).
  --out <file>       Report path. Default: seo-audit.json (in --dir mode it is
                     resolved next to <build-dir>; otherwise in the current dir).
  --max <N>          Maximum pages to audit (default 30).
  --allow-private    Allow localhost, loopback, link-local and private IPv4/IPv6
                     targets, including names that resolve to private addresses.
                     Off by default to block SSRF.

Checks title, meta description, canonical, H1, heading order, lang, Open Graph,
Twitter Card, and JSON-LD per page. Checks robots.txt and sitemap.xml in both
modes (as files in --dir mode), and computes an internal-link graph
(site.linkGraph): inbound
and contextual inbound counts, click depth, orphan pages, deep pages, and
pages linked only from navigation/footer. --dir mode has no link graph.
Writes a JSON report. Exit 1 if errors exist, 2 on bad usage.
Requires Node.js >= 22. Runnable from any directory.`);
  process.exit(0);
}

if (typeof fetch !== "function") {
  console.error("This script needs global fetch. Install Node.js 22 or newer.");
  process.exit(2);
}

// A flag needs a value that is present and does not look like another flag.
function arg(name, fallback = null) {
  const i = args.indexOf(name);
  if (i < 0) return fallback;
  const value = args[i + 1];
  if (value === undefined || value.startsWith("-")) {
    console.error(`Missing value for ${name}. Pass it as ${name} <value>.`);
    process.exit(2);
  }
  return value;
}

const urlArg = arg("--url");
const dirArg = arg("--dir");
const outGiven = args.includes("--out");
const outArg = outGiven ? arg("--out") : null;
const maxRaw = Number(arg("--max", "30"));
const allowPrivate = args.includes("--allow-private");

if (urlArg && dirArg) {
  console.error("Use either --url or --dir, not both.");
  process.exit(2);
}
if (!urlArg && !dirArg) {
  console.error("Usage: node <skill-folder>/scripts/audit.mjs --url <site> | --dir <build-dir> [options]");
  console.error("Run with --help for the option list.");
  process.exit(2);
}
if (!Number.isFinite(maxRaw) || maxRaw < 1) {
  console.error(`Invalid --max value: ${arg("--max", "")}. Use a positive number.`);
  process.exit(2);
}
const maxPages = Math.floor(maxRaw);

function ipv4Parts(host) {
  // Accept decimal, octal (leading 0) and hex (0x) forms, dotted or single
  // integer, so "0177.0.0.1" cannot slip past as a public-looking name.
  const parsePart = (p) => (/^0x/i.test(p) ? parseInt(p, 16) : /^0[0-7]+$/.test(p) ? parseInt(p, 8) : Number(p));
  const part = "(?:0x[0-9a-f]+|0[0-7]+|[0-9]+)";
  const dotted = host.match(new RegExp(`^(${part})\\.(${part})\\.(${part})\\.(${part})$`, "i"));
  if (dotted) {
    const parts = dotted.slice(1).map(parsePart);
    return parts.every((n) => Number.isFinite(n) && n >= 0 && n <= 255) ? parts : null;
  }
  const single = host.match(/^(?:0x([0-9a-f]+)|0([0-7]+)|\d+)$/i);
  if (single) {
    const n = single[1] ? parseInt(single[1], 16) : single[2] ? parseInt(single[2], 8) : Number(host);
    if (Number.isFinite(n) && n >= 0 && n <= 0xffffffff) {
      return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
    }
  }
  return null;
}

// True for loopback, link-local, private, documentation and multicast hosts.
function isPrivateHost(hostname) {
  let host = hostname.toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  if (!host) return true;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;

  const v4 = ipv4Parts(host);
  if (v4) {
    const [a, b] = v4;
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 0 || b === 168)) ||
      (a === 198 && (b === 18 || b === 19 || b === 51)) ||
      (a === 203 && b === 0) ||
      a >= 224
    );
  }

  if (host.includes(":")) {
    const mapped = host.match(/^(?:::ffff:|0:0:0:0:0:ffff:)(.+)$/);
    if (mapped) {
      const inner = ipv4Parts(mapped[1]);
      if (inner) return isPrivateHost(inner.join("."));
      const hex = mapped[1].match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
      if (hex) {
        const hi = parseInt(hex[1], 16);
        const lo = parseInt(hex[2], 16);
        return isPrivateHost(`${(hi >>> 8) & 255}.${hi & 255}.${(lo >>> 8) & 255}.${lo & 255}`);
      }
    }
    if (host === "::1" || host === "::") return true;
    if (/^f[cd][0-9a-f]{0,2}:/.test(host)) return true;
    if (/^fe[89ab][0-9a-f]?:/.test(host)) return true;
  }
  return false;
}

// Best-effort DNS pre-check: a public-looking name that resolves to a private
// address is refused. This narrows DNS-rebinding exposure but cannot close the
// resolve-then-fetch race entirely without a custom connector.
async function assertResolvesPublic(hostname) {
  if (allowPrivate) return;
  let addresses;
  try { addresses = await lookup(hostname, { all: true }); }
  catch { return; } // fetch will surface the resolution error itself
  for (const { address } of addresses) {
    if (isPrivateHost(address)) {
      throw new Error(`Host "${hostname}" resolves to private address ${address}. Pass --allow-private to override.`);
    }
  }
}

if (urlArg) {
  let parsed = null;
  try { parsed = new URL(urlArg); }
  catch { parsed = null; }
  if (!parsed) {
    console.error(`Invalid --url value: ${urlArg}. Provide an absolute URL such as https://example.com.`);
    process.exit(2);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    console.error(`Unsupported URL scheme "${parsed.protocol}" in --url. Only http: and https: are accepted.`);
    process.exit(2);
  }
  if (!parsed.hostname) {
    console.error(`Invalid --url value: ${urlArg}. A host name is required.`);
    process.exit(2);
  }
  if (!allowPrivate && isPrivateHost(parsed.hostname)) {
    console.error(`Refusing to audit private or loopback host "${parsed.hostname}". Pass --allow-private to override.`);
    process.exit(2);
  }
  try { await assertResolvesPublic(parsed.hostname); }
  catch (e) { console.error(e.message); process.exit(2); }
}

const results = { generatedAt: new Date().toISOString(), mode: null, pages: [], site: {}, errors: 0, warnings: 0 };
const titleIndex = new Map();
results.site.errors = [];
results.site.warnings = [];

function addSiteError(rule, detail) {
  results.errors++;
  results.site.errors.push({ rule, detail });
}

function addSiteWarning(rule, detail) {
  results.warnings++;
  results.site.warnings.push({ rule, detail });
}

function stripTags(html) {
  return html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

// Reads one attribute value from a tag. Accepts double-quoted, single-quoted
// and unquoted HTML5 values.
function attrValue(tag, name) {
  const safe = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?:^|\\s)${safe}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\`]+))`, "i");
  const m = tag.match(re);
  if (!m) return null;
  return (m[1] ?? m[2] ?? m[3] ?? "").trim();
}

function metaTags(html) {
  return [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
}
function metas(html, key, attr = "name") {
  const wanted = key.toLowerCase();
  return metaTags(html)
    .filter((tag) => (attrValue(tag, attr) || "").toLowerCase() === wanted)
    .map((tag) => attrValue(tag, "content") ?? "");
}
function meta(html, key, attr = "name") {
  const all = metas(html, key, attr);
  return all.length ? all[0] : null;
}
function links(html, rel) {
  const wanted = rel.toLowerCase();
  return [...html.matchAll(/<link\b[^>]*>/gi)]
    .filter((m) => (attrValue(m[0], "rel") || "").toLowerCase().split(/\s+/).includes(wanted))
    .map((m) => attrValue(m[0], "href") ?? "");
}

function auditHtml(html, pageUrl, status = 200, xRobots = "") {
  const entry = { url: pageUrl, findings: [], status };
  results.pages.push(entry);
  const push = (level, rule, detail) => {
    entry.findings.push({ level, rule, detail });
    if (level === "error") results.errors++;
    else if (level === "warning") results.warnings++;
  };

  if (status >= 400) push("error", "http-status", `Page returned ${status}.`);

  const title = (html.match(/<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/i) || [])[1];
  if (!title) push("error", "title-missing", "No <title> element.");
  else {
    const t = title.trim();
    if (t.length > 60) push("warning", "title-long", `Title is ${t.length} chars (aim <= 60).`);
    else if (t.length < 15) push("warning", "title-short", `Title is ${t.length} chars.`);
    const key = t.toLowerCase();
    if (key && titleIndex.has(key)) push("error", "title-duplicate", `Same title as ${titleIndex.get(key)}.`);
    else if (key) titleIndex.set(key, pageUrl);
  }

  const desc = meta(html, "description");
  if (!desc) push("error", "meta-description-missing", "No meta description.");
  else if (desc.length > 155) push("warning", "meta-description-long", `Description is ${desc.length} chars (aim <= 155).`);

  const canonList = links(html, "canonical");
  if (canonList.length === 0) push("error", "canonical-missing", "No canonical link.");
  if (canonList.length > 1) push("error", "canonical-multiple", `${canonList.length} canonical links.`);
  for (const c of canonList) {
    if (!/^https?:\/\//i.test(c)) push("error", "canonical-relative", `Canonical is not absolute: ${c}`);
  }

  const h1s = html.match(/<h1[\s>]/gi) || [];
  if (h1s.length === 0) push("error", "h1-missing", "No H1.");
  if (h1s.length > 1) push("error", "h1-multiple", `${h1s.length} H1 elements.`);

  const order = [...html.matchAll(/<h([1-6])[\s>]/gi)].map((m) => Number(m[1]));
  let prev = 0;
  for (const level of order) {
    if (prev && level > prev + 1) push("warning", "heading-skip", `Heading jumps H${prev} -> H${level}.`);
    prev = level;
  }

  const lang = (html.match(/<html[^>]*\blang=["']([^"']+)["']/i) || [])[1];
  if (!lang) push("error", "lang-missing", "No lang attribute on <html>.");

  for (const k of ["og:title", "og:description", "og:image", "og:url", "og:type"]) {
    if (!meta(html, k, "property")) push("error", "og-missing", `Missing ${k}.`);
  }
  const ogImage = meta(html, "og:image", "property");
  if (ogImage && !/^https?:\/\//i.test(ogImage)) push("error", "og-image-relative", "og:image must be absolute.");
  const ogWRaw = meta(html, "og:image:width", "property");
  const ogHRaw = meta(html, "og:image:height", "property");
  if (ogWRaw && ogHRaw) {
    const ogW = Number(ogWRaw);
    const ogH = Number(ogHRaw);
    if (Number.isFinite(ogW) && Number.isFinite(ogH) && (ogW < 1200 || ogH < 630)) {
      push("warning", "og-image-small", `og:image is ${ogW}x${ogH}; aim for at least 1200x630.`);
    }
  }

  for (const k of ["twitter:card", "twitter:title", "twitter:description", "twitter:image"]) {
    if (!meta(html, k)) push("error", "twitter-missing", `Missing ${k}.`);
  }

  const ld = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)];
  if (ld.length === 0) push("warning", "jsonld-missing", "No JSON-LD structured data.");
  for (const [i, m] of ld.entries()) {
    try { JSON.parse(m[1]); }
    catch (e) { push("error", "jsonld-invalid", `Block ${i + 1} does not parse: ${e.message}`); }
  }

  // Read name/content regardless of attribute order and accept "none".
  const robotDirectives = [...metas(html, "robots"), ...metas(html, "googlebot"), xRobots];
  const noindex = robotDirectives.some((content) => {
    const value = content.toLowerCase();
    return /\bnoindex\b/.test(value) || /\bnone\b/.test(value);
  });
  if (noindex) {
    push("warning", "noindex", "Page or response declares noindex.");
    entry.noindex = true;
  }

  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
  const noAlt = imgs.filter((t) => !/\balt=/.test(t)).length;
  if (noAlt) push("warning", "img-alt-missing", `${noAlt} of ${imgs.length} images lack alt.`);

  const body = stripTags(html.replace(/<head[\s\S]*?<\/head>/i, ""));
  if (body.length < 200) push("warning", "thin-content", `Raw HTML text is ${body.length} chars.`);
  const rawAnchors = (html.match(/<a\b[^>]*?\bhref\s*=/gi) || []).length;
  if (rawAnchors === 0) {
    push("warning", "no-raw-links", "No <a href> links in the raw HTML; a JavaScript-rendered menu is invisible to crawlers.");
  }
  return entry;
}

function recordRedirects(entry, redirects) {
  if (!redirects?.length) return;
  entry.redirects = redirects;
  if (redirects.length > 1) {
    entry.findings.push({ level: "error", rule: "redirect-multi-hop", detail: `Page redirects ${redirects.length} times.` });
    results.errors++;
  }
  if (redirects.some((r) => r.status !== 301 && r.status !== 308)) {
    entry.findings.push({ level: "warning", rule: "redirect-not-permanent", detail: "Temporary redirect; use 301 or 308 for a permanent move." });
    results.warnings++;
  }
}

const MAX_BYTES = 2 * 1024 * 1024;
const CONCURRENCY = 4;

async function readLimited(res, limit) {
  if (!res.body) {
    const text = await res.text();
    return { text: text.slice(0, limit), truncated: false };
  }
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  let truncated = false;
  for (;;) {
    const step = await reader.read();
    if (step.done) break;
    const chunk = step.value;
    total += chunk.byteLength;
    if (total > limit) {
      const keep = chunk.byteLength - (total - limit);
      if (keep > 0) chunks.push(chunk.subarray(0, keep));
      truncated = true;
      try { await reader.cancel(); } catch { /* ignore */ }
      break;
    }
    chunks.push(chunk);
  }
  const buf = Buffer.concat(chunks.map((c) => Buffer.from(c.buffer, c.byteOffset, c.byteLength)));
  return { text: buf.toString("utf8"), truncated };
}

// htmlOnly gates on content-type so only HTML pages are parsed. robots.txt and
// sitemap.xml calls pass htmlOnly: false. Redirects are followed manually so
// every hop re-runs the scheme and private-host checks; fetch's own "follow"
// would jump to a redirect target unchecked (SSRF).
const MAX_REDIRECTS = 5;
const REDIRECT_CODES = new Set([301, 302, 303, 307, 308]);

async function fetchText(url, { timeoutMs = 20000, htmlOnly = false, maxBytes = MAX_BYTES } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    let current = url;
    const redirects = [];
    for (let hop = 0; ; hop += 1) {
      const res = await fetch(current, { redirect: "manual", signal: ctrl.signal, headers: { "user-agent": "webmaster-skill-seo-audit/0.1" } });
      if (REDIRECT_CODES.has(res.status)) {
        const location = res.headers.get("location");
        try { await res.body?.cancel(); } catch { /* ignore */ }
        if (!location) {
          return { status: res.status, url: current, contentType: "", xRobots: res.headers.get("x-robots-tag") || "", text: "", truncated: false, skipped: false, redirects };
        }
        if (hop >= MAX_REDIRECTS) throw new Error(`Too many redirects (>${MAX_REDIRECTS}) starting at ${url}`);
        let next;
        try { next = new URL(location, current); }
        catch { throw new Error(`Invalid redirect location "${location}" from ${current}`); }
        if (next.protocol !== "http:" && next.protocol !== "https:") {
          throw new Error(`Refusing redirect to non-HTTP scheme "${next.protocol}" from ${current}`);
        }
        if (!allowPrivate && isPrivateHost(next.hostname)) {
          throw new Error(`Refusing redirect to private or loopback host "${next.hostname}" from ${current}. Pass --allow-private to override.`);
        }
        await assertResolvesPublic(next.hostname);
        redirects.push({ status: res.status, location: next.href });
        current = next.href;
        continue;
      }
      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      const xRobots = res.headers.get("x-robots-tag") || "";
      if (htmlOnly && contentType && !/text\/html|application\/xhtml\+xml/.test(contentType)) {
        try { await res.body?.cancel(); } catch { /* ignore */ }
        return { status: res.status, url: current, contentType, xRobots, skipped: true, text: "", truncated: false, redirects };
      }
      const { text, truncated } = await readLimited(res, maxBytes);
      return { status: res.status, url: current, contentType, xRobots, text, truncated, skipped: false, redirects };
    }
  } finally {
    clearTimeout(timer);
  }
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const index = next++;
      if (index >= items.length) return;
      out[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return out;
}

const SKIP_DIRS = new Set(["node_modules", ".git"]);

async function walk(dir, acc = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      await walk(p, acc);
    } else if (entry.isFile() && [".html", ".htm"].includes(extname(p).toLowerCase())) {
      acc.push(p);
    }
  }
  return acc;
}

// Page identity: path plus query string. A trailing "index.html" is folded to
// "/" so /about/ and /about are the same page, but ?page=2 stays distinct.
function pageKey(url) {
  const path = url.pathname.replace(/\/index\.html?$/i, "/").replace(/\/+$/, "") || "/";
  return path + url.search;
}

function robotsRuleToRegex(rule) {
  let body = rule.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  body = body.replace(/\\\$$/, "$");
  return new RegExp(`^${body}`);
}

function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (field === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (field === "sitemap") { sitemaps.push(value); continue; }
    if (!current) continue;
    if (field === "disallow" || field === "allow") current.rules.push({ type: field, path: value });
  }
  return { groups, sitemaps };
}

// RFC 9309: a matching specific group replaces the wildcard group. The custom
// webmaster-skill group must still match the audit's own user agent.
function robotsGroupsFor(groups, agent) {
  const name = agent.toLowerCase();
  const specific = groups.filter((g) => g.agents.some((a) => a !== "*" && (a === name || name.startsWith(a))));
  return specific.length ? specific : groups.filter((g) => g.agents.some((a) => a === "*"));
}

function robotsAllows(key, groups, agent = "webmaster-skill") {
  const applicable = robotsGroupsFor(groups, agent);
  let best = null;
  for (const group of applicable) {
    for (const rule of group.rules) {
      if (!rule.path || !rule.path.startsWith("/")) continue;
      if (!robotsRuleToRegex(rule.path).test(key)) continue;
      const length = rule.path.replace(/\*/g, "").length;
      if (!best || length > best.length || (length === best.length && rule.type === "allow")) {
        best = { length, type: rule.type };
      }
    }
  }
  return !best || best.type === "allow";
}

const locsOf = (xml) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1]);

async function runUrl(base) {
  results.mode = "url";
  let home;
  try { home = await fetchText(base, { htmlOnly: true }); }
  catch (e) { console.error(`Cannot reach ${base}: ${e.message}`); process.exit(2); }
  if (home.skipped) {
    console.error(`Cannot audit ${base}: content-type is ${home.contentType || "unknown"}, not text/html.`);
    process.exit(2);
  }

  const startUrl = home.url || base;
  const origin = new URL(startUrl).origin;

  // robots.txt is read before any crawl so Disallow rules apply to discovery.
  let robots = null;
  try {
    const r = await fetchText(origin + "/robots.txt", { maxBytes: 512 * 1024 });
    robots = parseRobots(r.text);
    const blocksAll = !robotsAllows("/", robots.groups);
    const googlebotAllowed = robotsAllows("/", robots.groups, "googlebot");
    const aiBots = ["gptbot", "claudebot", "perplexitybot", "google-extended"];
    const aiAccess = Object.fromEntries(aiBots.map((b) => [b, robotsAllows("/", robots.groups, b)]));
    results.site.robots = { status: r.status, hasSitemap: robots.sitemaps.length > 0, blocksAll, googlebotAllowed, aiAccess };
    if (r.status !== 200) addSiteError("robots-not-200", "robots.txt is not 200.");
    if (blocksAll) addSiteError("robots-blocks-all", "robots.txt disallows the whole site.");
    if (!googlebotAllowed) addSiteError("robots-blocks-googlebot", "robots.txt disallows Googlebot.");
  } catch (e) {
    results.site.robots = { error: e.message };
    addSiteError("robots-fetch-failed", e.message);
  }

  const homeEntry = auditHtml(home.text, startUrl, home.status, home.xRobots);
  if (home.url && home.url !== base) homeEntry.requestedUrl = base;
  if (home.truncated) homeEntry.truncated = true;
  recordRedirects(homeEntry, home.redirects);

  const seen = new Set([pageKey(new URL(startUrl))]);
  // Final URLs already audited. A link to a redirect source (for example "/"
  // when the home page lives at "/en/") resolves to a page that was already
  // audited; re-auditing it would report the same page twice and raise false
  // duplicate-title errors.
  const visitedFinal = new Set([pageKey(new URL(startUrl))]);
  // Redirect source key -> final audited key. The page list stores pages under
  // their final URL, so the link graph must resolve link targets through the
  // same redirects; otherwise an internal link to a 301 source counts as an
  // inbound edge on a page that was never audited and the final page looks
  // orphaned.
  const alias = new Map();
  const resolveKey = (key) => {
    let current = key;
    for (let i = 0; i < 10 && alias.has(current) && alias.get(current) !== current; i += 1) current = alias.get(current);
    return current;
  };
  try {
    const requestedHomeKey = pageKey(new URL(base));
    const finalHomeKey = pageKey(new URL(startUrl));
    if (requestedHomeKey !== finalHomeKey) alias.set(requestedHomeKey, finalHomeKey);
  } catch { /* unparseable base: already rejected by fetch */ }
  const queue = [];
  const edges = [];
  const isAssetPath = (pathname) => /\.(css|js|png|jpe?g|svg|webp|avif|ico|pdf|zip|xml|txt)$/i.test(pathname);
  const enqueue = (abs) => {
    if (abs.origin !== origin) return;
    if (isAssetPath(abs.pathname)) return;
    const key = pageKey(abs);
    if (seen.has(key)) return;
    seen.add(key);
    queue.push({ key, url: origin + key });
  };
  // Navigation chrome ranges: <nav>, <footer>, <header> blocks. Best-effort
  // heuristic — nested or unclosed tags may misclassify a link, which is
  // acceptable for an audit. A link outside every range is contextual.
  const chromeRanges = (html) =>
    [...html.matchAll(/<(nav|footer|header)\b[\s\S]*?<\/\1>/gi)].map((m) => [m.index, m.index + m[0].length]);
  // href values may be double-quoted, single-quoted, or unquoted (HTML5).
  const extractLinks = (html, fromUrl) => {
    const ranges = chromeRanges(html);
    const fromKey = pageKey(new URL(fromUrl));
    for (const m of html.matchAll(/<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi)) {
      const href = (m[1] ?? m[2] ?? m[3] ?? "").trim();
      if (!href || href.startsWith("#")) continue;
      let abs;
      try { abs = new URL(href, fromUrl); }
      catch { continue; }
      if (abs.origin === origin && !isAssetPath(abs.pathname)) {
        const contextual = !ranges.some(([s, e]) => m.index >= s && m.index < e);
        edges.push({ from: fromKey, to: pageKey(abs), contextual });
      }
      enqueue(abs);
    }
  };
  extractLinks(home.text, startUrl);

  // The sitemap is read before the crawl so its URLs seed discovery. A
  // sitemap index is expanded one level (capped) instead of being counted only.
  try {
    const sm = await fetchText(origin + "/sitemap.xml", { maxBytes: 512 * 1024 });
    let locs = locsOf(sm.text);
    if (/<sitemapindex/i.test(sm.text)) {
      const children = locs.filter((u) => { try { return new URL(u).origin === origin; } catch { return false; } }).slice(0, 10);
      locs = [];
      for (const child of children) {
        try { const c = await fetchText(child, { maxBytes: 512 * 1024 }); locs.push(...locsOf(c.text)); }
        catch { /* a broken child sitemap surfaces through the url count */ }
      }
    }
    results.site.sitemap = { status: sm.status, urls: locs.length, absolute: locs.every((u) => /^https?:\/\//i.test(u)) };
    if (sm.status !== 200) addSiteError("sitemap-not-200", "sitemap.xml is not 200.");
    if (locs.length === 0) addSiteError("sitemap-empty", "sitemap.xml has no <loc> entries.");
    for (const loc of locs) {
      try { enqueue(new URL(loc, startUrl)); } catch { /* invalid loc */ }
    }
  } catch (e) {
    results.site.sitemap = { error: e.message };
    addSiteError("sitemap-fetch-failed", e.message);
  }

  // Breadth-first crawl within the page budget: links found on deeper pages
  // are audited too, not only links from the home page.
  let robotsSkipped = 0;
  let audited = 1; // the home page
  while (queue.length && audited < maxPages) {
    const batch = [];
    while (queue.length && batch.length < CONCURRENCY && audited + batch.length < maxPages) {
      const item = queue.shift();
      if (robots && !robotsAllows(item.key, robots.groups)) { robotsSkipped += 1; continue; }
      batch.push(item);
    }
    if (!batch.length) break;
    const fetched = await mapLimit(batch, CONCURRENCY, async (item) => {
      try { return { item, res: await fetchText(item.url, { htmlOnly: true }) }; }
      catch (e) { return { item, error: e }; }
    });

    for (const { item, res, error } of fetched) {
      if (error) {
        audited += 1;
        results.pages.push({ url: item.url, status: null, findings: [{ level: "error", rule: "fetch-failed", detail: error.message }] });
        results.errors++;
        continue;
      }
      const finalUrl = res.url || item.url;
      let finalKey = null;
      try { finalKey = pageKey(new URL(finalUrl, startUrl)); } catch { finalKey = null; }
      if (finalKey && finalKey !== item.key) alias.set(item.key, finalKey);
      if (finalKey && visitedFinal.has(finalKey)) {
        // Same final page as one already audited: keep the redirect findings
        // (multi-hop, temporary redirect) on that entry instead of counting
        // the page twice.
        const existing = results.pages.find((p) => {
          try { return pageKey(new URL(p.url, startUrl)) === finalKey; } catch { return false; }
        });
        if (existing) {
          if (!existing.requestedUrl) existing.requestedUrl = item.url;
          recordRedirects(existing, res.redirects);
        }
        seen.add(finalKey);
        continue;
      }
      audited += 1;
      if (finalKey) { visitedFinal.add(finalKey); seen.add(finalKey); }
      if (res.skipped) {
        results.pages.push({ url: finalUrl, status: res.status, findings: [], skipped: `content-type: ${res.contentType || "unknown"}` });
        results.site.skipped = (results.site.skipped || 0) + 1;
        continue;
      }
      const entry = auditHtml(res.text, finalUrl, res.status, res.xRobots);
      if (res.url && res.url !== item.url) entry.requestedUrl = item.url;
      if (res.truncated) entry.truncated = true;
      recordRedirects(entry, res.redirects);
      extractLinks(res.text, finalUrl);
    }
  }
  if (robotsSkipped > 0) results.site.robotsSkipped = robotsSkipped;
  results.site.linksDiscovered = seen.size;
  results.site.truncated = queue.length > 0;
  if (results.site.sitemap && typeof results.site.sitemap.urls === "number") {
    results.site.sitemap.verified = !results.site.truncated;
  }

  // Internal-link graph from the crawled edges. Self-loops do not count as
  // inbound. Orphan and depth errors are raised only on a complete crawl; a
  // truncated crawl would report false positives for pages not yet visited.
  const homeKey = pageKey(new URL(startUrl));
  const inbound = {};
  const contextualInbound = {};
  const adjacency = new Map();
  for (const e of edges) {
    // Endpoints are redirect sources until the crawl follows them; fold both
    // ends onto the final audited key so the graph matches the page list.
    const from = resolveKey(e.from);
    const to = resolveKey(e.to);
    if (!adjacency.has(from)) adjacency.set(from, []);
    adjacency.get(from).push(to);
    if (from === to) continue;
    inbound[to] = (inbound[to] || 0) + 1;
    if (e.contextual) contextualInbound[to] = (contextualInbound[to] || 0) + 1;
  }
  const depth = { [homeKey]: 0 };
  const bfs = [homeKey];
  for (let i = 0; i < bfs.length; i += 1) {
    for (const to of adjacency.get(bfs[i]) || []) {
      if (depth[to] === undefined) { depth[to] = depth[bfs[i]] + 1; bfs.push(to); }
    }
  }
  const auditedKeys = [...new Set(results.pages.map((p) => {
    try { return pageKey(new URL(p.url, startUrl)); } catch { return null; }
  }).filter((k) => k !== null))];
  const orphans = auditedKeys.filter((k) => k !== homeKey && !inbound[k]);
  const deepPages = auditedKeys.filter((k) => depth[k] > 3).map((k) => ({ page: k, depth: depth[k] }));
  const navOnlyPages = auditedKeys.filter((k) => inbound[k] > 0 && !contextualInbound[k]);
  const complete = !results.site.truncated;
  results.site.linkGraph = { inbound, contextualInbound, depth, orphans, deepPages, navOnlyPages, complete };
  if (complete) {
    for (const k of orphans) addSiteError("orphan-page", `${k} has no inbound internal links.`);
    for (const d of deepPages) addSiteError("click-depth", `${d.page} is ${d.depth} clicks from the home page (aim <= 3).`);
    for (const k of navOnlyPages) addSiteWarning("nav-only-links", `${k} is linked only from navigation/footer; add a contextual link where content supports it.`);
  }
}

async function runDir(dir) {
  results.mode = "dir";
  const root = resolve(dir);
  const files = await walk(root);
  if (!files.length) { console.error(`No HTML files under ${dir}.`); process.exit(2); }

  const relPath = (f) => relative(root, f).split("\\").join("/");
  const sorted = [...files].sort((a, b) => relPath(a).localeCompare(relPath(b)));
  const isIndex = (f) => /(^|\/)index\.html?$/i.test(relPath(f));
  const ordered = [...sorted.filter(isIndex), ...sorted.filter((f) => !isIndex(f))];
  const rels = ordered.slice(0, maxPages);

  for (const f of rels) {
    const html = await readFile(f, "utf8");
    auditHtml(html, "/" + relPath(f), 200);
  }
  results.site.filesTotal = files.length;
  results.site.truncated = files.length > rels.length;

  // robots.txt and sitemap.xml are parsed as files when present at the build
  // root. HTTP status, redirects, and live serving stay live-only checks.
  // The .invalid host is a parsing base only; nothing is fetched in dir mode.
  const fileKeys = new Set(files.map((f) => pageKey(new URL("https://dir.invalid/" + relPath(f)))));
  let robots = null;
  try {
    const text = await readFile(join(root, "robots.txt"), "utf8");
    robots = parseRobots(text);
    const blocksAll = !robotsAllows("/", robots.groups);
    const googlebotAllowed = robotsAllows("/", robots.groups, "googlebot");
    const aiBots = ["gptbot", "claudebot", "perplexitybot", "google-extended"];
    const aiAccess = Object.fromEntries(aiBots.map((b) => [b, robotsAllows("/", robots.groups, b)]));
    results.site.robots = { source: "file", hasSitemap: robots.sitemaps.length > 0, blocksAll, googlebotAllowed, aiAccess };
    if (blocksAll) addSiteError("robots-blocks-all", "robots.txt disallows the whole site.");
    if (!googlebotAllowed) addSiteError("robots-blocks-googlebot", "robots.txt disallows Googlebot.");
  } catch (e) {
    results.site.robots = { source: "file", missing: true };
    addSiteWarning("robots-missing", `No readable robots.txt at the build root (${e.code || e.message}).`);
  }

  try {
    const xml = await readFile(join(root, "sitemap.xml"), "utf8");
    let locs = locsOf(xml);
    if (/<sitemapindex/i.test(xml)) {
      const children = locs.slice(0, 10);
      locs = [];
      for (const child of children) {
        try {
          const p = new URL(child, "https://dir.invalid").pathname;
          const childPath = resolve(root, "." + p);
          if (!childPath.startsWith(root)) continue;
          locs.push(...locsOf(await readFile(childPath, "utf8")));
        } catch { /* a broken child sitemap surfaces through the url count */ }
      }
    }
    results.site.sitemap = { source: "file", urls: locs.length, absolute: locs.every((u) => /^https?:\/\//i.test(u)), verified: false };
    if (locs.length === 0) addSiteError("sitemap-empty", "sitemap.xml has no <loc> entries.");
    for (const loc of locs) {
      let key;
      try { key = pageKey(new URL(loc, "https://dir.invalid")); }
      catch { addSiteError("sitemap-invalid-loc", `Invalid sitemap URL: ${loc}`); continue; }
      if (!fileKeys.has(key)) addSiteError("sitemap-url-not-found", `${loc} has no matching file in the build directory.`);
    }
    if (robots && robots.sitemaps.length === 0) addSiteWarning("sitemap-not-in-robots", "robots.txt does not reference a sitemap.");
  } catch (e) {
    results.site.sitemap = { source: "file", missing: true };
    addSiteWarning("sitemap-missing", `No readable sitemap.xml at the build root (${e.code || e.message}).`);
  }
}

async function writeReport(outPath, payload) {
  await mkdir(dirname(outPath), { recursive: true });
  const tmp = `${outPath}.tmp-${process.pid}-${Date.now()}`;
  try {
    await writeFile(tmp, payload, "utf8");
    await rename(tmp, outPath);
  } catch (e) {
    try { await unlink(tmp); } catch { /* ignore */ }
    throw e;
  }
}

const defaultOut = dirArg ? join(resolve(dirArg), "seo-audit.json") : resolve("seo-audit.json");
const outPath = outArg ? resolve(outArg) : defaultOut;

try {
  if (urlArg) await runUrl(urlArg);
  else await runDir(dirArg);

  results.site.noindexPages = results.pages.filter((p) => p.noindex).map((p) => p.url);
  const payload = JSON.stringify(results, null, 2);
  await writeReport(outPath, payload);
  console.log(`Pages: ${results.pages.length} | errors: ${results.errors} | warnings: ${results.warnings}`);
  if (results.site.skipped) console.log(`Skipped (non-HTML): ${results.site.skipped}`);
  if (results.site.robotsSkipped) console.log(`Skipped by robots.txt: ${results.site.robotsSkipped}`);
  console.log(`Report: ${outPath}${outGiven ? "" : " (default path)"}`);
  if (results.errors > 0) {
    console.log("Top errors:");
    for (const p of results.pages) {
      for (const f of p.findings.filter((x) => x.level === "error").slice(0, 3)) {
        console.log(`  ${p.url}: ${f.rule} — ${f.detail}`);
      }
    }
    for (const f of results.site.errors) console.log(`  site: ${f.rule} — ${f.detail}`);
    process.exit(1);
  }
} catch (e) {
  console.error(`Audit failed: ${e.message}`);
  process.exit(2);
}
