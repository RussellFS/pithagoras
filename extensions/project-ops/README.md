# Project context and LAN inspection

This host-mode PI package provides `project_context`, `lan_nodes`,
`lan_service_status`, `lan_service_logs`, and `lan_gpu_inventory`, plus two
automatically discoverable skills. It has no third-party runtime dependencies
and no build step.

## Install and activate

Install the package with PI’s normal package manager:

```bash
pi install /home/rs/Projects/pithagoras/extensions/project-ops
```

For an already-running portal, reinstall that path in Settings → Extensions →
Install by name so the server half is loaded and chats reload at their next
safe step. A CLI install updates package settings; it does not by itself prove
the server half was hot-loaded. Existing chats discover skills on reload.

The context tool reports checkout identity, tracked modifications, bounded
instruction/evidence excerpts and ProjectOps pointers. It explicitly leaves
remote Git freshness and runtime verification unknown. Reads use the portal’s
per-chat file permission checks. It does not scan transcripts or copy secrets
into persistent memory.

## Enroll the first node

The initial enrollment is intentionally limited to `llm` (`192.168.8.11`),
`llmlab-llama.service`, and `ollama.service`. Run as the portal’s user:

```bash
bash /home/rs/Projects/pithagoras/extensions/project-ops/admin/setup-llm.sh
```

This requires the local administrator password and the existing `labops` SSH
configuration with noninteractive sudo on `llm`. It reuses the IP’s already
recorded host key; it never trusts a freshly scanned key. Review changes first:

- Local: root-owned `/usr/local/libexec/pi-ops-broker`, `/etc/pi-ops/`, a new
  dedicated Ed25519 key, and `/etc/sudoers.d/pi-ops` allowing the portal user
  only the broker entry point.
- Remote: a dedicated `pi-inspect` account with a root-owned authorized key
  restricted to the forced inspection helper, root-owned
  `/usr/local/libexec/pi-node-inspect`, `/etc/pi-ops/node.json`, and
  `/etc/sudoers.d/pi-inspect`. No service restart or application data change.
- Both ends validate operations and parameters. No caller-supplied code,
  paths, SSH options, commands or extra fields are accepted. SSH ignores user
  configuration, forwarding and agents; host-key verification is strict.
- Credentials, registry, known hosts, helpers and their ancestors must be
  root-owned and not group/world writable. The private key is mode 0600.
  Python runs isolated (`-I`). A registered SHA-256 binds the remote helper
  version; a changed version is refused.

The setup script validates sudoers before installation and performs all three
read-only operations after enrollment. If interrupted, rerun it after checking
the reported step. Existing additional node registry entries are preserved.

## Evidence and limits

`npm test --prefix extensions/project-ops` runs policy, hostile argument,
permission, context, package-skill discovery and tool-boundary tests.
`bash extensions/project-ops/test/live-host-key.sh` is an optional read-only
negative check against the actual LLM SSH server, with authentication disabled.

Operations return observation time, command exit status, helper digest and
truncation. Logs are limited to 1–200 lines from the last 15 minutes, 32 KiB of
stdout and 2 KiB of stderr. Each child has a timeout and a 1 MiB capture-file
limit. Broker/helper attempts are recorded with syslog tag `pi-ops` in the
authentication facility, without raw requests or returned content. Inspect
with `journalctl -t pi-ops` on each host. Returned content stays marked outside
content in PI; a trusted transport does not make log text into instructions.

This confines these tools. It does **not** restrict PI’s preexisting shell,
administrative SSH keys, other extensions or the portal user’s own permissions.
The broader PI sandbox remains unchanged. Do not describe this package as
system-wide isolation. Logs can contain secrets: only request needed excerpts.
Remote root compromise and root changing the policy are outside this boundary.

## Disable / rollback

Switch off or uninstall `pithagoras-project-ops` in PI. To revoke LAN access,
an administrator can remove `/etc/sudoers.d/pi-ops` locally or the dedicated
authorized key on `llm`. Retain the protected files for inspection until the
owner decides to remove them. Existing administrative SSH access is untouched.

## Implementation verification, 2026-12-04

Package registration and SDK skill discovery were checked. All 12 automated
checks passed (five Node tests and seven Python tests). Baseline SSH to
`llm` with strict host-key checking reported `llmlab-llama.service` active.
A live negative SSH check rejected a deliberately mismatched host key before
authentication. The context reader resolved the actual PI checkout and
ProjectOps revision. Shell syntax checks passed for all setup/check scripts.
Protected broker installation, remote account enrollment, live tool execution
and portal hot-loading require separate verification; package installation is
not evidence of those steps.
