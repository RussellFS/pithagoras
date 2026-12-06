#!/bin/bash
# Run as the portal user; sudo asks locally. Existing SSH host trust is required.
set -euo pipefail
if [[ $EUID == 0 ]]; then echo 'Run as the portal user, not root.' >&2; exit 1; fi
here=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
stage=$(mktemp -d)
remote_stage=''
cleanup() {
  rm -rf -- "$stage"
  if [[ $remote_stage =~ ^/tmp/pi-ops\.[a-zA-Z0-9]+$ ]]; then
    ssh -o BatchMode=yes -o StrictHostKeyChecking=yes llm "rm -rf -- '$remote_stage'" || true
  fi
}
trap cleanup EXIT
ssh-keygen -F 192.168.8.11 -f "$HOME/.ssh/known_hosts" > "$stage/known_hosts"
if [[ ! -s $stage/known_hosts ]]; then echo 'LLM IP has no existing pinned host key; verify identity manually first.' >&2; exit 1; fi
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes llm 'test "$(hostname)" = llm && sudo -n true'
sudo bash "$here/install-local.sh" "$(id -un)"
cp /etc/pi-ops/id_ed25519.pub "$stage/key.pub"
remote_stage=$(ssh -o BatchMode=yes -o StrictHostKeyChecking=yes llm 'mktemp -d /tmp/pi-ops.XXXXXXXXXX')
[[ $remote_stage =~ ^/tmp/pi-ops\.[a-zA-Z0-9]+$ ]]
scp -o BatchMode=yes -o StrictHostKeyChecking=yes "$here/inspect.py" "$here/install-node.sh" "$stage/key.pub" "llm:$remote_stage/"
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes llm "sudo -n bash '$remote_stage/install-node.sh' '$remote_stage/inspect.py' '$remote_stage/key.pub'"
python3 - "$here/inspect.py" "$stage/nodes.json" <<'PY'
import hashlib,json,sys
from pathlib import Path
node={'id':'llm','host':'192.168.8.11','user':'pi-inspect','services':['llmlab-llama.service','ollama.service'],'helper_sha256':hashlib.sha256(Path(sys.argv[1]).read_bytes()).hexdigest()}
existing=json.loads(Path('/etc/pi-ops/nodes.json').read_text())
existing['nodes']=[n for n in existing['nodes'] if n['id']!='llm']+[node]
Path(sys.argv[2]).write_text(json.dumps(existing,indent=2)+'\n')
PY
cat /etc/pi-ops/known_hosts "$stage/known_hosts" > "$stage/merged_hosts"
sudo install -o root -g root -m 644 "$stage/merged_hosts" /etc/pi-ops/known_hosts
sudo install -o root -g root -m 644 "$stage/nodes.json" /etc/pi-ops/nodes.json
sudo -n /usr/local/libexec/pi-ops-broker '{"operation":"service_status","node":"llm","service":"llmlab-llama.service"}'
sudo -n /usr/local/libexec/pi-ops-broker '{"operation":"gpu_inventory","node":"llm"}'
sudo -n /usr/local/libexec/pi-ops-broker '{"operation":"service_logs","node":"llm","service":"llmlab-llama.service","lines":5}'
echo 'LLM inspection enrolled and smoke-tested.'
