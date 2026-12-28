#!/usr/bin/env node
// Repository validator. No dependencies. Node.js >= 22.
//
// Usage (from the repository root):
//   node scripts/validate.mjs
//   node scripts/validate.mjs --help
//   node scripts/validate.mjs --verbose
//
// Checks skill structure, frontmatter, sections, relative links, product-name
// leakage, dependency skill names, script health, script risk surface, and the
// license. Exit 0 when every check passes.

import { readFile, readdir, stat, mkdir, writeFile, mkdtemp, rm, copyFile } from "node:fs/promises";
import { join, resolve, dirname, relative, extname, basename } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";

if (Number(process.versions.node.split(".")[0]) < 22) {
  console.error(`Node.js 22 or newer is required (found ${process.versions.node}).`);
  process.exit(2);
}

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const argv = process.argv.slice(2);
const verbose = argv.includes("--verbose");
const KNOWN_FLAGS = new Set(["--verbose", "--help", "-h"]);

function printHelp() {
  console.log(`Usage: node scripts/validate.mjs [--verbose] [--help]

Checks:
  1 line count (<= 200) for every skills/*/SKILL.md
  2 frontmatter: name = folder, description starts with "Use when"
  3 required sections: Purpose, Inputs, Steps, Checklist,
    Completion criteria, Output, On failure
  4 relative links in SKILL.md files and README resolve to real files
  5 product-specific terms in skills/ (README and AGENTS.md reported apart)
  6 external dependency skill names match the verified upstream list
  7 every .mjs script passes --check and --help, and the audit + gate
    scripts run against a generated mini site
  8 network, file-deletion, and secret access surface of the scripts
  9 LICENSE present
  10 website-master has a 'First run' section
  11 bootstrap installs only a fixed, pinned, approved list
  12 skills/ directory present
  13 stage tables in stages.md and README agree with bootstrap STAGES

Exit codes: 0 = all checks pass, 1 = at least one check failed,
2 = unknown flag or Node.js older than 22. Requires Node.js >= 22.
Run from the repository root.`);
}

