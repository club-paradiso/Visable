"""Run the pinned synthetic notebook on one free, ephemeral Colab T4.

The Google Colab CLI handles OAuth in the user's terminal. Keep its client
alive through allocation, measurement and shutdown even without an OS keyring.
"""
import argparse
from contextlib import suppress
import hashlib
from importlib.metadata import version
import json
import math
from pathlib import Path
import sys
import time

NOTEBOOK = Path(__file__).with_name("free_t4_latency.ipynb")
DIGEST = "e6d3b79a8550e0bd182d524426c3e926eeac45458976bcf0754912c026bf80ad"
REVISION = "b84578fcd32971d2c621574d3c8f9852676146ed"
CLI_VERSION = "0.8.1"
MARKER = "WAYMAKER_T4_METRICS "


class Refused(Exception):
    pass


def notebook_program(confirmed):
    if confirmed is not True:
        raise Refused("무료 계정과 무료 T4 사용이 확인되어야 실행할 수 있습니다.")
    data = NOTEBOOK.read_bytes()
    if hashlib.sha256(data).hexdigest() != DIGEST:
        raise Refused("고정된 노트북과 일치하지 않습니다.")
    cells = ["".join(c["source"]) for c in json.loads(data)["cells"] if c["cell_type"] == "code"]
    # Pass the explicit CLI confirmation to the same preflight as the checkbox.
    # Omit browser download and unassign. The caller owns both operations.
    cells[0] = cells[0].replace("FREE_T4_CONFIRMED = False", f"FREE_T4_CONFIRMED = {confirmed!r}", 1)
    finish = cells[-2].split("from google.colab import files", 1)[0]
    code = "\n\n".join([*cells[:-2], finish, f"print({MARKER!r} + json.dumps(report))"])
    compile(code, "free_t4_latency.ipynb", "exec")
    return code


def verify_free(client):
    info = client.get_consumption_user_info()
    if info.paid_compute_units_balance != 0 or info.consumption_rate_hourly != 0:
        raise Refused("유료 컴퓨팅 단위 잔액과 사용 요율이 모두 0인 경우에만 실행합니다.")


def checked_metrics(outputs):
    if any(o.get("output_type") == "error" for o in outputs):
        raise Refused("Colab에서 빌드, GPU 또는 검증 조건을 통과하지 못했습니다.")
    stream = "".join(o["text"] for o in outputs
                     if o.get("output_type") == "stream" and o.get("name") == "stdout")
    lines = [s for s in stream.splitlines() if s.startswith(MARKER)]
    if len(lines) != 1:
        raise Refused("측정 결과가 없거나 중복됐습니다.")
    try:
        return validate_report(json.loads(lines[0][len(MARKER):]))
    except (KeyError, ValueError, TypeError, AttributeError, OverflowError) as exc:
        raise Refused("측정 결과의 구조 또는 값이 올바르지 않습니다.") from exc


def positive(value):
    return type(value) in (int, float) and math.isfinite(value) and value > 0


def validate_report(report):
    if (report.get("version") != "waymaker.latency.v2" or report.get("revision") != REVISION
            or report.get("device") != "Tesla T4"
            or report.get("quality") != dict(unique_answers=18, same_as_full=18, same_as_serial=3,
                                             calls=24, strict_json=24, supported=24)
            or report["tuning"]["identical"] != 18):
        raise Refused("기기, 소스 또는 답변 검증 결과가 일치하지 않습니다.")
    for agent in ("artemis", "athena"):
        item = report["setup"][agent]
        if (not positive(item["gpu_allocated_mib"]) or item["gpu_allocated_mib"] < 1024
                or type(item["gpu_layers"]) is not int or item["gpu_layers"] <= 0):
            raise Refused("두 모델의 GPU 적재를 확인하지 못했습니다.")
    for rows, count in ((report["turns"], 18), (report["full"], 18), (report["serial"], 3),
                        (report["controls"], 12), (report["tuning"]["turns"], 18)):
        if not isinstance(rows, list) or len(rows) != count or any(
                r["status"] != "answer" or r["resident"] is not True
                or not positive(r["inference_ms"]) or not positive(r["total_ms"])
                or any(type(r[k]) is not int for k in ("calls", "strict_json", "supported"))
                or r["total_ms"] < r["inference_ms"]
                or not r["calls"] == r["strict_json"] == r["supported"] > 0 for r in rows):
            raise Refused("응답 시간 또는 근거 검사 실패")
    order = [(n, role, calls) for n in (2, 1, 6, 3, 4, 5)
             for role, calls in (("artemis", 1), ("athena", 2), ("artemis", 1))]
    for rows, expected in ((report["turns"], order), (report["full"], order),
                           (report["serial"], order[:3]), (report["tuning"]["turns"], order),
                           (report["controls"], [item for i, item in enumerate(order) if i % 3])):
        if any(type(row["number"]) is not int or
               (row["number"], row["agent"], row["calls"]) != case
               for row, case in zip(rows, expected, strict=True)):
            raise Refused("질문 순서, 역할 또는 호출 수가 맞지 않습니다.")
    return report


