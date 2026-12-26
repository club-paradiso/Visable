"""M030. Standalone Google QAT CPU probe. No Artemis adapter, no user prompts, no API."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import time

from .preservation import weights_store
from training import clean_pilot

MODEL = "google/gemma-4-E4B-it-qat-q4_0-gguf"
REVISION = "4b4a2c1d584be7264f87aac328a1bc739ce81b6c"
DIGEST = "676c35070db6dbe52f93e9c864ee0fba4eddea94b9c875d9cb10daff453fbaee"
SIZE = 5154941280


def example(row):
    if row["split"] != "validation":
        raise ValueError("development only")
    item = row["model_item"]
    docs = item["evidence"]
    if len(docs) != 1 or docs[0]["text"] != row["completion"]["answer"]:
        raise ValueError("unexpected exercise")
    # The answer key and task labels are never included in the model input.
    text = docs[0]["text"]
    numbers = re.findall(r"(?<![\d-])\d{2}(?!\d)", text)
    if len(numbers) != 1:
        raise ValueError("ambiguous desk number")
    prompt = ("<|turn>user\nUse the fictional directory below. Answer the question with the two digits "
              "of the desk number only.\n" + text + "\n" + item["question"] + "<turn|>\n<|turn>model\n")
    return prompt, numbers[0]


def run(binary, model):
    if model.stat().st_size != SIZE or weights_store.sha256_file(model) != DIGEST:
        raise ValueError("expected pinned public QAT model")
    if clean_pilot.check():
        raise ValueError("exercise changed")
    rows = []
    for row in clean_pilot.load("validation"):
        prompt, expected = example(row)
        start = time.perf_counter()
        result = subprocess.run([binary, "--offline", "-m", model, "--no-conversation", "--no-display-prompt",
                                 "--temp", "0", "--seed", "42", "-t", "3", "-ngl", "0", "-c", "2048",
                                 "-n", "16", "--no-warmup", "-p", prompt],
                                input="", text=True, capture_output=True, check=True, timeout=150)
        # Do not extract the expected digits from prose, echoes or reasoning.
        answer = result.stdout.rstrip().removesuffix(" [end of text]").strip()
        rows.append(dict(id=row["id"], language=row["language"], exact=answer == expected,
                         two_digits=bool(re.fullmatch("[0-9]{2}", answer)),
                         wall_ms=round((time.perf_counter() - start) * 1000)))
    return dict(model=MODEL, revision=REVISION, sha256=DIGEST, bytes=SIZE, adapter=None,
                independent=False, scope="fictional_single_record_extraction_cpu", includes_process_start=True,
                exact=sum(r["exact"] for r in rows), total=len(rows), rows=rows)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("llama_completion", type=Path)
    p.add_argument("model", type=Path)
    args = p.parse_args()
    print(json.dumps(run(args.llama_completion, args.model), indent=2))
