"""Start local, synthetic demo servers in one foreground process. No SIP or model."""
import argparse
import secrets
import sys
import threading
from contextlib import ExitStack, contextmanager
from http.server import ThreadingHTTPServer
from pathlib import Path

import bridge


@contextmanager
def demo(core_root=None):
    edge, core, voice_key = (secrets.token_hex(24) for _ in range(3))
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "artemis_voice"))
    import voice

    with ExitStack() as stack:
        def start(factory):
            # Ephemeral upstream ports prevent borrowing an already-running pilot.
            server = stack.enter_context(ThreadingHTTPServer(("127.0.0.1", 0), factory))
            worker = threading.Thread(target=server.serve_forever, args=(0.05,), daemon=True)
            worker.start()
            stack.callback(worker.join)
            stack.callback(server.shutdown)
            return server.server_port

        c = 0
        if core_root:
            sys.path.insert(0, str(core_root.resolve(strict=True)))
            from artemis_service import engine, server
            c = start(server.handler(engine.Engine(), core))
        v = start(voice.handler(voice.Pilot(), voice_key))
        gateway = bridge.handler(edge, core if c else "", voice_key, c, v)
        yield gateway, edge


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--core-root", type=Path, help="Trusted experiments/waymaker-ai directory that holds artemis_service")
    args = parser.parse_args()
    if not sys.stdout.isatty():
        raise SystemExit("Run in a private interactive terminal. Do not log the session.")
    with demo(args.core_root) as (gateway, key), ThreadingHTTPServer(("127.0.0.1", 8780), gateway) as http:
        print("http://127.0.0.1:8780/ · Demo only · Core:", "hold" if args.core_root else "disabled")
        print("Temporary Edge key:", key)
        try:
            http.serve_forever()
        except KeyboardInterrupt:
            pass
