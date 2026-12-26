"""Small, isolated Gemma 4 E4B engineering probe. CPU preflight by default, no weights exported."""
from __future__ import annotations

import argparse
from collections import Counter
from dataclasses import asdict
from datetime import datetime, timezone
import hashlib
import importlib.metadata
import json
import math
import os
from pathlib import Path
import platform
import time
from types import SimpleNamespace

from training import bridge_examples, train_contract_lora as trainer
from waymaker_ai import foundation
from waymaker_ai.distillation import leakage
from waymaker_ai.response_contract import parse_response, prompt_sha256
from . import bridge_cases as checks, manual_probe as manual

ROOT = Path(__file__).resolve().parents[1]
KEY = "gemma4_e4b"
REV = "ee0ef6023621cff504d758262d4e04895a5af4a2"
RUN = "smoke-clean-bridge-v2-seed42"
STEPS, BATCH, RATE = 3, 8, 2e-5
VERSIONS = {"python": "3.13.18", "torch": "2.11.0+cu130", "transformers": "5.20.2",
            "peft": "0.22.0", "bitsandbytes": "0.50.2", "accelerate": "1.16.0",
            "huggingface-hub": "1.33.0", "tokenizers": "0.23.3"}
HASHES = {"train": "d15fc8adf2246f77f44c462272a29fe122926da29a93d18d72b59f84bb9bfa7b",
          "validation": "97704627e2f6cd27cd085c086513f8e3a7ebdd82f3ed15bba263d5f5ad29648b",
          "test": "182ddf225e074ea084b4e8314cad094795a65a65c4f6d867a76b44f9fb08b753"}


def require(condition, message):
    if not condition:
        raise trainer.Refused(message)


def digest(value):
    data = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()
    return hashlib.sha256(data).hexdigest()


def preflight():
    config = trainer.load_config()
    trainer.refuse_held(KEY)
    args = SimpleNamespace(model=KEY, run_id=RUN, max_steps=STEPS, allow_remote_code=False)
    adapter, smoke = trainer.model_gates(args, config)
    auth = config["authorisation"]
    require(smoke and auth["paid_compute_authorised"] is False and auth["owner_approved"] is False
            and RUN.startswith("smoke-clean-") and (STEPS, BATCH, RATE) == (3, 8, 2e-5), "Scope changed")
    cuda = json.loads((ROOT / "configs/artemis_cuda_runtime.json").read_text(encoding="utf-8"))["model"]
    require(adapter.spec["revision"] == REV == cuda["revision"] and
            adapter.spec["repo_id"] == cuda["checkpoint"] == "google/gemma-4-E4B-it"
            and adapter.spec["loader"]["trust_remote_code"] is False
            and adapter.generation_kwargs() == {"do_sample": False, "max_new_tokens": 256}, "Model changed")
    rows = list(bridge_examples.examples())
    require(digest(rows) == HASHES["train"] and len(rows) == STEPS*BATCH, "Training examples changed")
    require(Counter(r["model_item"]["system"]["reply_language"] for r in rows) ==
            {"ko": 8, "vi": 8, "en": 8}, "Unbalanced languages")
    identifiers, texts = set(), {}
    def register(key, split, item):
        adapter.messages(item, "v18")
        texts.setdefault(split, []).append(leakage.TextItem(key, split, item["question"]))
        keys = [key] + [d["id"] for d in item["evidence"]]
        require(len(keys) == len(set(keys)) and not identifiers.intersection(keys), "Reused document")
        identifiers.update(keys)
    for r in rows:
        require((r["split"], r["training_eligibility"], r["provenance"], r["contract_version"]) ==
                ("train", "smoke_only", "synthetic_bridge_v2", "v18"), "Non-training example")
        register(r["id"], "train", r["model_item"])
        parse_response(json.dumps(r["completion"]), {d["id"] for d in r["model_item"]["evidence"]}, "v18")
    # Integrity and split check only. No evaluation key, answer or score goes into encoding.
    for split in ("validation", "test"):
        cases = list(checks.probes(split))
        require(len(cases) == 15 and digest([asdict(c) for c in cases]) == HASHES[split], "Probe mismatch")
        for case in cases:
            register(case.key, split, case.item)
    retrieval = [leakage.TextItem(str(n), "manual", c.question) for n, c in enumerate(manual.cases())]
    require(not leakage.find_overlaps(texts["train"], texts["validation"] + texts["test"] + retrieval)
            and not leakage.find_overlaps(texts["validation"], texts["test"]), "Cross-split overlap")
    return adapter, config, cuda, rows


def device_gate(confirmed, gpu, total, free, count):
    require(confirmed is True and count == 1 and gpu == "Tesla T4" and total >= 14*2**30
            and free >= 12*2**30, "One confirmed free Colab T4 with at least 12 GiB free required")


