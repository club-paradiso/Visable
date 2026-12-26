"""Private free-T4 demo worker. No HTTP listener, user prompts, adapters or files written."""
from __future__ import annotations
import argparse
import importlib.metadata
import json
import os
import platform
import sys
from . import bridge_smoke as bridge

CASES = {(case.lang, case.topic): case for case in list(bridge.manual.cases())[:9]}


def answer(key, generate):
    """Only a fixed fictional fixture may cross the notebook boundary."""
    if not isinstance(key, list) or len(key) != 2 or not all(type(k) is str for k in key):
        return None
    case = CASES.get(tuple(key))
    if not case:
        return None
    service = bridge.manual.fixtures(bridge.manual.corpus(), generate, True)
    result = service.ask(case.question, case.lang)
    if result["route"] != "artemis" or result["status"] != "answered":
        return None
    if sorted(result["citations"]) != sorted(case.ids):
        return None
    exposed = {k: result[k] for k in ("answer", "citations")}
    expected = bridge.checks.Probe(
        case.lang+"-"+case.topic, case.topic,
        {"question": case.question,
         "system": {"reply_language": case.lang},
         "evidence": [service.docs[k] for k in case.ids]},
        "answered", case.ids, case.amount, case.days, code=case.code)
    checked = bridge.checks.grade(expected, json.dumps({"status": "answered", **exposed}, ensure_ascii=False))
    return exposed if checked["passed"] else None


def run(confirmed):
    bridge.require(confirmed and os.environ.get("HF_HUB_OFFLINE") == "1", "Only confirmed free offline T4")
    for name, wanted in bridge.VERSIONS.items():
        actual = platform.python_version() if name == "python" else importlib.metadata.version(name)
        bridge.require(actual == wanted, "Runtime version mismatch")
    import torch
    bridge.device_gate(confirmed, torch.cuda.get_device_name(0), torch.cuda.get_device_properties(0).total_memory,
                       torch.cuda.mem_get_info()[0], torch.cuda.device_count())
    adapter, _, cuda, _ = bridge.preflight()
    tokenizer, model = bridge.load_gpu(adapter, cuda, torch)
    infer = bridge.generator(model, tokenizer, adapter, torch)
    print("ARTEMIS_READY", flush=True)
    for _ in range(30):
        line = sys.stdin.readline(128)
        if not line or not line.endswith("\n"):
            break
        try:
            result = answer(json.loads(line), lambda item: infer(item)["raw"])
        except Exception:
            result = None
        print("ARTEMIS_RESULT " + json.dumps(result, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--free-t4-confirmed", action="store_true")
    run(parser.parse_args().free_t4_confirmed)
