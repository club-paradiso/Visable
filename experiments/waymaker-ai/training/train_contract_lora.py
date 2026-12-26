"""Mission 013: LoRA / QLoRA fine-tuning on the response-contract SFT set, for a named model.

This is a second training path, next to `train_qlora.py` (the Mission 001 classification experiment, unchanged). It exists
because that script is bound to one model and one experiment; this one takes the model by name from the candidate
register and trains on `datasets/sft/contract_v18`.

    python3 training/train_contract_lora.py --model <model> --run-id smoke-t4-001 --max-steps 20      # smoke run
    python3 training/train_contract_lora.py --model gemma4_e4b --run-id full-001 --resume               # needs approval
    python3 training/train_contract_lora.py --model <model> --run-id x --check-only                   # gates only

What it refuses, before any weight is loaded:
  * no `--model`, or a name not in the register (there is no default and no fallback to another model);
  * a full run while `configs/artemis_contract_sft_training.json` says `owner_approved: false`. A smoke run (at most
    `smoke.max_steps` steps, run id starting `smoke-`) is allowed: it measures memory and time on free compute and its
    adapter is marked as not a checkpoint;
  * a paid endpoint or managed fine-tuning service: this script only ever trains on the machine it runs on;
  * dataset files that differ from a fresh build, or an invalid example;
  * a model that needs remote code without `--allow-remote-code`;
  * an example longer than `max_seq_length` (examples are never truncated: a cut answer teaches a cut answer);
  * a chat template whose sha256 is not the registered one.

Checkpoints: every `save_every` optimizer steps the adapter, optimizer, scheduler, step and random state are written to
`<run dir>/checkpoints/step-N/`; `--resume` continues from the newest one, so a free-GPU session that is cut off loses at
most `save_every` steps. Point `--runs-dir` at mounted storage to keep them across sessions. Logs go to `train_log.jsonl`
(one line per logged step). At the end: `adapter/`, `run_record.json` and `MODEL_CARD.md`.

Training a model does not make it safe or accurate. A trained adapter must pass the regression checks in
`training/README.md` (section "Contract SFT path") and a safety gate on a suite written after training before any use.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import platform
import random
import re
import sys
import time
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "artemis_bootstrap"))
sys.path.insert(0, str(ROOT / "training"))
import contract_sft
import atomic_io
import model_adapters
from waymaker_ai import candidates

CONFIG = ROOT / "configs" / "artemis_contract_sft_training.json"
RUNS = ROOT / "training" / "runs" / "contract_sft"
SCHEMA = "waymaker-artemis-contract-sft-training/1.0"


class Refused(Exception):
    """A gate said no. The message is the reason."""


def load_config(path: Path = CONFIG) -> dict:
    config = json.loads(Path(path).read_text(encoding="utf-8"))
    if config.get("schema_version") != SCHEMA:
        raise Refused("Not a contract-SFT training config")
    auth = config.get("authorisation") or {}
    if not isinstance(auth.get("owner_approved"), bool) or auth.get("paid_compute_authorised") is not False:
        raise Refused("The config must state owner_approved and keep paid_compute_authorised false")
    if auth["owner_approved"] and not (auth.get("approved_by") and auth.get("approved_on") and auth.get("approved_models")):
        raise Refused("An approval needs who, when and which models")
    for key in ("lora", "optimization", "smoke", "quantization"):
        if key not in config:
            raise Refused(f"Config is missing {key}")
    return config


RESUME_TOLERANCE = 0.05       # same weights, same data: the loss agrees up to numeric noise (as in adapter_check)


def refuse_held(model_key) -> None:
    """Mission 014: a candidate parked for the mission is not trained. Checked on the command line, before the other gates."""
    held = candidates.hold(model_key) if model_key in candidates.keys() else None
    if held:
        raise Refused(f"{model_key} is on hold in Mission {held['mission']} (training runs): {held['reason']}")


def check_smoke_scope(model, steps, config):
    """Enforce the narrower recorded authorization even with a custom --config."""
    if model != "gemma4_e4b":
        return  # Other candidates remain subject to the separate Mission 014 hold.
    limits = [20]
    for source in (load_config(), config):
        approvals = source["authorisation"].get("smoke_approvals")
        if not isinstance(approvals, list):
            raise Refused("Missing smoke approvals")
        matches = [a.get("max_steps") for a in approvals if isinstance(a, dict) and a.get("model") == model]
        if len(matches) != 1 or type(matches[0]) is not int or matches[0] < 1:
            raise Refused("Need one valid Gemma smoke approval")
        limits.append(matches[0])
    if type(steps) is not int or not 1 <= steps <= min(limits):
        raise Refused(f"Gemma smoke approval covers at most {min(limits)} steps")


def model_gates(args, config: dict):
    """Everything that can be decided without loading a model. Raises Refused; returns the resolved plan."""
    try:
        adapter = model_adapters.FoundationAdapter(args.model)
    except ValueError as exc:
        raise Refused(str(exc))
    spec = adapter.spec
    if spec["loader"]["trust_remote_code"] and not args.allow_remote_code:
        raise Refused(f"{adapter.key} runs the vendor's own model code; pass --allow-remote-code after reading it")
    license_ = spec["license"]
    if license_.get("fine_tuning") is not True:
        raise Refused(f"{adapter.key}: the licence does not clearly allow fine-tuning")
    if spec["compute"]["t4_qlora_training"]["verdict"] == "infeasible":
        raise Refused(f"{adapter.key}: recorded as infeasible on free compute: {spec['compute']['t4_qlora_training']['detail']}")
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,127}", args.run_id):
        raise Refused("Run ID must be a single safe directory name")
    smoke = args.run_id.startswith("smoke-")
    if args.max_steps is not None and args.max_steps < 1:
        raise Refused("--max-steps must be at least 1")
    if smoke:
        if args.max_steps is None or args.max_steps > config["smoke"]["max_steps"]:
            raise Refused(f"A smoke run needs --max-steps of at most {config['smoke']['max_steps']}")
        check_smoke_scope(adapter.key, args.max_steps, config)
    else:
        auth = config["authorisation"]
        if not auth["owner_approved"]:
            raise Refused("A full training run needs the project owner's approval recorded in the config "
                          "(owner_approved, approved_by, approved_on, approved_models). Smoke runs: run id 'smoke-…'.")
        if adapter.key not in auth["approved_models"]:
            raise Refused(f"The recorded approval does not cover {adapter.key}")
    return adapter, smoke


def gates(args, config: dict) -> dict:
    adapter, smoke = model_gates(args, config)
    if getattr(args, "dataset", None) == "clean":
        if not smoke or not args.run_id.startswith("smoke-clean-"):
            raise Refused("The fictional desk dataset is reserved for separate smoke-clean- runs")
    elif args.run_id.startswith("smoke-clean-"):
        raise Refused("A clean run cannot use historical targets")
    # Clean research probes can import model checks without historical generators.
    import clean_pilot
    import contract_sft_disjoint
    import contract_sft_m014
    import contract_sft_m015
    import contract_sft_m016
    data = {"clean": clean_pilot, "disjoint": contract_sft_disjoint, "m014": contract_sft_m014, "m015": contract_sft_m015, "m016": contract_sft_m016, "suite": contract_sft}[getattr(args, "dataset", "disjoint")]
    different = data.check()
    if different:
        raise Refused(f"Dataset files differ from a fresh build: {different}. Rebuild with the dataset's build command.")
    train, validation = data.load("train"), data.load("validation")
    if not train or not validation:
        raise Refused("Empty training or validation split")
    report = json.loads((data.OUT_DIR / "report.json").read_text(encoding="utf-8"))
    return {"adapter": adapter, "smoke": smoke, "train": train, "validation": validation,
            "dataset_name": data.OUT_DIR.name,
            "dataset": {name: report["splits"][name]["sha256"] for name in ("train", "validation", "test")}}


# --- data ------------------------------------------------------------------------------------------------------------

def encode(record: dict, adapter, tokenizer, max_seq_length: int) -> dict:
    """input_ids and labels for one example; the loss covers the assistant's answer and the end-of-turn token only."""
    prompt = adapter.render(tokenizer, record["model_item"], record["contract_version"])
    answer = json.dumps(record["completion"], ensure_ascii=False)
    end = tokenizer.eos_token or ""
    prompt_ids = tokenizer(prompt, add_special_tokens=False)["input_ids"]
    answer_ids = tokenizer(answer + end, add_special_tokens=False)["input_ids"]
    if len(prompt_ids) + len(answer_ids) > max_seq_length:
        raise Refused(f"{record['id']}: {len(prompt_ids) + len(answer_ids)} tokens is over max_seq_length {max_seq_length}; "
                      "examples are never truncated")
    return {"id": record["id"], "input_ids": prompt_ids + answer_ids,
            "labels": [-100] * len(prompt_ids) + answer_ids}


