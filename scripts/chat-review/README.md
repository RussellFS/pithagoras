# Daily coding chat review

Reviews a rolling seven-day window every morning at 04:00 America/Toronto (up to five minutes jitter). Reads Pi CLI, the active native Pithagoras session directory, Codex including archived sessions, Claude Code, OpenClaw, and Hermes databases including named profiles. Missing stores and read errors are reported. Compressed/deleted histories and remote histories are excluded. Custom data locations require updating the roots in `collect()`.

The deterministic pass identifies identical normalized tool calls repeated at least three times across two sessions. Stable candidate IDs permit comparing daily evidence files. The semantic pass samples conversation openings and recent messages, balances sources, caps the input at about 100,000 characters, and asks the configured `ControlPlane/reasoning` model for ranked opportunities and up to two draft implementations. This uses the provider endpoint already configured in Pi; excerpts are sent to that endpoint. It uses Pi with no tools, extensions, MCP, skills, context files, or saved session. Hidden reasoning, system instructions and tool-result bodies are excluded. Redaction is best effort; the local reports should be treated as private.

Reports are written under `~/.local/share/chat-review/YYYY-MM-DD/`; `latest.md` is updated on a successful run. `evidence.json` records counts and source references; `input.json` records the exact redacted model input. `report.md` contains findings and drafts. The model returns structured proposals referencing known candidate IDs; unknown IDs or malformed output are rejected. Counts and canonical source references are inserted by the collector, rather than copied from model prose. `model-response.txt` retains the raw, unverified model response. Drafts are also saved as inert `drafts/*.txt` files. Nothing generated is installed, executed, or enabled. No messages are sent to other people. If inference or output validation fails, the evidence and fallback report remain and the service fails visibly. Counts and character volumes are observations; performance savings remain hypotheses until a proposed improvement is implemented and measured.

Run manually:

```sh
python3 scripts/chat-review/review.py --model ControlPlane/reasoning
```

Review and approve proposals in the Pithagoras sidebar's **Workflow review** page, provided by `extensions/workflow-review`. The daily generator publishes `proposals.json` for that inbox. Approval records the exact draft revision and review notes; implementation remains a separate action.

Omit `--model` for collection only. `--days 14` changes the lookback. `--home` and `--output` allow isolated fixture runs. Reports are retained until manually removed; there is no automatic deletion of source chats. The first release produces a fresh review each day rather than maintaining approval or rejection decisions.

Install the user units:

```sh
install -m 0644 scripts/chat-review/chat-review.service scripts/chat-review/chat-review.timer ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now chat-review.timer
systemctl --user list-timers chat-review.timer
```

The timer catches missed runs when the user manager starts; it cannot run while the machine is off. Inspect failures with `journalctl --user -u chat-review.service`. Disable with `systemctl --user disable --now chat-review.timer`.

Validation: `python3 -m unittest discover -s scripts/chat-review -p 'test_*.py'`.