async function main() {
  // Help wins over unknown flags, so `--help --bogus` still prints help.
  if (argv.includes("--help") || argv.includes("-h")) {
    printHelp();
    return 0;
  }
  const unknown = argv.filter((a) => !KNOWN_FLAGS.has(a));
  if (unknown.length) {
    console.error(`Unknown flag: ${unknown.join(", ")}`);
    console.error("Usage: node scripts/validate.mjs [--verbose] [--help]");
    return 2;
  }

  const LOCAL_SKILLS = ["start", "website-master", "website-intake", "site-audit", "seo", "legal-compliance", "monitoring-maintenance", "final-quality-gate"];

  // Names read from the upstream repositories' file trees on 2026-11-07.
  const VERIFIED = {
    "obra/superpowers": [
      "brainstorming", "diagnosing-superpowers", "dispatching-parallel-agents", "executing-plans",
      "finishing-a-development-branch", "receiving-code-review", "requesting-code-review",
      "subagent-driven-development", "systematic-debugging", "test-driven-development",
      "using-git-worktrees", "using-superpowers", "verification-before-completion",
      "writing-plans", "writing-skills",
    ],
    "addyosmani/agent-skills": [
      "api-and-interface-design", "browser-testing-with-devtools", "ci-cd-and-automation",
      "code-review-and-quality", "code-simplification", "constraint-driven-development",
      "context-engineering", "debugging-and-error-recovery", "deprecation-and-migration",
      "documentation-and-adrs", "doubt-driven-development", "frontend-ui-engineering",
      "git-workflow-and-versioning", "idea-refine", "incremental-implementation", "interview-me",
      "observability-and-instrumentation", "performance-optimization", "planning-and-task-breakdown",
      "security-and-hardening", "shipping-and-launch", "source-driven-development",
      "spec-driven-development", "test-driven-development", "using-agent-skills",
    ],
    // Folder name read from the upstream tree on 2026-11-08.
    "pbakaus/impeccable": ["impeccable"],
  };
  const VERIFIED_ALL = new Set(Object.values(VERIFIED).flat());

  // Backticked kebab tokens in skill text that are not skill names.
  const NON_SKILL_TERMS = new Set([
    "accepted-risk", "blocked-manual", "manual-required", "noindex",
    "font-display", "prefers-reduced-motion", "x-default", "hreflang",
    "noindex", "summary_large_image", "server-side", "e-commerce",
    "csr-rendering", "no-raw-links", "redirect-multi-hop",
    "redirect-not-permanent", "robots-blocks-googlebot", "sitemap-url-not-found",
  ]);

  const PRODUCT_TERMS = [
    /\bclaude\b/i, /\bcopilot\b/i, /\bcodex\b/i, /\bwindsurf\b/i,
    /\bgemini\b/i, /\bmcp\b/i, /slash command/i, /skill:run/i,
  ];

  // Terms that are also ordinary CSS or package-manager words. The entry names
  // the product context that is a real leak; the guard names the benign context
  // that must not fail the repo.
  const CONTEXTUAL_TERMS = [
    { re: /\bcursor\b/i, benign: /\bcursor\s*[:=(]/i }, // cursor: pointer, cursor(
    { re: /\bcomposer\b/i, benign: /composer\.(json|lock)|composer\s+(install|require|update|dump)|php\s+composer/i },
  ];

  const results = [];
  const details = [];
  function record(id, title, ok, detail) {
    const status = ok ? "PASS" : "FAIL";
    results.push({ id, title, status, detail });
    if (!ok && detail) details.push(`${id}. ${title}: ${detail}`);
  }

  async function walk(dir, filter) {
    const out = [];
    let entries;
    try { entries = await readdir(dir, { withFileTypes: true }); }
    catch { return out; }
    for (const e of entries) {
      const p = join(dir, e.name);
      if (e.isDirectory()) out.push(...await walk(p, filter));
      else if (!filter || filter(p)) out.push(p);
    }
    return out;
  }

  const read = async (p) => readFile(p, "utf8").catch(() => null);

  // ---------------------------------------------------------------- 1, 2, 3
  // A missing skills/ directory must produce a normal report, not a stack trace.
  let skillDirError = "";
  let skillDirs = [];
  try {
    skillDirs = (await readdir(join(root, "skills"), { withFileTypes: true }))
      .filter((e) => e.isDirectory()).map((e) => e.name).sort();
  } catch (e) {
    skillDirError = `skills/ directory missing or unreadable (${e.code ?? e.message})`;
  }

  const longFiles = [];
  const fmProblems = [];
  const sectionProblems = [];
  const firstRunProblems = [];
  const REQUIRED_SECTIONS = ["Purpose", "Inputs", "Steps", "Checklist", "Completion criteria", "Output", "On failure"];

  for (const name of LOCAL_SKILLS) {
    if (!skillDirs.includes(name)) fmProblems.push(`${name}: skill folder missing`);
  }

  for (const dir of skillDirs) {
    const file = join(root, "skills", dir, "SKILL.md");
    const text = await read(file);
    if (!text) { fmProblems.push(`${dir}: SKILL.md missing`); continue; }
    // A trailing newline must not add a line: exactly 200 lines passes.
    const lines = text.trimEnd().split("\n").length;
    if (lines > 200) longFiles.push(`${dir} (${lines})`);

    const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
    if (!fm) { fmProblems.push(`${dir}: no frontmatter block`); continue; }
    const body = fm[1];
    const keys = [...body.matchAll(/^([A-Za-z0-9_-]+):/gm)].map((m) => m[1]);
    const extra = keys.filter((k) => k !== "name" && k !== "description");
    const name = (body.match(/^name:\s*(.+)$/m) || [])[1]?.trim().replace(/^["']|["']$/g, "");
    const desc = (body.match(/^description:\s*(.+)$/m) || [])[1]?.trim();
    if (extra.length) fmProblems.push(`${dir}: extra frontmatter keys ${extra.join(", ")}`);
    if (name !== dir) fmProblems.push(`${dir}: name "${name}" != folder`);
    if (!desc) fmProblems.push(`${dir}: description missing`);
    else if (!/^use when\b/i.test(desc)) fmProblems.push(`${dir}: description does not start with "Use when"`);
    else if (desc.length > 1024) fmProblems.push(`${dir}: description too long (${desc.length} > 1024)`);

    const missing = REQUIRED_SECTIONS.filter((s) => !new RegExp(`^##\\s+${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "mi").test(text));
    if (missing.length) sectionProblems.push(`${dir}: missing ${missing.join(", ")}`);
  }

  const wmText = await read(join(root, "skills", "website-master", "SKILL.md"));
  if (!wmText || !/^##\s+First run\s*$/mi.test(wmText)) firstRunProblems.push("website-master: missing 'First run' section");

  record(1, "SKILL.md <= 200 lines", skillDirError === "" && longFiles.length === 0,
    skillDirError || longFiles.join("; ") || `${skillDirs.length} files checked`);
  record(2, "frontmatter valid, name = folder, description starts with \"Use when\"", skillDirError === "" && fmProblems.length === 0,
    skillDirError || fmProblems.join("; ") || `${skillDirs.length} files checked`);
  record(3, "required sections present", skillDirError === "" && sectionProblems.length === 0,
    skillDirError || sectionProblems.join("; ") || `${REQUIRED_SECTIONS.length} sections x ${skillDirs.length} files`);
  record(10, "website-master has a 'First run' section", firstRunProblems.length === 0, firstRunProblems.join("; ") || "present");
  record(12, "skills/ directory present", skillDirError === "", skillDirError || `${skillDirs.length} skill folders`);

  // ---------------------------------------------------------------- 4 links
  // Every stage output is generated into the user's docs/ dir, so a repo link to
  // one is a documented path, not a broken file. "Similar" means the rest of the
  // stage outputs listed in website-master/stages.md.
  const GENERATED_DOCS = new Set([
    "brief.md", "plan.md", "progress.md", "ia.md", "design.md", "data-model.md",
    "frontend-report.md", "seo-report.md", "performance-report.md",
    "security-report.md", "legal-review.md", "test-report.md", "deployment.md",
    "monitoring.md", "quality-gate.md", "quality-gate.json", "seo-audit.json",
    "seo-audit-release.json", "ledger.md", "site-audit.md",
  ]);
  function isGeneratedDoc(target) {
    if (!/(^|\/)docs\//.test(target)) return false;
    const parts = target.split("/");
    if (parts.includes("handoffs")) return true;
    return GENERATED_DOCS.has(parts[parts.length - 1]);
  }

  const linkProblems = [];
  const skippedOutputs = [];
  const mdFiles = (await walk(join(root, "skills"), (p) => p.endsWith(".md"))).concat([join(root, "README.md"), join(root, "AGENTS.md")]);
  const exists = async (p) => { try { const s = await stat(p); return s.isFile() || s.isDirectory(); } catch { return false; } };

  for (const file of mdFiles) {
    const text = await read(file);
    if (!text) continue;
    const base = dirname(file);
    const relFile = relative(root, file);
    const candidates = new Set();
    for (const m of text.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) candidates.add(m[1]);
    for (const m of text.matchAll(/`([^`\n]+)`/g)) {
      const t = m[1].trim();
      if (/^(\.\.?\/|skills\/|scripts\/|AGENTS\.md$|README\.md$)/.test(t)) candidates.add(t);
    }
    for (const rawTarget of candidates) {
      let target = rawTarget.split("#")[0].trim();
      if (!target || /^(https?:|mailto:|#)/.test(target)) continue;
      if (/[<>*{}]/.test(target)) continue;
      target = target.replace(/[.,;:)]+$/, "");
      // Generated stage outputs are written during a build, so a link to one is
      // documented, not broken. Every other docs/ link must exist.
      if (isGeneratedDoc(target)) { skippedOutputs.push(`${relFile} -> ${target}`); continue; }
      // Percent-encoded targets ("my%20file.md") resolve once decoded.
      let full = resolve(base, target);
      if (!(await exists(full))) {
        try { full = resolve(base, decodeURIComponent(target)); } catch { /* keep the raw path */ }
      }
      if (!(await exists(full))) linkProblems.push(`${relFile}: ${rawTarget}`);
    }
  }
  record(4, "relative links resolve", linkProblems.length === 0,
    linkProblems.length ? linkProblems.join("; ") : `${mdFiles.length} files, ${skippedOutputs.length} docs/ outputs skipped`);

  // ---------------------------------------------------------------- 5 product terms
  function benignContext(line, term) {
    return term.benign.test(line);
  }

  async function scanTerms(dir, filter) {
    const hits = [];
    for (const file of await walk(dir, filter)) {
      const text = await read(file);
      if (!text) continue;
      text.split("\n").forEach((line, i) => {
        for (const re of PRODUCT_TERMS) {
          if (re.test(line)) hits.push(`${relative(root, file)}:${i + 1}: ${line.trim().slice(0, 90)}`);
        }
        for (const term of CONTEXTUAL_TERMS) {
          if (term.re.test(line) && !benignContext(line, term)) {
            hits.push(`${relative(root, file)}:${i + 1}: ${line.trim().slice(0, 90)}`);
          }
        }
      });
    }
    return hits;
  }
  const skillHits = await scanTerms(join(root, "skills"), (p) => p.endsWith(".md"));
  const scriptHits = await scanTerms(join(root, "skills"), (p) => p.endsWith(".mjs"));
  record(5, "no product-specific terms under skills/", skillHits.length === 0,
    skillHits.join(" | ") || (scriptHits.length
      ? `clean; ${scriptHits.length} agent-directory mention(s) in skill scripts, expected for the bootstrap`
      : "clean"));
  if (skillHits.length) details.push(...skillHits.slice(0, 10).map((h) => `5. term: ${h}`));

  // README / AGENTS.md mentions are expected (compatibility table), reported apart.
  const readmeText = (await read(join(root, "README.md"))) || "";
  const agentsText = (await read(join(root, "AGENTS.md"))) || "";
  const allowedMentions = PRODUCT_TERMS.reduce(
    (n, re) => n + ((readmeText.match(new RegExp(re.source, "gi")) || []).length) + ((agentsText.match(new RegExp(re.source, "gi")) || []).length),
    0,
  );

  // ---------------------------------------------------------------- 6 dependency names
  const depProblems = [];
  const readmeRows = [...readmeText.matchAll(/^\|\s*`([a-z0-9-]+)`\s*\|\s*([a-z0-9-]+\/[a-z0-9-]+)\s*\|/gm)]
    .map((m) => ({ skill: m[1], repo: m[2] }));

  const referenced = new Set();
  for (const file of await walk(join(root, "skills"), (p) => p.endsWith(".md"))) {
    const text = await read(file);
    if (!text) continue;
    for (const line of text.split("\n")) {
      for (const m of line.matchAll(/`([a-z][a-z0-9]*(?:-[a-z0-9]+)+)`/g)) {
        const t = m[1];
        if (LOCAL_SKILLS.includes(t) || NON_SKILL_TERMS.has(t)) continue;
        if (VERIFIED_ALL.has(t)) referenced.add(t);
        else if (/^[a-z]+(-[a-z]+){1,4}$/.test(t) && !/\./.test(t)) referenced.add(t);
      }
    }
  }
  for (const r of referenced) if (!VERIFIED_ALL.has(r)) depProblems.push(`unknown skill name "${r}"`);
  for (const row of readmeRows) {
    const list = VERIFIED[row.repo];
    if (!list) depProblems.push(`README: unknown repo ${row.repo}`);
    else if (!list.includes(row.skill)) depProblems.push(`README: ${row.skill} not in ${row.repo}`);
  }
  for (const name of VERIFIED_ALL) {
    if (!referenced.has(name) && !readmeRows.some((r) => r.skill === name)) { /* unused upstream skill: fine */ }
  }
  record(6, "dependency skill names match verified upstream lists", depProblems.length === 0 && readmeRows.length > 0,
    depProblems.join("; ") || (readmeRows.length === 0
      ? "README.md dependency table matched no rows"
      : `${referenced.size} referenced, ${readmeRows.length} table rows`));

  // ---------------------------------------------------------------- 7 scripts
  const scriptProblems = [];
  const scriptFiles = [];
  for (const dir of [join(root, "scripts"), ...skillDirs.map((d) => join(root, "skills", d, "scripts"))]) {
    for (const f of await walk(dir, (p) => p.endsWith(".mjs"))) scriptFiles.push(f);
  }
  for (const f of scriptFiles) {
    const rel = relative(root, f);
    try { await run(process.execPath, ["--check", f]); }
    catch (e) { scriptProblems.push(`${rel}: --check failed: ${(e.stderr || e.message).split("\n")[0]}`); continue; }
    // Exit 0 alone proves nothing: a script that ignores --help also exits 0.
    // The help output must carry a Usage line.
    let helpStdout = "";
    try {
      helpStdout = (await run(process.execPath, [f, "--help"], { timeout: 15000 })).stdout || "";
    } catch (e) {
      helpStdout = e.stdout || "";
      if (!/usage:/i.test(helpStdout)) {
        scriptProblems.push(`${rel}: --help failed: ${(e.stderr || e.message).split("\n")[0]}`);
        continue;
      }
    }
    if (!/usage:/i.test(helpStdout)) {
      scriptProblems.push(`${rel}: --help printed no Usage line`);
      continue;
    }
    // A script that offers --json must emit parseable JSON. Detect an actual
    // flag check, not a help-text mention. Skip this file: it probes others.
    const source = (await read(f)) || "";
    const jsonFlagCheck = /(?:flags|argv|args|rest)\.has\("--json"\)|(?:process\.)?argv\.includes\("--json"\)|case "--json"|"--json"\s*===/.test(source);
    const supportsJson = rel !== join("scripts", "validate.mjs") && jsonFlagCheck;
    if (supportsJson) {
      // Run the probe inside a throw-away project so a script that requires a
      // project root still reports instead of refusing.
      let probeDir = null;
      try {
        probeDir = await mkdtemp(join(tmpdir(), "wmskill-json-"));
        await writeFile(join(probeDir, "package.json"), "{}", "utf8");
      } catch { probeDir = null; }
      let jsonStdout = "";
      try {
        jsonStdout = (await run(process.execPath, [f, "--json"], { timeout: 20000, cwd: probeDir ?? root })).stdout || "";
      } catch (e) { jsonStdout = e.stdout || ""; }
      if (probeDir) await rm(probeDir, { recursive: true, force: true });
      try { JSON.parse(jsonStdout); }
      catch { scriptProblems.push(`${rel}: --json output is not parseable JSON`); }
    }
  }

  // Mini site fixture. mkdtemp creates a unique directory we own, so a fixed
  // name can never be removed by a concurrent run or by a user's real folder.
  const sandboxPrefix = join(tmpdir(), "wmskill-validate-");
  let sandbox = null;
  let fixtureNote = "";
  try {
    sandbox = await mkdtemp(sandboxPrefix);
    await mkdir(join(sandbox, "site"), { recursive: true });
    await mkdir(join(sandbox, "docs"), { recursive: true });
    const page = `<!doctype html>
  <html lang="en"><head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Fixture page for validation</title>
  <meta name="description" content="A fixture page used to validate the audit script end to end.">
  <link rel="canonical" href="https://example.com/">
  <meta property="og:type" content="website"><meta property="og:title" content="Fixture page">
  <meta property="og:description" content="Fixture description.">
  <meta property="og:image" content="https://example.com/og.png">
  <meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
  <meta property="og:url" content="https://example.com/">
  <meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="Fixture page">
  <meta name="twitter:description" content="Fixture description."><meta name="twitter:image" content="https://example.com/og.png">
  <script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Fixture","url":"https://example.com"}</script>
  </head><body>
  <h1>Fixture page</h1>
  <p>This paragraph exists so the rendered text clears the thin content rule used by the audit script. It repeats a few words to reach the threshold safely and does not need to be meaningful for a structural test.</p>
  </body></html>`;
    await writeFile(join(sandbox, "site", "index.html"), page, "utf8");
    await writeFile(join(sandbox, "site", "about.html"),
      page.replace("Fixture page for validation", "About the fixture site").replace('<link rel="canonical" href="https://example.com/">', '<link rel="canonical" href="https://example.com/about">'), "utf8");

    const docs = ["brief", "plan", "ia", "design", "frontend-report", "data-model", "seo-report", "performance-report", "security-report", "legal-review", "test-report", "deployment", "monitoring", "ledger"];
    for (const d of docs) {
      await writeFile(join(sandbox, "docs", `${d}.md`), `# ${d}\n\nMeasured result for this stage, recorded with the command output that produced it.\nThe evidence below was captured on this run and is reproducible from a clean checkout.\n\n- Command: (recorded)\n- Result: pass\n- Evidence: command output stored with the stage\n`, "utf8");
    }
    await writeFile(join(sandbox, "docs", "seo-audit.json"), JSON.stringify({ pages: [], errors: 0, warnings: 0 }), "utf8");
    await writeFile(join(sandbox, "docs", "progress.md"), "# Progress\n\nAll stages complete for the validation fixture.\n\n- [x] Stage 0 intake\n- [x] Stage 1 planning\n\nProject type: corporate\n\nEvidence notes for this fixture progress file, long enough to clear the stub check.\n", "utf8");

    const audit = join(root, "skills", "seo", "scripts", "audit.mjs");
    const gate = join(root, "skills", "final-quality-gate", "scripts", "gate.mjs");
    const auditOut = join(sandbox, "seo.json");
    const gateOut = join(sandbox, "gate.json");
    let auditCode = 0, gateCode = 0, auditSummary = "", gateSummary = "";
    try { const r = await run(process.execPath, [audit, "--dir", join(sandbox, "site"), "--out", auditOut], { timeout: 30000 }); auditSummary = r.stdout.trim().split("\n")[0]; }
    catch (e) { auditCode = e.code ?? 1; auditSummary = (e.stdout || "").trim().split("\n")[0] || (e.stderr || "").split("\n")[0]; }
    try { const r = await run(process.execPath, [gate, "--docs", join(sandbox, "docs"), "--out", gateOut], { timeout: 30000 }); gateSummary = r.stdout.trim().split("\n")[0]; }
    catch (e) { gateCode = e.code ?? 1; gateSummary = (e.stdout || "").trim().split("\n")[0] || (e.stderr || "").split("\n")[0]; }

    if (auditCode !== 0) scriptProblems.push(`audit.mjs on fixture exited ${auditCode}: ${auditSummary}`);
    // The gate exits 3 for a structural pass: structure alone is not a release
    // PASS. Treat 3 as success here and keep the summary in the detail line.
    if (gateCode !== 0 && gateCode !== 3) scriptProblems.push(`gate.mjs on fixture exited ${gateCode}: ${gateSummary}`);

    // Regression: --dir mode must parse robots.txt and sitemap.xml files.
    let dirFiles = "FAIL";
    await writeFile(join(sandbox, "site", "robots.txt"), "User-agent: Googlebot\nDisallow: /\n", "utf8");
    await writeFile(join(sandbox, "site", "sitemap.xml"), '<?xml version="1.0"?><urlset><url><loc>https://example.com/missing</loc></url></urlset>', "utf8");
    const dirFilesOut = join(sandbox, "seo-dir-files.json");
    let dirFilesCode = 0;
    try { await run(process.execPath, [audit, "--dir", join(sandbox, "site"), "--out", dirFilesOut], { timeout: 30000 }); }
    catch (e) { dirFilesCode = e.code ?? 0; }
    try {
      const j = JSON.parse(await readFile(dirFilesOut, "utf8"));
      const ok = dirFilesCode === 1
        && j.site?.robots?.googlebotAllowed === false
        && j.site?.sitemap?.verified === false
        && (j.site?.errors || []).some((f) => f.rule === "sitemap-url-not-found");
      if (ok) dirFiles = "ok";
      else scriptProblems.push("audit.mjs --dir did not flag the Googlebot robots block and the missing sitemap file");
    } catch (e) { scriptProblems.push(`audit.mjs --dir robots/sitemap regression failed: ${e.message}`); }
    await rm(join(sandbox, "site", "robots.txt"));
    await rm(join(sandbox, "site", "sitemap.xml"));

    // Regression: the Stage 6 machine output is structural, so removing it fails.
    await rm(join(sandbox, "docs", "seo-audit.json"));
    let missingAuditCode = 0;
    try { await run(process.execPath, [gate, "--docs", join(sandbox, "docs"), "--out", gateOut], { timeout: 30000 }); }
    catch (e) { missingAuditCode = e.code ?? 0; }
    if (missingAuditCode !== 1) scriptProblems.push(`gate.mjs missed a missing seo-audit.json (exit ${missingAuditCode}, want 1)`);
    await writeFile(join(sandbox, "docs", "seo-audit.json"), JSON.stringify({ pages: [], errors: 0, warnings: 0 }), "utf8");

    // Regression: the shared ledger is structural, so removing it fails.
    await rm(join(sandbox, "docs", "ledger.md"));
    let missingLedgerCode = 0;
    try { await run(process.execPath, [gate, "--docs", join(sandbox, "docs"), "--out", gateOut], { timeout: 30000 }); }
    catch (e) { missingLedgerCode = e.code ?? 0; }
    if (missingLedgerCode !== 1) scriptProblems.push(`gate.mjs missed a missing ledger.md (exit ${missingLedgerCode}, want 1)`);
    await writeFile(join(sandbox, "docs", "ledger.md"), "# Ledger\n\n- 2026-01-01 | stage 0 | no failures | — | —\n", "utf8");

    // Regression: a blocked status inside a list item (the stages.md example
    // format) must fail the structure, not slip through the parser.
    const goodProgress = await readFile(join(sandbox, "docs", "progress.md"), "utf8");
    await writeFile(join(sandbox, "docs", "progress.md"), "# Progress\n\nProject type: web app\n\n- Stage 6 SEO — status: blocked — evidence: none\n\n- [x] Brief approved\n", "utf8");
    let blockedCode = 0;
    try { await run(process.execPath, [gate, "--docs", join(sandbox, "docs"), "--out", gateOut], { timeout: 30000 }); }
    catch (e) { blockedCode = e.code ?? 0; }
    if (blockedCode !== 1) scriptProblems.push(`gate.mjs missed a blocked status in list-item format (exit ${blockedCode}, want 1)`);
    await writeFile(join(sandbox, "docs", "progress.md"), goodProgress, "utf8");

    // Gate regressions for the structural filters. runGate returns the exit
    // code only; JSON assertions read gateOut afterwards.
    const runGate = async () => {
      try { await run(process.execPath, [gate, "--docs", join(sandbox, "docs"), "--out", gateOut], { timeout: 30000 }); return 0; }
      catch (e) { return e.code ?? 1; }
    };
    const readGateJson = async () => {
      try { return JSON.parse(await readFile(gateOut, "utf8")); } catch { return null; }
    };

    // Regression: "placeholder" is ordinary design vocabulary and must pass;
    // an uppercase PLACEHOLDER marker must still fail.
    const goodDesign = await readFile(join(sandbox, "docs", "design.md"), "utf8");
    await writeFile(join(sandbox, "docs", "design.md"), goodDesign + "\n- Form field placeholder: \"name@company.com\"\n", "utf8");
    const placeholderWordCode = await runGate();
    if (placeholderWordCode !== 3) scriptProblems.push(`gate.mjs failed on lowercase "placeholder" copy (exit ${placeholderWordCode}, want 3)`);
    await writeFile(join(sandbox, "docs", "design.md"), goodDesign + "\n- PLACEHOLDER hero copy\n", "utf8");
    const placeholderMarkerCode = await runGate();
    if (placeholderMarkerCode !== 1) scriptProblems.push(`gate.mjs missed an uppercase PLACEHOLDER marker (exit ${placeholderMarkerCode}, want 1)`);
    // Lowercase prose ("todo:") is ordinary text; the uppercase template
    // markers TODO: and FIXME must still fail.
    await writeFile(join(sandbox, "docs", "design.md"), goodDesign + "\n- todo: optional dark-mode toggle\n", "utf8");
    const todoWordCode = await runGate();
    if (todoWordCode !== 3) scriptProblems.push(`gate.mjs failed on lowercase "todo:" prose (exit ${todoWordCode}, want 3)`);
    await writeFile(join(sandbox, "docs", "design.md"), goodDesign + "\n- TODO: replace hero copy\n", "utf8");
    const todoMarkerCode = await runGate();
    if (todoMarkerCode !== 1) scriptProblems.push(`gate.mjs missed an uppercase TODO: marker (exit ${todoMarkerCode}, want 1)`);
    await writeFile(join(sandbox, "docs", "design.md"), goodDesign, "utf8");

    // Regression: markers in the rest of docs/ Markdown (handoffs, runbooks) fail.
    await mkdir(join(sandbox, "docs", "handoffs"), { recursive: true });
    await writeFile(join(sandbox, "docs", "handoffs", "plan-task.md"), "# Handoff\n\nTBD owner for deployment\n", "utf8");
    const handoffCode = await runGate();
    const handoffJson = await readGateJson();
    if (handoffCode !== 1 || !handoffJson?.unresolved?.some((u) => u.file === "handoffs/plan-task.md")) {
      scriptProblems.push(`gate.mjs missed TBD in docs/handoffs (exit ${handoffCode})`);
    }
    await rm(join(sandbox, "docs", "handoffs"), { recursive: true, force: true });

    // Regression: only "done" and "skip" with a recorded reason pass. Any
    // other value (pending, in progress, todo, wip, complete, a bare skip)
    // fails the structure.
    for (const status of ["pending", "in progress", "not started", "todo", "wip", "complete", "skipped", "skip", "skip —"]) {
      await writeFile(join(sandbox, "docs", "progress.md"), `# Progress\n\nProject type: web app\n\n- Stage 1 Planning — status: ${status} — evidence: docs/plan.md\n`, "utf8");
      const statusCode = await runGate();
      if (statusCode !== 1) scriptProblems.push(`gate.mjs missed status: ${status} (exit ${statusCode}, want 1)`);
    }
    for (const status of ["done", "skip — reason: not applicable to this site"]) {
      await writeFile(join(sandbox, "docs", "progress.md"), `# Progress\n\nProject type: web app\n\n- Stage 1 Planning — status: ${status} — evidence: docs/plan.md\n`, "utf8");
      const statusCode = await runGate();
      if (statusCode !== 3) scriptProblems.push(`gate.mjs rejected status: ${status} (exit ${statusCode}, want 3)`);
    }

    // Regression: a bold "**Project type:** static" line still enables the
    // data-model.md exemption for static sites.
    const goodDataModel = await readFile(join(sandbox, "docs", "data-model.md"), "utf8");
    await rm(join(sandbox, "docs", "data-model.md"));
    await writeFile(join(sandbox, "docs", "progress.md"), "# Progress\n\n- **Project type:** static\n\n- Stage 0 Intake — status: done\n", "utf8");
    const boldTypeCode = await runGate();
    const boldTypeJson = await readGateJson();
    if (boldTypeCode !== 3 || !boldTypeJson?.skipped?.some((s) => s.file === "data-model.md")) {
      scriptProblems.push(`gate.mjs did not honour "**Project type:** static" (exit ${boldTypeCode}, want 3)`);
    }
    await writeFile(join(sandbox, "docs", "data-model.md"), goodDataModel, "utf8");
    await writeFile(join(sandbox, "docs", "progress.md"), goodProgress, "utf8");

    // Regression: a recorded release PASS in quality-gate.md must exit 0, but
    // only with the full report body and a named approver. A bare verdict line
    // is not a release report: missing sections and a pending approval fail.
    const gateReport = (verdictLine, { approvedBy = "Fixture Owner, 2026-01-02", sections = ["Blockers", "Stage results", "Accepted risks", "Manual steps still open", "Release approval"] } = {}) => {
      const bodies = {
        "Blockers": "None.",
        "Stage results": "| Stage | Output | Result | Evidence |\n|---|---|---|---|\n| 0 | brief.md | pass | docs/brief.md |",
        "Accepted risks": "None.",
        "Manual steps still open": "None.",
        "Release approval": `- Requested: 2026-01-02\n- Approved by: ${approvedBy}`,
      };
      return `# Release Quality Gate\n\n${verdictLine}  (generated 2026-01-02, commit abc1234)\n\n${sections.map((s) => `## ${s}\n${bodies[s]}`).join("\n\n")}\n`;
    };
    const gateMdPath = join(sandbox, "docs", "quality-gate.md");
    await writeFile(gateMdPath, gateReport("**Verdict: PASS**"), "utf8");
    let verdictCode = await runGate();
    if (verdictCode !== 0) scriptProblems.push(`gate.mjs did not exit 0 on a recorded release PASS (exit ${verdictCode})`);

    // Regression: a bare verdict line without the report body is not a PASS.
    await writeFile(gateMdPath, "# Release Quality Gate\n\n**Verdict: PASS**  (generated by the validation fixture)\n", "utf8");
    const bareVerdictCode = await runGate();
    const bareVerdictJson = await readGateJson();
    if (bareVerdictCode !== 1 || bareVerdictJson?.releaseVerdict !== null
      || !bareVerdictJson?.unresolved?.some((u) => u.file === "quality-gate.md" && /missing section/.test(u.detail))) {
      scriptProblems.push(`gate.mjs accepted a bare Verdict: PASS without the report sections (exit ${bareVerdictCode}, verdict ${bareVerdictJson?.releaseVerdict ?? "null"}, want 1/null)`);
    }

    // Regression: a missing template section is a structural FAIL even when the
    // verdict and approval are complete.
    for (const omitted of ["Blockers", "Stage results", "Accepted risks", "Manual steps still open", "Release approval"]) {
      const sections = ["Blockers", "Stage results", "Accepted risks", "Manual steps still open", "Release approval"].filter((s) => s !== omitted);
      await writeFile(gateMdPath, gateReport("**Verdict: PASS**", { sections }), "utf8");
      const code = await runGate();
      const json = await readGateJson();
      if (code !== 1 || !json?.unresolved?.some((u) => u.file === "quality-gate.md" && u.detail.includes(`## ${omitted}`))) {
        scriptProblems.push(`gate.mjs missed a quality-gate.md report without "## ${omitted}" (exit ${code}, want 1)`);
      }
    }

    // Regression: PASS needs a named approver. "pending", the unfilled
    // "<name / pending>" template value and an absent line all fail.
    for (const approvedBy of ["pending", "<name / pending>", "pending (awaiting sign-off)", "TBD", ""]) {
      await writeFile(gateMdPath, gateReport("**Verdict: PASS**", { approvedBy }), "utf8");
      const code = await runGate();
      const json = await readGateJson();
      if (code !== 1 || json?.releaseVerdict !== null
        || !json?.unresolved?.some((u) => u.file === "quality-gate.md" && /release approval/.test(u.detail))) {
        scriptProblems.push(`gate.mjs accepted a PASS with unrecorded approval "${approvedBy}" (exit ${code}, verdict ${json?.releaseVerdict ?? "null"}, want 1/null)`);
      }
    }
    // A table row form of the approval, and a FAIL report, which needs no
    // approval, behave as documented.
    await writeFile(gateMdPath, gateReport("**Verdict: PASS**").replace("- Approved by: Fixture Owner, 2026-01-02", "| Approved by | Fixture Owner |"), "utf8");
    const tableApprovalCode = await runGate();
    if (tableApprovalCode !== 0) scriptProblems.push(`gate.mjs did not read a "| Approved by | name |" row as recorded approval (exit ${tableApprovalCode}, want 0)`);
    await writeFile(gateMdPath, gateReport("**Verdict: FAIL**", { approvedBy: "pending" }), "utf8");
    const failNoApprovalCode = await runGate();
    const failNoApprovalJson = await readGateJson();
    if (failNoApprovalCode !== 1 || failNoApprovalJson?.releaseVerdict !== "FAIL"
      || failNoApprovalJson?.unresolved?.some((u) => u.file === "quality-gate.md")) {
      scriptProblems.push(`gate.mjs mishandled a complete FAIL report without approval (exit ${failNoApprovalCode}, verdict ${failNoApprovalJson?.releaseVerdict ?? "null"})`);
    }

    // Regression: Markdown-decorated verdict forms and a table row are read
    // back as PASS; the unfilled "PASS | FAIL" template is not a verdict.
    for (const line of ["**Verdict:** PASS", "- **Verdict:** PASS", "Verdict: **PASS**", "| Verdict | PASS |"]) {
      await writeFile(gateMdPath, gateReport(line), "utf8");
      const code = await runGate();
      const json = await readGateJson();
      if (code !== 0 || json?.releaseVerdict !== "PASS") {
        scriptProblems.push(`gate.mjs did not read "${line}" as PASS (exit ${code}, verdict ${json?.releaseVerdict ?? "null"})`);
      }
    }
    await writeFile(gateMdPath, "# Release Quality Gate\n\n**Verdict: PASS | FAIL**  (generated <date>, commit <sha>)\n", "utf8");
    const templateVerdictCode = await runGate();
    const templateVerdictJson = await readGateJson();
    if (templateVerdictCode !== 3 || templateVerdictJson?.releaseVerdict !== null) {
      scriptProblems.push(`gate.mjs treated the unfilled PASS | FAIL template as a verdict (exit ${templateVerdictCode}, verdict ${templateVerdictJson?.releaseVerdict ?? "null"})`);
    }

    // Regression: generate-commands --check must work from a Windows-style
    // CRLF checkout (all three OSes run this in CI), and must still fail when
    // a generated file really drifts from the canonical command.
    try {
      const genRoot = join(sandbox, "gen");
      await mkdir(join(genRoot, "scripts"), { recursive: true });
      await mkdir(join(genRoot, "commands"), { recursive: true });
      await copyFile(join(root, "scripts", "generate-commands.mjs"), join(genRoot, "scripts", "generate-commands.mjs"));
      const crlfCanonical = (await readFile(join(root, "commands", "webmaster.md"), "utf8")).replace(/\r?\n/g, "\r\n");
      await writeFile(join(genRoot, "commands", "webmaster.md"), crlfCanonical, "utf8");
      const genScript = join(genRoot, "scripts", "generate-commands.mjs");
      const genCode = async (extra = []) => {
        try { await run(process.execPath, [genScript, ...extra], { timeout: 20000 }); return 0; }
        catch (e) { return e.code ?? 1; }
      };
      if (await genCode() !== 0) scriptProblems.push("generate-commands.mjs could not generate from a CRLF canonical file");
      if (await genCode(["--check"]) !== 0) scriptProblems.push("generate-commands.mjs --check failed on generated files from a CRLF canonical file");
      await writeFile(join(genRoot, ".opencode", "commands", "webmaster.md"), "drift\n", "utf8");
      if (await genCode(["--check"]) !== 1) scriptProblems.push("generate-commands.mjs --check did not flag a drifted command file (want exit 1)");
    } catch (e) {
      scriptProblems.push(`generate-commands CRLF regression failed: ${e.message}`);
    }

    // URL-mode regression on a throwaway local server: SSRF refusals,
    // sitemap-seeded breadth-first crawl, robots skip, and manual redirect
    // following, without touching the public network.
    const { createServer } = await import("node:http");
    const srv = createServer();
    await new Promise((done) => srv.listen(0, "127.0.0.1", done));
    const port = srv.address().port;
    const base = `http://127.0.0.1:${port}`;
    const urlPage = (name, extra = "") => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Fixture ${name}</title><meta name="description" content="A fixture page with a description long enough for the audit script."><link rel="canonical" href="${base}/${name}"><meta property="og:type" content="website"><meta property="og:title" content="Fixture ${name}"><meta property="og:description" content="Fixture."><meta property="og:image" content="${base}/og.png"><meta property="og:url" content="${base}/${name}"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="Fixture ${name}"><meta name="twitter:description" content="Fixture."><meta name="twitter:image" content="${base}/og.png"></head><body><h1>Fixture ${name}</h1><p>Body text long enough to clear the thin content threshold of two hundred characters. This paragraph repeats useful words so the rendered text count is safely above the limit used by the audit script for every fixture page.</p>${extra}</body></html>`;
    // The home page lives at /home/ and "/" redirects to it, like a site that
    // normalizes its root URL. The home page links back to "/", so following
    // that link re-reaches /home/: it must fold into the existing entry, not
    // audit the page twice (a duplicate entry raises a false title-duplicate).
    const routes = {
      "/home/": urlPage("home", `<a href="/">Home</a> <nav><a href="/nav-only">Nav</a></nav> <a href="/a">A</a> <a href=/b>B unquoted</a> <a href="/redir">Redirect</a> <a href="/hop1">Hop</a> <a href="/temp">Temp</a> <a href="/old">Old</a> <a href="/noindexed">Noindex</a> <a href="/xrobots">XRobots</a>`),
      "/a": urlPage("a", `<a href="/deep">Deep</a>`),
      "/b": urlPage("b"),
      "/new": urlPage("new"),
      "/deep": urlPage("deep"),
      "/nav-only": urlPage("nav-only"),
      "/sitemap-only": urlPage("sitemap-only"),
      "/noindexed": urlPage("noindexed").replace("</head>", '<meta name="robots" content="noindex"></head>'),
      "/xrobots": urlPage("xrobots"),
      "/private/secret": urlPage("secret"),
      "/robots.txt": `User-agent: *\nAllow: /\nDisallow: /private/\n\nUser-agent: Googlebot\nDisallow: /\n\nSitemap: ${base}/sitemap.xml\n`,
      "/sitemap.xml": `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${base}/a</loc></url><url><loc>${base}/sitemap-only</loc></url><url><loc>${base}/private/secret</loc></url></urlset>`,
    };
    srv.on("request", (req, res) => {
      const path = req.url.split("?")[0];
      if (path === "/") { res.writeHead(301, { location: "/home/" }); res.end(); return; }
      if (path === "/redir") { res.writeHead(302, { location: "/b" }); res.end(); return; }
      if (path === "/hop1") { res.writeHead(301, { location: "/hop2" }); res.end(); return; }
      if (path === "/hop2") { res.writeHead(302, { location: "/b" }); res.end(); return; }
      if (path === "/temp") { res.writeHead(302, { location: "/b" }); res.end(); return; }
      if (path === "/old") { res.writeHead(301, { location: "/new" }); res.end(); return; }
      if (path === "/xrobots") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex" });
        res.end(routes[path]);
        return;
      }
      const body = routes[path];
      if (body === undefined) { res.writeHead(404); res.end("not found"); return; }
      const type = path.endsWith(".txt") ? "text/plain" : path.endsWith(".xml") ? "application/xml" : "text/html; charset=utf-8";
      res.writeHead(200, { "content-type": type });
      res.end(body);
    });
    let urlMode = "ok";
    let urlRun = 0;
    const urlAudit = async (target, extraArgs = []) => {
      urlRun += 1;
      const out = join(sandbox, `url-audit-${urlRun}.json`);
      let code = 0;
      try { await run(process.execPath, [audit, "--url", target, "--out", out, ...extraArgs], { timeout: 30000 }); }
      catch (e) { code = e.code ?? 1; }
      let json = null;
      try { json = JSON.parse(await readFile(out, "utf8")); } catch { /* refused runs write no report */ }
      return { code, json };
    };
    try {
      const refused = await urlAudit(base);
      if (refused.code !== 2) { urlMode = "FAIL"; scriptProblems.push(`audit.mjs did not refuse a loopback --url (exit ${refused.code}, want 2)`); }
      const octal = await urlAudit(`http://0177.0.0.1:${port}`);
      if (octal.code !== 2) { urlMode = "FAIL"; scriptProblems.push(`audit.mjs did not refuse an octal loopback --url (exit ${octal.code}, want 2)`); }
      const crawl = await urlAudit(base, ["--allow-private"]);
      // Redirects fold into the final page entry, so every URL is audited
      // once and a page that links back to a redirect source is not reported
      // as a duplicate title.
      const urls = (crawl.json?.pages ?? []).map((p) => p.url);
      const crawlOk = crawl.json
        && urls.some((u) => u.endsWith("/deep"))
        && urls.some((u) => u.endsWith("/sitemap-only"))
        && urls.some((u) => u.endsWith("/b"))
        && (crawl.json.site.robotsSkipped ?? 0) >= 1
        && !urls.some((u) => u.includes("secret"))
        && crawl.json.pages.some((p) => p.requestedUrl)
        && crawl.json.pages.filter((p) => p.url.endsWith("/home/")).length === 1
        && !crawl.json.pages.some((p) => (p.findings ?? []).some((f) => f.rule === "title-duplicate"))
        && crawl.json.pages.some((p) => p.url.endsWith("/b") && p.findings.some((f) => f.rule === "no-raw-links"));
      if (!crawlOk) { urlMode = "FAIL"; scriptProblems.push("audit.mjs url-mode crawl regression failed (deep/sitemap/robots/redirect/dedupe checks)"); }
      // Link-graph regression: /sitemap-only is an orphan, /a has a contextual
      // inbound link, /nav-only is reached only through <nav>, max depth is 2.
      const graph = crawl.json?.site?.linkGraph;
      const graphOk = graph
        && graph.complete === true
        && graph.orphans.includes("/sitemap-only")
        && (graph.inbound["/a"] ?? 0) >= 1
        && (graph.contextualInbound["/a"] ?? 0) >= 1
        && graph.navOnlyPages.includes("/nav-only")
        && graph.deepPages.length === 0;
      if (!graphOk) { urlMode = "FAIL"; scriptProblems.push("audit.mjs url-mode link-graph regression failed (orphan/inbound/contextual/nav-only/depth checks)"); }
      // Redirect-source links resolve to the final audited page: the home
      // page links to /old (301 -> /new), so /new has an inbound edge at depth
      // 1 and no ghost "/old" node or false orphan is reported.
      const aliasGraphOk = graph
        && (graph.inbound["/new"] ?? 0) >= 1
        && graph.depth["/new"] === 1
        && graph.inbound["/old"] === undefined
        && !graph.orphans.includes("/new")
        && !(crawl.json?.site?.errors || []).some((e) => e.rule === "orphan-page" && /\/new\b/.test(e.detail));
      if (!aliasGraphOk) { urlMode = "FAIL"; scriptProblems.push("audit.mjs did not resolve a link to a redirect source onto its final page in the link graph"); }
      // Noindex regression: the audit marks the page and lists it site-wide.
      const noindexOk = crawl.json?.site?.noindexPages?.some((u) => u.endsWith("/noindexed"));
      if (!noindexOk) { urlMode = "FAIL"; scriptProblems.push("audit.mjs did not list a noindex page in site.noindexPages"); }
      // Googlebot and AI-bot groups are evaluated separately from the wildcard.
      const robotsAgentsOk = crawl.json?.site?.robots?.googlebotAllowed === false
        && crawl.json.site.errors.some((e) => e.rule === "robots-blocks-googlebot")
        && crawl.json.site.robots.aiAccess
        && typeof crawl.json.site.robots.aiAccess.gptbot === "boolean";
      if (!robotsAgentsOk) { urlMode = "FAIL"; scriptProblems.push("audit.mjs did not evaluate Googlebot/AI bot robots groups"); }
      // X-Robots-Tag must feed the same noindex signal as the meta tag.
      const headerNoindexOk = crawl.json?.site?.noindexPages?.some((u) => u.endsWith("/xrobots"));
      if (!headerNoindexOk) { urlMode = "FAIL"; scriptProblems.push("audit.mjs did not read X-Robots-Tag as noindex"); }
      // Redirect chains: more than one hop is an error, a temporary hop is a warning.
      const redirectOk = crawl.json?.pages?.some((p) => p.findings?.some((f) => f.rule === "redirect-multi-hop"))
        && crawl.json.pages.some((p) => p.findings?.some((f) => f.rule === "redirect-not-permanent"));
      if (!redirectOk) { urlMode = "FAIL"; scriptProblems.push("audit.mjs did not record multi-hop and temporary redirects"); }
      // A complete crawl verifies the sitemap; a truncated crawl must say otherwise.
      if (crawl.json?.site?.sitemap?.verified !== true) { urlMode = "FAIL"; scriptProblems.push("audit.mjs did not mark a complete sitemap crawl as verified"); }
      const truncated = await urlAudit(base, ["--allow-private", "--max", "2"]);
      if (truncated.json?.site?.sitemap?.verified !== false) { urlMode = "FAIL"; scriptProblems.push("audit.mjs did not mark a truncated sitemap crawl as unverified"); }
    } finally {
      srv.closeAllConnections?.();
      await new Promise((done) => srv.close(done));
    }

    fixtureNote = `audit: ${auditSummary || "no output"} | gate: ${gateSummary || "no output"} | regressions: blocked=${blockedCode === 1 ? "ok" : "FAIL"}, verdict=${verdictCode === 0 ? "ok" : "FAIL"}, dir-files=${dirFiles}, url-mode=${urlMode}`;
  } catch (e) {
    scriptProblems.push(`fixture run failed: ${e.message}`);
  }
  record(7, "scripts pass --check, --help, and run on a fixture", scriptProblems.length === 0,
    scriptProblems.join("; ") || `${scriptFiles.length} scripts; ${fixtureNote}`);

  // ---------------------------------------------------------------- 8 risk surface
  const risk = [];
  const envHits = [];
  const secretHits = [];
  for (const f of scriptFiles) {
    const rel = relative(root, f);
    if (rel === join("scripts", "validate.mjs")) continue; // self-scan
    const text = await read(f);
    if (!text) continue;
    text.split("\n").forEach((line, i) => {
      const t = line.trim();
      if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) return;
      if (/\bfetch\s*\(|node:https?:|node:dns|require\(["']https?["']\)/.test(line)) risk.push(`${rel}:${i + 1}: network — ${t.slice(0, 80)}`);
      if (/\b(rm|rmSync|unlink|unlinkSync|rmdir|fs\.rm)\b/.test(line)) risk.push(`${rel}:${i + 1}: delete — ${t.slice(0, 80)}`);
      if (/process\.env\.[A-Z0-9_]/.test(line)) envHits.push(`${rel}:${i + 1}: env — ${t.slice(0, 80)}`);
      if (/(\.ssh|id_rsa|\.aws\/credentials|\.npmrc)/.test(line)) secretHits.push(`${rel}:${i + 1}: secret-path — ${t.slice(0, 80)}`);
    });
  }
  record(8, "script risk surface enumerated", secretHits.length === 0,
    `network ${risk.filter((r) => r.includes("network")).length}, delete ${risk.filter((r) => r.includes("delete")).length}, env ${envHits.length}, secret-path ${secretHits.length}`);
  if (secretHits.length) details.push(...secretHits.map((h) => `8. secret access: ${h}`));

  // ---------------------------------------------------------------- 9 license
  const licensePath = join(root, "LICENSE");
  let licenseOk = false;
  try { licenseOk = (await stat(licensePath)).isFile(); } catch { licenseOk = false; }
  record(9, "LICENSE present", licenseOk, licenseOk ? "LICENSE found" : "LICENSE missing (MIT, Kaan Can Güner expected)");

  // ---------------------------------------------------------------- 11 bootstrap
  const bootstrapProblems = [];
  const bootstrapPath = join(root, "skills", "website-master", "scripts", "bootstrap.mjs");
  let bootstrapText = "";
  try { bootstrapText = await read(bootstrapPath); } catch { bootstrapText = ""; }
  if (!bootstrapText) bootstrapProblems.push("skills/website-master/scripts/bootstrap.mjs missing");
  else {
    // No option may carry a package source, and the install path needs --yes.
    // Patterns tolerate whitespace variation so a behavior-preserving reformat
    // does not fail the check; a semantic change still must.
    for (const banned of ["--source", "--url", "--repo", "--from"]) {
      if (bootstrapText.includes(`"${banned}"`)) bootstrapProblems.push(`accepts ${banned}, which could retarget a package`);
    }
    if (!/flags\.has\("--yes"\)/.test(bootstrapText)) bootstrapProblems.push("no --yes approval gate");
    if (!/!flags\.has\("--yes"\)\s*\)\s*return 1;/.test(bootstrapText)) bootstrapProblems.push("missing required packages do not stop without --yes");

    // Scope: project is the default, -g only behind --global.
    if (!/flags\.has\("--global"\)\s*\?\s*"global"\s*:\s*"project"/.test(bootstrapText)) bootstrapProblems.push("scope default is not project with an opt-in --global");
    if (!/scope === "global"\s*\)\s*args\.push\("-g"\)/.test(bootstrapText)) bootstrapProblems.push("-g is not gated behind the --global opt-in");

    // Agent: never guessed.
    if (!/--agent/.test(bootstrapText)) bootstrapProblems.push("no --agent option");
    if (!/detection\.detected\.length === 1\s*\?\s*detection\.detected\[0\]\s*:\s*null/.test(bootstrapText)) bootstrapProblems.push("agent is chosen without requiring a single detection");
    // Report mode must still exit 1 when required packages are missing, even
    // though the agent cannot be chosen yet (0 only when nothing is missing).
    if (!/if \(blocked\)\s*return flags\.has\("--yes"\)\s*\?\s*2\s*:\s*missingRequired\.length\s*\?\s*1\s*:\s*0;/.test(bootstrapText)) bootstrapProblems.push("ambiguous or missing agent does not stop the install, or report mode exits 0 with missing packages");
    // An install that cannot be confirmed afterwards is not a success.
    if (!/if \(still\.length\)\s*\{[\s\S]{0,700}?Could not confirm[\s\S]{0,700}?return 1;/.test(bootstrapText)) bootstrapProblems.push("an unconfirmed post-install check does not exit 1");

    // The CLI that copies the skills is pinned too, and npx runs unattended.
    if (!/const SKILLS_CLI_VERSION = "\d+\.\d+\.\d+";/.test(bootstrapText)) bootstrapProblems.push("skills CLI version is not pinned");
    if (!/\["-y",\s*`skills@\$\{SKILLS_CLI_VERSION\}`/.test(bootstrapText)) bootstrapProblems.push("npx is not run with -y and the pinned CLI");

    // Skills: explicit names only.
    if (/--skill["'],\s*["']\*/.test(bootstrapText)) bootstrapProblems.push("installs with a --skill wildcard");
    if (!/for \(const skill of [A-Za-z.]+\)\s*args\.push\("--skill",\s*skill\)/.test(bootstrapText)) bootstrapProblems.push("skill names are not passed one by one");

    // Staged install: --stage may only select skills already in the fixed
    // PACKAGES list, and every required skill must be reachable from a stage.
    if (!/--stage/.test(bootstrapText)) bootstrapProblems.push("no --stage option");
    else {
      try {
        const mod = await import(pathToFileURL(bootstrapPath).href);
        const stages = mod.STAGES;
        const ids = mod.STAGE_IDS;
        const requiredSkills = (mod.PACKAGES ?? []).filter((p) => p.kind === "required").flatMap((p) => p.skills ?? []);
        const requiredSet = new Set(requiredSkills);
        if (!Array.isArray(stages) || stages.length === 0) bootstrapProblems.push("STAGES list missing or empty");
        else {
          const stageIds = new Set();
          const reachable = new Set();
          for (const s of stages) {
            if (!s.id || typeof s.id !== "string" || !s.id.trim()) bootstrapProblems.push("stage without an id");
            if (!Array.isArray(s.skills)) { bootstrapProblems.push(`stage ${s.id}: skills must be an array`); continue; }
            for (const id of new Set([s.id, s.name].filter(Boolean))) {
              if (stageIds.has(id)) bootstrapProblems.push(`duplicate stage id ${id}`);
              stageIds.add(id);
            }
            for (const skill of s.skills) {
              if (!requiredSet.has(skill)) bootstrapProblems.push(`stage ${s.id}: skill "${skill}" is not in the required PACKAGES list`);
              reachable.add(skill);
            }
          }
          for (const skill of requiredSet) if (!reachable.has(skill)) bootstrapProblems.push(`required skill "${skill}" is not reachable from any stage`);
          if (!Array.isArray(ids) || ids.length !== stageIds.size || ids.some((id) => !stageIds.has(id))) {
            bootstrapProblems.push("STAGE_IDS does not match the STAGES list");
          }
        }
      } catch { /* PACKAGES import failure already reported above */ }
    }
    // Runtime: a stage with no external skill exits 0, an unknown stage is a
    // usage error (64), and a stage-scoped --json plan lists only its skills.
    let stageProbeDir = null;
    try {
      stageProbeDir = await mkdtemp(join(tmpdir(), "wmskill-stage-"));
      await writeFile(join(stageProbeDir, "package.json"), "{}", "utf8");
      const runBootstrap = async (extra = []) => {
        let stdout = "";
        let code = 0;
        try { stdout = (await run(process.execPath, [bootstrapPath, ...extra], { timeout: 20000, cwd: stageProbeDir })).stdout || ""; }
        catch (e) { code = e.code ?? 1; stdout = e.stdout || ""; }
        return { code, stdout };
      };
      const seoStage = await runBootstrap(["--stage", "6", "--json"]);
      if (seoStage.code !== 0) bootstrapProblems.push(`--stage 6 (seo) exited ${seoStage.code}, want 0`);
      const badStage = await runBootstrap(["--stage", "bogus"]);
      if (badStage.code !== 64) bootstrapProblems.push(`an unknown --stage exited ${badStage.code}, want 64`);
      const testingStage = await runBootstrap(["--stage", "testing", "--agent", "opencode", "--json"]);
      let testingJson = null;
      try { testingJson = JSON.parse(testingStage.stdout); } catch { /* reported below */ }
      const testingSkills = (testingJson?.rows ?? []).flatMap((r) => r.skills ?? []).sort().join(",");
      if (testingStage.code !== 1 || testingJson?.stage !== "testing" || testingSkills !== "browser-testing-with-devtools,test-driven-development") {
        bootstrapProblems.push(`--stage testing --json did not scope to its two skills (exit ${testingStage.code}, stage ${testingJson?.stage ?? "?"}, skills ${testingSkills || "?"})`);
      }
      const coreStage = await runBootstrap(["--stage", "core", "--agent", "opencode", "--json"]);
      let coreJson = null;
      try { coreJson = JSON.parse(coreStage.stdout); } catch { /* reported below */ }
      const coreSkills = [...new Set((coreJson?.rows ?? []).flatMap((r) => r.skills ?? []))].sort().join(",");
      if (coreStage.code !== 1 || coreSkills !== "brainstorming,planning-and-task-breakdown,writing-plans") {
        bootstrapProblems.push(`--stage core --json did not scope to the first-run skills (exit ${coreStage.code}, skills ${coreSkills || "?"})`);
      }
    } catch (e) {
      bootstrapProblems.push(`stage probe failed: ${e.message}`);
    } finally {
      if (stageProbeDir) await rm(stageProbeDir, { recursive: true, force: true });
    }

    // The skill text must describe the script relative to the skill folder,
    // with no absolute harness path.
    const wmSkillText = (await read(join(root, "skills", "website-master", "SKILL.md"))) || "";
    if (/<[a-z-]*skill-dir>/.test(wmSkillText)) bootstrapProblems.push("website-master SKILL.md contains a placeholder absolute skill path");
    const describesRelative = /skill[- ]folder[^\n]{0,60}scripts\/bootstrap\.mjs/i.test(wmSkillText)
      || /skill folder's `scripts\/` directory/.test(wmSkillText);
    if (!describesRelative) bootstrapProblems.push("website-master SKILL.md does not describe the script path relative to the skill folder");

    try {
      const mod = await import(pathToFileURL(bootstrapPath).href);
      const list = mod.PACKAGES;
      if (!Array.isArray(list) || list.length === 0) bootstrapProblems.push("PACKAGES list missing or empty");
      else {
        const seen = new Set();
        for (const pkg of list) {
          const label = pkg.id ?? "(no id)";
          if (!["required", "optional"].includes(pkg.kind)) bootstrapProblems.push(`${label}: kind must be required or optional`);
          if (!VERIFIED[pkg.repo]) bootstrapProblems.push(`${label}: repo ${pkg.repo} is not a verified upstream repo`);
          if (!/^[0-9a-f]{40}$/.test(String(pkg.pin))) bootstrapProblems.push(`${label}: pin "${pkg.pin}" is not a full 40-character commit SHA`);
          if (!pkg.ref) bootstrapProblems.push(`${label}: no tag in ref`);
          if (!readmeText.includes(pkg.pin)) bootstrapProblems.push(`${label}: pin not documented in README`);
          if (!readmeText.includes(pkg.ref)) bootstrapProblems.push(`${label}: tag ${pkg.ref} not documented in README`);
          if (typeof pkg.source !== "function" && !/return\s+`\$\{pkg\.repo\}@\$\{pkg\.pin\}`/.test(bootstrapText)) {
            bootstrapProblems.push(`${label}: no source and no derived repo@pin`);
          } else {
            const derived = typeof pkg.source === "function" ? pkg.source() : `${pkg.repo}@${pkg.pin}`;
            if (derived !== `${pkg.repo}@${pkg.pin}`) bootstrapProblems.push(`${label}: install source must be repo@pin`);
          }
          for (const skill of pkg.skills ?? []) {
            const known = (VERIFIED[pkg.repo] ?? []).includes(skill);
            if (!known && !LOCAL_SKILLS.includes(skill)) bootstrapProblems.push(`${label}: skill "${skill}" not in ${pkg.repo}`);
          }
          if (seen.has(pkg.id)) bootstrapProblems.push(`duplicate package id ${label}`);
          seen.add(pkg.id);
        }
      }
    } catch (e) {
      bootstrapProblems.push(`import failed: ${e.message}`);
    }
  }
  record(11, "bootstrap installs only a fixed, pinned, approved list", bootstrapProblems.length === 0,
    bootstrapProblems.join("; ") || "commit pins, --yes gate, project scope default, explicit agent, explicit skill names, staged --stage selection, relative path, exit 1 on missing or unconfirmed packages");

  // ---------------------------------------------------------------- 13 stage maps
  // STAGES in bootstrap.mjs is the source of truth. Two human-readable tables
  // copy it: the bootstrap table in skills/website-master/stages.md and the
  // --stage column of the dependency table in README.md. Both are parsed and
  // compared here, so a skill added, moved, or dropped in the script without
  // updating the docs (or the reverse) fails the self-check.
  const stageMapProblems = [];
  const tickTokens = (cell) => [...String(cell).matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);
  const parseBootstrapRows = (text) => {
    const rows = [];
    for (const line of text.split("\n")) {
      if (!/^\s*\|/.test(line)) continue;
      const cells = line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
      if (cells.length !== 3) continue;
      // Skip the header row ("| Stage | `--stage` | External skills installed |").
      if (/^stage$/i.test(cells[0]) && /^external skills/i.test(cells[2])) continue;
      const ids = tickTokens(cells[1]);
      if (ids.length === 0) continue;
      rows.push({ label: cells[0], ids, tokens: tickTokens(cells[2]) });
    }
    return rows;
  };
  const parseReadmeStageRows = (text) => {
    const rows = [];
    for (const line of text.split("\n")) {
      const m = line.match(/^\|\s*`([a-z0-9-]+)`\s*\|\s*([a-z0-9-]+\/[a-z0-9-]+)\s*\|\s*([^|]*)\|\s*([^|]*)\|\s*$/);
      if (!m) continue;
      rows.push({ skill: m[1], repo: m[2], stage: m[3].trim(), ids: tickTokens(m[4]) });
    }
    return rows;
  };
  const checkStageTables = ({ stages, stageIds, requiredSkills, stagesText, readmeText: depText }) => {
    const problems = [];
    const byId = new Map();
    for (const s of stages ?? []) for (const id of [s.id, s.name]) if (id) byId.set(id, s);
    const idSet = new Set(stageIds ?? []);
    const required = new Set(requiredSkills ?? []);
    const optional = new Set(["impeccable"]);

    // stages.md §Bootstrap stages
    const seen = new Map();
    for (const row of parseBootstrapRows(stagesText ?? "")) {
      const unknown = row.ids.filter((id) => !idSet.has(id));
      if (unknown.length) { problems.push(`stages.md: unknown --stage id ${unknown.join(", ")} in row "${row.label}"`); continue; }
      const entries = new Set(row.ids.map((id) => byId.get(id)));
      if (entries.size !== 1) { problems.push(`stages.md: row "${row.label}" mixes stage ids ${row.ids.join(", ")}`); continue; }
      const entry = [...entries][0];
      seen.set(entry, (seen.get(entry) ?? 0) + 1);
      const claimed = row.tokens.filter((t) => !t.includes("/") && !t.includes(".") && !optional.has(t));
      const expected = new Set(entry.skills);
      for (const skill of expected) if (!claimed.includes(skill)) problems.push(`stages.md: row "${row.label}" (${entry.id}) is missing skill "${skill}"`);
      for (const skill of claimed) if (!expected.has(skill)) problems.push(`stages.md: row "${row.label}" (${entry.id}) lists "${skill}", which STAGES does not assign to it`);
    }
    for (const s of stages ?? []) {
      if (!seen.has(s)) problems.push(`stages.md: no bootstrap table row for stage "${s.id}"`);
      else if (seen.get(s) > 1) problems.push(`stages.md: stage "${s.id}" appears in ${seen.get(s)} bootstrap rows`);
    }

    // README.md dependency table with the --stage column
    const readmeCovered = new Map();
    for (const row of parseReadmeStageRows(depText ?? "")) {
      if (!required.has(row.skill) && !optional.has(row.skill)) { problems.push(`README: unknown skill "${row.skill}" in the dependency table`); continue; }
      if (row.ids.length === 0) {
        if (required.has(row.skill)) problems.push(`README: required skill "${row.skill}" has no --stage id`);
        continue;
      }
      if (!required.has(row.skill)) { problems.push(`README: optional skill "${row.skill}" must not list a --stage id`); continue; }
      readmeCovered.set(row.skill, (readmeCovered.get(row.skill) ?? 0) + 1);
      for (const id of row.ids) {
        if (!idSet.has(id)) { problems.push(`README: "${row.skill}" lists unknown --stage id "${id}"`); continue; }
        const entry = byId.get(id);
        if (!entry.skills.includes(row.skill)) problems.push(`README: "${row.skill}" lists --stage "${id}", but STAGES does not install it there`);
      }
    }
    for (const skill of required) {
      if (!readmeCovered.has(skill)) problems.push(`README: required skill "${skill}" has no dependency table row with a --stage id`);
      else if (readmeCovered.get(skill) > 1) problems.push(`README: required skill "${skill}" has ${readmeCovered.get(skill)} dependency table rows`);
    }
    return problems;
  };
  let stageMapDetail = "";
  try {
    const mod = await import(pathToFileURL(bootstrapPath).href);
    const base = {
      stages: mod.STAGES ?? [],
      stageIds: mod.STAGE_IDS ?? [],
      requiredSkills: (mod.PACKAGES ?? []).filter((p) => p.kind === "required").flatMap((p) => p.skills ?? []),
      stagesText: (await read(join(root, "skills", "website-master", "stages.md"))) || "",
      readmeText: await read(join(root, "README.md")) || "",
    };
    const real = checkStageTables(base);
    stageMapProblems.push(...real);

    // Mutation self-tests: the checker must catch the drift it exists to stop.
    const mutations = [
      ["stages.md drops a stage row", { stagesText: base.stagesText.replace(/^\|\s*7 Performance\s*\|.*$/m, "") }, /stage "7"/],
      ["stages.md adds an unassigned skill", { stagesText: base.stagesText.replace(/(\|\s*6 SEO\s*\|[^|]*\|)[^|]*\|/, "$1 `bogus-skill` |") }, /bogus-skill/],
      ["stages.md removes a skill from a row", { stagesText: base.stagesText.replace("| `test-driven-development`, `browser-testing-with-devtools` |", "| `test-driven-development` |") }, /missing skill "browser-testing-with-devtools"/],
      ["README moves a skill to the wrong stage", { readmeText: base.readmeText.replace(/(\|\s*`api-and-interface-design`\s*\|[^|]*\|[^|]*\|)\s*`5`,\s*`backend`\s*\|/, "$1 `4`, `frontend` |") }, /api-and-interface-design.*"4".*does not install it there/],
      ["README gives the optional skill a stage id", { readmeText: base.readmeText.replace(/(\|\s*`impeccable`\s*\|[^|]*\|[^|]*\|)\s*—\s*\|/, "$1 `3`, `design` |") }, /optional skill "impeccable"/],
      ["README drops a required skill row", { readmeText: base.readmeText.replace(/^\|\s*`brainstorming`\s*\|.*$/m, "") }, /brainstorming.*no dependency table row/],
    ];
    for (const [name, patch, wanted] of mutations) {
      const changed = Object.keys(patch).some((k) => patch[k] !== base[k]);
      if (!changed) { stageMapProblems.push(`self-test "${name}" did not change the source text`); continue; }
      const found = checkStageTables({ ...base, ...patch });
      if (!found.some((p) => wanted.test(p))) stageMapProblems.push(`self-test "${name}" was not detected`);
    }
    stageMapDetail = real.length ? `${real.length} mismatch(es)` : `${base.stages.length} stages and ${base.requiredSkills.length} required skills match stages.md and README; ${mutations.length} drift self-tests detected`;
  } catch (e) {
    stageMapProblems.push(`stage map check failed: ${e.message}`);
  }
  record(13, "stage tables in stages.md and README match bootstrap STAGES", stageMapProblems.length === 0,
    stageMapProblems.join("; ") || stageMapDetail);

  // ---------------------------------------------------------------- output
  // Remove only the directory mkdtemp created for this run, and only after
  // confirming it still sits under the expected temp prefix.
  async function removeSandbox(dir) {
    if (!dir) return false;
    const resolvedDir = resolve(dir);
    const resolvedPrefix = resolve(sandboxPrefix);
    // mkdtemp appends its random suffix directly to the prefix, so the parent
    // must be exactly tmpdir() and the basename must start with the prefix.
    if (dirname(resolvedDir) !== resolve(tmpdir())) return false;
    const base = basename(resolvedDir);
    if (!base.startsWith(basename(resolvedPrefix)) || base.length <= basename(resolvedPrefix).length) return false;
    try { await rm(resolvedDir, { recursive: true, force: true }); return true; }
    catch { return false; }
  }

  const width = Math.max(...results.map((r) => r.title.length));
  const pad = (s, n) => s + " ".repeat(Math.max(0, n - s.length));
  console.log("");
  console.log(`${pad("#", 3)} ${pad("Check", width)} Status`);
  console.log(`${"-".repeat(3)} ${"-".repeat(width)} ------`);
  for (const r of results) console.log(`${pad(r.id, 3)} ${pad(r.title, width)} ${r.status}`);
  console.log("");
  console.log("Details:");
  for (const r of results) console.log(`  ${r.id}. ${r.detail}`);
  if (allowedMentions) console.log(`  note: README/AGENTS.md contain ${allowedMentions} product mentions in the compatibility table — expected.`);
  console.log(`  note: fixture used a unique temp dir under ${sandboxPrefix} and was removed after the run.`);
  if (risk.length || envHits.length) {
    console.log("");
    console.log("Risk surface (informational, not a failure):");
    for (const r of risk) console.log(`  - ${r}`);
    for (const r of envHits) console.log(`  - ${r}`);
  }
  if (details.length) {
    console.log("");
    console.log("Errors to fix:");
    for (const d of details) console.log(`  - ${d}`);
  } else {
    console.log("");
    console.log("Errors to fix: none.");
  }
  const failed = results.filter((r) => r.status === "FAIL").length;
  const passed = results.length - failed;
  const removed = await removeSandbox(sandbox);
  console.log("");
  console.log(`RESULT: ${failed === 0 ? "PASS" : "FAIL"} — ${passed}/${results.length} checks passed, ${failed} failed.`);
  if (verbose) console.log(`Skipped docs/ outputs: ${skippedOutputs.length}`);
  if (!removed && sandbox) console.log(`Temp fixture left in place for inspection: ${sandbox}`);
  return failed === 0 ? 0 : 1;
}

// Set exitCode instead of calling process.exit: console output stays complete
// when stdout is a pipe.
process.exitCode = await main();