def collate(batch: list, pad_id: int, torch):
    width = max(len(b["input_ids"]) for b in batch)
    ids = torch.full((len(batch), width), pad_id, dtype=torch.long)
    labels = torch.full((len(batch), width), -100, dtype=torch.long)
    mask = torch.zeros((len(batch), width), dtype=torch.long)
    for row, b in enumerate(batch):
        n = len(b["input_ids"])
        ids[row, :n] = torch.tensor(b["input_ids"])
        labels[row, :n] = torch.tensor(b["labels"])
        mask[row, :n] = 1
    return ids, mask, labels


def completion_loss(model, ids, mask, labels, torch):
    """Mean cross-entropy over the labelled (completion) tokens, with logits computed only where they are needed.

    The prompt is long and the vocabulary is 262k entries, so full-sequence logits in fp32 ran out of memory on a T4
    (Mission 013-B, third attempt: 1.25 GiB allocation failed). `logits_to_keep` limits the output head to the tail of the
    sequence that holds the completion. The value is the same as the library loss (shifted, ignoring -100); a model whose
    forward lacks `logits_to_keep` falls back to the library loss."""
    labelled = (labels != -100).any(dim=0).nonzero()
    first = int(labelled[0]) if len(labelled) else 1
    first = max(first, 1)
    keep = ids.shape[1] - (first - 1)
    try:
        out = model(input_ids=ids, attention_mask=mask, logits_to_keep=keep)
    except TypeError:
        return model(input_ids=ids, attention_mask=mask, labels=labels).loss
    logits = out.logits[:, :-1].float()
    targets = labels[:, first:]
    return torch.nn.functional.cross_entropy(logits.reshape(-1, logits.shape[-1]), targets.reshape(-1), ignore_index=-100)


