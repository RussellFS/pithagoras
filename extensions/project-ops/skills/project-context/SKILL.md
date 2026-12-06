---
name: "project-context"
description: "Use when starting or resuming project work, locating the correct repository, checking a previous session’s progress, or identifying deployment evidence."
---

Call `project_context` first. Use its actual repository, branch and revision before selecting project files. Read the returned instruction and scope files; excerpts may be truncated. The local ProjectOps checkout is a coordination pointer; remote freshness and live deployment are separate checks.

For a resumed task, read `docs/HANDOFF.md` when present and verify its revision and unfinished action against the checkout. If absent, use the owning repository’s current status and evidence rather than repeating a broad filesystem search. Do not infer deployed state from a commit or roadmap.

For LAN checks, use `lan_nodes`, then the named inspection tools. A node that is not enrolled or an unavailable broker is a precise blocker, not a reason to disable host-key checking or invent another SSH command.
