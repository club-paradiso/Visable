"""Offline GGUF conversion rehearsal for a verified, private historical adapter."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

from .restore import plan
from .preservation import ROOT, weights_store, read

LLAMA = "ca717f3052fc52acb9c0849df901ced6dab34150"
CONFIG = "33b10c02df3c2e8536cf323d29d53262aaa2f4d11dbe19bc729373fbe90295d4"
SHA = weights_store.sha256_file


def architecture(config, converter, runtime):
    try:
        document = read(config)
        converter_text = converter.read_text()
        runtime_text = runtime.read_text()
    except (OSError, ValueError, AttributeError) as exc:
        raise ValueError("unsupported architecture, converter or foundation revision") from exc
    architectures = document.get("architectures") if isinstance(document, dict) else None
    if (architectures != ["Gemma4ForConditionalGeneration"] or SHA(config) != CONFIG
            or '"Gemma4ForConditionalGeneration"' not in converter_text
            or "LLM_ARCH_GEMMA4," not in runtime_text):
        raise ValueError("unsupported architecture, converter or foundation revision")
    return architectures[0]


def convert(llama, base, run, key, output):
    plans = plan()
    if key not in plans:
        raise ValueError("unknown adapter key")
    expected = plans[key]
    git = lambda *args: subprocess.check_output(["git", "-C", llama, *args], text=True).strip()
    if git("rev-parse", "HEAD") != LLAMA or git("status", "--porcelain", "--untracked-files=no"):
        raise ValueError("use the clean llama.cpp revision from Edge SETUP")
    arch = architecture(base / "config.json", llama / "conversion/gemma.py", llama / "src/llama-arch.cpp")
    if (base.name != expected["revision"] or run.name != expected["run"]
            or not (run / "adapter/adapter_model.safetensors").is_file()
            or weights_store.adapter_sha256(run / "adapter") != expected["adapter_sha256"]):
        raise ValueError("use the matching HF snapshot and verified restored adapter")
    if output.resolve().is_relative_to(ROOT.parents[1]):
        raise ValueError("choose private storage outside git")
    if output.exists() or output.is_symlink() or not output.parent.is_dir():
        raise ValueError("choose a new output directory in existing private storage")
    output.mkdir(mode=0o700, exist_ok=False)
    try:
        # Separate files only. Do not claim adapter application from a successful conversion.
        files = {}
        for filename, script, args in [
            ("adapter.gguf", "convert_lora_to_gguf.py", ["--base", base, run / "adapter"]),
            ("base.gguf", "convert_hf_to_gguf.py", [base]),
        ]:
            target = output / filename
            subprocess.run([sys.executable, llama / script, "--outtype", "f16", "--outfile", target, *args],
                           env=dict(os.environ, HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1"), check=True)
            with target.open("rb") as f:
                if f.read(4) != b"GGUF":
                    raise ValueError("invalid GGUF header")
            files[filename] = dict(size=target.stat().st_size, sha256=SHA(target))
        report = dict(files=files, architecture=arch, conversion_only=True,
                      ios_probe_size_limit=600000000, inference_verified=False, mobile_ready=False)
        (output / "conversion.json").write_text(json.dumps(report, indent=2))
        return report
    except BaseException:
        # A partial conversion must not look like a finished export or block
        # a retry: remove only the directory this call created.
        shutil.rmtree(output, ignore_errors=True)
        raise


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for arg in ("llama", "base", "run", "output"):
        p.add_argument("--" + arg, type=Path, required=True)
    p.add_argument("--key", choices=plan(), required=True)
    print(json.dumps(convert(**vars(p.parse_args()))))
