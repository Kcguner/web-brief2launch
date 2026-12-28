#!/usr/bin/env node
// Release gate structural check. No dependencies. Node.js >= 22.
//
// Run from anywhere, pointing at the skill folder and the project docs:
//   node <skill-folder>/scripts/gate.mjs --docs <project>/docs --out <project>/docs/quality-gate.json
//
// Verifies that every required stage output exists, is non-trivial, and has no
// unresolved markers. It does not judge quality: it produces the structure for
// the human/agent review. The release verdict is read from docs/quality-gate.md
// once the manual checklist has been walked. Exit 1 on structural FAIL or a
// recorded release FAIL, 2 on bad arguments or an unwritable report, 3 when
// structure passes but no release verdict is recorded yet, 0 when structure
// passes and quality-gate.md records a release PASS (see --help).

import { readFile, writeFile, readdir, mkdir, rename, unlink } from "node:fs/promises";
import { join, resolve, dirname, relative, sep } from "node:path";

if (Number(process.versions.node.split(".")[0]) < 22) {
  console.error(`Node.js 22 or newer is required (found ${process.versions.node}).`);
  process.exit(2);
}

const args = process.argv.slice(2);
// get returns undefined when the flag is absent, and exits 2 when the flag has
// no value or the next argv entry is another flag.
const get = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const value = args[i + 1];
  if (value === undefined || value.startsWith("-")) {
    console.error(`${name} needs a path`);
    process.exit(2);
  }
  return value;
};

// Arguments are validated before --help, so a flag that swallowed the next flag
// still fails loudly instead of printing usage and exiting 0.
const docsArg = get("--docs") ?? "./docs";
const outArg = get("--out") ?? join(docsArg, "quality-gate.json");

if (args.includes("--help") || args.includes("-h")) {
  console.log(`Usage: node <skill-folder>/scripts/gate.mjs --docs <project>/docs [--out <project>/docs/quality-gate.json]

Run this from any working directory; pass the project's docs directory, not a
path relative to the skill. On a default install the skill folder is
.agents/skills/final-quality-gate.

Checks that every required stage output exists, is non-trivial, and has no
unresolved markers. Markers are also scanned in the other Markdown files under
docs/ (handoffs, runbooks, site-audit.md), except quality-gate.md and ledger.md.
Honours optional outputs for static project types when progress.md records the
project type. Writes JSON with structuralVerdict and
releaseVerdict (read from the Verdict line of docs/quality-gate.md, null until
the manual checklist is walked and the report written). When quality-gate.md
records a verdict, the report body is checked too: the sections Blockers,
Stage results, Accepted risks, Manual steps still open, and Release approval
must exist, and a PASS needs a recorded "Approved by:" value that is not
pending. A missing section or pending approval is a structural FAIL.
Exit codes:
  0  structure passed and quality-gate.md records a release PASS
  1  structural FAIL, or quality-gate.md records a release FAIL
  2  bad arguments, the report cannot be written, or Node.js is older than 22
  3  structural PASS, no release verdict recorded yet (walk checklist.md)
Requires Node.js >= 22.`);
  process.exit(0);
}

const docsDir = resolve(docsArg);
// optionalFor: project-type keywords that allow the file to be skipped.
const required = [
  ["brief.md", "Stage 0 intake"],
  ["plan.md", "Stage 1 planning"],
  ["progress.md", "orchestrator"],
  ["ia.md", "Stage 2 information architecture"],
  ["design.md", "Stage 3 UI/UX"],
  ["frontend-report.md", "Stage 4 frontend"],
  ["data-model.md", "Stage 5 backend", ["static", "portfolio", "blog", "brochure"]],
  ["seo-report.md", "Stage 6 SEO"],
  ["performance-report.md", "Stage 7 performance"],
  ["security-report.md", "Stage 8 security"],
  ["legal-review.md", "Stage 9 legal"],
  ["test-report.md", "Stage 10 testing"],
  ["deployment.md", "Stage 11 deployment"],
  ["monitoring.md", "Stage 12 monitoring"],
];