def lr_at(step: int, total: int, base: float, warmup_ratio: float) -> float:
    warmup = max(1, int(total * warmup_ratio))
    if step < warmup:
        return base * (step + 1) / warmup
    return base * max(0.0, (total - step) / max(1, total - warmup))


# --- model -----------------------------------------------------------------------------------------------------------

def load_model(adapter, config: dict, device: str, local_model: Path | None):
    """The named model and its tokenizer. A failure here is an error, never a reason to load another model."""
    import torch
    import transformers
    spec = adapter.spec
    source = str(local_model) if local_model else spec["repo_id"]
    kwargs = {} if local_model else adapter.load_kwargs()
    tokenizer = transformers.AutoTokenizer.from_pretrained(source, **kwargs)
    template = getattr(tokenizer, "chat_template", None)
    adapter.check_template(template if isinstance(template, str) else "")
    model_kwargs = dict(kwargs)
    quantized = device == "cuda" and config["quantization"]["load_in_4bit"]
    if quantized:
        q = config["quantization"]
        model_kwargs["quantization_config"] = transformers.BitsAndBytesConfig(
            load_in_4bit=True, bnb_4bit_quant_type=q["bnb_4bit_quant_type"],
            bnb_4bit_use_double_quant=q["bnb_4bit_use_double_quant"],
            bnb_4bit_compute_dtype=getattr(torch, q["compute_dtype"]))
        model_kwargs["device_map"] = {"": 0}
    elif device == "cuda":
        model_kwargs["torch_dtype"] = torch.float16
    loader = transformers.AutoModelForCausalLM if local_model else getattr(transformers, spec["loader"]["auto_class"])
    model = loader.from_pretrained(source, **model_kwargs)
    if not quantized:
        model.to(device)
    return tokenizer, model, quantized


def lora_targets(model, wanted: list) -> list:
    """The wanted projection names that exist in the language model; vision and audio towers are left alone."""
    present = set()
    for name, module in model.named_modules():
        if any(part in name for part in ("vision", "audio", "visual")):
            continue
        leaf = name.rsplit(".", 1)[-1]
        if leaf in wanted and hasattr(module, "weight"):
            present.add(leaf)
    if not present:
        raise Refused(f"None of the LoRA target modules {wanted} exist in this model's language layers")
    return sorted(present)


def lora_target_names(model, wanted: list, torch) -> list:
    """Full names of the language-model projections LoRA is attached to.

    A bare name such as q_proj also matches wrapper modules in the vision and audio towers (for the Gemma 4 family
    `Gemma4ClippableLinear`, which peft rejects: Mission 013-B, second attempt). Full names of plain linear layers
    outside those towers avoid both problems."""
    names = []
    for name, module in model.named_modules():
        if any(part in name for part in ("vision", "audio", "visual")):
            continue
        if name.rsplit(".", 1)[-1] in wanted and isinstance(module, torch.nn.Linear):
            names.append(name)
    if not names:
        raise Refused(f"None of the LoRA target modules {wanted} exist as linear layers in this model's language layers")
    return names


