# model-routing

A Claude Code plugin that keeps Claude orchestrating well in **every** session: each part of a task goes to the cheapest Claude model + effort level that does it well, and work only gets delegated to a subagent when that actually helps.

Covers Claude Fable 5.2, Opus 5.5, Sonnet 5.5 and Haiku 5.5, with all five effort levels (`low`, `medium`, `high`, `xhigh`, `max`).

## How it works

- **Team roles** - the main session (Opus) leads: it plans, delegates and reviews, and does not write code. The `Explore` agent (Haiku) does all reading and exploring; the `Coder` agent writes all code, on Haiku (`high`/`xhigh`) for scoped code with tests and on Sonnet for code that needs judgment. Model and effort are picked per task from the routing table; on failure it climbs one step at a time (Haiku high -> xhigh -> Sonnet high -> Opus). Opus subagents (coding, or planning a self-contained hard design) are announced before they run. The lead suggests `ultrathink` when a turn needs more reasoning (changing `/effort` mid-chat invalidates the prompt cache). Subagents get a short brief with file references instead of a copy of the chat; only `fork` shares the conversation, for work that needs it.
- **SessionStart hook** - creates the missing `Explore` and `Coder` agents in `<repo>/.claude/agents/` (git repos only, never overwriting yours; templates in `plugins/model-routing/templates/`) and injects a short set of routing rules (~3.3K characters, under 1K tokens) at session start, and again after `/clear` and compaction, so Claude never loses them.
- **UserPromptSubmit hook** - a short reminder every turn (rules fade in long sessions). A message containing `/model-routing` anywhere loads the skill: plugin skills are namespaced (`/model-routing:model-routing`), so the bare form would otherwise arrive as plain text.
- **PreToolUse hook on Agent** - denies any subagent call without both `model` and `effort` (except `fork`, which ignores `model`, and `Explore`, which only needs `effort` because its frontmatter pins Haiku), so subagents never silently inherit the session's expensive model.
- **`model-routing` skill** - the full reference: per-effort quality/cost/speed tables, model profiles (strengths, weaknesses, prompting quirks), measured orchestration patterns, Claude Code mechanics and cost traps. Claude loads it only when a routing decision isn't obvious.

What the rules make Claude do:
- Work in a single loop by default; spawn subagents only for context-flooding reads, independent parallel parts, or mechanical work a cheaper model can do.
- Always pass `model` and `effort` explicitly to subagents (a subagent on another model does not inherit your effort; `Explore` inherits your model unless told otherwise).
- Use Haiku for reading/search/extraction, Sonnet for well-specified code at medium/high, Opus as the default for real coding and hard problems, and Fable (only if you enable it) for what Opus failed or critical decisions.
- Without Fable, when Opus `xhigh` fails, change the approach (better context, smaller steps, parallel hypotheses, ask you) before burning tokens on `max`.
- Avoid known traps: Opus `low`, Sonnet above `high`, Haiku `max`, Haiku inputs over 100K tokens, raising effort "just in case".

## Install

```
/plugin marketplace add Daniboy2116/model-routing
/plugin install model-routing@model-routing-marketplace
```

Then start a new session (or run `/reload-plugins`).

### Fable is opt-in

Fable isn't included on every plan (Pro and standard Team seats pay for it with usage credits), and Claude can't see your plan. So by default the plugin tops out at Opus (`high` → `xhigh` → `max`) and never routes to Fable. If your plan includes Fable (Max, Ultra, premium seats) or you're happy to spend credits on it, add this line to your `~/.claude/CLAUDE.md`:

```
model-routing: Fable available
```

## Data freshness

Benchmarks, prices and plan limits are **as of 2026-11-16**: Anthropic docs and system cards, Claude Code docs, Artificial Analysis Intelligence Index v5.0.1, tbench.ai, Vals, Zapier AutomationBench, ARC Prize, Epoch and practitioner reports. Models and prices change every few weeks; the rules age slower than the numbers. PRs with fresher data are welcome.

## Customize

Edit `plugins/model-routing/hooks/routing-rules.md` (always-on rules) or `plugins/model-routing/skills/model-routing/SKILL.md` (full reference). Keep the rules file under 10,000 characters (Claude Code moves longer hook output to a file Claude doesn't read by default) and ASCII-only (Windows PowerShell 5.1 garbles non-ASCII characters when reading it).

## License

MIT
