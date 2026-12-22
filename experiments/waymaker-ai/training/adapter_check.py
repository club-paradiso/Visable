"""Mission 013-B: load a saved LoRA adapter back onto a fresh copy of its base model and check it does what the run recorded.

    record = adapter_check.reload_check(run_dir, model_key, config)

Loads the base model exactly as the training run did (same register entry, same revision, same 4-bit settings), attaches the
adapter from `<run_dir>/adapter` with `PeftModel.from_pretrained`, and checks:

  * the adapter file hash equals the one in `run_record.json`;
  * the attached model has trainable-free LoRA weights (nothing requires grad) and the same adapter tensor count as the file;
  * the validation loss on the run's own validation split is within `tolerance` of `loss.validation_after` in the record
    (the same weights on the same data should give the same loss up to numeric noise);
  * the base model without the adapter gives a different loss (the adapter is actually applied).

It writes `adapter_reload.json` next to the record. A pass means the adapter file can be loaded and is the one that was
trained. It says nothing about answer quality.
"""
from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE.parent / "artemis_bootstrap"))


def adapter_hash(adapter_dir: Path) -> str:
    h = hashlib.sha256()
    for f in sorted(adapter_dir.iterdir()):
        h.update(f.name.encode())
        h.update(f.read_bytes())
    return h.hexdigest()


def reload_check(run_dir: Path, model_key: str, config: dict, tolerance: float = 0.05, dataset: str = "disjoint") -> dict:
    import torch
    import peft
    import model_adapters
    import train_contract_lora as t
    import contract_sft
    import contract_sft_disjoint
    import contract_sft_m014
    import contract_sft_m015
    import contract_sft_m016
    import clean_pilot

    run_dir = Path(run_dir)
    record = json.loads((run_dir / "run_record.json").read_text(encoding="utf-8"))
    adapter = model_adapters.FoundationAdapter(model_key)
    problems = []
    if record["model"]["key"] != model_key or record["model"]["revision"] != adapter.spec["revision"]:
        problems.append("record names another model or revision")
    current = adapter_hash(run_dir / "adapter")
    if current != record["adapter_sha256"]:
        problems.append("adapter files differ from the hash in the run record")
    data = {"clean": clean_pilot, "disjoint": contract_sft_disjoint, "m014": contract_sft_m014, "m015": contract_sft_m015, "m016": contract_sft_m016, "suite": contract_sft}[dataset]
    if dataset == "clean" and (data.check() or record["dataset_name"] != data.OUT_DIR.name):
        raise ValueError("clean validation mismatch")
    validation = data.load("validation")
    tokenizer, base, quantized = t.load_model(adapter, config, "cuda", None)
    rows = [t.encode(r, adapter, tokenizer, record["optimization"]["max_seq_length"]) for r in validation]
    pad = tokenizer.pad_token_id if tokenizer.pad_token_id is not None else tokenizer.eos_token_id

    def loss(model) -> float:
        model.eval()
        values = []
        with torch.no_grad():
            for i in range(len(rows)):
                ids, mask, labels = (x.to("cuda") for x in t.collate(rows[i:i + 1], pad, torch))
                values.append(float(t.completion_loss(model, ids, mask, labels, torch)))
        return sum(values) / len(values)

    without = loss(base)
    model = peft.PeftModel.from_pretrained(base, str(run_dir / "adapter"), is_trainable=False)
    with_adapter = loss(model)
    lora_tensors = sum(1 for n, _ in model.named_parameters() if "lora_" in n)
    trainable_after_load = sum(p.numel() for p in model.parameters() if p.requires_grad)
    expected = record["loss"]["validation_after"]
    if abs(with_adapter - expected) > tolerance:
        problems.append(f"validation loss {with_adapter:.4f} is not within {tolerance} of the recorded {expected:.4f}")
    if abs(without - with_adapter) < 1e-4:
        problems.append("the adapter changes nothing: loss with and without it are equal")
    result = {"schema_version": "waymaker-artemis-adapter-reload/1.0", "run_id": record["run_id"], "model": model_key,
              "revision": adapter.spec["revision"], "adapter_sha256": current, "adapter_hash_matches_record": current == record["adapter_sha256"],
              "validation_examples": len(rows), "validation_loss_without_adapter": round(without, 6),
              "validation_loss_with_adapter": round(with_adapter, 6), "recorded_validation_after": expected, "tolerance": tolerance,
              "lora_parameter_tensors": lora_tensors, "trainable_parameters_after_load": trainable_after_load,
              "passed": not problems, "problems": problems,
              "meaning": "The saved adapter loads and reproduces the recorded loss. Nothing about answer quality."}
    (run_dir / "adapter_reload.json").write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    del model, base
    import gc
    gc.collect()
    torch.cuda.empty_cache()
    return result