// Template markers are uppercase tokens: lowercase "placeholder" or "todo" is
// ordinary UI and design vocabulary ("form field placeholder"), while the
// uppercase forms are markers left in a template. TBD and lorem ipsum match
// in any case because they have no benign lowercase use in a report.
const unresolvedMarkers = [
  { re: /(?<![A-Za-z0-9])TBD(?![A-Za-z0-9])/i, label: "TBD" },
  { re: /(?<![A-Za-z0-9])TODO:(?![A-Za-z0-9])/, label: "TODO:" },
  { re: /(?<![A-Za-z0-9])PLACEHOLDER(?![A-Za-z0-9])/, label: "PLACEHOLDER" },
  { re: /lorem ipsum/i, label: "lorem ipsum" },
  { re: /(?<![A-Za-z0-9])FIXME(?![A-Za-z0-9])/, label: "FIXME" },
  { re: /(?<![A-Za-z0-9])XXX:(?![A-Za-z0-9])/, label: "XXX:" },
];

// Lines inside fenced code blocks are documentation, not unresolved work.
// Return [{ line, text }] for every line outside a ``` / ~~~ fence.
const linesOutsideFences = (text) => {
  const kept = [];
  let fence = null;
  text.split("\n").forEach((line, index) => {
    const marker = line.match(/^\s*(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) {
        fence = marker[1][0];
      } else if (marker[1][0] === fence) {
        fence = null;
      }
      return;
    }
    if (!fence) kept.push({ line: index + 1, text: line });
  });
  return kept;
};

// Exact-token match: progress.md records a project type as a value such as
// "static" or "blog". Split on separators, then compare each whole token to a
// keyword. Substring identity is not a match: "weblog" is not "blog", and
// "Next.js static export" / "static assets" are composite descriptions, not the
// plain "static" type, so they do not silently drop data-model.md.
const projectTypeTokens = (value) =>
  value
    .split(/[,;|]/)
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);

const matchesProjectType = (value, keywords) => {
  const tokens = projectTypeTokens(value);
  return keywords.some((keyword) => tokens.includes(keyword.toLowerCase()));
};

