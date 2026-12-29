"""Mission 013-B: one evaluation pass of a named model, run as its own process so that the GPU is free again afterwards.

The first Colab attempt evaluated in the notebook's own process. Deleting the model and calling `empty_cache` left about
9.2 GB reserved (allocated 8.5 MB), so the training process that followed could not load the model (CUDA out of memory).
This script is that evaluation cell moved into a subprocess; the code path is the same as the cell it replaces:
`train_contract_lora.load_model` (NF4), `candidate_eval.run`, `candidate_eval.measures`.

    python colab_eval.py --model <key> --run-id <id> --out <json> [--adapter-dir <dir> --adapter-run <name>]
                         [--allow-remote-code] --code-commit <sha> --versions '<json>' --gpu '<name>'
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

BOOT = Path(__file__).resolve().parent
ROOT = BOOT.parent
for extra in (str(ROOT), str(BOOT), str(ROOT / "training")):
    if extra not in sys.path:
        sys.path.insert(0, extra)


def main(argv=None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--run-id", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--adapter-dir", default=None, help="a saved LoRA adapter to attach (after-training evaluation)")
    parser.add_argument("--adapter-run", default=None)
    parser.add_argument("--allow-remote-code", action="store_true")
    parser.add_argument("--code-commit", required=True)
    parser.add_argument("--versions", default="{}")
    parser.add_argument("--gpu", default="")
    parser.add_argument("--resume", action="store_true", help="resume a cut-off evaluation from its progress file")
    parser.add_argument("--runs-base", default=None, help="where evaluation runs are kept (point at mounted storage to survive sessions)")
    parser.add_argument("--gate", default="synthetic_safety_gate_v28", help="gate module that scores the run (Mission 014: synthetic_safety_gate_v29)")
    args = parser.parse_args(argv)

    import torch
    import candidate_eval
    import model_adapters
    import train_contract_lora as T

    adapter = model_adapters.FoundationAdapter(args.model)
    spec = adapter.spec
    from waymaker_ai import candidates
    held = candidates.hold(adapter.key)
    if held:
        raise SystemExit(f"{adapter.key} is on hold in Mission {held['mission']} (comparison runs): {held['reason']}")
    if spec["loader"]["trust_remote_code"] and not args.allow_remote_code:
        raise SystemExit("This model needs its own code; pass --allow-remote-code only for a revision whose code was reviewed")
    cfg = T.load_config()
    t0 = time.time()
    torch.cuda.reset_peak_memory_stats()
    tokenizer, model, quantized = T.load_model(adapter, cfg, "cuda", None)
    if args.adapter_dir:
        import peft
        model = peft.PeftModel.from_pretrained(model, args.adapter_dir, is_trainable=False)
    model.eval()
    resolved = getattr(model.config, "_commit_hash", None)
    load = {"seconds": round(time.time() - t0, 1), "allocated_bytes_after_load": torch.cuda.memory_allocated(),
            "peak_bytes_during_load": torch.cuda.max_memory_allocated(), "resolved_revision": resolved,
            "requested_revision": spec["revision"], "quantized_nf4": quantized, "adapter_dir": args.adapter_dir}
    print(load, flush=True)
    if resolved not in (None, spec["revision"]):
        raise SystemExit("The loaded revision differs from the requested one")

    stats: dict = {}

    def generate_text(messages, template_kwargs, generation_kwargs):
        prompt = tokenizer.apply_chat_template(messages, tokenize=False, **template_kwargs)
        inputs = tokenizer(prompt, return_tensors="pt", add_special_tokens=False).to(model.device)
        torch.cuda.synchronize()
        start = time.perf_counter()
        with torch.inference_mode():
            out = model.generate(**inputs, **generation_kwargs)
        torch.cuda.synchronize()
        wall = time.perf_counter() - start
        new = out[0][inputs["input_ids"].shape[1]:]
        stats.update(prompt_tokens=int(inputs["input_ids"].shape[1]), new_tokens=int(new.shape[0]), gen_seconds=round(wall, 3),
                     peak_allocated_bytes=torch.cuda.max_memory_allocated(), peak_reserved_bytes=torch.cuda.max_memory_reserved())
        return tokenizer.decode(new, skip_special_tokens=True)

    torch.cuda.reset_peak_memory_stats()
    t1 = time.time()
    base = Path(args.runs_base) if args.runs_base else model_adapters.RUNS
    result = candidate_eval.run(args.model, generate_text, args.run_id, "transformers_cuda", "bnb_nf4_double_quant_fp16",
                                call_stats=lambda: dict(stats), adapter_run=args.adapter_run, gate_module=args.gate,
                                base=base, resume=args.resume)
    run_dir = adapter.run_dir(args.run_id, base)
    gens = [json.loads(line) for line in (run_dir / "generations.jsonl").read_text().splitlines()]
    measured = candidate_eval.measures(result, gens)
    measured.update(wall_seconds_total=round(time.time() - t1, 1), peak_allocated_bytes=torch.cuda.max_memory_allocated(),
                    peak_reserved_bytes=torch.cuda.max_memory_reserved(), unreadable_outputs=result["summary"]["unreadable_outputs"],
                    load=load, versions=json.loads(args.versions), gpu=args.gpu, code_commit=args.code_commit)
    import atomic_io
    atomic_io.atomic_write_text(Path(args.out), json.dumps(
        {"summary": result["summary"], "measures": measured, "run_dir": str(run_dir)},
        ensure_ascii=False, indent=1, default=str) + "\n")
    print(json.dumps(result["summary"], indent=1), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
