import importlib.util
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('inspect_policy', Path(__file__).parents[1] / 'admin/inspect.py')
p = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p)
SERVICES = ['llmlab-llama.service']


class PolicyTests(unittest.TestCase):
    def test_reject_injection_unknown_arguments_and_unbounded_logs(self):
        bad = [
            {'operation': 'service_status', 'service': 'llmlab-llama.service;id'},
            {'operation': 'service_status', 'service': 'ssh.service'},
            {'operation': 'service_status', 'service': '--help'},
            {'operation': 'gpu_inventory', 'command': 'id'},
            {'operation': 'execute', 'script': 'print(1)'},
            {'operation': 'service_logs', 'service': SERVICES[0], 'lines': True},
            {'operation': 'service_logs', 'service': SERVICES[0], 'lines': 201},
            {'operation': 'service_logs', 'service': SERVICES[0], 'lines': 0},
        ]
        for request in bad:
            with self.subTest(request=request), self.assertRaises(ValueError):
                p.validate(request, SERVICES)

    def test_only_fixed_read_commands(self):
        for op in ['service_status', 'service_logs', 'gpu_inventory']:
            req = {'operation': op}
            if op != 'gpu_inventory': req['service'] = SERVICES[0]
            p.validate(req, SERVICES)
            cmd = p.command(req)
            self.assertIn(cmd[0], ['/usr/bin/systemctl', '/usr/bin/journalctl', '/usr/bin/nvidia-smi'])
            self.assertNotIn('restart', cmd)

    def test_no_unknown_nodes_or_modified_helper(self):
        node = {'id': 'llm', 'host': '192.168.8.11', 'user': 'pi-inspect', 'services': SERVICES, 'helper_sha256': 'a' * 64}
        with patch.object(p, 'load', return_value={'nodes': [node]}):
            with self.assertRaisesRegex(ValueError, 'not enrolled'):
                p.broker({'operation': 'gpu_inventory', 'node': 'unknown'})
            with patch.object(p, 'ssh_args', return_value=['ssh']), patch.object(p, 'run', return_value={'exit_code': 0, 'truncated': False, 'output': json.dumps({'helper_sha256': 'b' * 64})}):
                with self.assertRaisesRegex(ValueError, 'version changed'):
                    p.broker({'operation': 'gpu_inventory', 'node': 'llm'})

    def test_ssh_pins_hosts_ignores_user_config_and_has_no_remote_command(self):
        node = {'host': '192.168.8.11', 'user': 'pi-inspect'}
        with patch.object(p, 'protected', side_effect=lambda path, **kw: path):
            args = p.ssh_args(node)
        self.assertEqual(args[-1], 'pi-inspect@192.168.8.11')
        for value in ['StrictHostKeyChecking=yes', 'IdentityAgent=none', 'ForwardAgent=no', 'ClearAllForwardings=yes', 'GlobalKnownHostsFile=/dev/null']:
            self.assertIn(value, args)
        self.assertEqual(args[1:3], ['-F', '/dev/null'])
        self.assertNotIn('StrictHostKeyChecking=no', args)

    def test_unprotected_files_and_relative_paths_rejected(self):
        import tempfile
        with self.assertRaises(ValueError): p.protected(Path('relative'))
        with tempfile.TemporaryDirectory() as folder:
            file = Path(folder) / 'code'
            file.write_text('test')
            file.chmod(0o777)
            with self.assertRaises(ValueError): p.protected(file)
            link = Path(folder) / 'linked'
            link.symlink_to('/etc/passwd')
            with self.assertRaises(ValueError): p.protected(link)

    def test_output_and_timeout_limits(self):
        result = p.run([sys.executable, '-c', 'print("x" * 50000)'])
        self.assertTrue(result['truncated'])
        self.assertEqual(len(result['output']), 32768)
        with self.assertRaisesRegex(ValueError, 'timed out'):
            p.run([sys.executable, '-c', 'import time;time.sleep(2)'], timeout=0.02)

    def test_remote_rechecks_policy_before_execution(self):
        with patch.object(p, 'load', return_value={'services': SERVICES}), patch.object(p, 'run') as run:
            with self.assertRaises(ValueError): p.remote({'operation': 'service_status', 'service': 'ssh.service'})
            run.assert_not_called()


if __name__ == '__main__':
    unittest.main()