let projectType = "";
try {
  const progress = await readFile(join(docsDir, "progress.md"), "utf8");
  // Accept plain and Markdown-decorated forms: "Project type: static",
  // "- **Project type:** static", "| Project type | static |".
  const m = progress.match(/\bproject type\b[*_]*\s*[:|]\s*[*_]*\s*([^\n|]+)/i);
  if (m) projectType = m[1].replace(/[*_`]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
} catch { /* handled by the required loop */ }

const report = {
  generatedAt: new Date().toISOString(),
  docs: docsDir,
  projectType: projectType || null,
  required: [],
  skipped: [],
  missing: [],
  unresolved: [],
  structuralVerdict: "PASS",
  releaseVerdict: null,
};

for (const [file, stage, optionalFor] of required) {
  const entry = { file, stage, optionalFor: optionalFor || null, exists: false, bytes: 0, lines: 0, proseChars: 0, findings: [] };
  const path = join(docsDir, file);
  let text = null;
  let readError = null;
  try {
    text = await readFile(path, "utf8");
  } catch (e) {
    readError = e;
  }

  entry.exists = text !== null;
  if (entry.exists) {
    entry.bytes = Buffer.byteLength(text);
    entry.lines = text.split("\n").length;
    const prose = text
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !/^#{1,6}\s/.test(l) && !/^[-*+]\s*$/.test(l) && !/^\|?[-:\s|]+\|?$/.test(l))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    entry.proseChars = prose.length;
    if (prose.length < 40) {
      entry.findings.push(`no substantive content (${prose.length} chars outside headings; a short complete report is fine at 40+)`);
    }
    for (const { re, label } of unresolvedMarkers) {
      for (const { line, text: lineText } of linesOutsideFences(text)) {
        if (re.test(lineText)) entry.findings.push(`unresolved marker "${label}" at line ${line}`);
      }
    }
  } else if (readError && readError.code === "ENOENT") {
    entry.findings.push("missing");
  } else {
    entry.findings.push(`unreadable (${(readError && (readError.code || readError.message)) || "unknown error"})`);
  }

  report.required.push(entry);

  if (entry.exists) {
    for (const f of entry.findings) report.unresolved.push({ file, detail: f });
    continue;
  }

  const isMissing = entry.findings.length === 1 && entry.findings[0] === "missing";
  if (isMissing && optionalFor && projectType && matchesProjectType(projectType, optionalFor)) {
    entry.findings = [];
    report.skipped.push({ file, reason: `optional for project type "${projectType}"` });
    continue;
  }
  if (isMissing) {
    // Counted once, in missing. An unreadable file is a separate finding.
    report.missing.push(file);
    continue;
  }
  for (const f of entry.findings) report.unresolved.push({ file, detail: f });
}

// Unresolved markers in the rest of docs/ (handoffs, runbooks, site-audit.md
// and any other Markdown file). quality-gate.md records findings that may quote
// a marker, and ledger.md quotes errors verbatim, so those two are not scanned.
// Files already covered by the required list are skipped here.
const extraDocsUnresolved = [];
try {
  const requiredNames = new Set(required.map(([file]) => file));
  const relOf = (p) => relative(docsDir, p).split(sep).join("/");
  const walkDocs = async (dir) => {
    const out = [];
    let entries;
    try { entries = await readdir(dir, { withFileTypes: true }); } catch { return out; }
    for (const entry of entries) {
      const p = join(dir, entry.name);
      if (entry.isDirectory()) out.push(...await walkDocs(p));
      else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) out.push(p);
    }
    return out;
  };
  for (const path of await walkDocs(docsDir)) {
    const rel = relOf(path);
    if (!rel.includes("/") && requiredNames.has(rel)) continue;
    if (rel === "quality-gate.md" || rel === "ledger.md") continue;
    let text;
    try { text = await readFile(path, "utf8"); } catch { continue; }
    for (const { line, text: lineText } of linesOutsideFences(text)) {
      for (const { re, label } of unresolvedMarkers) {
        if (re.test(lineText)) extraDocsUnresolved.push({ file: rel, detail: `unresolved marker "${label}" at line ${line}` });
      }
    }
  }
} catch { /* best effort: required files already reported */ }
report.unresolved.push(...extraDocsUnresolved);

// The gate must not report PASS for a missing manifest.
try {
  const progress = await readFile(join(docsDir, "progress.md"), "utf8");
  const failing = new Set(["blocked", "blocked-manual", "fail", "failed"]);
  const unfinished = new Set(["pending", "in progress"]);
  const badStatuses = [];
  const openStatuses = [];
  const otherStatuses = [];
  const notDone = [];
  // Status may start the line or sit inside a list item, as in the stages.md
  // example ("- Stage 6 SEO — status: blocked"). Table rows and fenced code
  // are documentation, not stage records. Allow only "done" and "skip" with a
  // recorded reason after the value; anything else (blocked, pending, todo,
  // wip, complete, a bare skip) fails the structure. "in progress" is two
  // words, so the value pattern matches it before the single-word fallback.
  for (const { text: lineText } of linesOutsideFences(progress)) {
    if (/^\s*\|/.test(lineText)) continue;
    const m = lineText.match(/\bstatus\s*:\s*([^\s|#]+(?:\s+progress)?)/i);
    if (m) {
      const value = m[1].toLowerCase().replace(/\s+/g, " ");
      // "skip" needs a recorded reason; an "evidence:" field alone is not one.
      const after = lineText.slice(m.index + m[0].length)
        .replace(/\bevidence\s*:[^—–;|]*/gi, " ")
        .replace(/^[\s—–:,\-|]+|[\s—–:,\-|]+$/g, "")
        .trim();
      if (value === "done") { /* finished */ }
      else if (value === "skip" && after.length > 0) { /* recorded reason */ }
      else if (failing.has(value)) badStatuses.push(value);
      else if (unfinished.has(value)) openStatuses.push(value);
      else otherStatuses.push(value);
    }
    if (/^\s*(?:[-*+]|\d+\.)\s*\[ \]/.test(lineText)) notDone.push(lineText);
  }
  if (badStatuses.length) report.unresolved.push({ file: "progress.md", detail: `${badStatuses.length} blocked/failed stage markers` });
  if (openStatuses.length) report.unresolved.push({ file: "progress.md", detail: `${openStatuses.length} pending/in-progress stage markers` });
  if (otherStatuses.length) report.unresolved.push({ file: "progress.md", detail: `${otherStatuses.length} stage status values that are not "done" or a reasoned "skip" (${[...new Set(otherStatuses)].join(", ")})` });
  if (notDone.length) report.unresolved.push({ file: "progress.md", detail: `${notDone.length} unchecked items` });
} catch { /* already reported as missing */ }

// The Stage 6 machine output is a declared gate input, so a missing or
// unparseable report is a structural failure even though it is not markdown.
try {
  const auditText = await readFile(join(docsDir, "seo-audit.json"), "utf8");
  const audit = JSON.parse(auditText);
  report.seoAudit = {
    present: true,
    pages: Array.isArray(audit.pages) ? audit.pages.length : null,
    errors: typeof audit.errors === "number" ? audit.errors : null,
  };
  if (!Array.isArray(audit.pages)) report.unresolved.push({ file: "seo-audit.json", detail: "no pages array" });
} catch (e) {
  report.seoAudit = { present: false, error: e.code || e.message };
  report.missing.push("seo-audit.json");
}

// The shared ledger is a process requirement for all 13 stages. A missing or
// empty file means failures and lessons were not recorded (see
// skills/website-master/ledger-rule.md); a clean project records no-failures lines.
try {
  const ledgerText = await readFile(join(docsDir, "ledger.md"), "utf8");
  if (!ledgerText.trim()) report.unresolved.push({ file: "ledger.md", detail: "empty (record failures and lessons, or no-failures lines)" });
} catch (e) {
  report.missing.push("ledger.md");
}

// The release verdict is written by the manual checklist walk into
// quality-gate.md ("**Verdict: PASS**"). Read it back so the JSON and the exit
// code can reflect a recorded decision; absent, ambiguous or unparseable stays
// null. Accepts plain and Markdown-decorated forms: "Verdict: PASS",
// "**Verdict: PASS**", "**Verdict:** PASS", "- **Verdict:** PASS",
// "Verdict: **PASS**", and a "| Verdict | PASS |" table row. A line that still
// carries both options ("**Verdict: PASS | FAIL**") is the unfilled template,
// not a decision.
const parseVerdict = (text) => {
  for (const { text: line } of linesOutsideFences(text)) {
    let m = line.match(/^\s*\|\s*(?:\*\*|__)?\s*verdict\s*(?:\*\*|__)?\s*\|\s*(?:\*\*|__)?\s*(pass|fail)\b/i);
    if (!m) m = line.match(/^\s*(?:[-*+]\s*)?(?:\*\*|__)?\s*verdict\s*(?:\*\*|__)?\s*:\s*(?:\*\*|__)?\s*(pass|fail)\b/i);
    if (!m) continue;
    if (/\bpass\b/i.test(line) && /\bfail\b/i.test(line)) continue;
    return m[1].toUpperCase();
  }
  return null;
};
// A verdict line alone is not a release report. The template in
// final-quality-gate/SKILL.md names five sections, and a PASS is only recorded
// when an approver is named. "Approved by: pending" and the unfilled
// "<name / pending>" placeholder do not count as approval.
const GATE_SECTIONS = ["Blockers", "Stage results", "Accepted risks", "Manual steps still open", "Release approval"];
const parseApproval = (text) => {
  for (const { text: line } of linesOutsideFences(text)) {
    let m = line.match(/^\s*\|\s*(?:\*\*|__)?\s*approved by\s*(?:\*\*|__)?\s*\|\s*([^|]*)/i);
    if (!m) m = line.match(/^\s*(?:[-*+]\s*)?(?:\*\*|__)?\s*approved by\s*(?:\*\*|__)?\s*:\s*(.*)$/i);
    if (!m) continue;
    return m[1].replace(/[*_`]/g, " ").replace(/\s+/g, " ").trim();
  }
  return null;
};
const approvalRecorded = (value) => {
  if (!value) return false;
  if (/^<.*>$/.test(value)) return false;
  if (/\bname\s*\/\s*pending\b/i.test(value)) return false;
  if (/^(?:pending|tbd|todo|none|n\/a|-|—)(?:\b|$)/i.test(value)) return false;
  return /[a-z0-9]/i.test(value);
};
try {
  const gateReport = await readFile(join(docsDir, "quality-gate.md"), "utf8");
  report.releaseVerdict = parseVerdict(gateReport);
  if (report.releaseVerdict) {
    const bodyFindings = [];
    const headings = new Set();
    for (const { text: line } of linesOutsideFences(gateReport)) {
      const h = line.match(/^\s{0,3}#{2,6}\s+(.+?)\s*#*\s*$/);
      if (h) headings.add(h[1].replace(/[*_`]/g, "").replace(/\s+/g, " ").trim().toLowerCase());
    }
    for (const section of GATE_SECTIONS) {
      if (!headings.has(section.toLowerCase())) {
        bodyFindings.push({ file: "quality-gate.md", detail: `missing section "## ${section}"` });
      }
    }
    if (report.releaseVerdict === "PASS") {
      const approver = parseApproval(gateReport);
      if (!approvalRecorded(approver)) {
        bodyFindings.push({
          file: "quality-gate.md",
          detail: approver === null
            ? "PASS verdict without a recorded release approval (add \"Approved by: <name>\" under Release approval)"
            : `PASS verdict with an unrecorded release approval ("Approved by: ${approver}")`,
        });
      }
    }
    if (bodyFindings.length) {
      // An incomplete report records no verdict; the JSON must not show a
      // release PASS next to a structural FAIL.
      report.unresolved.push(...bodyFindings);
      report.releaseVerdict = null;
    }
  }
} catch { /* not written yet */ }

if (report.missing.length || report.unresolved.length) report.structuralVerdict = "FAIL";

const json = JSON.stringify(report, null, 2);
const outPath = resolve(outArg);
const tmp = `${outPath}.tmp-${process.pid}-${Date.now()}`;
try {
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(tmp, json, "utf8");
  await rename(tmp, outPath);
} catch (e) {
  try { await unlink(tmp); } catch { /* ignore */ }
  console.error(`Cannot write ${outArg}: ${e.message}`);
  process.exit(2);
}

console.log(`Required: ${report.required.length} | missing: ${report.missing.length} | skipped: ${report.skipped.length} | findings: ${report.unresolved.length}`);
for (const s of report.skipped) console.log(`  skipped: ${s.file} (${s.reason})`);
console.log(`Structural verdict: ${report.structuralVerdict} | release verdict: ${report.releaseVerdict ?? "pending"}`);
console.log(`Report: ${outArg}`);
if (report.structuralVerdict === "FAIL") {
  for (const m of report.missing) console.log(`  missing: ${m}`);
  for (const u of report.unresolved.slice(0, 20)) console.log(`  ${u.file}: ${u.detail}`);
  console.log("Structural FAIL. Fix the files above, then run the manual checklist in checklist.md.");
  process.exit(1);
}
if (report.releaseVerdict === "FAIL") {
  console.log("Recorded release verdict: FAIL. Fix the blockers in quality-gate.md and re-run this gate.");
  process.exit(1);
}
if (report.releaseVerdict === "PASS") {
  console.log("Structure complete and recorded release verdict: PASS. Release still needs explicit user approval.");
  process.exit(0);
}
console.log("Structure complete. Now run checklist.md item by item; structure alone is not a release PASS.");
// No recorded verdict: exit 3 so CI cannot read a structural pass as a release PASS.
process.exit(3);
