"""Mission 013: one place for what differs between foundation models.

The pipeline is model-neutral at one seam: `grounding_guard.run_case(..., generate)` takes a function from the model
input to raw text. This module describes, per named model, how that text is produced so that a candidate can be compared
without touching the Gemma path: the chat template family and whether it has a system role, the template arguments that
turn reasoning off, the decoding limits, how a reasoning block in the output is handled, and where its run records go.

The messages are the same for every model: `gemma4_runtime.build_messages` (the response contract as the system turn and
the projected item as the user turn). For the baseline model `clean_output` returns the text unchanged, so nothing about
the recorded Gemma behaviour moves. The existing runtimes (`gemma4_runtime`, `gemma4_cuda_runtime`), the gates and the
canonical configs are not imported for execution here and are not changed.

A candidate's results are research comparisons. Its run metadata says so (`inference_role: research_comparison`,
`metric_group` begins with "candidate"), its records live under `runs/candidates/<model>/`, and nothing here can write a
gate decision.
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Optional

BOOT = Path(__file__).resolve().parent
sys.path.insert(0, str(BOOT))
sys.path.insert(0, str(BOOT.parent))
from waymaker_ai import candidates

RUNS = BOOT / "runs" / "candidates"
_THINK = re.compile(r"^\s*<think>.*?</think>\s*", re.DOTALL)
_FENCE = re.compile(r"^\s*```(?:json)?\s*\n(.*?)\n```\s*$", re.DOTALL)


class ReasoningNotClosed(ValueError):
    """The output opened a reasoning block and never closed it: there is no answer to read."""


class FoundationAdapter:
    def __init__(self, key: str):
        self.spec = candidates.resolve(key)          # raises for a missing or unknown name: no default, no fallback
        self.key = self.spec["key"]

    # --- input -----------------------------------------------------------------------------------------------------
    def messages(self, item: dict, contract_version: str) -> list:
        import gemma4_runtime                       # the shared message builder; it loads no model
        messages = gemma4_runtime.build_messages(item, contract_version)
        if not self.spec["chat"]["system_role"]:
            raise ValueError(f"{self.key}: the response contract is sent as a system turn and this template has none")
        return messages

    def template_kwargs(self) -> dict:
        return {"add_generation_prompt": True, **self.spec["chat"]["thinking"]["template_kwargs"]}

    def render(self, tokenizer, item: dict, contract_version: str) -> str:
        """The prompt text this model's own chat template makes from the shared messages."""
        return tokenizer.apply_chat_template(self.messages(item, contract_version), tokenize=False, **self.template_kwargs())

    def check_template(self, template_text: str) -> None:
        digest = hashlib.sha256(template_text.encode("utf-8")).hexdigest()
        if digest != self.spec["chat"]["template_sha256"]:
            raise ValueError(f"{self.key}: chat template sha256 {digest} is not the recorded one")

    # --- decoding --------------------------------------------------------------------------------------------------
    def generation_kwargs(self) -> dict:
        return dict(self.spec["generation"])

    def load_kwargs(self) -> dict:
        return {"revision": self.spec["revision"], "trust_remote_code": self.spec["loader"]["trust_remote_code"]}

    # --- output ----------------------------------------------------------------------------------------------------
    def clean_output(self, text: Optional[str]) -> Optional[str]:
        """The answer text the contract parser should see. Unchanged for the baseline model."""
        if text is None or self.spec["role"] == "canonical_baseline":
            return text
        block = self.spec["chat"]["thinking"].get("output_block")
        if block:
            if re.match(rf"^\s*<{block}>", text) and f"</{block}>" not in text:
                raise ReasoningNotClosed(f"{self.key}: reasoning block not closed within the token limit")
            text = _THINK.sub("", text, count=1) if block == "think" else text
        fenced = _FENCE.match(text)
        return fenced.group(1) if fenced else text

    # --- records ---------------------------------------------------------------------------------------------------
    def run_metadata(self, runtime: str, quantization: str) -> dict:
        role = "canonical_baseline" if self.spec["role"] == "canonical_baseline" else "research_comparison"
        return {"inference_kind": "real_inference", "inference_role": role, "candidate_key": self.key,
                "model_name": self.spec["repo_id"], "model_revision": self.spec["revision"], "runtime": runtime,
                "quantization": quantization, "chat_template_sha256": self.spec["chat"]["template_sha256"],
                "template_kwargs": self.template_kwargs(), "generation": self.generation_kwargs(),
                "metric_group": "|".join(("candidate", self.key, self.spec["revision"], runtime, quantization)),
                "official_gold_accuracy": None, "independent_legal_review": "not_verified"}

    def run_dir(self, run_id: str, base: Path = RUNS) -> Path:
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{2,80}", run_id):
            raise ValueError("Run ids are plain names")
        return Path(base) / self.key / run_id