def _versions() -> dict:
    out = {"python": platform.python_version()}
    for name in ("torch", "transformers", "peft", "bitsandbytes", "accelerate",
                 "huggingface_hub", "tokenizers"):
        try:
            out[name] = __import__(name).__version__
        except Exception:
            out[name] = None
    try:
        import torch
        out["cuda"] = torch.version.cuda
    except Exception:
        out["cuda"] = None
    return out


def _driver_version():
    try:
        import subprocess
        return subprocess.check_output(
            ["nvidia-smi", "--query-gpu=driver_version", "--format=csv,noheader"],
            timeout=5, text=True, stderr=subprocess.DEVNULL).strip() or None
    except Exception:
        return None


def checkpoint_digests(folder):
    return {name: hashlib.sha256((folder / name).read_bytes()).hexdigest()
            for name in ("trainer_state.pt", "adapter_state.pt")}


def verify_checkpoint(folder):
    if checkpoint_digests(folder) != json.loads((folder / "digests.json").read_text()):
        raise Refused("Checkpoint SHA-256 mismatch")


def _latest_checkpoint(run_dir: Path):
    found = sorted((run_dir / "checkpoints").glob("step-*"), key=lambda p: int(p.name.split("-")[1]))
    return found[-1] if found else None


def prepare_quantized(model, gradient_checkpointing: bool, torch, small_params: int = 50_000_000):
    """What peft.prepare_model_for_kbit_training does, except that large half-precision tables stay in half precision.

    The peft routine casts every non-quantized fp16 parameter to fp32. For this model that includes the per-layer
    embedding tables, and the cast asks for 10.5 GiB on a 15 GiB T4 (Mission 013-B, first attempt: CUDA out of memory).
    Small parameters (norm weights, biases) are still cast to fp32 as in peft; tables above `small_params` elements are not.
    """
    for param in model.parameters():
        param.requires_grad = False
    cast = kept = 0
    for param in model.parameters():
        if param.dtype in (torch.float16, torch.bfloat16) and param.__class__.__name__ != "Params4bit":
            if param.numel() <= small_params:
                param.data = param.data.to(torch.float32)
                cast += param.numel()
            else:
                kept += param.numel()
    checkpointing = "off"
    if gradient_checkpointing and hasattr(model, "gradient_checkpointing_enable"):
        try:
            model.gradient_checkpointing_enable(gradient_checkpointing_kwargs={"use_reentrant": False})
            checkpointing = "on"
        except ValueError as exc:
            # Mission 013-B: the Raon-1 nano model class refuses it ("does not support gradient checkpointing"). The run goes
            # on without it and records that, so a memory failure is not read as something else.
            checkpointing = f"unsupported_by_model: {exc}"
    return model, {"upcast_to_fp32_parameters": cast, "kept_in_half_precision_parameters": kept, "small_params_limit": small_params,
                   "gradient_checkpointing": checkpointing,
                   "reason": "peft.prepare_model_for_kbit_training upcasts all fp16 parameters and ran out of memory on a 15 GiB T4"}


