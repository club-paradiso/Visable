"""A new, fixed question selected by the caller. Never edit a transcript."""
import hmac
import re
import secrets
import time

COPY = {
    "ko": (
        "음성 대신 체류기간 연장 메뉴를 쓰려면 녹음이 시작된 뒤 영 번을 누르세요.",
        "체류기간 연장 문의입니다. 본인과 정확히 같은 코드만 선택하세요. 없으면 별표로 종료하세요.",
        "{number}번은 {code}.",
        "연장 수수료는 일 번, 연장 제출 서류는 이 번입니다.",
        ("연장 수수료", "연장 제출 서류"),
        "{code}의 {topic} 문의입니다. 맞으면 일 번, 취소하려면 이 번을 누르세요.",
    ),
    "en": (
        "For the extension menu instead of speech, press zero after the beep.",
        "Extension of stay. Choose only your exact code. If it is missing, press star to end.",
        "Press {number} for {code}.",
        "For the extension fee press one. For extension documents press two.",
        ("extension fee", "extension documents"),
        "You selected {code}, {topic}. Press one to confirm, or two to cancel.",
    ),
    "vi": (
        "Để chọn mục gia hạn thay vì nói, bấm phím không sau tiếng bíp.",
        "Gia hạn lưu trú. Chỉ chọn mã đúng với bạn. Nếu không có, bấm phím sao để kết thúc.",
        "Bấm {number} cho {code}.",
        "Phí gia hạn, bấm một. Giấy tờ gia hạn, bấm hai.",
        ("phí gia hạn", "giấy tờ gia hạn"),
        "Bạn chọn {code}, {topic}. Bấm một để xác nhận, hoặc bấm hai để hủy.",
    ),
}
TOPICS = {"1": "fee", "2": "documents"}


def available(pilot):
    source = getattr(pilot.core, "extension_options", None)
    if not pilot.live or not source or not callable(getattr(pilot.core, "ask_extension", None)):
        return ()
    codes = tuple(source())
    if (not 1 <= len(codes) <= 8 or len(set(codes)) != len(codes)
            or not all(re.fullmatch(r"[A-Z]-[0-9]{1,2}(?:-[0-9]{1,2})?", c) for c in codes)):
        return ()
    return codes


def spoken(code, lang):
    # X-83 and X-8-3 must not sound like the same menu option.
    sep = {"en": " dash ", "ko": " 하이픈 ", "vi": " gạch ngang "}[lang]
    return sep.join(" ".join(part) for part in code.split("-"))


def signature(pilot, lang, codes, selection, stamp):
    return pilot._proof(lang, "keypad", selection, stamp, "", list(enumerate(codes)))


def valid(pilot, lang, codes, selection, proof):
    if not re.fullmatch(r"[0-9]{1,16}\.[a-f0-9]{64}", proof):
        return False
    stamp = proof.split(".")[0]
    return (0 <= time.monotonic() - int(stamp) < 90 and hmac.compare_digest(
        proof, signature(pilot, lang, codes, selection, stamp)))


def menu(pilot, lang):
    codes = available(pilot)
    if not codes:
        return pilot.prompt(lang, "withhold"), {}
    copy = COPY[lang]
    text = " ".join([copy[1]] + [copy[2].format(number=i, code=spoken(c, lang)) for i, c in enumerate(codes, 1)])
    audio = pilot.speech(lang, text)
    nonce = secrets.token_hex(16)
    ticket = signature(pilot, lang, codes, nonce.encode("ascii"), str(int(time.monotonic())))
    return audio, {"X-Menu": nonce + "." + ticket}


def select(pilot, lang, selection, menu_token, proof):
    codes = available(pilot)
    nonce, _, ticket = menu_token.partition(".")
    if (not codes or not re.fullmatch("[a-f0-9]{32}", nonce)
            or not valid(pilot, lang, codes, nonce.encode("ascii"), ticket)
            or not re.fullmatch(rb"[1-8][12]", selection) or int(selection[:1]) > len(codes)):
        return pilot.fixed(lang, "withhold")
    code = codes[int(selection[:1]) - 1]
    digit = selection[1:].decode("ascii")
    bound = selection + menu_token.encode("ascii")
    if not proof:
        text = COPY[lang][5].format(code=spoken(code, lang), topic=COPY[lang][4][int(digit)-1])
        pilot.count("keypad_confirm")
        return pilot.speech(lang, text), {"X-Confirm": signature(
            pilot, lang, codes, bound, str(int(time.monotonic())))}
    if not valid(pilot, lang, codes, bound, proof):
        return pilot.fixed(lang, "withhold")
    started = time.monotonic()
    # Retain only opaque spent tickets until expiry. Concurrent calls cannot
    # reuse a confirmation, even for identical selections in the same second.
    with pilot.lock:
        used = {k: expiry for k, expiry in pilot.spent.items() if expiry > started}
        deny = nonce in used or len(used) >= 128
        if not deny:
            used[nonce] = int(ticket.split(".")[0]) + 90
        pilot.spent = used
    if deny:
        return pilot.fixed(lang, "withhold")
    if not pilot.busy.acquire(blocking=False):
        pilot.count("busy")
        return pilot.fixed(lang, "withhold")
    try:
        pilot.count("keypad_" + TOPICS[digit])
        result = pilot.core.ask_extension(code, TOPICS[digit], lang)
        if result.get("route") == "source_conflict":
            return pilot.conflict(lang)
        if (result.get("route") != "artemis" or result.get("language") != lang
                or result.get("status") not in ("answered", "partial") or not result.get("citations")):
            return pilot.fixed(lang, "withhold")
        return pilot.deliver(lang, result["answer"], {code}, started, require_code=True)
    except Exception:
        pilot.count("errors")
        return pilot.fixed(lang, "withhold")
    finally:
        pilot.busy.release()
