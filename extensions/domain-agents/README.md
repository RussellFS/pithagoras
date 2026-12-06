# Domain agents

Six domain owners and six LLMLab node specialists, registered as native Pithagoras agents with separate homes, SOUL, user context, memory and transcripts. The existing Dex remains the default coordinator. Project chats for ProjectOps, LLMLab, FoundryTabletop, Shadows and Regency link to their own agent. Daggerheart is a rules/audit role without a standalone implementation repository.

`roster.json` is the role registry. The installer composes concise identities from it and a shared engagement contract. It uses native portal registration functions, backs up the database and existing managed identities, preserves domain memories, refuses locally edited identities, and records native IDs/homes in `~/.local/share/pithagoras-data/domain-agents.json`.

Shared skill definitions are selectively linked from the existing skill library: Lab access for Lab experts, editorial comparison for Regency, and Foundry operations/schema/module skills for Foundry. Other domains' private identity and memory are not imported. The daily workflow reviewer receives the roster and asks for a registered implementation owner, preferring reuse of an existing expert over a duplicate role.

| Domain | Responsibilities | Dependency owners |
|---|---|---|
| `projectops` | Portfolio direction, dependencies, acceptance | Domain owners |
| `llmlab` | Lab contracts and integration | Six node specialists |
| `foundrytabletop` | Foundry platform and adapters | Daggerheart mechanics, Shadows canon, LLMLab API |
| `daggerheart` | Rules interpretation, SRD provenance, mechanics audits | Platform implementation owners |
| `shadows-of-the-high-road` | Campaign canon and scoped beliefs | Rules/platform experts and LLMLab |
| `regency` | Editorial workflow and application | LLMLab/Tools infrastructure |

LLMLab specialists: `llmlab-llm`, `llmlab-control-plane`, `llmlab-tools`, `llmlab-memory`, `llmlab-stt`, `llmlab-tts`. These are capability owners; a profile does not assert that its service is currently deployed or ready. Node specialists verify live facts and report through the LLMLab lead.

## Engagement API

`expert_catalog` returns compact summaries and dependency routes. `expert_engage` requires a named expert, one objective, acceptance checks and authority. Implementation also requires explicit write paths within that expert's owned roots. Unknown experts, cross-domain paths, symlink escapes and missing acceptance checks are rejected before starting a chat.

```json
{
  "expert": "llmlab-memory",
  "objective": "Find why this retrieval fixture returns the wrong source revision",
  "authority": "inspect",
  "inputs": ["path/to/failing-fixture", "the exact observed failure"],
  "acceptance": ["Identify the first failing boundary with source/revision evidence", "Return a proposed fix and a discriminating verification check"],
  "constraints": ["No deployment or data mutation"]
}
```

The runtime creates a listed child chat in the expert's home with the caller's role, last speaker, model, mode and tool restrictions. It sends the bounded brief, not the parent transcript. Results include expert, engagement ID, chat ID, status, answer and truncation flag; the answer is capped at 16,000 characters. Requested output: status, findings, evidence, changes, verification, uncertainties and follow-up engagement requests. Evidence carries source and revision/time. Engagements share the standard subagent concurrency slot and run one at a time. They can be stopped from their child chat; cancellation and a ten-minute deadline request abort.

The existing one-child-level limit remains. A delegated lead returns needed node engagements to the original caller, who dispatches siblings and returns evidence to the lead. No autonomous primary-user chat is used to evade the limit.

To return node evidence to an existing lead engagement, set `continue_chat` to its returned chat ID and provide a new bounded objective/acceptance. Only a finished chat of the same caller and expert can be resumed. This retains the lead's own context without passing the whole coordinator conversation or reconstructing the lead investigation.

This provides context and ownership isolation, not a separate OS sandbox. Existing sandbox/guard permissions remain authoritative. `inspect` and `review` no-write behavior and file ownership inside the requested scope are agent contracts; shell tools are not newly filesystem-confined by this extension. The request validator constrains the declared implementation scope. User authorization still governs operational changes, deployments and canon/editorial approval.

## Activation

Build core/server after the `ChildChatOptions.folder` extension. Run the installer dry run, wait for all portal chats to be idle, and apply it:

```sh
node scripts/domain-agents-install.mjs
node scripts/domain-agents-install.mjs --apply
pi install /home/rs/Projects/pithagoras/extensions/domain-agents
```

Restart the idle portal to load the core change and extension. All twelve agents appear in the native agent selector. The global role skills route to owners rather than changing the coordinator's identity. No existing Dex memory is copied to the specialists.

`scripts/pi-expert.mjs --list` lists CLI roles; `pi-expert regency "Review this bounded issue"` starts a domain session. CLI sessions have separate per-expert session directories, suppress the global Dex context, and load the domain identity and applicable repository instructions. They use Pi's existing provider settings. The portal-only expert tools are not claimed to be CLI tools.

Tests: `npm test --prefix extensions/domain-agents`, the core `expert-child-folders.test.mjs`, and the existing child-chat suites. These verify contracts/context/permissions; they do not establish that every specialist can diagnose or administer a live node.