def release(client, endpoint):
    for attempt in range(3):
        try:
            client.unassign(endpoint)
            return
        except Exception:
            if attempt == 2:
                raise Refused("연결 해제를 확인하지 못했습니다. Colab 세션 관리에서 확인하세요.") from None
            time.sleep(2)


def run(client, code, *, allocate, connect, accelerator):
    verify_free(client)
    existing = {a.endpoint for a in client.list_assignments()}
    print("무료 표준 T4 한 대를 요청합니다.", flush=True)
    vm = allocate(client)
    if vm.endpoint in existing:
        raise Refused("기존 런타임은 변경하지 않았습니다.")
    kernel = None
    try:
        verify_free(client)
        if getattr(vm, "accelerator", accelerator) != accelerator:
            raise Refused("T4가 배정되지 않았습니다.")
        proxy = vm.runtime_proxy_info
        kernel = connect(proxy.url, proxy.token)
        print("GPU 확인, 빌드, 모델 검사와 실제 추론을 진행합니다.", flush=True)
        outputs = kernel.execute_code(code, timeout=3600)
        return checked_metrics(outputs)
    finally:
        if kernel is not None:
            with suppress(Exception):
                kernel.stop(shutdown_kernel=True)
        release(client, vm.endpoint)


def execute(confirmed, output):
    code = notebook_program(confirmed)
    if output.exists() or not output.parent.is_dir():
        raise Refused("저장할 폴더와 새 파일 이름을 확인하세요.")
    if version("google-colab-cli") != CLI_VERSION:
        raise Refused(f"google-colab-cli=={CLI_VERSION} 설치가 필요합니다.")
    from colab_cli.commands.session import assign_runtime, resolve_runtime_options
    from colab_cli.common import state
    from colab_cli.runtime import ColabRuntime

    variant, accelerator, shape = resolve_runtime_options("T4", None, high_mem=False)

    def allocate(client):
        return assign_runtime(client, variant=variant, accelerator=accelerator, shape=shape)

    print("Google 공식 Colab CLI에서 승인하세요. 인증 코드를 채팅에 보내지 마세요.", flush=True)
    report = run(state.client, code, allocate=allocate, connect=ColabRuntime, accelerator=accelerator)
    serialized = json.dumps(report, indent=2, allow_nan=False)
    with output.open("x", encoding="utf-8") as stream:
        stream.write(serialized)
    print("측정 완료 및 런타임 해제", output)


def check_download(path):
    """Check a browser export locally, without starting or connecting to Colab."""
    def unique(pairs):
        if len(dict(pairs)) != len(pairs):
            raise ValueError("duplicate field")
        return dict(pairs)

    def finite(text):
        value = float(text)
        if not math.isfinite(value):
            raise ValueError("non-finite number")
        return value

    try:
        if not path.is_file() or path.stat().st_size > 2_000_000:
            raise ValueError("invalid report")
        return validate_report(json.loads(path.read_text(encoding="utf-8"),
                                          object_pairs_hook=unique, parse_float=finite,
                                          parse_constant=finite))
    except (OSError, KeyError, ValueError, TypeError, AttributeError, OverflowError, RecursionError) as exc:
        raise Refused("저장된 T4 결과를 검증할 수 없습니다.") from exc


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--free-t4-confirmed", action="store_true")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--output", type=Path)
    mode.add_argument("--check-report", type=Path, help="기존 JSON 파일을 오프라인으로 검사합니다.")
    args = parser.parse_args()
    try:
        if args.check_report is not None:
            if args.free_t4_confirmed:
                parser.error("--check-report cannot allocate a runtime")
            report = check_download(args.check_report)
            from statistics import median
            for role in ("artemis", "athena"):
                times = sorted(row["total_ms"] for row in report["tuning"]["turns"]
                               if row["agent"] == role)
                print(f"{role} n={len(times)} p50={median(times):.2f} ms "
                      f"p95={times[math.ceil(0.95 * len(times)) - 1]:.2f} ms "
                      f"GPU={report['setup'][role]['gpu_allocated_mib']:.1f} MiB")
            print("합성 문항 검사 통과. 실행 출처와 실제 상담 정확도는 별도 검증 대상입니다.")
            return
        execute(args.free_t4_confirmed, args.output)
    except Refused as exc:
        sys.exit(str(exc))
    except Exception as exc:
        # Never print transport responses, terminal input or a runtime URL.
        sys.exit("Colab 실행이 중지되었습니다. " + type(exc).__name__)


if __name__ == "__main__":
    main()
