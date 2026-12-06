#!/bin/bash
set -euo pipefail
if [[ $EUID != 0 || $# != 2 ]]; then
  echo 'Usage: sudo bash install-node.sh <inspect.py> <public-key-file>' >&2
  exit 1
fi
helper=$1
public_key=$(cat -- "$2")
if [[ ! $public_key =~ ^ssh-ed25519\ [A-Za-z0-9+/=]+(\ [a-zA-Z0-9_-]+)?$ ]]; then
  echo 'Expected one Ed25519 public key' >&2
  exit 1
fi
if id pi-inspect >/dev/null 2>&1; then
  if [[ ! -f /etc/pi-ops/node.json ]]; then
    echo 'Existing pi-inspect account is not managed by PI operations; refusing to replace it' >&2
    exit 1
  fi
else
  useradd --system --create-home --home-dir /var/lib/pi-inspect --shell /bin/sh pi-inspect
fi
install -d -o root -g root -m 755 /etc/pi-ops /usr/local/libexec /var/lib/pi-inspect
install -d -o root -g root -m 755 /var/lib/pi-inspect/.ssh
install -o root -g root -m 755 "$helper" /usr/local/libexec/pi-node-inspect
printf '{"services":["llmlab-llama.service","ollama.service"]}\n' > /etc/pi-ops/node.json
chown root:root /etc/pi-ops/node.json
chmod 644 /etc/pi-ops/node.json
printf 'restrict,command="/usr/bin/sudo -n /usr/local/libexec/pi-node-inspect" %s\n' "$public_key" > /var/lib/pi-inspect/.ssh/authorized_keys
chmod 644 /var/lib/pi-inspect/.ssh/authorized_keys
chown root:root /var/lib/pi-inspect/.ssh/authorized_keys
rule=$(mktemp)
trap 'rm -f "$rule"' EXIT
printf 'pi-inspect ALL=(root) NOPASSWD: /usr/local/libexec/pi-node-inspect\n' > "$rule"
visudo -cf "$rule"
install -o root -g root -m 440 "$rule" /etc/sudoers.d/pi-inspect
echo 'Inspection helper installed; no services were restarted.'