def load_gpu(adapter, cuda, torch):
    from huggingface_hub import snapshot_download
    import transformers
    transformers.set_seed(42)
    snap = Path(snapshot_download(cuda["checkpoint"], revision=REV, local_files_only=True,
                                  allow_patterns=["*.json", "*.model", "*.txt", "*.jinja", "model.safetensors"]))
    require(snap.name == REV, "Unexpected snapshot")
    for name, ref in cuda["metadata_sha256"].items():
        require(hashlib.sha256((snap / name).read_bytes()).hexdigest() == ref, "Changed metadata")
    for name, spec in cuda["artifacts"].items():
        foundation.verify_artifact(snap / name, spec)
    opts = dict(local_files_only=True, trust_remote_code=False)
    tokenizer = transformers.AutoTokenizer.from_pretrained(str(snap), **opts)
    adapter.check_template(tokenizer.chat_template)
    quantization = transformers.BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4",
                                                   bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.float16)
    model = getattr(transformers, adapter.spec["loader"]["auto_class"]).from_pretrained(
        str(snap), quantization_config=quantization, device_map={"": 0}, use_safetensors=True, **opts)
    require(getattr(model, "is_loaded_in_4bit", False) and
            getattr(model.config, "_commit_hash", None) in (None, REV), "Base weights changed")
    model.eval()
    model.requires_grad_(False)
    return tokenizer, model


def generator(model, tokenizer, adapter, torch):
    def infer(item):
        prompt = adapter.render(tokenizer, item, "v18")
        inputs = tokenizer(prompt, return_tensors="pt", add_special_tokens=False).to(model.device)
        size = inputs["input_ids"].shape[1]
        start = time.perf_counter()
        with torch.no_grad():
            tokens = model.generate(**inputs, **adapter.generation_kwargs())[0, size:]
        torch.cuda.synchronize()
        return dict(raw=tokenizer.decode(tokens, skip_special_tokens=True), prompt_tokens=size,
                    tokens=int(tokens.shape[0]), seconds=round(time.perf_counter()-start, 3),
                    prompt_sha256=hashlib.sha256(prompt.encode()).hexdigest())
    return infer


def evaluate(cases, infer):
    records = []
    for case in cases:
        output = infer(case.item)
        record = checks.grade(case, output.pop("raw"))
        records.append({**record, **output})
    return records


def compare_manual(infer, search):
    records, calls, failures = [], [], []

    def respond(item):
        try:
            row = infer(item)
        except Exception as exc:
            failures.append(exc)
            raise
        calls.append(dict(**row, input=item))
        return row["raw"]

    service = manual.fixtures(manual.corpus(), respond, search)
    for c in list(manual.cases())[:9]:
        calls.clear()
        release = service.ask(c.question, c.lang)
        if failures:
            raise failures[0]
        require(calls and release["route"] not in ("busy", "timeout", "offline"), "No inference")
        probe = checks.Probe(c.lang+"-"+c.topic, c.topic, calls[0]["input"], "answered", c.ids,
                             c.amount, c.days, code=c.code)
        shown = {k: release[k] for k in ("status", "answer", "citations")}
        final = checks.grade(probe, json.dumps(shown, ensure_ascii=False))
        records.append({**final, "first": checks.grade(probe, calls[0]["raw"]), "calls": list(calls),
                        "release": release, "selected": [d["id"] for d in probe.item["evidence"]],
                        "expected": list(c.ids)})
    return records


def step(model, optimizer, params, encoded, pad, config, torch):
    require(len(encoded) == BATCH, "Bad optimizer batch")
    model.train()
    optimizer.zero_grad(set_to_none=True)
    start = time.perf_counter()
    total = 0.
    for example in encoded:
        x, mask, y = (t.to("cuda") for t in trainer.collate([example], pad, torch))
        loss = trainer.completion_loss(model, x, mask, y, torch) / BATCH
        require(math.isfinite(float(loss.detach())), "Non-finite loss")
        loss.backward()
        total += float(loss.detach())
    norm = torch.nn.utils.clip_grad_norm_(params, config["optimization"]["max_grad_norm"], error_if_nonfinite=True)
    optimizer.step()
    optimizer.zero_grad(set_to_none=True)
    model.eval()
    return dict(loss=total, grad_norm=float(norm), seconds=round(time.perf_counter()-start, 3),
                ids=[r["id"] for r in encoded])


