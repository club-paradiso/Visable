"""Offline CPU trial with pinned Google QAT. Synthetic corpus and enumerated queries only."""
import argparse
from html import escape
import json
from pathlib import Path
from time import perf_counter

from artemis_service import engine, public_reply as gate
from artemis_bootstrap import gemma4_runtime
from . import gguf_probe, manual_probe

ROOT = Path(__file__).resolve().parents[3]
TOPICS = ("fee", "processing_time", "both")


def load_cpu(model):
    return _load_pinned(model, gguf_probe.SIZE, gguf_probe.DIGEST)


def _load_pinned(model, size, digest, *, structured=False):
    if (model.stat().st_size != size or
            gguf_probe.weights_store.sha256_file(model) != digest):
        raise ValueError("Expected pinned Google QAT weights")
    from llama_cpp import Llama
    llm = Llama(model_path=str(model), n_gpu_layers=0, n_ctx=4096, n_threads=4,
                n_threads_batch=4, seed=42, verbose=False)

    def generate(item):
        version = engine.grounding_guard.CONTRACT_VERSION
        if version != "v18":
            raise ValueError("Unexpected contract")
        system, user = gemma4_runtime.build_messages(item, version)
        prompt = ("<|turn>system\n" + system["content"].strip() + "<turn|>\n<|turn>user\n"
                  + user["content"].strip() + "<turn|>\n<|turn>model\n")
        options = {}
        if structured:
            # Gemma 4's non-streaming direct answer prefix, from its own chat
            # template. Constrain syntax only. No answer text or IDs are forced.
            from llama_cpp import LlamaGrammar
            from waymaker_ai.response_contract import STATUSES
            prompt += "<|channel>thought\n<channel|>"
            schema = {"type": "object", "properties": {
                "status": {"type": "string", "enum": sorted(STATUSES)},
                "answer": {"type": "string"},
                "citations": {"type": "array", "items": {"type": "string"}},
            }, "required": ["status", "answer", "citations"], "additionalProperties": False}
            options["grammar"] = LlamaGrammar.from_json_schema(json.dumps(schema), verbose=False)
        result = llm(prompt, max_tokens=256, temperature=0, seed=42, echo=False, **options,
                     stop=["<turn|>"])
        return result["choices"][0]["text"].strip()
    return generate


def exercise(generate, topic, number):
    if topic not in TOPICS or type(number) is not int or not 1 <= number <= 6:
        raise ValueError("Unknown fixture")
    code = f"Y-9-{number}"
    question = manual_probe.QUESTIONS[topic][0].format(c=code)
    stats = dict(calls=0, strict_json=0, supported=0)

    def measured(item):
        stats["calls"] += 1
        raw = generate(item)
        docs = {d["id"]: d for d in item["evidence"]}
        parsed = engine.parse_response(raw, set(docs), "v18")
        stats["strict_json"] += 1
        if parsed["status"] == "answered" and gate.aligned(parsed["answer"], parsed["citations"], docs):
            stats["supported"] += 1
        return raw

    core = manual_probe.fixtures(manual_probe.corpus(), measured)
    core.timeout = 240
    start = perf_counter()
    if topic == "both":
        parts = [manual_probe.QUESTIONS[k][0].format(c=code) for k in ("fee", "processing_time")]
        reply = gate.combine(core, question, parts)
    else:
        reply = gate.release(core, question)
    stats.update(topic=topic, status=reply["status"], reason=reply["reason"],
                 elapsed_ms=round(1000*(perf_counter()-start)))
    return reply, stats


def html(replies, *, fictional=True):
    """Inline the exact public renderer, with only the released envelope as data."""
    label = "가상 문서 · 로컬 생성" if fictional else "검토된 문서 · 로컬 생성"
    src = ROOT / "assets"
    style = (src / "css/artemis.css").read_text(encoding="utf-8")
    js = "\n".join((src / f"js/artemis-{name}.js").read_text(encoding="utf-8")
                   for name in ("response", "render"))
    payload = json.dumps(replies, ensure_ascii=False).replace("<", r"\u003c")
    return f"""<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>Artemis</title><style>{style}</style>
<main id="states"><h1>Artemis · {escape(label)}</h1><p>연구용 결과입니다. 실제 신청에 사용하지 마세요.</p></main>
<script>{js}
for(const r of {payload}){{
  const article=document.createElement('article');
  document.querySelector('main').append(article);
  ArtemisRender.render(article,r,{{label:r.status==='answer'?'{label}':'답변 보류 · '+r.reason}});
}}
</script></html>"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    parser.add_argument("--html", type=Path, required=True)
    parser.add_argument("--topic", choices=TOPICS + ("all",), default="all")
    parser.add_argument("--number", type=int, choices=range(1, 7), default=2)
    args = parser.parse_args()
    generate = load_cpu(args.model)
    replies = []
    for topic in TOPICS if args.topic == "all" else [args.topic]:
        reply, stats = exercise(generate, topic, args.number)
        print(json.dumps(stats), flush=True)
        replies.append(reply)
        # An expired engine worker can still be inside native inference.
        # Never lend the same CPU session to a new engine in that case.
        if reply["reason"] == "timeout":
            break
    with args.html.open("x", encoding="utf-8") as out:
        out.write(html(replies))
    if any(r["status"] != "answer" for r in replies):
        raise SystemExit(2)


if __name__ == "__main__":
    main()
