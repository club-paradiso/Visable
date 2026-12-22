"""M017. Read-only recovery audit. Never infer physical custody from a manifest."""
import argparse
import ast
from collections import Counter
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
BOOT = ROOT / "artemis_bootstrap"
sys.path[:0] = [str(ROOT / "training"), str(BOOT)]
import contract_sft_m014
import contract_sft_m015
import contract_sft_m016
import replay_audit
import weights_store

read = replay_audit.read
require = replay_audit.require
SPLITS = ("train", "validation", "test")
BUILDERS = (contract_sft_m014, contract_sft_m015, contract_sft_m016)


def archive_state(store, manifest):
    """Only accept the receiver's exact location. Never extract or deserialize tensors."""
    if store is None:
        return "not_checked"
    current = Path(store)
    model, run = manifest["model_key"], manifest["run_id"]
    if model != "gemma4_e4b" or manifest["tar"]["name"] != run + ".tar":
        return "invalid_path"
    for part in (model, run, run + ".tar"):
        if not part or "/" in part or "\\" in part or part in (".", ".."):
            return "invalid_path"
        current = current / part
        if current.is_symlink():
            return "invalid_path"
    if not current.is_file():
        return "missing"
    # Reject invalid data before opening a potentially corrupt archive.
    if (current.stat().st_size != manifest["tar"]["size"]
            or weights_store.sha256_file(current) != manifest["tar"]["sha256"]):
        return "mismatch"
    return "mismatch" if weights_store.verify(current, manifest) else "verified"


def inventory(store=None):
    archived = read(BOOT / "reports/paired_replay_v31.json")["adapters"]
    results = {}
    require(set(archived) == set(replay_audit.ADAPTERS), "archive inventory changed")
    for key, (folder, filename, seed) in replay_audit.ADAPTERS.items():
        path = replay_audit.RUNS / filename
        ref = replay_audit.check_adapter(replay_audit.RUNS / folder, path, seed)
        require(ref == archived[key], "adapter disagrees with frozen replay")
        manifest = read(path)
        require(manifest["adapter_sha256_matches_run_record"] is True, "manifest mismatch")
        results[key] = dict(ref, bytes_on_disk=archive_state(store, manifest),
                            archive_sha256=manifest["tar"]["sha256"])
    return results


def trace_targets():
    """Trace each target, counting the M014 prefix only once. No generated text in output."""
    versions = {}
    previous = {s: [] for s in SPLITS}
    for builder in BUILDERS:
        require(not builder.check(), "dataset rebuild differs: " + builder.OUT_DIR.name)
        current = {s: builder.load(s) for s in SPLITS}
        for split, rows in current.items():
            require(rows[:len(previous[split])] == previous[split], "dataset ancestry drift")
        versions[builder.OUT_DIR.name] = {s: len(v) for s, v in current.items()}
        previous = current

    references = {}
    counts = {}
    for split, rows in previous.items():
        groups = Counter()
        # M013-B intentionally retained the original row split. The file defines effective membership.
        for row in rows:
            meta = row["meta"]["provenance"]
            require(meta["authoring"] == "ai_authored_synthetic" and meta["human_reviewed"] is False
                    and (row["split"] == "test") == (split == "test"), "provenance changed, review classification")
            group = row["group"]
            if group in ("m015_injection", "m016_injection"):
                # build_mission015_fresh.py identifies the M015 author. M016's
                # builder says it shares that author. Neither names a service channel.
                groups[group] += 1
            else:
                require(group in {f"mission{i:03}" for i in range(6, 13)}, "unknown source")
                if group not in references:
                    path = BOOT / "validation" / (group + "_acceptance_reference_answers.json")
                    references[group] = read(path)["answers"]
                parts = references[group][row["id"].split("#")[0]]["parts"]
                require(any(all(p.get(k, []) == v for k, v in row["completion"].items())
                            for p in parts), "reference answer drift")
                groups["agent_reference_provider_unknown"] += 1
        counts[split] = dict(groups)
    return dict(versions=versions, m016_origins=counts, channel_verified=False,
                reuse_review_required=True, cleared_for_new_training=0)


def provider_imports():
    hits = []
    for folder in ("training", "artemis_voice", "artemis_service", "artemis_edge"):
        for path in sorted((ROOT / folder).glob("*.py")):
            for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
                if isinstance(node, ast.Import):
                    names = [alias.name for alias in node.names]
                elif isinstance(node, ast.ImportFrom):
                    names = [node.module or ""]
                else:
                    continue
                if any(n.partition(".")[0] in ("anthropic", "claude_agent_sdk", "claude_code_sdk")
                       for n in names):
                    hits.append(str(path.relative_to(ROOT)))
    return sorted(set(hits))


def audit(store=None):
    return dict(scope="historical_development_only", adapters=inventory(store),
                targets=trace_targets(), direct_claude_sdk_imports=provider_imports(),
                grants_training_or_deployment=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--store", type=Path, help="Optional private weights root, never printed")
    args = parser.parse_args()
    result = audit(args.store)
    print(json.dumps(result, sort_keys=True, indent=2))
    if args.store is not None and any(x["bytes_on_disk"] != "verified" for x in result["adapters"].values()):
        raise SystemExit(2)
