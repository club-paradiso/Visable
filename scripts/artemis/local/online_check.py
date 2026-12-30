"""Two synthetic auto questions. A checklist, repair or different model never counts."""
import json
import urllib.request
import urllib.error

URL = 'https://web-production-14f9a.up.railway.app/api/ask'
CASES = (
    ('artemis', 'fast', 'google/gemma-4-26b-a4b-it:free', 'D-2 체류기간 연장 시 필요한 서류 목록을 안내해 주세요.'),
    ('athena', 'basic', 'google/gemma-4-31b-it:free', 'D-2 체류자격 외 활동으로 시간제취업을 할 때 사전 허가와 서류 요건을 알려주세요.'),
)
FLAGS = ('provider_unavailable', 'llm_unavailable', 'provider_family_fallback_used',
         'deterministic_fallback_answer_used', 'model_answer_repaired_by_deterministic_synthesis')


def check(row, role, mode, expected):
    actual = row.get('final_model') or row.get('model')
    verified = (row.get('answer_agent') == role and row.get('answer_mode') == mode
                and row.get('answer_mode_requested') == 'auto'
                and row.get('answer_mode_auto_escalated') is (mode == 'basic')
                and actual == expected and bool((row.get('answer') or '').strip())
                and all(row.get(flag) is False for flag in FLAGS))
    return dict(role=role, agent=row.get('answer_agent'), mode=row.get('answer_mode'),
                model=actual, verified=verified, fallback=row.get('fallback_answer_kind'),
                flags={flag:row.get(flag) for flag in FLAGS})


def run():
    ok = True
    for role, mode, expected, question in CASES:
        body = dict(question=question, visa_code='D-2', answer_mode='auto',
                    history=[], diagnostics=True, consent=True, stream=False, lang='ko')
        req = urllib.request.Request(URL, data=json.dumps(body, ensure_ascii=False).encode(),
                                     headers={'Content-Type':'application/json'})
        try:
            with urllib.request.urlopen(req, timeout=75) as response:
                row = check(json.load(response), role, mode, expected)
                print(json.dumps(dict(status=response.status, **row)), flush=True)
                ok &= row['verified']
        except (OSError, ValueError, TypeError, AttributeError) as exc:
            print(json.dumps(dict(role=role, verified=False, error=type(exc).__name__)))
            ok = False
    return 0 if ok else 1


if __name__ == '__main__':
    raise SystemExit(run())
