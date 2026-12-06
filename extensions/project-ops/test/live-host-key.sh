#!/bin/bash
# Read-only negative check against the known LLM address; authentication is disabled.
set -euo pipefail
folder=$(mktemp -d)
trap 'rm -rf -- "$folder"' EXIT
ssh-keygen -q -t ed25519 -N '' -f "$folder/wrong_key"
printf '192.168.8.11 %s\n' "$(cat "$folder/wrong_key.pub")" > "$folder/known_hosts"
if ssh -F /dev/null -T -o BatchMode=yes -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$folder/known_hosts" -o GlobalKnownHostsFile=/dev/null -o HostKeyAlgorithms=ssh-ed25519 -o ConnectTimeout=5 -o PreferredAuthentications=none -o PubkeyAuthentication=no pi-inspect@192.168.8.11 </dev/null >"$folder/output" 2>&1; then
  echo 'FAIL: mismatched host was accepted' >&2; exit 1
fi
if ! rg -q 'REMOTE HOST IDENTIFICATION HAS CHANGED|Host key verification failed' "$folder/output"; then
  echo 'UNVERIFIED: connection failed before the expected host-key rejection' >&2; exit 1
fi
echo 'PASS: real SSH rejected the mismatched LLM host key before authentication.'
