#!/usr/bin/python3 -I
"""Shared, dependency-free policy for the root broker and forced-command helper."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import syslog
from datetime import datetime, timezone

CONFIG = Path('/etc/pi-ops')
NODE = re.compile(r'[a-z][a-z0-9-]{0,31}\Z')
UNIT = re.compile(r'[a-zA-Z0-9_.@-]+\.service\Z')
ENV = {'PATH': '/usr/bin:/bin', 'LANG': 'C.UTF-8', 'LC_ALL': 'C.UTF-8'}
MAX_OUTPUT = 32768


def protected(file, private=False):
    """Check each ancestor too: agent-writable parents can replace a root-owned file."""
    file = Path(file)
    if not file.is_absolute():
        raise ValueError('absolute protected path required')
    for part in [file, *file.parents]:
        s = part.lstat()
        if part.is_symlink() or s.st_uid != 0 or s.st_mode & 0o022:
            raise ValueError('unprotected installation')
    if private and file.stat().st_mode & 0o077:
        raise ValueError('private credential permissions required')
    return file


def load(file):
    return json.loads(protected(file).read_text())


def validate(request, services):
    if type(request) is not dict:
        raise ValueError('object required')
    op = request.get('operation')
    allowed = {'service_status': {'operation', 'service'},
               'service_logs': {'operation', 'service', 'lines'},
               'gpu_inventory': {'operation'}}
    if op not in allowed or request.keys() - allowed[op]:
        raise ValueError('unknown operation or arguments')
    if op != 'gpu_inventory':
        unit = request.get('service')
        if type(unit) is not str or not UNIT.fullmatch(unit) or unit not in services:
            raise ValueError('service not enrolled')
    if op == 'service_logs':
        lines = request.get('lines', 100)
        if type(lines) is not int or not 1 <= lines <= 200:
            raise ValueError('lines must be 1..200')
    return request


def command(request):
    op = request['operation']
    if op == 'service_status':
        return ['/usr/bin/systemctl', 'show', '--no-pager', '--property=Id,LoadState,ActiveState,SubState,MainPID,Result,ActiveEnterTimestamp', '--', request['service']]
    if op == 'service_logs':
        return ['/usr/bin/journalctl', '--no-pager', '--quiet', '--output=short-iso', '--since=-15min', '--lines=' + str(request.get('lines', 100)), '--unit=' + request['service']]
    return ['/usr/bin/nvidia-smi', '--query-gpu=uuid,name,memory.total,memory.used,utilization.gpu', '--format=csv,noheader,nounits']


def run(args, input=None, limit=MAX_OUTPUT, timeout=15):
    # Bounded disk-backed capture avoids unbounded communicate() memory even for hostile output.
    import tempfile
    import resource
    def limits():
        resource.setrlimit(resource.RLIMIT_FSIZE, (1048576, 1048576))
    with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
        try:
            result = subprocess.run(args, input=input, stdout=out, stderr=err, timeout=timeout, env=ENV, cwd='/', check=False, preexec_fn=limits)
        except subprocess.TimeoutExpired:
            raise ValueError('operation timed out') from None
        size = out.tell()
        out.seek(0)
        err.seek(0)
        return {'exit_code': result.returncode, 'output': out.read(limit).decode('utf-8', 'replace'),
                'stderr': err.read(2048).decode('utf-8', 'replace'), 'truncated': size > limit}


def remote(request):
    settings = load(CONFIG / 'node.json')
    validate(request, settings['services'])
    if os.environ.get('SSH_ORIGINAL_COMMAND'):
        raise ValueError('remote commands are not accepted')
    result = run(command(request))
    result.update(observed_at=datetime.now(timezone.utc).isoformat(),
                  helper_sha256=hashlib.sha256(protected(Path(__file__)).read_bytes()).hexdigest())
    return result


def ssh_args(node):
    host = node['host']
    import ipaddress
    if not ipaddress.ip_address(host).is_private or not re.fullmatch(r'[a-z_][a-z0-9_-]*', node['user']):
        raise ValueError('private IP and fixed account required')
    if type(node.get('port', 22)) is not int or not 1 <= node.get('port', 22) <= 65535:
        raise ValueError('invalid port')
    key = protected(CONFIG / 'id_ed25519', private=True)
    known = protected(CONFIG / 'known_hosts')
    return ['/usr/bin/ssh', '-F', '/dev/null', '-T', '-p', str(node.get('port', 22)), '-i', str(key),
            '-o', 'BatchMode=yes', '-o', 'IdentitiesOnly=yes', '-o', 'IdentityAgent=none',
            '-o', 'StrictHostKeyChecking=yes', '-o', 'UserKnownHostsFile=' + str(known),
            '-o', 'GlobalKnownHostsFile=/dev/null', '-o', 'UpdateHostKeys=no',
            '-o', 'ConnectTimeout=5', '-o', 'ConnectionAttempts=1', '-o', 'ClearAllForwardings=yes',
            '-o', 'ForwardAgent=no', '-o', 'PermitLocalCommand=no', node['user'] + '@' + host]


def broker(request):
    settings = load(CONFIG / 'nodes.json')
    if type(request) is not dict:
        raise ValueError('object required')
    if request == {'operation': 'nodes'}:
        return {'nodes': [{k: n[k] for k in ('id', 'host', 'user', 'services', 'helper_sha256')} for n in settings['nodes']]}
    node_id = request.get('node')
    if type(node_id) is not str or not NODE.fullmatch(node_id):
        raise ValueError('node ID required')
    nodes = [n for n in settings['nodes'] if n['id'] == node_id]
    if len(nodes) != 1:
        raise ValueError('node not enrolled')
    node = nodes[0]
    operation = {k: v for k, v in request.items() if k != 'node'}
    validate(operation, node['services'])
    if not re.fullmatch('[0-9a-f]{64}', node['helper_sha256']):
        raise ValueError('helper digest missing')
    result = run(ssh_args(node), json.dumps(operation).encode(), limit=65536, timeout=20)
    if result['exit_code'] or result['truncated']:
        raise ValueError('SSH failed or response too large')
    answer = json.loads(result['output'])
    if answer.get('helper_sha256') != node['helper_sha256']:
        raise ValueError('remote helper version changed')
    return {'node': node_id, 'host': node['host'], 'operation': operation, **answer}


def main():
    request = {}
    try:
        protected(Path(__file__))
        if os.geteuid() != 0:
            raise ValueError('root broker installation required')
        is_broker = Path(sys.argv[0]).name == 'pi-ops-broker'
        if is_broker:
            if len(sys.argv) != 2 or len(sys.argv[1]) > 4096:
                raise ValueError('one bounded JSON argument required')
            request = json.loads(sys.argv[1])
        else:
            if len(sys.argv) != 1:
                raise ValueError('no command arguments accepted')
            raw = sys.stdin.buffer.read(4097)
            if len(raw) > 4096:
                raise ValueError('request too large')
            request = json.loads(raw)
        answer = broker(request) if is_broker else remote(request)
        audit(request, 'completed', answer.get('exit_code'))
        print(json.dumps(answer))
    except Exception as exc:
        audit(request, 'refused')
        print(json.dumps({'error': str(exc)}))
        sys.exit(1)


def audit(request, outcome, exit_code=None):
    # Do not log arbitrary arguments or returned log content, including malformed requests.
    values = {}
    for key in ('operation', 'node', 'service'):
        value = request.get(key) if type(request) is dict else None
        if type(value) is str and re.fullmatch(r'[a-zA-Z0-9_.@-]{1,100}', value):
            values[key] = value
    syslog.openlog('pi-ops')
    syslog.syslog(syslog.LOG_AUTHPRIV | syslog.LOG_NOTICE, json.dumps({**values, 'outcome': outcome, 'exit_code': exit_code, 'caller': os.environ.get('SUDO_USER', '')}))


if __name__ == '__main__':
    main()
