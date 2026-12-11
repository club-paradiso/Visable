"""Mission 014: packing, verifying, unpacking and registering weights, on stand-in files (no model is loaded)."""
import io
import json
import sys
import tarfile
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "training"))
import weights_store as W


def _run(tmp_path, finished=True, steps=(5, 10)):
    run = tmp_path / "runs" / "gemma4_e4b" / "smoke-test"
    (run / "adapter").mkdir(parents=True)
    (run / "adapter" / "adapter_model.safetensors").write_bytes(b"\x01\x02" * 5000)
    (run / "adapter" / "adapter_config.json").write_text('{"r": 16}', encoding="utf-8")
    for step in steps:
        d = run / "checkpoints" / f"step-{step}"
        d.mkdir(parents=True)
        (d / "adapter_state.pt").write_bytes(bytes([step]) * 3000)
        (d / "trainer_state.pt").write_bytes(bytes([step + 1]) * 2000)
    (run / "train_log.jsonl").write_text('{"step": 1}\n', encoding="utf-8")
    if finished:
        (run / "run_record.json").write_text(json.dumps({"steps": steps[-1], "adapter_sha256": W.adapter_sha256(run / "adapter")}), encoding="utf-8")
    return run


def test_pack_takes_the_newest_checkpoint_the_adapter_and_the_records_and_is_deterministic(tmp_path):
    run = _run(tmp_path)
    m = W.pack(run, tmp_path / "out1")
    paths = [e["path"] for e in m["files"]]
    assert "checkpoints/step-10/adapter_state.pt" in paths and not any("step-5/" in p for p in paths)
    assert {"adapter/adapter_model.safetensors", "run_record.json", "train_log.jsonl"} <= set(paths)
    assert m["checkpoint"] == "step-10" and m["steps"] == 10 and m["finished"] and m["adapter_sha256_matches_run_record"] is True
    assert W.pack(run, tmp_path / "out2")["tar"]["sha256"] == m["tar"]["sha256"]
    assert W.verify(tmp_path / "out1" / "smoke-test.tar", m) == []


def test_a_cut_off_run_without_a_record_still_packs_with_its_checkpoint(tmp_path):
    run = _run(tmp_path, finished=False)
    (run / "adapter" / "adapter_model.safetensors").unlink()
    (run / "adapter" / "adapter_config.json").unlink()
    (run / "adapter").rmdir()
    m = W.pack(run, tmp_path / "out")
    assert m["finished"] is False and m["steps"] == 10 and m["adapter_sha256"] is None


def test_verify_finds_a_changed_byte_a_missing_file_an_extra_file_and_an_unsafe_name(tmp_path):
    run = _run(tmp_path)
    m = W.pack(run, tmp_path / "out")
    tar_path = tmp_path / "out" / "smoke-test.tar"
    data = bytearray(tar_path.read_bytes())
    data[1500] ^= 1
    bad = tmp_path / "bad.tar"
    bad.write_bytes(bytes(data))
    assert "tar sha256 differs" in W.verify(bad, m)

    def rebuilt(drop=None, extra=None):
        out = tmp_path / "rebuilt.tar"
        with tarfile.open(tar_path) as src, tarfile.open(out, "w") as dst:
            for member in src:
                if member.name == drop:
                    continue
                dst.addfile(member, src.extractfile(member))
            if extra:
                info = tarfile.TarInfo(extra)
                info.size = 1
                dst.addfile(info, io.BytesIO(b"x"))
        manifest = {**m, "tar": {**m["tar"], "size": out.stat().st_size, "sha256": W.sha256_file(out)}}
        return out, manifest

    out, manifest = rebuilt(drop="train_log.jsonl")
    assert any("missing from the tar: train_log.jsonl" in p for p in W.verify(out, manifest))
    out, manifest = rebuilt(extra="surprise.bin")
    assert any("not in the manifest: surprise.bin" in p for p in W.verify(out, manifest))
    out, manifest = rebuilt(extra="../escape.bin")
    assert any("unsafe path" in p for p in W.verify(out, manifest))
    with pytest.raises(W.StoreError):
        W.unpack(out, manifest, tmp_path / "restore")
    assert not (tmp_path / "escape.bin").exists()


