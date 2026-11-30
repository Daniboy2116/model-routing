#!/usr/bin/env node
// Hook entry point: `node hooks.mjs prompt-reminder` (UserPromptSubmit) or `node hooks.mjs pre-tool` (PreToolUse on Agent/Task).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const skillPath = path.join(here, '..', 'skills', 'model-routing', 'SKILL.md').replace(/\\/g, '/');

function readHookInput() {
  try { return JSON.parse(fs.readFileSync(0, 'utf8')); } catch { return {}; }
}

// Plugin skills are namespaced (model-routing:model-routing), so a bare /model-routing arrives as plain text: load it explicitly.
// The SessionStart rules fade in long sessions, so every other turn gets a short reminder (~60 tokens).
function promptReminder() {
  const prompt = (readHookInput().prompt || '').trim();
  // Anywhere in the message (the user often appends it at the end); (^|\s) skips paths like plugins/model-routing.
  const re = /(^|\s)\/model-routing(?::model-routing)?(?![\w-])/gi;
  if (re.test(prompt)) {
    const rest = prompt.replace(re, '$1').trim();
    console.log(`The user invoked /model-routing. Before anything else, invoke the \`model-routing:model-routing\` skill with the Skill tool (if that fails, Read ${skillPath} in full) and apply it to this request: ${rest || '(no arguments: apply the routing rules to the current work)'}`);
    return;
  }
  console.log(`model-routing (always on, the user should never have to ask): route each piece of this request to the cheapest Claude model + effort that does it well, per the routing rules injected at session start. Every Agent call must pass both \`model\` and \`effort\`. When a routing choice is not obvious, invoke the \`model-routing:model-routing\` skill (if unavailable, Read ${skillPath}).`);
}

// PreToolUse on Agent/Task: deny calls that omit model or effort (they would inherit the expensive session model / default effort).
function preToolGate() {
  const ti = readHookInput().tool_input;
  if (!ti) return; // unreadable input: fail open rather than block every Agent call
  const type = ti.subagent_type || '';
  if (type === 'fork' || /^claude-security:/.test(type)) return; // fork ignores model; claude-security agents are plugin-internal
  const missing = ['model', 'effort'].filter((k) => !ti[k]);
  if (!missing.length) return;
  const reason = `model-routing: this Agent call is missing ${missing.map((k) => `\`${k}\``).join(' and ')}. `
    + `Without them the subagent inherits the session's (expensive) model and default effort. `
    + `Retry the same call with both set, picked from the routing table (e.g. read/grep/explore -> model "haiku", effort "low"; scoped bug with tests -> "haiku", "high"; multi-file coding -> "opus", "medium"). `
    + `If unsure, invoke the \`model-routing:model-routing\` skill (or Read ${skillPath}).`;
  console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }));
}

const action = process.argv[2];
if (action === 'prompt-reminder') promptReminder();
else if (action === 'pre-tool') preToolGate();
