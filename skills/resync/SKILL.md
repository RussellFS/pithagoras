---
name: "resync"
description: "Use when running a cross-project portfolio resync — coordinating Dex, ProjectOps, Regency, and LLMLab specialists to produce a consolidated state assessment with verified/inferred/stale/unknown labels."
---

# Portfolio Resync

You are running a **Portfolio Resync** — a cross-project coordination exercise.

## Source of truth

The resync prompt is at:
- `~/Documents/Obsidian/AI/agents/dex_profiles/dex_profiles/RESYNC_PROMPT.md`

Read it for the full delegation instructions and output requirements.

## How to use

1. Read the RESYNC_PROMPT.md above for the full resync protocol.
2. Use `expert_catalog` and `expert_engage` for the relevant named domain owners. Start with Project Ops for the portfolio scope; engage only affected domains, and let LLMLab identify its affected node specialists. Shared skills support these experts; loading several persona skills into one conversation is not delegation.
3. Confirm the canonical Regency repository before analyzing it.
4. Produce ONE consolidated assessment covering:
   - Current verified state of each project (with repository/revision and evidence)
   - Discrepancies between documentation, implementation, and previous assumptions
   - Cross-project dependencies, risks, and blockers
   - A prioritized near-term roadmap with acceptance criteria and suggested owners
    - Proposed ProjectOps updates (files and `ProjectOps` Kanban board cards), clearly separated from changes already made
5. Use **verified / inferred / stale / unknown** labels.
6. Do not edit repositories, push changes, or change running services during discovery. Once the user approves the resync updates, apply them to `~/Projects/ProjectOps` (`STATUS.md`, `ROADMAP.md`, `projects/*.md`) and synchronize the `ProjectOps` Kanban board (`b-wz4k`) with user stories and evidence notes.

## Project repos

- ProjectOps: `~/Projects/ProjectOps`
- Regency: `~/Projects/Regency`
- LLMLab: `~/Projects/LLMLab`