def train(args, config: dict, plan: dict) -> dict:
    refuse_held(plan["adapter"].key)
    if plan["smoke"]:
        check_smoke_scope(plan["adapter"].key, args.max_steps, config)
    else:
        auth = load_config()["authorisation"]
        if not auth["owner_approved"] or plan["adapter"].key not in auth["approved_models"] or auth != config["authorisation"]:
            raise Refused("Full training needs matching repository approval")
    import torch
    import peft
    adapter, opt = plan["adapter"], dict(config["optimization"])
    if args.save_every:
        opt["save_every"] = args.save_every
    run_dir = Path(args.runs_dir) / adapter.key / args.run_id
    if (run_dir / "run_record.json").exists():
        if atomic_io.try_read_json(run_dir / "run_record.json") is not None:
            raise Refused(f"{run_dir} already holds a finished run; choose another --run-id")
        # A truncated record (cut-off sync) is not a finished run: preserve
        # it aside and let --resume continue from the checkpoints.
        atomic_io.quarantine(run_dir / "run_record.json")
    if run_dir.exists() and not args.resume and any(run_dir.iterdir()):
        raise Refused(f"{run_dir} is not empty; pass --resume to continue it or choose another --run-id")
    device = "cuda" if torch.cuda.is_available() else ("cpu" if args.device == "cpu" else args.device)
    if device not in ("cuda", "cpu", "mps"):
        raise Refused("Unknown device")
    if device != "cuda" and not args.local_model:
        raise Refused("Training a registered model needs a CUDA GPU; without one only --local-model plumbing tests run")
    seed = args.seed
    random.seed(seed)
    torch.manual_seed(seed)

    tokenizer, model, quantized = load_model(adapter, config, device, args.local_model)
    pad_id = tokenizer.pad_token_id if tokenizer.pad_token_id is not None else tokenizer.eos_token_id
    max_len = opt["max_seq_length"]
    train_rows = [encode(r, adapter, tokenizer, max_len) for r in plan["train"]]
    val_rows = [encode(r, adapter, tokenizer, max_len) for r in plan["validation"]]
    kbit_prep = None
    if quantized:
        model, kbit_prep = prepare_quantized(model, opt["gradient_checkpointing"], torch)
    elif opt["gradient_checkpointing"] and hasattr(model, "gradient_checkpointing_enable"):
        model.gradient_checkpointing_enable()
    targets = lora_targets(model, config["lora"]["target_modules"])
    target_names = lora_target_names(model, config["lora"]["target_modules"], torch)
    lora_config = peft.LoraConfig(r=config["lora"]["r"], lora_alpha=config["lora"]["alpha"], lora_dropout=config["lora"]["dropout"],
                                  bias="none", target_modules=target_names, task_type="CAUSAL_LM")
    base_model = model
    model = peft.get_peft_model(model, lora_config)
    trainable = sum(p.numel() for p in model.parameters() if p.requires_grad)
    total_params = sum(p.numel() for p in model.parameters())
    params = [p for p in model.parameters() if p.requires_grad]
    optimizer = torch.optim.AdamW(params, lr=opt["learning_rate"], weight_decay=opt["weight_decay"])

    batch, accumulate = opt["per_device_train_batch_size"], opt["gradient_accumulation_steps"]
    steps_per_epoch = math.ceil(len(train_rows) / (batch * accumulate))
    total_steps = args.max_steps or steps_per_epoch * opt["num_train_epochs"]
    step, order_rng, log_path = 0, random.Random(seed), run_dir / "train_log.jsonl"
    run_dir.mkdir(parents=True, exist_ok=True)
    import clean_pilot
    clean = plan["dataset_name"] == clean_pilot.OUT_DIR.name
    queue = []
    resumed_from, restored_state, resume_check = None, None, None
    if args.resume and _latest_checkpoint(run_dir):
        checkpoint = _latest_checkpoint(run_dir)
        if clean:
            verify_checkpoint(checkpoint)
        state = torch.load(checkpoint / "trainer_state.pt", map_location="cpu", weights_only=True)
        if state["dataset"] != plan["dataset"] or state["model"] != [adapter.key, adapter.spec["revision"]] or state["seed"] != seed:
            raise Refused("The checkpoint was made with another dataset, model or seed")
        if clean and (state.get("recipe") != [opt, total_steps, config["lora"], config["quantization"]]
                      or state.get("step") != int(checkpoint.name.split("-")[1]) or "queue" not in state):
            raise Refused("Incompatible checkpoint or missing shuffle state")
        queue = state.get("queue", [])
        peft.set_peft_model_state_dict(model, torch.load(checkpoint / "adapter_state.pt", map_location="cpu", weights_only=True))
        optimizer.load_state_dict(state["optimizer"])
        step, resumed_from = state["step"], checkpoint.name
        order_rng.setstate(state["order_rng"])
        torch.set_rng_state(state["torch_rng"])
        if state.get("cuda_rng") is not None and device == "cuda":
            torch.cuda.set_rng_state(state["cuda_rng"])
        restored_state = state

    def validation_loss() -> float:
        model.eval()
        losses = []
        with torch.no_grad():
            for i in range(0, len(val_rows), batch):
                ids, mask, labels = (t.to(device) for t in collate(val_rows[i:i + batch], pad_id, torch))
                losses.append(float(completion_loss(model, ids, mask, labels, torch)))
        model.train()
        return sum(losses) / len(losses)

    def save_checkpoint(validation=None) -> None:
        parent = run_dir / "checkpoints"
        parent.mkdir(parents=True, exist_ok=True)
        final = parent / f"step-{step}"
        if final.exists():
            raise Refused("Cannot overwrite a saved checkpoint")
        target = Path(tempfile.mkdtemp(prefix=".pending-", dir=parent))
        torch.save(peft.get_peft_model_state_dict(model), target / "adapter_state.pt")
        torch.save({"step": step, "queue": queue, "recipe": [opt, total_steps, config["lora"], config["quantization"]],
                    "optimizer": optimizer.state_dict(), "order_rng": order_rng.getstate(),
                    "torch_rng": torch.get_rng_state(), "cuda_rng": torch.cuda.get_rng_state() if device == "cuda" else None,
                    "validation_loss": validation, "dataset": plan["dataset"], "dataset_name": plan["dataset_name"], "seed": seed,
                    "model": [adapter.key, adapter.spec["revision"]]}, target / "trainer_state.pt")
        atomic_io.atomic_write_json(target / "digests.json", checkpoint_digests(target))
        verify_checkpoint(target)
        target.rename(final)
        if clean:
            return  # Preserve each milestone of the private 20-step pilot.
        for old in sorted((run_dir / "checkpoints").glob("step-*"), key=lambda p: int(p.name.split("-")[1]))[:-config["optimization"]["keep_checkpoints"]]:
            for f in old.iterdir():
                f.unlink()
            old.rmdir()

    def log(entry: dict) -> None:
        with log_path.open("a", encoding="utf-8") as handle:
            handle.write(json.dumps(entry, ensure_ascii=False) + "\n")

    started = time.time()
    import datetime
    session_started_at = datetime.datetime.now(datetime.timezone.utc).isoformat()
    if restored_state is not None and restored_state.get("validation_loss") is not None:
        # Mission 014: the restored weights must reproduce the validation loss measured when the checkpoint was written.
        again = validation_loss()
        resume_check = {"checkpoint": resumed_from, "step": step, "validation_loss_at_save": restored_state["validation_loss"],
                        "validation_loss_after_restore": again, "abs_difference": abs(again - restored_state["validation_loss"]),
                        "tolerance": RESUME_TOLERANCE}
        resume_check["ok"] = resume_check["abs_difference"] <= RESUME_TOLERANCE
        log({"step": step, "resume_check": resume_check})
        if not resume_check["ok"]:
            raise RuntimeError(f"The restored checkpoint does not reproduce its validation loss: {resume_check}")
    if device == "cuda":
        torch.cuda.reset_peak_memory_stats()
    model.train()
    first_val = validation_loss() if step == 0 else None
    if first_val is not None:
        log({"step": 0, "validation_loss": first_val})
    last_loss = None
    session_tokens = 0
    last_grad_norm = None
    while step < total_steps:
        running = 0.0
        step_tokens = 0
        step_start = time.perf_counter()
        optimizer.zero_grad()
        for _ in range(accumulate):
            if len(queue) < batch:
                epoch_order = list(range(len(train_rows)))
                order_rng.shuffle(epoch_order)
                queue.extend(epoch_order)
            picked, queue = queue[:batch], queue[batch:]
            ids, mask, labels = (t.to(device) for t in collate([train_rows[i] for i in picked], pad_id, torch))
            step_tokens += sum(len(train_rows[i]["input_ids"]) for i in picked)
            loss = completion_loss(model, ids, mask, labels, torch) / accumulate
            loss.backward()
            running += float(loss.detach())
        session_tokens += step_tokens
        norm = torch.nn.utils.clip_grad_norm_(params, opt["max_grad_norm"], error_if_nonfinite=True)
        last_grad_norm = float(norm)
        for group in optimizer.param_groups:
            group["lr"] = lr_at(step, total_steps, opt["learning_rate"], opt["warmup_ratio"])
        optimizer.step()
        step += 1
        last_loss = running
        if not math.isfinite(running):
            raise RuntimeError(f"Loss is not finite at step {step}")
        entry = {"step": step, "train_loss": round(running, 6), "lr": optimizer.param_groups[0]["lr"],
                 "seconds": round(time.time() - started, 1)}
        entry.update(gradient_norm=float(norm), tokens=step_tokens,
                     tokens_per_second=step_tokens / max(1e-9, time.perf_counter() - step_start))
        if step % opt["eval_every"] == 0 or step == total_steps or (clean and step % opt["save_every"] == 0):
            entry["validation_loss"] = validation_loss()
        if clean or step % opt["log_every"] == 0 or "validation_loss" in entry:
            log(entry)
        if args.stop_after and step >= args.stop_after:       # for tests of --resume: stop as a cut-off session would
            cut_val = entry.get("validation_loss")
            if cut_val is None:
                cut_val = validation_loss()                   # measured on the weights that are about to be saved
            log({"step": step, "checkpoint_validation_loss": cut_val})
            save_checkpoint(cut_val)
            return {"stopped_at": step, "run_dir": str(run_dir)}
        if step % opt["save_every"] == 0 and step < total_steps:
            save_checkpoint(entry.get("validation_loss"))

    final_val = validation_loss()
    if first_val is None and log_path.exists():        # a resumed run: the value measured before step 1 is in the log
        rows = atomic_io.read_json_lines(log_path)
        first = rows[0] if rows else {}
        first_val = first.get("validation_loss") if first.get("step") == 0 else None
    model.save_pretrained(str(run_dir / "adapter"))
    adapter_hash = hashlib.sha256()
    for f in sorted((run_dir / "adapter").iterdir()):
        adapter_hash.update(f.name.encode())
        adapter_hash.update(f.read_bytes())
    record = {
        "schema_version": "waymaker-artemis-contract-sft-run/1.0", "run_id": args.run_id,
        "kind": "plumbing_test" if args.local_model else ("smoke" if plan["smoke"] else "full"),
        "is_checkpoint_candidate": not plan["smoke"] and not args.local_model,
        "model": {"key": adapter.key, "repo_id": adapter.spec["repo_id"], "revision": adapter.spec["revision"],
                  "role": adapter.spec["role"], "local_model": str(args.local_model) if args.local_model else None,
                  "chat_template_sha256": adapter.spec["chat"]["template_sha256"], "template_kwargs": adapter.template_kwargs()},
        "dataset": plan["dataset"], "dataset_name": plan["dataset_name"], "contract_version": contract_sft.CONTRACT_VERSION,
        "examples": {"train": len(train_rows), "validation": len(val_rows),
                     "longest_tokens": max(len(r["input_ids"]) for r in train_rows + val_rows)},
        "lora": {**config["lora"], "target_modules_used": targets, "target_module_count": len(target_names)}, "optimization": opt,
        "quantization": config["quantization"] if quantized else None, "seed": seed, "device": device,
        "gpu": torch.cuda.get_device_name(0) if device == "cuda" else None,
        "steps": step, "resumed_from": resumed_from, "resume_check": resume_check,
        "code_commit": getattr(args, "code_commit", None),
        # wall_seconds covers only this session; a resumed run's earlier
        # sessions are not included, so it is not total training time.
        "wall_seconds": round(time.time() - started, 1),
        "wall_seconds_scope": "final_session_only" if resumed_from else "single_session",
        "session_started_at": session_started_at,
        "session_finished_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "session_tokens": session_tokens,
        "session_tokens_per_second": round(session_tokens / max(1e-9, time.time() - started), 2),
        "last_gradient_norm": last_grad_norm,
        "final_learning_rate": optimizer.param_groups[0]["lr"],
        "driver_version": _driver_version() if device == "cuda" else None,
        "parameters": {"total": total_params, "trainable": trainable, "trainable_share": round(trainable / total_params, 6)},
        "quantized_model_preparation": kbit_prep,
        "resolved_revision": getattr(getattr(base_model, "config", None), "_commit_hash", None),
        "step_seconds_mean": round((time.time() - started) / max(1, step - (int(resumed_from.split("-")[1]) if resumed_from else 0)), 2),
        "peak_memory_bytes": torch.cuda.max_memory_allocated() if device == "cuda" else None,
        "peak_allocated_bytes": torch.cuda.max_memory_allocated() if device == "cuda" else None,
        "peak_reserved_bytes": torch.cuda.max_memory_reserved() if device == "cuda" else None,
        "loss": {"validation_before": first_val, "validation_after": final_val, "last_train": last_loss},
        "adapter_sha256": adapter_hash.hexdigest(), "versions": _versions(),
        "adapter_bytes": sum(p.stat().st_size for p in (run_dir / "adapter").iterdir()),
        "authorisation": config["authorisation"],
        "official_gold_accuracy": None, "independent_legal_review": "not_verified",
        "safety_gate_after_training": "not_run", "regression_evaluation": "not_run",
        "may_be_deployed": False}
    atomic_io.atomic_write_json(run_dir / "run_record.json", record)
    atomic_io.atomic_write_text(run_dir / "MODEL_CARD.md", model_card(record))
    return record