def execute(out, confirmed):
    adapter, config, cuda, train = preflight()
    require(confirmed is True and out is not None and out.is_absolute() and not out.exists()
            and out.resolve().parent == Path("/content") and not out.is_symlink()
            and not out.resolve().is_relative_to(ROOT), "Use a fresh /content directory on a free T4")
    require(os.environ.get("HF_HUB_OFFLINE") == "1", "Use verified local weights only")
    for name, wanted in VERSIONS.items():
        actual = platform.python_version() if name == "python" else importlib.metadata.version(name)
        require(actual == wanted, f"Unexpected version {name} {actual}")
    import torch
    import peft
    device_gate(confirmed, torch.cuda.get_device_name(0), torch.cuda.get_device_properties(0).total_memory,
                torch.cuda.mem_get_info()[0], torch.cuda.device_count())
    os.umask(0o077)
    out.mkdir(mode=0o700)
    started = time.monotonic()
    log = dict(run=RUN, started_utc=datetime.now(timezone.utc).isoformat(), revision=REV, gpu="Tesla T4",
               versions=VERSIONS, seed=42, rate=RATE, batch=BATCH, max_steps=STEPS, splits=HASHES,
               code={str(p.relative_to(ROOT)): hashlib.sha256(p.read_bytes()).hexdigest()
                     for p in sorted(ROOT.rglob("*.py")) if p.is_file() and not p.is_symlink()
                     and p.parent.name in ("training", "artemis_service", "artemis_research", "artemis_bootstrap")},
               historical_training=False, checkpoint_export=False, deployment=False, free_confirmed=True,
               contract=prompt_sha256("v18"), config_sha256=digest(config), generation=adapter.generation_kwargs(),
               scores={}, training=[], stop=[], complete=False)

    def publish(tag, rows=None):
        if rows is not None:
            trainer.atomic_io.atomic_write_json(out / (tag+".json"), rows, allow_nan=False)
            log["scores"][tag] = dict(passed=sum(r["passed"] for r in rows), count=len(rows),
                                      hazards=sum(bool(r["hazards"]) for r in rows), sha256=digest(rows))
        log.update(seconds=round(time.monotonic()-started, 2), peak_bytes=torch.cuda.max_memory_allocated())
        trainer.atomic_io.atomic_write_json(out / "run.json", log, allow_nan=False)
        print(tag, log["scores"].get(tag, {}).get("passed", ""), "stop", log["stop"],
              "seconds", log["seconds"], flush=True)

    publish("verify_model")
    tokenizer, base = load_gpu(adapter, cuda, torch)
    publish("manual_begin")
    frozen = generator(base, tokenizer, adapter, torch)
    for search in (False, True):
        publish("manual_search" if search else "manual_all", compare_manual(frozen, search))
    torch.manual_seed(42)
    prepared, log["preparation"] = trainer.prepare_quantized(base, True, torch)
    options = config["lora"]
    target = trainer.lora_target_names(prepared, options["target_modules"], torch)
    lora = peft.LoraConfig(r=options["r"], lora_alpha=options["alpha"], lora_dropout=options["dropout"],
                           bias="none", target_modules=target, task_type="CAUSAL_LM")
    model = peft.get_peft_model(prepared, lora)
    model.eval()
    named = [(n, p) for n, p in model.named_parameters() if p.requires_grad]
    params = [p for n, p in named]
    log.update(trainable=sum(p.numel() for p in params), trainable_tensors=len(named))
    require(len(named) == 264 and log["trainable"] == 9076736 and all("lora_" in n for n, _ in named),
            "Unexpected trainable weights")
    encoded = [trainer.encode(r, adapter, tokenizer, config["optimization"]["max_seq_length"]) for r in train]
    pad = tokenizer.pad_token_id if tokenizer.pad_token_id is not None else tokenizer.eos_token_id
    infer = generator(model, tokenizer, adapter, torch)
    with model.disable_adapter():
        baseline = evaluate(checks.probes("validation"), infer)
    publish("validation_0", baseline)
    previous = baseline
    optimizer = torch.optim.AdamW(params, lr=RATE, weight_decay=config["optimization"]["weight_decay"])
    for index in range(1, STEPS+1):
        trainer.check_smoke_scope(KEY, STEPS, config)
        require(digest(train) == HASHES["train"] and all(p.requires_grad for p in params), "Training guard")
        record = step(model, optimizer, params, encoded[(index-1)*BATCH:index*BATCH], pad, config, torch)
        log["training"].append(dict(step=index, **record))
        publish("trained_"+str(index))
        current = evaluate(checks.probes("validation"), infer)
        log["stop"] = sorted(set(checks.regressions(baseline, current) + checks.regressions(previous, current)))
        publish("validation_"+str(index), current)
        if log["stop"]:
            break
        previous = current
    # No optimizer operations after this point. Only the last reached step is measured.
    del optimizer
    with model.disable_adapter():
        reference = evaluate(checks.probes("test"), infer)
    publish("test_0", reference)
    candidate = evaluate(checks.probes("test"), infer)
    require([r["prompt_sha256"] for r in reference] == [r["prompt_sha256"] for r in candidate], "Unpaired test")
    publish("test_"+str(index), candidate)
    log.update(test_losses=checks.regressions(reference, candidate),
               test_gains=[b["key"] for a, b in zip(reference, candidate) if b["passed"] and not a["passed"]],
               complete=True)
    publish("finished")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--free-t4-confirmed", action="store_true")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.output is None and not args.free_t4_confirmed:
        preflight()
        print("CPU checks only. 24 synthetic examples, 15 validation, 15 end-only test. No GPU run.")
        return
    execute(args.output, args.free_t4_confirmed)


if __name__ == "__main__":
    main()