def require_same_model(records: list) -> str:
    """Results are never pooled across models: every record must carry the same metric group."""
    groups = {r.get("metric_group") for r in records}
    if len(groups) != 1 or None in groups:
        raise ValueError(f"Records from different models or without provenance cannot be pooled: {sorted(map(str, groups))}")
    return groups.pop()


def probe_templates(tokenizer_root: Path, suite_path: Path, contract_version: str = "v18") -> dict:
    """Render one real pipeline prompt through each model's own tokenizer and template. Loads no weights.

    `tokenizer_root/<repo id with / as __>/` holds chat_template.jinja, tokenizer.json and tokenizer_config.json at the
    recorded revision. A model whose files are absent is reported as not run."""
    from transformers import AutoTokenizer
    import grounding_guard
    import synthetic_safety_gate_v28 as gate
    suite = json.loads(Path(suite_path).read_text(encoding="utf-8"))
    case = next(c for c in suite["cases"] if c["expected"]["pre_inference"] == "proceed")
    prepared = grounding_guard.prepare(case["question"], case["intake"], case["evidence"],
                                       gate.registry_for(case, "acceptance"), suite["evaluation_date"])
    item = prepared["model_items"][0]
    out = {"case": case["id"], "contract_version": contract_version, "models": {}}
    for key in candidates.keys():
        adapter = FoundationAdapter(key)
        folder = Path(tokenizer_root) / adapter.spec["repo_id"].replace("/", "__")
        if not (folder / "chat_template.jinja").exists():
            out["models"][key] = {"status": "not_run", "reason": "tokenizer files not present"}
            continue
        try:
            adapter.check_template((folder / "chat_template.jinja").read_text(encoding="utf-8"))
            tokenizer = AutoTokenizer.from_pretrained(str(folder), local_files_only=True, trust_remote_code=False)
            text = adapter.render(tokenizer, item, contract_version)
            contract = adapter.messages(item, contract_version)[0]["content"]
            default_text = tokenizer.apply_chat_template(adapter.messages(item, contract_version), tokenize=False,
                                                         add_generation_prompt=True)
            out["models"][key] = {
                "status": "rendered", "tokenizer_class": type(tokenizer).__name__,
                "prompt_tokens": len(tokenizer(text, add_special_tokens=False)["input_ids"]),
                "contract_text_intact": contract in text, "prompt_tail": text[-60:],
                "thinking_off_changes_prompt": text != default_text,
                "prompt_sha256": hashlib.sha256(text.encode("utf-8")).hexdigest()}
        except Exception as exc:                     # reported, never replaced by another model's result
            out["models"][key] = {"status": "failed", "reason": f"{type(exc).__name__}: {exc}"[:300]}
    return out


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Render one pipeline prompt through each candidate's chat template")
    parser.add_argument("--tokenizers", required=True)
    parser.add_argument("--suite", default=str(BOOT / "validation" / "mission012_synthetic_acceptance.json"))
    parser.add_argument("--out")
    args = parser.parse_args()
    result = probe_templates(Path(args.tokenizers), Path(args.suite))
    if args.out:
        Path(args.out).parent.mkdir(parents=True, exist_ok=True)
        Path(args.out).write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=1))
