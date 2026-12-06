#!/bin/bash
set -euo pipefail
if [[ $EUID != 0 || $# != 1 || ! $1 =~ ^[a-z_][a-z0-9_-]*$ ]]; then
  echo 'Usage: sudo bash install-local.sh <portal-user>' >&2
  exit 1
fi
operator=$1
id "$operator" >/dev/null
source_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
install -d -o root -g root -m 755 /etc/pi-ops /usr/local/libexec
install -o root -g root -m 755 "$source_dir/inspect.py" /usr/local/libexec/pi-ops-broker
if [[ ! -f /etc/pi-ops/id_ed25519 ]]; then
  ssh-keygen -q -t ed25519 -N '' -C pi-ops-inspection -f /etc/pi-ops/id_ed25519
fi
chown root:root /etc/pi-ops/id_ed25519*
chmod 600 /etc/pi-ops/id_ed25519
chmod 644 /etc/pi-ops/id_ed25519.pub
if [[ ! -f /etc/pi-ops/nodes.json ]]; then
  printf '{"nodes":[]}\n' > /etc/pi-ops/nodes.json
fi
if [[ ! -f /etc/pi-ops/known_hosts ]]; then
  touch /etc/pi-ops/known_hosts
fi
chown root:root /etc/pi-ops/nodes.json /etc/pi-ops/known_hosts
chmod 644 /etc/pi-ops/nodes.json /etc/pi-ops/known_hosts
rule=$(mktemp)
trap 'rm -f "$rule"' EXIT
printf '%s ALL=(root) NOPASSWD: /usr/local/libexec/pi-ops-broker\n' "$operator" > "$rule"
visudo -cf "$rule"
install -o root -g root -m 440 "$rule" /etc/sudoers.d/pi-ops
echo 'Protected broker installed. No nodes are enrolled until setup-llm.sh completes.'
