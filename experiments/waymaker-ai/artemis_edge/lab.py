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
    parser.add_argument("--check", action="store_true",
                        help="Assemble the demo, answer one local request, print no key, and exit")
    args = parser.parse_args()
    if args.check:
        # Verification only: no key is printed, so the interactive-terminal
        # guard below (which protects the printed key) is not needed here.
        import http.client
        with demo(args.core_root) as (gateway, _key), ThreadingHTTPServer(("127.0.0.1", 0), gateway) as server:
            worker = threading.Thread(target=server.serve_forever, args=(0.02,), daemon=True)
            worker.start()
            try:
                conn = http.client.HTTPConnection("127.0.0.1", server.server_address[1], timeout=5)
                conn.request("GET", "/")
                status = conn.getresponse().status
            finally:
                server.shutdown(); worker.join()
        print("lab check ok, gateway status", status)
        raise SystemExit(0 if status < 500 else 1)
    if not sys.stdout.isatty():
        raise SystemExit("Run in a private interactive terminal. Do not log the session.")
    with demo(args.core_root) as (gateway, key), ThreadingHTTPServer(("127.0.0.1", 8780), gateway) as http:
        print("http://127.0.0.1:8780/ · Demo only · Core:", "hold" if args.core_root else "disabled")
        print("Temporary Edge key:", key)
        try:
            http.serve_forever()
        except KeyboardInterrupt:
            pass
