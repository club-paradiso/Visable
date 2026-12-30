"""Local CPU-only worker. No download, API key, logging of prompts or remote fallback."""
from pathlib import Path
import hashlib
import math
import subprocess
import threading

WEIGHTS = {
    'artemis': (5154941280, '676c35070db6dbe52f93e9c864ee0fba4eddea94b9c875d9cb10daff453fbaee'),
    'athena': (6975879296, '93567e57a8fe10b23569b9d9ec38cd005deedf71e29477c421a4b83f418a538b'),
}
LABELS = 'ABCDEFGHIJKLM'


def verify(role, path):
    size, digest = WEIGHTS[role]
    if path.stat().st_size != size:
        raise ValueError('incomplete weights')
    with path.open('rb') as source:
        if hashlib.file_digest(source, 'sha256').hexdigest() != digest:
            raise ValueError('wrong weights')
    stat = path.stat()
    return stat.st_ino, stat.st_size, stat.st_mtime_ns, stat.st_ctime_ns


class Worker:
    def __init__(self, decoder, paths, threads=6):
        self.decoder = str(Path(decoder).resolve(strict=True))
        self.paths = {k: Path(path).resolve(strict=True) for k, path in paths.items()}
        self.identities = {k: verify(k, path) for k, path in self.paths.items()}
        self.threads = threads
        self.active = self.process = None
        self.lock = threading.Lock()

    def close(self):
        if self.process:
            self.process.kill()
            self.process.wait()
            self.process.stdout.close()
            self.process.stdin.close()
        self.active = self.process = None

    def _load(self, role):
        path = self.paths[role]
        st = path.stat()
        if (st.st_ino, st.st_size, st.st_mtime_ns, st.st_ctime_ns) != self.identities[role]:
            raise RuntimeError('weight change')
        if self.active == role and self.process.poll() is None:
            return
        self.close()  # one resident model, even when serving both roles
        command = [self.decoder, str(path), str(self.threads)]
        if role == 'athena':
            command.append('--mapped')
        self.process = subprocess.Popen(command,
                                        stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                        text=True, encoding='utf8', bufsize=1)
        if self.process.stdout.readline().strip() != 'READY':
            raise RuntimeError('decoder startup')
        self.active = role

    def classify(self, role, questions):
        return self._request(role, questions)

    def extract(self, role, question, claims):
        if (type(claims) is not list or not 2 <= len(claims) <= 5
                or any(type(c) is not str or not 1 <= len(c) <= 180
                       or any(ord(ch) < 32 or ch in '<>' for ch in c) for c in claims)
                or len(set(claims)) != len(claims)):
            raise ValueError('invalid candidates')
        return self._request(role, [question], claims)

    def _request(self, role, questions, claims=None):
        if role not in self.paths or not 1 <= len(questions) <= 8:
            raise ValueError('role or size')
        if any(type(q) is not str or not q.strip() or len(q) > 180 or
               any(ord(c) < 32 or c in '<>' for c in q) for q in questions):
            raise ValueError('invalid question')
        if not self.lock.acquire(False):
            raise BlockingIOError('worker busy')
        try:
            self._load(role)
            proc = self.process
            if claims:
                lines = ['0', questions[0], str(len(claims)), *claims]
                proc.stdin.write('\n'.join(lines) + '\n')
                proc.stdin.flush()
                index, tokens = map(int, proc.stdout.readline().split())
                if not (-1 <= index < len(claims) and 0 <= tokens <= 64) or index >= 0 and not tokens:
                    raise RuntimeError('invalid output')
                return dict(role=role, index=index, tokens=tokens)
            proc.stdin.write(str(len(questions)) + '\n' + '\n'.join(questions) + '\n')
            proc.stdin.flush()
            rows = []
            for _ in questions:
                raw = proc.stdout.readline()
                if not raw:
                    raise RuntimeError('decoder stopped')
                label, *scores = raw.split()
                logits = list(map(float, scores))
                if (len(logits) != len(LABELS) or not all(map(math.isfinite, logits))
                        or len(label) != 1 or label not in LABELS
                        or logits[LABELS.index(label)] < max(logits)-0.0002):
                    raise RuntimeError('invalid decoder output')
                rows.append(dict(role=role, label=label, logits=logits))
            return rows
        except Exception:
            self.close()
            raise
        finally:
            self.lock.release()
