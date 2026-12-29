"""맥 보관 가중치 tar 4종의 실물을 읽기 전용으로 확인한다.

맥 터미널에서 한 번 실행한다. 저장소 체크아웃이 있으면:

    cd experiments/waymaker-ai
    python3 artemis_research/check_mac_weights.py

체크아웃이 없으면 이 파일 하나만 맥으로 복사해 실행해도 된다(표준 라이브러리만 사용).

    python3 check_mac_weights.py

기본 확인 대상은 ~/dev/artemis-weights/gemma4_e4b 아래 tar 4종이다. 존재, 크기,
SHA-256을 저장소 매니페스트 값과 대조하고, 결과 텍스트와 JSON 파일을 현재 폴더에
만든다. tar를 열거나 풀지 않고, 파일을 이동, 수정, 삭제하지 않는다. 구조가 예상과
다르면 최상위 목록(ls 수준)만 보고한다. 루트 경로는 인자로 바꿀 수 있다.

    python3 check_mac_weights.py /다른/루트 --out-dir /결과/폴더

종료 코드: 4종 모두 일치하면 0, 하나라도 없거나 어긋나면 2.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

DEFAULT_ROOT = Path.home() / "dev" / "artemis-weights" / "gemma4_e4b"
SCHEMA = "waymaker-artemis-mac-weights-check/1.0"

# 예상값의 근거는 저장소 매니페스트다. 체크아웃 안에서 실행하면 아래 매니페스트
# 실물과도 대조해 내장값이 낡았는지 함께 보고한다.
EXPECTED = (
    {
        "run_id": "smoke-m014-gemma4-20",
        "relative_path": "smoke-m014-gemma4-20/smoke-m014-gemma4-20.tar",
        "size": 145633280,
        "sha256": "5d1c8ed2293c7e2d5e0c58dfb6ad6e0b62f77647abb02d0dec7506455c8482c4",
        "manifest": "artemis_bootstrap/runs/mission014/weights_manifest_final.json",
    },
    {
        "run_id": "smoke-m015-gemma4-20",
        "relative_path": "smoke-m015-gemma4-20/smoke-m015-gemma4-20.tar",
        "size": 145633280,
        "sha256": "49a1fc9ade3b30cf229d33ed4ede6e674ad3c7beb4ac71b723d84a1b646f51c5",
        "manifest": "artemis_bootstrap/runs/mission014/m015/weights_manifest.json",
    },
    {
        "run_id": "smoke-m015-seed42-gemma4-20",
        "relative_path": "smoke-m015-seed42-gemma4-20/smoke-m015-seed42-gemma4-20.tar",
        "size": 145633280,
        "sha256": "5b61d61ff29a07f28c6b9164668cc3574ab3cbc83a2e63fb4fa997a022359b75",
        "manifest": "artemis_bootstrap/runs/mission014/m015_seed42/weights_manifest.json",
    },
    {
        "run_id": "smoke-m016-gemma4-20",
        "relative_path": "smoke-m016-gemma4-20/smoke-m016-gemma4-20.tar",
        "size": 145633280,
        "sha256": "a7d370ddad2fecd917db051483752195da0be76d49cfae201dea7139998b10e7",
        "manifest": "artemis_bootstrap/runs/mission014/m016/weights_manifest.json",
    },
)


def sha256_of(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def top_level_listing(root: Path) -> list[dict]:
    """ls 수준의 최상위 목록만. 재귀 탐색이나 내용 읽기는 하지 않는다."""
    if not root.is_dir():
        return []
    entries = []
    for entry in sorted(root.iterdir(), key=lambda item: item.name):
        try:
            stat = entry.lstat()
            kind = ("symlink" if entry.is_symlink()
                    else "directory" if entry.is_dir() else "file")
            entries.append({"name": entry.name, "kind": kind, "size": stat.st_size})
        except OSError as exc:
            entries.append({"name": entry.name, "kind": "error", "error": str(exc)})
    return entries


def manifest_cross_check(expected, experiment_root: Path | None) -> list[dict]:
    """체크아웃 안이면 매니페스트 실물과 내장 예상값을 대조한다."""
    results = []
    for item in expected:
        entry = {"run_id": item["run_id"], "manifest": item["manifest"],
                 "status": "not_available"}
        if experiment_root is not None:
            path = experiment_root / item["manifest"]
            if path.is_file():
                try:
                    tar = json.loads(path.read_text(encoding="utf-8"))["tar"]
                    entry["manifest_size"] = tar["size"]
                    entry["manifest_sha256"] = tar["sha256"]
                    entry["status"] = ("match" if tar["size"] == item["size"]
                                       and tar["sha256"] == item["sha256"]
                                       else "drift")
                except (OSError, ValueError, KeyError, TypeError) as exc:
                    entry["status"] = "unreadable"
                    entry["error"] = str(exc)
        results.append(entry)
    return results


def check(root: Path, expected=EXPECTED, experiment_root: Path | None = None) -> dict:
    root = Path(root).expanduser()
    files = []
    for item in expected:
        path = root / item["relative_path"]
        record = {
            "run_id": item["run_id"],
            "relative_path": item["relative_path"],
            "expected_size": item["size"],
            "expected_sha256": item["sha256"],
            "exists": False,
            "size": None,
            "sha256": None,
            "modified": None,
            "status": "missing",
        }
        try:
            if path.is_symlink():
                # 링크 대상을 따라가지 않는다. 실물 확인으로 치지 않는다.
                record["exists"] = True
                record["status"] = "symlink_unverified"
            elif path.is_file():
                stat = path.stat()
                record["exists"] = True
                record["size"] = stat.st_size
                record["modified"] = datetime.fromtimestamp(
                    stat.st_mtime, timezone.utc).isoformat()
                record["sha256"] = sha256_of(path)
                record["status"] = (
                    "verified"
                    if stat.st_size == item["size"]
                    and record["sha256"] == item["sha256"]
                    else "mismatch"
                )
            elif path.exists():
                record["exists"] = True
                record["status"] = "not_a_file"
        except OSError as exc:
            record["status"] = "error"
            record["error"] = str(exc)
        files.append(record)
    counts: dict[str, int] = {}
    for record in files:
        counts[record["status"]] = counts.get(record["status"], 0) + 1
    return {
        "schema": SCHEMA,
        "checked_at": datetime.now(timezone.utc).isoformat(),
        "root": str(root),
        "root_exists": root.is_dir(),
        "read_only": True,
        "files": files,
        "summary": counts,
        "all_verified": all(r["status"] == "verified" for r in files),
        "top_level_listing": top_level_listing(root),
        "manifest_cross_check": manifest_cross_check(expected, experiment_root),
    }


def render_text(report: dict) -> str:
    lines = [
        "맥 가중치 실물 확인 (읽기 전용)",
        f"실행 시각(UTC): {report['checked_at']}",
        f"루트: {report['root']} (존재: {'예' if report['root_exists'] else '아니오'})",
        "",
    ]
    for record in report["files"]:
        lines.append(f"- {record['relative_path']}: {record['status']}")
        lines.append(
            f"  크기 {record['size']}바이트 (예상 {record['expected_size']}바이트)")
        lines.append(f"  SHA-256 {record['sha256']}")
        lines.append(f"  예상    {record['expected_sha256']}")
        lines.append(f"  수정일(UTC) {record['modified']}")
        if "error" in record:
            lines.append(f"  오류 {record['error']}")
    lines += ["", f"요약: {json.dumps(report['summary'], ensure_ascii=False, sort_keys=True)}",
              f"전부 일치: {'예' if report['all_verified'] else '아니오'}", "",
              "최상위 목록 (ls 수준):"]
    if report["top_level_listing"]:
        for entry in report["top_level_listing"]:
            size = entry.get("size")
            suffix = f", {size}바이트" if size is not None else ""
            lines.append(f"- {entry['name']} ({entry['kind']}{suffix})")
    else:
        lines.append("- (루트가 없거나 비어 있음)")
    lines += ["", "매니페스트 대조:"]
    for entry in report["manifest_cross_check"]:
        lines.append(f"- {entry['run_id']}: {entry['status']} ({entry['manifest']})")
    lines += ["",
              "없는 파일은 분실 확정이 아니라 이 경로에 없다는 뜻이다. 해시가 다르면",
              "파일을 다시 만들거나 덮어쓰지 말고 이 결과를 그대로 회신한다."]
    return "\n".join(lines) + "\n"


def default_experiment_root() -> Path | None:
    """스크립트가 체크아웃 안에 있을 때만 experiments/waymaker-ai를 찾는다."""
    candidate = Path(__file__).resolve().parents[1]
    return candidate if (candidate / "artemis_bootstrap").is_dir() else None


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", nargs="?", type=Path, default=DEFAULT_ROOT,
                        help=f"확인할 루트 (기본값: {DEFAULT_ROOT})")
    parser.add_argument("--out-dir", type=Path, default=Path.cwd(),
                        help="결과 텍스트와 JSON을 쓸 폴더 (기본값: 현재 폴더)")
    args = parser.parse_args(argv)
    report = check(args.root, experiment_root=default_experiment_root())
    text = render_text(report)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    args.out_dir.mkdir(parents=True, exist_ok=True)
    text_path = args.out_dir / f"mac-weights-check-{stamp}.txt"
    json_path = args.out_dir / f"mac-weights-check-{stamp}.json"
    text_path.write_text(text, encoding="utf-8")
    json_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n",
                         encoding="utf-8")
    print(text, end="")
    print(f"결과 파일: {text_path}")
    print(f"결과 파일: {json_path}")
    return 0 if report["all_verified"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
