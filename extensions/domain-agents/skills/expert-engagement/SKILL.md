---
name: expert-engagement
description: Route bounded work to named project experts or LLMLab node specialists; use for domain investigations, implementation handoffs and cross-system dependencies.
---

# Expert engagements

Use `expert_catalog` for a compact roster. For substantive domain work, engage its expert first with `expert_engage`; the coordinator routes and integrates rather than adopting every domain's role. A simple fact lookup or formatting change does not need delegation.

These tools run in Pithagoras. For a direct command-line session use `pi-expert --list` and `pi-expert <id> "bounded task"`. If expert tools are unavailable, do not claim an engagement ran or silently adopt another expert's persona.

Provide one objective, explicit acceptance checks, relevant input paths/references, authority (`inspect`, `review`, or `implement`), and exact allowed write paths for implementation. Pass only the task's minimum context; never paste a full parent transcript, bearer tokens, or another agent's private memory. Expertise is not additional authorization.

Engagements start in the named expert's own home, with its own identity, memory and transcript. Existing caller role and tool restrictions are inherited. This is context/ownership isolation, not a new OS sandbox. `inspect` and `review` are contractual no-write modes; filesystem permissions still belong to the portal's existing sandbox.

The expert returns a concise result with status, findings, evidence, changes, verification, open questions and requested follow-up engagements. The result is bounded; use artifact references for large details. Verify decisive evidence before integrating it. Conflicting implementation claims go back to the owner; cross-project priority decisions go to Project Ops.

For a follow-up to the same expert, pass its returned chat ID as `continue_chat` with a new bounded objective and acceptance. This resumes only that caller's finished expert engagement, retaining the expert's own context.

LLMLab owns integration; `llmlab-llm`, `llmlab-control-plane`, `llmlab-tools`, `llmlab-memory`, `llmlab-stt` and `llmlab-tts` own node work. Foundry owns the platform; Daggerheart owns mechanics interpretation; Shadows owns canon; Regency owns editorial behavior. Shared tools/skills support the owner, not ownership migration.

Pithagoras supports one child level. When a delegated lead needs a node expert, it returns an engagement request; the original caller dispatches that expert as a sibling and returns the evidence to the lead. Do not evade the limit by creating autonomous primary-user chats. A direct LLMLab project chat can engage its node experts normally.
