import importlib.util
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('review', Path(__file__).with_name('review.py'))
review = importlib.util.module_from_spec(spec)
spec.loader.exec_module(review)


class ReviewTests(unittest.TestCase):
    def test_cross_session_threshold(self):
        events = [('pi', 1, 'a', '/', 'call', 'bash ls', 'a:1')]*3
        self.assertEqual(review.analyze(events), [])
        events.append(('pi', 2, 'b', '/', 'call', 'bash ls', 'b:1'))
        result = review.analyze(events)
        self.assertEqual(result[0]['sessions'], 2)
        self.assertEqual(result[0]['occurrences'], 4)

    def test_formats_and_reasoning_exclusion(self):
        rows = [
            {'type': 'session', 'cwd': '/project'},
            {'type': 'message', 'timestamp': '2026-12-05T12:00:00Z', 'message': {'role': 'assistant', 'content': [{'type': 'thinking', 'text': 'HIDDEN'}, {'type': 'toolCall', 'name': 'bash', 'arguments': {'command': 'ls'}}]}},
            {'type': 'response_item', 'timestamp': '2026-12-05T12:00:00Z', 'payload': {'type': 'function_call', 'name': 'exec_command', 'arguments': '{"cmd":"ls"}'}},
            {'type': 'user', 'timestamp': '2026-12-05T12:00:00Z', 'message': {'content': [{'type': 'text', 'text': 'inspect repository'}]}},
        ]
        with tempfile.TemporaryDirectory() as root:
            p = Path(root)/'test.jsonl'
            p.write_text('\n'.join(map(json.dumps, rows))+'\n{"unfinished":')
            events = list(review.json_events(p))
        self.assertEqual(len(events), 3)
        self.assertNotIn('HIDDEN', str(events))
        self.assertEqual(events[-1][4], 'inspect repository')

    def test_hermes_read_only_and_window(self):
        with tempfile.TemporaryDirectory() as root:
            p = Path(root)/'state.db'
            with sqlite3.connect(p) as c:
                c.executescript('CREATE TABLE sessions(id TEXT,cwd TEXT); CREATE TABLE messages(id INTEGER,session_id TEXT,role TEXT,content TEXT,tool_calls TEXT,timestamp REAL); INSERT INTO sessions VALUES ("a","/project");')
                c.execute('INSERT INTO messages VALUES (1,?,?,?,?,?)', ('a','user','old',None,1))
                c.execute('INSERT INTO messages VALUES (2,?,?,?,?,?)', ('a','user','new',None,10))
            events = list(review.hermes_events(p, 5))
            self.assertEqual(len(events), 1)
            self.assertEqual(events[0][4], 'new')

    def test_redaction(self):
        value = review.redact('Bearer abc.def token=secretvalue api_key=other')
        for secret in ['abc.def', 'secretvalue', 'other']:
            self.assertNotIn(secret, value)

    def test_fabricated_evidence_is_rejected(self):
        proposal = {'proposals': [{'title': 'Test', 'kind': 'script', 'candidate_ids': ['invented'], 'rationale': '', 'draft': '', 'validation': ''}]}
        with self.assertRaises(ValueError):
            review.render_proposals(json.dumps(proposal), [])

    def test_corrected_response_uses_last_complete_object(self):
        raw = '{"proposals": []}\nCorrection:\n```json\n{"proposals": [{"title":"corrected"}]}\n```'
        self.assertEqual(review.parse_response(raw)['proposals'][0]['title'], 'corrected')

    def test_end_to_end_drafts_stay_inert(self):
        with tempfile.TemporaryDirectory() as root:
            base = Path(root)
            sessions = base/'.pi/agent/sessions'
            sessions.mkdir(parents=True)
            import datetime
            for i in range(2):
                row = {'type': 'message', 'timestamp': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'message': {'role': 'assistant', 'content': [{'type': 'toolCall', 'name': 'read', 'arguments': {'path': '/project/status'}}]}}
                (sessions/f'{i}.jsonl').write_text((json.dumps(row)+'\n')*2)
            fake_pi = base/'pi'
            fake_pi.write_text('''#!/usr/bin/env python3
import sys,json
assert all(x in sys.argv for x in ["--no-tools", "--no-extensions", "--no-mcp", "--no-context-files", "--no-session"])
packet=json.loads(sys.stdin.read().split("\\n",1)[1])
cid=packet['analysis']['candidates'][0]['id']
print(json.dumps({'proposals':[{'title':'Test', 'kind':'script', 'candidate_ids':[cid], 'rationale':'Bounded output', 'draft':'raise RuntimeError("must never run")', 'validation':'Review first'}]}))
''')
            fake_pi.chmod(0o700)
            result = subprocess.run([sys.executable, str(Path(review.__file__)), '--home', str(base), '--output', str(base/'reports'), '--pi', str(fake_pi), '--model', 'test/model'], capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            report = Path(result.stdout.strip())
            self.assertTrue((base/'reports/latest.md').exists())
            self.assertIn('must never run', (report.parent/'drafts/draft-01.txt').read_text())
            self.assertEqual((report.parent/'drafts/draft-01.txt').stat().st_mode & 0o777, 0o600)


if __name__ == '__main__':
    unittest.main()
