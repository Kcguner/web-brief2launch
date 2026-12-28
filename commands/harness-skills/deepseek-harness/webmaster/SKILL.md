---
name: webmaster
description: Install the web-brief2launch skill set and its core pinned dependencies into the requested scope
---

Install the webmaster skill set and its core pinned dependencies. Scope is global when the user asks for a global, user-wide, or all-projects install; otherwise scope is the CURRENT project (the working directory). The setup installs this repository's eight skills, the core dependency skills for stages 0-1 at the pins held by the bootstrap script, and, for project scope, the project entry pointer. The remaining stage dependencies are not installed now: each installs on first use at its stage, after approval. Never install globally unless the user explicitly asked for global scope.

Running harness: deepseek-harness. Use the agent id and skills directory for that harness from the table below. Do not guess and do not ask which harness is active — the harness is named here.

| Harness | skills CLI `-a` id | Installed skills directory |
|---------|--------------------|----------------------------|
| opencode | `opencode` | `.agents/skills/` |
| claude-code | `claude-code` | `.claude/skills/` |
| codex | `codex` | `.agents/skills/` |
| cursor | `cursor` | `.agents/skills/` |
| github-copilot | `github-copilot` | `.agents/skills/` |
| windsurf | `windsurf` | `.windsurf/skills/` |
| gemini-cli | `gemini-cli` | `.agents/skills/` |
| deepseek-harness | `universal` | `.agents/skills/` |
| qwen-code | `qwen-code` | `.qwen/skills/` |
| kimi-code-cli | `kimi-code-cli` | `.agents/skills/` |
| minimax-code | `minimax-code` | `.minimax/skills/` |
| grok-build | `grok` | `.grok/skills/` |
| kiro-cli | `kiro-cli` | `.kiro/skills/` |
| cline | `cline` | `.agents/skills/` |
| roo-code | `roo` | `.roo/skills/` |
| continue | `continue` | `.continue/skills/` |
| openhands | `openhands` | `.openhands/skills/` |

DeepSeek Harness has no dedicated skills CLI id: use `universal`, which writes to `.agents/skills/`, a directory DSH reads natively. Its setup skill may live in `.dsh/skills/` or `.agents/skills/`.

If this file is used as a plain prompt without a harness name (for example pasted into a chat), detect the harness from project markers in this order: `.dsh/` → deepseek-harness, `.qwen/` → qwen-code, `.kimi-code/` → kimi-code-cli, `.minimax/` → minimax-code, `.grok/` → grok-build, `.kiro/` → kiro-cli, `.claude/` → claude-code, `.opencode/` → opencode, `.codex/` → codex, `.cursor/` → cursor, `.github/` → github-copilot, `.windsurf/` or `.devin/` → windsurf, `.gemini/` → gemini-cli, `.cline/` → cline, `.roo/` → roo-code, `.continue/` → continue, `.openhands/` → openhands. Check the home-directory counterparts only when no project marker matches. If several still match, ask the user in plain text or with the question tool. Never hand-write raw UI blocks to ask a question; use the question tool or plain text.

0. Determine the install scope before any command. If the user's request or the extra instructions at the end of this file ask for a global, user-wide, or all-projects install, set scope to global. Otherwise set scope to project. For project scope use the agent id and skills directory from the table above. For global scope, the pinned skills CLI (1.12.2) writes to the shared `~/.agents/skills/` for every harness in the table except two: `claude-code` uses `~/.claude/skills/` and `continue` uses `~/.continue/skills/`. Set `<global-id>` to the table id (for deepseek-harness that is `universal`) and `<global-skills-dir>` to that global directory. The bootstrap script uses the same table.

1. Check `node --version`. Node.js >= 22 is required. If it is missing or older, stop and tell the user to install Node.js >= 22 first.

2. Install this skill set with all eight skills. Project scope, from the project root:

   `npx -y skills add Kcguner/web-brief2launch --skill '*' -a <id> -y`

   Global scope, from any directory:

   `npx -y skills add Kcguner/web-brief2launch --skill '*' -a <global-id> -y -g`

   Use the id from the table above in place of `<id>` for project scope. Do not install skills one by one. If either command fails, stop and report the exact output.

3. Locate `website-master/scripts/bootstrap.mjs` inside the skills directory chosen in step 0. If it is missing, stop: step 2 did not install the skill set. Do not write dependency commands by hand.

4. Run the pinned dependency installer with approval already given for this setup, scoped to the first-run stage set (`--stage core`, three skills for stages 0-1). Project scope, from the project root:

   `node <project-skills-dir>/website-master/scripts/bootstrap.mjs --yes --agent <id> --stage core`

   Global scope, from any directory:

   `node <global-skills-dir>/website-master/scripts/bootstrap.mjs --yes --global --agent <global-id> --stage core`

   Show the commands the script prints and its exit code. It installs only the fixed, pinned packages from its own list, and only the skills the selected stage needs. Never pass a package source, URL, or extra package to it. Other stages install their external skills when they start: run the same script with `--stage <id>` (ids in `skills/website-master/stages.md` §Bootstrap stages) and ask for approval if something is missing. If it exits 1 or 2, report the failure and do not claim a complete install.

5. For global scope, skip this step: no single project instruction file owns a user-wide install. For project scope, add the entry pointer for agents that do not auto-load skills:
   - If the project already has an instruction file (AGENTS.md, CLAUDE.md, GEMINI.md or the equivalent), check whether these routing lines are already present:
     `For website or web app requests, use the website-master skill first.`
     `For read-only audits of an existing site or repository, use site-audit.`
     If both are present, do not ask and do not edit. If either is missing, ask before editing, then add the missing lines on approval.
   - If no instruction file exists, create `AGENTS.md` at the project root with that line, plus two lines naming the installed entry skill (`website-master/SKILL.md`) and the read-only audit skill (`site-audit/SKILL.md`).

6. Verify the install before reporting success:
   - List the skill folders in the skills directory chosen in step 0. Confirm all eight are present: `start`, `website-master`, `website-intake`, `site-audit`, `seo`, `legal-compliance`, `monitoring-maintenance`, `final-quality-gate`.
   - Re-run the bootstrap in report mode for the same stage: project scope `node <project-skills-dir>/website-master/scripts/bootstrap.mjs --stage core --agent <id>`, global scope `node <global-skills-dir>/website-master/scripts/bootstrap.mjs --global --stage core --agent <global-id>`. Confirm exit 0 with no missing required packages for `core`.

7. Report in the user's language: the target agent id and scope, the eight installed skills, the core dependency skills with their pinned commits, the verification output, and what was skipped. State that other stage skills (`--stage design`, `--stage testing`, and so on) install on first use at their stage after approval, and that `impeccable` stays optional and was not installed. Give the next step: ask the agent to build or redesign a website, or to audit an existing site for a read-only report.

Do not edit agent configuration files, do not add hooks, and do not install optional packages without explicit approval. Every success claim needs command output from steps 2, 4 and 6.

If the user supplied extra instructions with this command, follow them.