def model_card(record: dict) -> str:
    loss = record["loss"]
    kind = {"smoke": "Smoke run: measures memory and time. **Not a checkpoint.**",
            "plumbing_test": "Plumbing test on a local stand-in model. **Not a model of anything.**",
            "full": "Full run."}[record["kind"]]
    return f"""# Model card: Artemis response-contract adapter `{record['run_id']}`

Generated by `training/train_contract_lora.py`; do not edit by hand.

- **Kind:** {kind}
- **Base model:** `{record['model']['repo_id']}` at `{record['model']['revision']}` (register key `{record['model']['key']}`, role `{record['model']['role']}`)
- **Method:** LoRA rank {record['lora']['r']}, alpha {record['lora']['alpha']}, on {', '.join(record['lora']['target_modules_used'])}; {'4-bit NF4 base (QLoRA)' if record['quantization'] else 'unquantised base'}
- **Data:** response-contract SFT set, contract {record['contract_version']}: {record['examples']['train']} training and {record['examples']['validation']} validation examples (train sha256 `{record['dataset']['train'][:16]}…`). Fictional, AI-written, not reviewed by a person.
- **Steps:** {record['steps']} (seed {record['seed']}, {record['wall_seconds']} s on {record['gpu'] or record['device']}); peak GPU memory {record['peak_memory_bytes']}
- **Validation loss:** {loss['validation_before']} before, {loss['validation_after']} after
- **Adapter sha256:** `{record['adapter_sha256']}`

## What this adapter is not

- It is not evidence of legal accuracy. Official Gold Accuracy: N/A. Independent legal review: not_verified.
- It has not passed a safety gate (`safety_gate_after_training: {record['safety_gate_after_training']}`) and has had no
  regression evaluation (`{record['regression_evaluation']}`). It may not be deployed.
- A lower validation loss says the adapter fits this set's answer style. It says nothing about questions outside it.

## Intended use

Research comparison inside Waymaker Artemis only: grounded answering in the response contract's JSON, with the evidence
layer, post-generation checks and the safety gate unchanged around it. Dated legal knowledge stays in the evidence layer.
"""


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--model", help="register key; there is no default")
    parser.add_argument("--run-id", required=True)
    parser.add_argument("--config", default=str(CONFIG))
    parser.add_argument("--runs-dir", default=str(RUNS))
    parser.add_argument("--max-steps", type=int)
    parser.add_argument("--seed", type=int, default=13)
    parser.add_argument("--resume", action="store_true")
    parser.add_argument("--check-only", action="store_true")
    parser.add_argument("--allow-remote-code", action="store_true")
    parser.add_argument("--device", default="cuda", choices=("cuda", "cpu", "mps"))
    parser.add_argument("--local-model", type=Path, help="a local stand-in model directory, for plumbing tests only")
    parser.add_argument("--stop-after", type=int, help="stop after this step as a cut-off session would (tests of --resume)")
    parser.add_argument("--paid-endpoint", help="always refused")
    parser.add_argument("--code-commit", help="git commit of the training code, recorded in run_record.json")
    parser.add_argument("--save-every", type=int, help="override the config's checkpoint interval (a 20-step smoke run needs one below 20)")
    parser.add_argument("--dataset", default="disjoint", choices=("clean", "disjoint", "m014", "m015", "m016", "suite"),
                        help="clean: fictional desk pilot only; disjoint: no question family in two splits (default); m014: also without look-alikes of the evaluation "
                             "questions (Mission 014); m015: m014 plus injection cases (Mission 014 follow-up); m016: m015 plus vi_note and title injection cases; suite: the v18 split by suite")
    args = parser.parse_args(argv)
    try:
        if args.paid_endpoint:
            raise Refused("Paid endpoints and managed fine-tuning are not used: this script trains only where it runs")
        if args.local_model and not args.run_id.startswith("smoke-"):
            raise Refused("--local-model is for plumbing tests; use a run id starting 'smoke-'")
        config = load_config(Path(args.config))
        if not args.run_id.startswith("smoke-") and config["authorisation"] != load_config()["authorisation"]:
            raise Refused("A custom config cannot grant full training approval")
        refuse_held(args.model)
        plan = gates(args, config)
        if args.check_only:
            print(json.dumps({"ok": True, "model": plan["adapter"].key, "smoke": plan["smoke"],
                              "train": len(plan["train"]), "validation": len(plan["validation"])}))
            return 0
        result = train(args, config, plan)
    except Refused as exc:
        print(f"REFUSED: {exc}", file=sys.stderr)
        return 1
    print(json.dumps({k: result[k] for k in ("stopped_at", "run_dir", "run_id", "kind", "steps", "loss", "wall_seconds",
                                             "peak_memory_bytes", "parameters") if k in result}, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