def test_unpack_restores_the_same_bytes_and_refuses_a_target_that_is_not_empty(tmp_path):
    run = _run(tmp_path)
    m = W.pack(run, tmp_path / "out")
    target = W.unpack(tmp_path / "out" / "smoke-test.tar", m, tmp_path / "fresh")
    assert target == tmp_path / "fresh" / "gemma4_e4b" / "smoke-test"
    assert W.adapter_sha256(target / "adapter") == W.adapter_sha256(run / "adapter") == m["adapter_sha256"]
    assert (target / "checkpoints" / "step-10" / "trainer_state.pt").read_bytes() == (run / "checkpoints" / "step-10" / "trainer_state.pt").read_bytes()
    with pytest.raises(W.StoreError, match="not empty"):
        W.unpack(tmp_path / "out" / "smoke-test.tar", m, tmp_path / "fresh")


def test_register_stores_a_read_only_copy_lists_it_and_the_public_manifest_carries_no_weights(tmp_path):
    run = _run(tmp_path)
    m = W.pack(run, tmp_path / "out")
    entry = W.register(tmp_path / "out" / "smoke-test.tar", m, tmp_path / "store")
    stored = tmp_path / "store" / "gemma4_e4b" / "smoke-test" / "smoke-test.tar"
    assert W.sha256_file(stored) == m["tar"]["sha256"] and entry["adapter_sha256"] == m["adapter_sha256"]
    assert not (stored.stat().st_mode & 0o222)
    registry = json.loads((tmp_path / "store" / "REGISTRY.json").read_text(encoding="utf-8"))
    assert registry["runs"]["gemma4_e4b/smoke-test"]["tar_sha256"] == m["tar"]["sha256"]
    W.register(tmp_path / "out" / "smoke-test.tar", m, tmp_path / "store")        # registering again is allowed and changes nothing
    public = W.public_manifest(m, "~/dev/artemis-weights/gemma4_e4b/smoke-test")
    assert "stored_at" in public and len(json.dumps(public)) < 20000
    assert W.main(["verify", str(tmp_path / "out" / "smoke-test.tar"), str(tmp_path / "out" / "smoke-test.manifest.json")]) == 0


def test_the_handoff_server_writes_chunks_at_offsets_serves_them_back_and_refuses_odd_names(tmp_path):
    import threading
    import urllib.request
    import urllib.error
    import weights_handoff as H
    from http.server import ThreadingHTTPServer
    incoming, outgoing = tmp_path / "in", tmp_path / "out"
    incoming.mkdir()
    outgoing.mkdir()
    (outgoing / "a.bin").write_bytes(b"0123456789")
    server = ThreadingHTTPServer(("127.0.0.1", 0), H.make_handler(incoming, outgoing))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_address[1]}"
    try:
        def call(path, data=None, method=None):
            return urllib.request.urlopen(urllib.request.Request(base + path, data=data, method=method or ("POST" if data is not None else "GET")))
        call("/put?name=x.tar&offset=5", b"WORLD")
        call("/put?name=x.tar&offset=0", b"HELLO")
        assert (incoming / "x.tar").read_bytes() == b"HELLOWORLD"
        import hashlib
        assert json.loads(call("/sha?name=x.tar").read())["sha256"] == hashlib.sha256(b"HELLOWORLD").hexdigest()
        assert call("/get?name=a.bin&offset=3&length=4").read() == b"3456"
        assert call("/put?name=x.tar&offset=0", b"").status == 200
        for bad in ("/put?name=../x&offset=0", "/put?name=a/b&offset=0"):
            with pytest.raises(urllib.error.HTTPError) as err:
                call(bad, b"x")
            assert err.value.code == 400
        preflight = call("/put?name=x.tar", method="OPTIONS")
        assert preflight.headers["Access-Control-Allow-Private-Network"] == "true"
    finally:
        server.shutdown()


def test_colab_transfer_chunks_round_trip_without_colab(tmp_path):
    import colab_transfer as X
    src = tmp_path / "a.bin"
    payload = bytes(range(256)) * 41
    src.write_bytes(payload)
    dst = tmp_path / "d" / "b.bin"
    for i in range(-(-len(payload) // 1000)):
        c = X.read_chunk(str(src), i, 1000)
        assert X.write_chunk(str(dst), c["offset"], c["b64"]) == c["len"]
    assert dst.read_bytes() == payload and X.sha256_of(str(dst)) == X.sha256_of(str(src))
    assert X.read_chunk(str(src), 99, 1000)["len"] == 0
