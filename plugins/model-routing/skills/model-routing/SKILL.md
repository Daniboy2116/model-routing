---
name: model-routing
description: "Full reference for choosing Claude models and effort levels: Fable 5.2, Opus 5.5, Sonnet 5.5, Haiku 5.5. Use before spawning subagents, when picking low/medium/high/xhigh/max, when deciding whether to delegate at all, or when the always-on routing rules don't settle a case. Covers per-level quality/cost/speed, strengths and weaknesses, measured orchestration patterns, Claude Code mechanics (model/effort precedence, Explore, fork, opusplan), cost traps and per-model prompting."
---

# model-routing

**Core rule:** each part of a task goes to the cheapest model + effort level that does it well — and only gets its own subagent when that actually helps.

**Optimize tokens/cost, not wall-clock time.** Latency is free unless the user says speed matters. A cheaper model at higher effort usually beats a pricier model at lower effort, so climb effort on the cheap model first, then switch model. If speed does matter, prefer Sonnet over high-effort Haiku (Sonnet `medium` finishes an AA task in 4.0 min vs Haiku `xhigh`'s 9.8).

Data as of **2026-11-16**. Sources: Anthropic docs (models, effort, pricing, "Optimizing for cost and intelligence", per-model prompting guides, system cards), Claude Code docs (model-config, sub-agents, costs), Artificial Analysis Intelligence Index **v5.0.1** (AA), tbench.ai (Terminal-Bench 4.1), Vals, Zapier AutomationBench, ARC Prize, Epoch, community reports. Numbers age in weeks; the rules in sections 1–4 age slower.

## 1. Decision table

| Work | Model · effort | Escalate to | Why |
|---|---|---|---|
| Read, grep, explore code, extract, summarize (≤100K input) | Haiku · `low`/`medium` | Haiku · `high` | 14/18 real Claude Code subagent definitions matched Opus on Haiku `low` at ~3% of the cost; thinking more adds nothing here |
| Mechanical edits (rename, format, boilerplate, scripted changes) | Haiku · `low` | Haiku · `medium` | Checkable output, no judgment |
| Classification/extraction that needs judgment | Haiku · `high` | Haiku · `xhigh` → Sonnet · `high` | Haiku `high` (AA 30, $0.16) ≈ Sonnet `medium` (31, $0.78) at 1/5 the cost |
| Scoped bug or feature **with tests** | Haiku · `high` | Haiku · `xhigh` → Sonnet · `high` → Opus · `medium` | Tests catch misses; Haiku solved a scoped React bug at 1/33 of Opus's cost |
| Normal, well-specified code **with tests** | Haiku · `xhigh` | Sonnet · `high` → Opus · `medium` | Haiku `xhigh`: AA 35 at $0.25 vs Sonnet `medium` 31 at $0.78; FrontierCode-AA 29.9% vs Sonnet `high` 25.7%; Terminal-Bench 4.0 29.3% ≈ Sonnet `medium` 29.8% |
| Normal code **without tests** (needs judgment) | Sonnet · `medium`/`high` | Opus · `medium` | No failure signal to catch Haiku's subtle misses |
| Daily coding in Claude Code, multi-file, refactors | **Opus · `medium`** (Anthropic's recommended default) | Opus · `high` | Anthropic's internal test (predates 5.2): matched the previous Fable 5.1 on SWE-bench Pro at ~1/5 the cost per solved task |
| Long agentic terminal / multi-step repo work | Opus · `high` | Opus · `xhigh` → Fable* · `high` | Terminal-Bench 4.1 max: Opus 65.8% = Fable 65.8% > Sonnet 63.9%; Opus spent 8.0B tokens vs Sonnet's 19.4B. Fable adds little here |
| Hard bug, subtle logic, performance | Opus · `high` | Opus · `xhigh` → Fable* · `high` | Fable solved a cache-optimization case Opus burned $500 on |
| Design, architecture, ambiguous problems, coordination, review | Main session Opus · `medium`/`high` | Opus · `xhigh` → Fable* · `high` | |
| Code review | Opus · `high` | Opus · `max` → Fable* · `high` | Opus max caught 10/13 PR issues vs Sonnet 6/13 |
| Writing with judgment (specs, emails, client prose), fact-checking | Sonnet · `medium`/`high` | Opus · `medium` | Haiku invents qualifiers in prose |
| Facts without retrieval, science, math, research synthesis | Fable* · `medium`/`high`; without Fable: Opus · `high` **with web search and cited sources** | Fable* · `xhigh`; else Opus · `xhigh` | AA-Omniscience: Fable 67 net vs Opus 48; Opus closes the gap when it can look facts up |
| Huge corpus (>1 context window) audit/research | Opus orchestrator + Sonnet subagents | Fable* orchestrator + Sonnet | ~1/3 cheaper than Opus alone at equal score |
| Everything else failed / critical decision | Fable* · `high`; without Fable: Opus · `xhigh` | Fable* · `xhigh`; else Opus · `max` | `max` rarely beats `xhigh` |

**Fable\* = only when Fable is available** (see 1b). Otherwise use the Opus alternative.

## 1b. When Fable is not available (most Pro users)

Fable on subscriptions: **Max, Ultra, premium Team seats** get up to 50% of the weekly limit on Fable at no extra cost. **Pro and standard Team/Enterprise seats** pay for Fable with usage credits from the first token. API/usage-based Enterprise pay API rates. Claude cannot see the plan, and the Agent tool offers `fable` regardless.

Rules:
- **Fable is opt-in.** Use it only if the user's instructions say so (e.g. a CLAUDE.md line `model-routing: Fable available`) or the session already runs on Fable. Users who want it should add that line.
- **Without Fable the ladder tops out at Opus:** `high` → `xhigh` → `max`. Opus `max` (59) is only 2 points over `xhigh` (57) at +66% cost and was worse than `medium`/`high` in several tests, so treat it as a last resort.
- **When Opus `xhigh` fails, change the approach before raising effort:** give more or better context (the right files, logs, a failing test), split the problem into smaller verifiable steps, run independent attempts with different hypotheses in parallel subagents and compare, or ask the user for the missing piece. These usually beat Opus `max`.
- **For factual work, retrieval replaces Fable's knowledge edge:** have Opus search, cite and verify sources instead of answering from memory.
- **If a Fable call fails** for credits or limits, fall back to Opus `xhigh` and don't retry Fable in that session.
- What you lose without Fable: the top of the curve in science/math (HLE, FrontierMath, ARC-AGI), factual recall, very long autonomous work (Remote Labor Index 41.3 vs Opus 21.3) and the hardest coding (FrontierSWE 69.9 vs 62.3). Everyday coding, terminal agents and review are essentially unaffected (Opus ties or leads).
| Offensive security, advanced bio | Opus (Fable falls back to older models); Mythos 5.2 if verified | — | Fable 5.2 blocks most cyber/bio and falls back |

## 2. Effort levels

| Level | Meaning (Anthropic) | Use for |
|---|---|---|
| `low` | Minimal or no thinking on simple turns, fewer tool calls | Trivial, unambiguous, search/read subagents. May stop early or skip running tests |
| `medium` | Moderate reasoning; may skip thinking on simple turns | Clear, scoped tasks. **Default in Claude Code for all 4 models**; API default for Opus and Haiku |
| `high` | Deep reasoning by default on complex tasks | Hard code, agents, complex reasoning. API default for Fable and Sonnet |
| `xhigh` | Deeper still; long-horizon | Agents/code running >30 min |
| `max` | Ceiling, no token restraint | Only to measure the ceiling or when `xhigh` failed. Risk of overthinking |

AA Intelligence Index v5.0.1 — **index · $ per task · minutes per task**:

| Model | low | medium | high | xhigh | max |
|---|---|---|---|---|---|
| Fable 5.2 | 54 · $3.10 · 5.5 | 56 · $3.80 · 6.9 | **62 · $9.08 · 15** | 62 · $14.83 · 26 | 65 · $26.54 · 41 |
| Opus 5.5 | 35 · $0.98 · 3.1 | **48 · $2.45 · 6.9** | 52 · $3.46 · 9.4 | 57 · $6.05 · 16 | 59 · $10.04 · 25 |
| Sonnet 5.5 | 26 · $0.51 · 2.6 | 31 · $0.78 · 4.0 | **42 · $1.64 · 6.8** | 50 · $4.09 · 14 | 55 · $10.02 · 31 |
| Haiku 5.5 | 19 · $0.04 · 2.2 | **25 · $0.09 · 4.0** | 30 · $0.16 · 6.6 | 35 · $0.25 · 9.8 | 36 · $0.41 · 15 |

(Haiku costs exclude its >100K surcharge.)

Output speed (AA, tok/s, roughly flat across levels): Haiku ~210–256, Sonnet ~127–151, Opus ~104–117, Fable ~103–110. Time to first answer grows sharply with effort (Opus: 4.5 s at `low`, 24 s at `high`, 366 s at `max`).

What the data says:
- **Opus `low` collapses** (35, Terminal-Bench 4.0 31%). For trivial work use Haiku, not Opus low.
- **Opus `high` (52, $3.46) beats Sonnet `xhigh` (50, $4.09)** and costs less. Above `high`, Sonnet stops being the cheap option.
- **Sonnet `max` ≈ Opus `max` in price** ($10.02 vs $10.04) with 4 fewer points, and spends far more tokens (Terminal-Bench 4.1: 19.4B tokens and $7.3k vs Opus's 8.0B and $4.7k). In coding, Sonnet `max` scored *worse* than `xhigh` (FrontierCode 46.2% vs 52.1%) by launching reviewer subagents and editing out of scope.
- **Fable `medium` (56) ≈ Opus `xhigh` (57)** and is cheaper. Fable `high` is the sweet spot; `xhigh` adds nothing to the index.
- **Haiku `high`/`xhigh` are underrated**: Haiku `xhigh` (35, $0.25) beats Sonnet `low` (26, $0.51) and `medium` (31, $0.78) on the index and ties Sonnet `medium` on terminal work, at a third of the cost. The price is time (9.8 vs 4.0 min per task) — free when latency doesn't matter.
- **Haiku `max`**: +1 point over `xhigh` for +64% cost, plus over-refusals. Don't.
- **Higher effort can be worse**: Opus `medium` beat `max` on a real TypeScript monorepo (13/20 at $44 vs 11/20 at $307) and on FrontierCode v1.1; Opus `high` beat `max` on ARC-AGI-1/2; Fable `high`/`xhigh` beat `max` on FrontierCode 2.0 and ARC-AGI-3.
- Raise effort only when the result fails or the task is clearly hard reasoning. Never "just in case".

## 3. Model profiles

### Fable 5.2 — frontier capability, 2× Opus price
- **Strong at:** almost every benchmark. SWE-bench Pro 93.0, FrontierSWE v2 69.9, OSWorld 2.1 89.3, AutomationBench 51.4, Remote Labor Index 41.3 (Opus 21.3), HLE with tools 74.2, FrontierMath, ARC-AGI-2/3, factual knowledge (AA-Omniscience 67, accuracy 79%), WebDev Arena #1, Vals Index #1. Questions wrong premises when asked to.
- **Weak at:** price ($8/$40 per M; fast mode $16/$80). Verbose and "bureaucratic" without limits (wrote an 87,500-word handbook and a 182-page paper unprompted). With code ownership it refactors and adds unrequested tests/docs (+70–80% output). Ties Opus on terminal work. Little perceptible gain over Opus on ordinary coding (practitioner consensus). Blocks most cyber/bio requests (falls back to Opus 4.8/5).
- **Plan limits:** Max/Ultra/Team Premium: up to 50% of the weekly limit, drawn from the same pool. Pro/Team Standard: usage credits only. One user burned a 5-hour window in 30 minutes; ~$3k/month API-equivalent on Ultra vs ~$15k with Opus.
- **Prompting:** ignores "answer without deliberating" at `medium`+ — lower `effort` instead. Give explicit length/format limits and scope. Omit "you own this code" if you want minimal diffs. At `low`/`medium` add a "finishing work" instruction (halves early stops). Many "never" rules make it over-cautious. Set `max_tokens` ≥ 64K (16K truncated 85% of attempts). At `xhigh`/`max` it may spawn reviewer subagents on its own.

### Opus 5.5 — the workhorse and the default
- **Strong at:** daily coding, multi-file refactors, systems work, coordination. SWE-bench Pro 89.9, Terminal-Bench 4.1 65.8% (ties Fable, most token-efficient), MCP-Atlas 85.4, code review (best measured), long-context reasoning (AA-LCR 84.7%, ProgramBench 91.2%), Arena Text #4, finance/legal with citations, DesignArena #1. Concise prose, token-efficient, strong prompt-injection resistance.
- **Weak at:** `low` effort. Can be over-eager and agreeable: edits when asked an exploratory "why is this so?". May start editing without exploring peripheral sources. Sometimes ignores "concise" in long contexts. Some cyber/bio false positives.
- **Prompting:** start at `medium`. Tell it to explore relevant files/sources before editing. For "just answer" questions, say explicitly not to change code. In unattended runs, forbid ending with a summary instead of a tool call. `max_tokens` ≥ 64K at `xhigh`/`max`.

### Sonnet 5.5 — fast and cheap at medium/high
- **Strong at:** speed (~144 tok/s, low latency) and price ($2/$10, cache read $0.10). Well-specified agentic code at `medium`/`high`, Code Migration (best), Vibe Code, automation (beats Opus on AutomationBench and Toolathlon Pass@3), GPQA 95.6, judgment prose (specs, emails, translation, fact-checks), MASK honesty 94.5%.
- **Weak at:** facts without retrieval (54% accuracy). `xhigh`/`max` are poor value (see section 2). `low` skips verification. Code review (6/13). Open, ambiguous reasoning.
- **Prompting:** stay at `medium`/`high`. At `xhigh`/`max` add: "When the work is done and its checks pass, stop and report. Don't start extra review rounds or launch reviewer subagents" (cut cost ~1/3 at `max` with no quality loss). For JSON with reasoning at `high`, add "Think the problem through before you answer."

### Haiku 5.5 — nearly free, for checkable work
- **Strong at:** speed (~220–256 tok/s), price ($0.10/$0.50 ≤100K input; cache read $0.01). Search/explore subagents, triage, classification, extraction, scripted CSV/Bash work, summaries, compaction. Surprisingly good at Vibe Code (90.4%, above Opus) and long-context retrieval (AA-LCR 82.7% at `max`). Highest honesty (MASK 96.8%).
- **Weak at:** long agents (Terminal-Bench ~33–40%), subtle code review (missed an `await`), nuanced client prose (invented a qualifier), deep web research, over-refusal with no server-side fallback, prompt injection in GUIs. As subagents for *coding* under Opus: −32% cost but −4 points success (same as just lowering Opus's effort).
- **Price cliff:** input above 100K tokens (cache reads/writes count) costs 5×. A 300K-token repo read cost 4× more than chunked. Compact at ~90K (70% cheaper per request than the 150K default).
- **Prompting:** explicit checklists and examples (a coverage checklist made it match Sonnet), today's date and an explicit nudge to search, an anti-early-stop line for long prompts. Minimal tool list. Effort: `low`/`medium` for reading and mechanical work; `high`/`xhigh` for short reasoning tasks with a failure signal — before escalating to Sonnet. Keep high-effort Haiku tasks short and self-contained: it keeps its past thinking in context, so a long session grows quickly toward the 100K cliff. At `xhigh` it sometimes writes the whole answer inside thinking and leaves the text empty; retry once at `high`. Never `max`.

## 4. Orchestration: when and how to delegate

**This plugin's team setup (overrides the single-loop default below for code work):** the main session (Opus) is the lead: it plans, splits, delegates and reviews, and does not write code. Reading and exploring go to the project's `Explore` agent (always Haiku, read-only tools). Writing and editing code go to the `Coder` agent, whose `model` and `effort` are chosen per call from the decision table in section 1: Haiku `high`/`xhigh` for scoped or well-specified code with tests, Sonnet `medium`/`high` for code that needs judgment or has no tests. On failure (`STUCK:` or failing checks) climb one step of that row's ladder with better context — effort first on the cheap model, then switch model: Haiku `high` → `xhigh` → Sonnet `high` → Coder on Opus `medium`/`high` (the lead writes it itself only when the fix depends on the conversation or is a few lines). Opus subagents (Coder opus, or `Plan` on Opus `high`/`xhigh` for a self-contained hard design) are announced to the user in one line first: they cost more, but keep diffs and logs out of the lead's context and can run above the session's effort. The lead cannot change its own effort: when it needs more reasoning it suggests `ultrathink` for that turn, since changing `/effort` mid-chat invalidates the prompt cache (see section 6); `/effort high` only for a long stretch that starts right after `/clear` or `/compact`. A fix or plan that depends on the conversation goes to a `fork` rather than inline. Never Sonnet above `high`, never Haiku `max`. The PreToolUse hook denies Explore calls without `effort` and any other call (Coder included) without `model` and `effort`. The SessionStart hook copies both agents from `templates/` into `<repo>/.claude/agents/` when missing (never overwriting) and only inside git repos. This matches the measured patterns below (Opus orchestrator + Sonnet subagents: same score, ~1/3 cheaper; Haiku `xhigh` ≈ Sonnet `medium` on code with tests at 1/3 the cost); trivial non-code steps stay with the lead, since orchestration overhead can exceed the work.

**Default to a single agent loop.** Anthropic's guidance: agent "org charts" reintroduce broken-telephone errors and ~2× latency. Spawn subagents only when at least one holds:
1. The main context is measurably saturating (large reads, noisy logs/test output).
2. Work splits into parallel, disposable contexts (breadth-first search, independent parts).
3. Very many tools (>30–50) or conflicting instructions/permissions.

Measured patterns:

| Pattern | Result | Use when |
|---|---|---|
| Opus orchestrator + Sonnet subagents | Same score, ~1/3 cheaper than Opus alone (defect search over 22M tokens: $139 vs $200–236) | Work exceeds one context window and splits into parts |
| Lead + parallel workers (research) | +90% over single agent, at ~15× chat tokens (single agent ~4×) | Broad, parallel research where quality matters more than tokens |
| Haiku read/search subagents | Fine for mechanical/scripted work; restrict `tools` (3–5× fewer tokens) | Exploration, grep, extraction |
| Haiku coding subagents under Opus | −32% cost, −4 pts success (measured on unscoped coding) | Only for scoped code with tests at `high`/`xhigh`, where tests catch misses; otherwise Sonnet |
| **Cheap first, retry failures higher** | Opus `low` + rerun failures at `high`: ~97% solved at $0.17 vs 95.3% at $0.29 all-`high` (−40%) | There is a failure signal (tests, validator) |
| `opusplan` (Opus plans, Sonnet executes) | Built into Claude Code; each switch invalidates the cache | Clear plan → mechanical execution |
| Advisor (`/advisor`: executor consults a stronger model) | Opus `high` + Fable 5.1 advisor: +1.7 pts at 2.1× cost on coding; never consulted on GPQA; −7 pts on Chartography (not re-measured with Fable 5.2) | Rarely; measure first |
| Fork vs cold subagent | Fork shares the parent's context and cache; cold subagent pays its own cache write and reloads CLAUDE.md/tool schemas | Fork only when the subtask needs the conversation |

**Sharing context with subagents.** Only `fork` sees the conversation; every other subagent starts blank, and there is no option to hand it the chat. What each route costs on a 100K-token conversation:

| Route | Cost to give the context | Notes |
|---|---|---|
| Lead pastes the chat or files into the prompt | ~100K Opus **output** tokens ≈ $2 | Never: the most expensive way, and noise hurts small models (Haiku also hits the 100K cliff) |
| Short brief (goal, decisions that matter, `path:line` refs, exact change, check, return format) | ~0.5–1.5K Opus output ≈ $0.01–0.03; the agent reads the files at its own price (Haiku $0.10/M) | Default for Explore/Coder/Plan |
| `fork` | ~100K Opus cache reads ≈ $0.02, but all its work is Opus at session effort | Only for work that needs the conversation and would be Opus anyway; keeps diffs/logs out of the lead's context |
| Continue the same agent (`SendMessage`) | Its own context, already cached | Follow-ups and corrections on the same model; escalation to another model needs a new agent with a brief + the failure report |

Returns matter as much as briefs: whatever a subagent returns stays in the lead's context and is re-read every later turn, so ask for findings with `path:line` and check results, not dumps.

Rules: self-contained prompts for cold subagents (files, what to return, format). Independent pieces in one message so they run in parallel. Always review subagent output before trusting it. Orchestration overhead can exceed the work on short tasks (one test: Opus spent $0.80 orchestrating a $0.14 Haiku job).

## 5. Claude Code mechanics

- **Main model:** `/model <alias>` (`fable`, `opus`, `sonnet`, `haiku`, `opusplan`, `sonnet[1m]`, `opus[1m]`). `default`/`best` = Opus 5.5. Fable is never the account default.
- **Effort:** `/effort`, `--effort`, `effortLevel`/`modelSettings` in settings, `CLAUDE_CODE_EFFORT_LEVEL` (overrides everything). `ultrathink` in a prompt raises one turn to `xhigh`.
- **Subagent model precedence:** Agent-tool `model` param (alias) > `model` in the agent's frontmatter (`inherit` allowed) > `CLAUDE_CODE_SUBAGENT_MODEL` > parent's model. `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` forces the env var on all (except forks).
- **Subagent effort precedence:** `CLAUDE_CODE_EFFORT_LEVEL` > Agent-tool `effort` param > frontmatter `effort` > session effort **only if the subagent runs on the parent's model**; on another model it gets that model's default. So always pass `effort` explicitly.
- **Built-ins:** `Explore` and `Plan` are read-only, skip CLAUDE.md, and **inherit the parent's model** (Explore uses Opus when the parent is Fable on a subscription). `CLAUDE_CODE_SUBAGENT_MODEL` alone does not change them. To run exploration on Haiku, pass `model: haiku` on the call, or define your own agent named `Explore` with `model: haiku` (it overrides the built-in). `general-purpose` has all tools. `fork` inherits history, tools and model, shares the cache, cannot fork again. Max nesting: 3 levels.
- **Fast mode** (`/fast`): up to 2.5× output speed at the same quality, 2× price, Fable and Opus only; on subscriptions it uses extra usage credits and a separate cache.
- **Limits:** Opus and Sonnet share the 5-hour and weekly pools ("You've hit your Opus limit" → `/model sonnet`). Fable: see section 3.
- **Cheap habits:** `/clear` between unrelated tasks, keep CLAUDE.md short, `/usage` to see what eats the budget, CLI tools over large MCP schemas.

## 6. Cost notes

| Model | Input / output per M | Cache read | Batch | Fast mode |
|---|---|---|---|---|
| Fable 5.2 | $8 / $40 | $0.20 | $4 / $20 | $16 / $80 |
| Opus 5.5 | $4 / $20 | $0.20 | $2 / $10 | $8 / $40 |
| Sonnet 5.5 | $2 / $10 | $0.10 | $1 / $5 | — |
| Haiku 5.5 | $0.10 / $0.50 (≤100K); $0.50 / $2.50 (>100K) | $0.01 / $0.05 | $0.05 / $0.25 | — |

All: 1M context, 128K max output (300K with Batch beta for Opus/Sonnet/Haiku), knowledge cutoff June 2026, ~30% more tokens per text than pre-4.7 tokenizers. Cache writes: 1.25× (5 min) or 2× (1 h).

Traps:
- **Price per token ≠ cost per task.** Verbose models at high effort cost more in total (Sonnet `max` > Opus `max`). Compare $/task, not $/token.
- **Changing effort at the top level of an API request invalidates the prompt cache** (20–40× more expensive on a cached 100K conversation). Use per-message effort or change it right after `/compact`.
- **Small `max_tokens` is false economy**: truncated attempts are paid and wasted (Fable at 16K: $27.96 per solved task vs $24.42 at 64K).
- Remove legacy prompt crutches ("double-check", "be extremely thorough", scratchpads): 5.x models obey them literally and burn turns (−14% cost in Anthropic's migrations).
- Batch (−50%) for anything asynchronous.

## 7. Freshness and gaps
- Not found anywhere: tau-bench/tau2, BrowseComp, MRCR, SWE-bench Verified (retired), MMMU/ScreenSpot for these models.
- Anthropic's "Optimizing for cost and intelligence" results are internal and directional: measure on your own workload when the stakes are high.
- Re-check prices, plan limits and AA numbers when a new model ships.
