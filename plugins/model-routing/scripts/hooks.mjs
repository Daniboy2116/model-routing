#!/usr/bin/env node
// Hook entry point: `node hooks.mjs session-start | prompt-reminder | pre-tool`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillPath = path.join(here, '..', 'skills', 'model-routing', 'SKILL.md').replace(/\\/g, '/');
// Team agents created in each project: subagent_type -> template file.
const TEAM = { Explore: 'explore.md', Coder: 'coder.md' };

function readHookInput() {
  try { return JSON.parse(fs.readFileSync(0, 'utf8')); } catch { return {}; }
}

// Nearest folder with a .git above cwd; null outside a repo (so home or random folders never get files).
function projectRoot(cwd) {
  for (let dir = path.resolve(cwd || process.cwd()); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, '.git'))) return dir;
    if (path.dirname(dir) === dir) return null;
  }
}

// SessionStart: create the missing team agents in <project>/.claude/agents, then print the rules.
function sessionStart() {
  const root = projectRoot(readHookInput().cwd);
  const created = [];
  if (root) {
    const dir = path.join(root, '.claude', 'agents');
    for (const [name, file] of Object.entries(TEAM)) {
      const dest = path.join(dir, file);
      if (fs.existsSync(dest)) continue; // never overwrite the user's own version
      try {
        fs.mkdirSync(dir, { recursive: true });
        fs.copyFileSync(path.join(here, '..', 'templates', file), dest);
        created.push(name);
      } catch {}
    }
  }
  process.stdout.write(fs.readFileSync(path.join(here, '..', 'hooks', 'routing-rules.md'), 'utf8'));
  if (created.length) console.log(`\nmodel-routing created the missing team agents ${created.join(', ')} in ${path.join(root, '.claude', 'agents').replace(/\\/g, '/')}. Agents created mid-session may need a restart (or /agents) before Claude Code lists them; tell the user once.`);
  else if (!root) console.log(`\nNo git repo here, so the Explore/Coder agents were not created: pass \`model\` and \`effort\` on every Agent call (Explore -> haiku/low, coding -> general-purpose with sonnet/medium).`);
}

// Plugin skills are namespaced (model-routing:model-routing), so a bare /model-routing arrives as plain text: load it explicitly.
// The SessionStart rules fade in long sessions, so every other turn gets a short reminder (~80 tokens).
function promptReminder() {
  const prompt = (readHookInput().prompt || '').trim();
  // Anywhere in the message (the user often appends it at the end); (^|\s) skips paths like plugins/model-routing.
  const re = /(^|\s)\/model-routing(?::model-routing)?(?![\w-])/gi;
  if (re.test(prompt)) {
    const rest = prompt.replace(re, '$1').trim();
    console.log(`The user invoked /model-routing. Before anything else, invoke the \`model-routing:model-routing\` skill with the Skill tool (if that fails, Read ${skillPath} in full) and apply it to this request: ${rest || '(no arguments: apply the routing rules to the current work)'}`);
    return;
  }
  console.log(`model-routing (always on, the user should never have to ask): you are the lead - plan, split, delegate and review. Reading/exploring the project goes to the \`Explore\` agent (Haiku); writing or editing code goes to the \`Coder\` agent with \`model\` haiku or sonnet per the routing table (Haiku high/xhigh for scoped code with tests, Sonnet for code needing judgment); on failure climb one step (haiku high -> xhigh -> sonnet high -> Coder opus). Announce any Opus subagent (Coder opus, or Plan opus for a self-contained hard design) in one line first. When YOU need more reasoning, suggest \`/effort high\` or \`ultrathink\` to the user, and \`/effort medium\` after. Every Agent call passes \`effort\` chosen for that task; every call except Explore also passes \`model\`. When a routing choice is not obvious, invoke the \`model-routing:model-routing\` skill (if unavailable, Read ${skillPath}).`);
}

// PreToolUse on Agent/Task: deny calls that omit model or effort (they would inherit the expensive session model / default effort).
function preToolGate() {
  const input = readHookInput();
  const ti = input.tool_input;
  if (!ti) return; // unreadable input: fail open rather than block every Agent call
  const type = ti.subagent_type || '';
  if (type === 'fork' || /^claude-security:/.test(type)) return; // fork ignores model; claude-security agents are plugin-internal
  // Explore's frontmatter pins Haiku (only if the project file exists, else built-in Explore inherits your model), so it needs just effort.
  // Coder runs on haiku or sonnet depending on the task, so it needs both, like any other agent.
  const root = type === 'Explore' && projectRoot(input.cwd);
  const exploreFile = root && fs.existsSync(path.join(root, '.claude', 'agents', TEAM.Explore));
  const missing = (exploreFile ? ['effort'] : ['model', 'effort']).filter((k) => !ti[k]);
  if (!missing.length) return;
  const reason = `model-routing: this Agent call is missing ${missing.map((k) => `\`${k}\``).join(' and ')}. `
    + `Without them the subagent inherits the session's (expensive) model and default effort. `
    + `Retry the same call with it set for THIS task, picked from the routing table (e.g. Explore lookup -> effort "low"; Coder on scoped code with tests -> model "haiku", effort "high" or "xhigh"; Coder on code without tests -> model "sonnet", effort "medium"/"high"). `
    + `If unsure, invoke the \`model-routing:model-routing\` skill (or Read ${skillPath}).`;
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }));
}

const action = process.argv[2];
if (action === 'session-start') sessionStart();
else if (action === 'prompt-reminder') promptReminder();
else if (action === 'pre-tool') preToolGate();
