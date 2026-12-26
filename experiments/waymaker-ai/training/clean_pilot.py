"""M025. Reproducible fictional service-desk records, with no imported answers or real law."""
import argparse
import hashlib
import json
from pathlib import Path
import unicodedata

OUT_DIR = Path(__file__).resolve().parents[1] / "datasets/sft/clean_desk_v1"
SOURCE = "https://github.com/club-paradiso/Visable/blob/research/artemis-m017-recovery-and-pilot/experiments/waymaker-ai/training/clean_pilot.py"
SPLITS = ("train", "validation", "test")
# Hold out entire status families as well as the last two question forms.
FAMILIES = {"train": ("D-2-1", "D-2-2", "F-4", "F-4-2", "E-7", "E-7-1"),
            "validation": ("D-4", "D-4-1"), "test": ("F-6", "F-6-1")}
TASKS = ("appointment", "registration", "extension", "workplace", "status_change")
TOPICS = {
    "ko": ("방문예약", "외국인등록", "체류기간 연장", "근무처 변경", "체류자격 변경"),
    "en": ("visit appointment", "foreigner registration", "stay extension", "change of workplace", "change of status"),
    "vi": ("đặt lịch hẹn", "đăng ký người nước ngoài", "gia hạn lưu trú", "thay đổi nơi làm việc", "chuyển đổi tư cách lưu trú"),
}
QUESTIONS = {
    "ko": ("가상 센터에서 {c} {t} 창구는 어디인가요?", "모의 안내표에 나온 {t} 담당 창구 번호를 알려 주세요. 자격은 {c}입니다.",
           "연습용 안내표 기준으로 {c}의 {t} 업무는 몇 번 창구입니까?", "가상 민원실에서 {t} 관련 {c} 문의는 어느 창구로 가야 해요?"),
    "en": ("Which fictional desk handles {t} for {c}?", "In this exercise, where do I go for {t} with {c}?",
           "What is the simulated counter number for {c} and {t}?", "I have {c}. Point me to the mock desk for {t}."),
    "vi": ("Quầy giả định nào phụ trách {t} cho {c}?", "Trong bài tập này, tôi đến quầy nào để hỏi về {t} với mã {c}?",
           "Theo bảng mô phỏng, số quầy cho {c} về việc {t} là bao nhiêu?", "Tôi có mã {c}. Xin chỉ quầy giả định về {t}."),
}
FACT = {"ko": "가상 센터의 {c} {t} 담당은 {n}번 창구입니다.",
        "en": "The fictional desk for {c} and {t} is counter {n}.",
        "vi": "Quầy giả định cho {c} về {t} là quầy số {n}."}


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()


def sha(data):
    return hashlib.sha256(data).hexdigest()


def generate(split):
    forms = {"train": (0, 1), "validation": (2,), "test": (3,)}[split]
    for i, code in enumerate(FAMILIES[split]):
        for j, task in enumerate(TASKS):
            idx = f"desk-{split}-{i}-{j}"
            number = 10 + (i * 11 + j * 7 + SPLITS.index(split)) % 31
            for lang, topics in TOPICS.items():
                fact = FACT[lang].format(c=code, t=topics[j], n=number)
                evidence = dict(id=idx, title="", text=fact, source=dict(document_id=idx, effective_date="2026-12-22"))
                for form in forms:
                    question = QUESTIONS[lang][form].format(c=code, t=topics[j])
                    item = dict(question=question, evidence=[evidence],
                                system=dict(reply_language=lang, uncovered_items=[]))
                    if code.count("-") == 2:
                        item["system"]["scope_status_code"] = code
                    completion = dict(status="answered", answer=fact, citations=[idx])
                    yield dict(id=f"{idx}-{lang}-{form}", split=split, contract_version="v18",
                               model_item=item, completion=completion, source_id=idx, source_url=SOURCE,
                               source_version="clean_desk_v1", retrieved_at="2026-12-22", effective_date="2026-12-22",
                               authoring_method="project_rules_fictional_desk", language=lang, task_type=task,
                               license_or_permission="original project exercise; internal synthetic research only",
                               training_eligibility="smoke_only" if split == "train" else "evaluation_only",
                               verification_status="rule_checked_fictional", content_hash=sha(encode([item, completion])))


def deduplicate(rows):
    """Strip case, Unicode and spacing duplicates. Never resolve contradictory labels silently."""
    seen = {}
    for row in rows:
        q = row["model_item"]["question"]
        key = " ".join(unicodedata.normalize("NFKC", q).casefold().split())
        if key in seen:
            if (row["completion"], row["split"]) != (seen[key]["completion"], seen[key]["split"]):
                raise ValueError("conflicting target or cross-split leakage")
            continue
        seen[key] = row
    return list(seen.values())


def load(split):
    return [json.loads(s) for s in (OUT_DIR / (split + ".jsonl")).read_bytes().splitlines()]


def files():
    data = {s: list(generate(s)) for s in SPLITS}
    rows = sum(data.values(), [])
    if len(deduplicate(rows)) != len(rows):
        raise ValueError("duplicate questions")
    result = {s + ".jsonl": b"".join(encode(r) + b"\n" for r in rs) for s, rs in data.items()}
    report = {s: dict(count=len(data[s]), sha256=sha(result[s + ".jsonl"])) for s in SPLITS}
    result["report.json"] = encode(dict(splits=report, real_law=False, independent=False)) + b"\n"
    return result


def check():
    # Byte identity to the allowlisted generator also binds every provenance field.
    return [name for name, expected in files().items() if (OUT_DIR / name).is_symlink()
            or not (OUT_DIR / name).is_file() or (OUT_DIR / name).read_bytes() != expected]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build", action="store_true")
    if parser.parse_args().build:
        OUT_DIR.mkdir(exist_ok=False)
        for name, content in files().items():
            with (OUT_DIR / name).open("xb") as f:
                f.write(content)
    if check():
        raise SystemExit("missing or altered pilot dataset")
    print((OUT_DIR / "report.json").read_text())
