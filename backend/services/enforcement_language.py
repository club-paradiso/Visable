"""Conservative Korean fact polarity; kept in parity with enforcement-language.js.

Negated and planned events are not completed violations. This module does not
select legal provisions or infer administrative outcomes.
"""
import re

NON_EVENT_PATTERNS = (
    r"[A-H]\s*-?\s*\d{1,2}(?:\s*-\s*\d{1,2})?\s*(?:가|이|는|은)?\s*(?:아니라|아닌|아니에요|아닙니다)",
    r"(?:불법체류|초과\s*체류|오버스테이)\s*(?:은|는|이|가)?\s*(?:아니\w*|아닙니다|안\s*했\w*|하지\s*않\w*)",
    r"체류기간(?:이|은)?\s*(?:아직\s*)?(?:안\s*지났\w*|지나지\s*않\w*|만료되지\s*않\w*)",
    r"(?:허가\s*없이|무허가로?)[^,.!?]{0,45}?(?:일한\s*적(?:은|이)?\s*없\w*|일하지\s*않\w*|근무하지\s*않\w*)",
    r"허가(?:를)?\s*안\s*받은\s*(?:건|것은)\s*아니\w*",
    r"(?:허가\s*없이|무허가로?)[^,.!?]{0,35}?(?:일할|근무할|취업할)\s*(?:예정|계획|생각)\w*",
    r"(?:허가\s*없이|무허가로?)[^,.!?]{0,35}?(?:일하면|근무하면|알바하면|취업하면|일할\s*경우|근무할\s*경우)",
    r"체류기간(?:이|은)?[^,.!?]{0,15}?(?:만료되면|만료될\s*경우)",
)


def factual_text(text: str) -> str:
    for pattern in NON_EVENT_PATTERNS:
        text = re.sub(pattern, " ", text, flags=re.I)
    return text


def event_value(text: str, event: str):
    """True for stated events, False for explicit denials, None for plans/unknown.

    Contradictory statements stay unknown rather than selecting the last match.
    """
    values = []
    for clause in re.split(r"[,;!?。！？\n]|(?<=[가-힣])\.|(?<=[았었했])(?:고|는데)|지만|그러나", text):
        match = re.search(event, clause)
        if not match:
            continue
        clause = clause[match.end():]
        if re.search(r"예정|계획|생각|하려|할까|하면|되면|해야|해도|할지|[할될]\s*경우|받을|했나요|했는지|여부|받았나요|할\s*건|될까|될지|하나요|받으면|하고\s*싶|하러\s*갈|할\s*수", clause):
            continue
        if re.search(r"^\s*(?:되기|받기|을\s*받기|시작(?:되기)?)?\s*전(?:에|이|이라|입|[ ,.]|$)", clause):
            continue
        denied = (
            re.search(r"안\s*(?:했|받|하|시작|됐|왔)|못\s*(?:했|받)|(?:하지|받지|오지|되지)\s*(?:않|못)|적(?:은|이|도)?\s*없", clause)
            or re.search(r"^(?:\s*(?:연락|통보|전화|사실|이력|경험|을|를|은|는|도|이|가|아직|전혀))*\s*없", clause)
            or re.search(r"(?:시작된|진행된|이뤄진|이루어진|받은|걸린|당한|된|한|온)\s*(?:게|것|건|일|바|사실)(?:이|은|도)?\s*(?:없|아니|아닙|아님)", clause)
        )
        values.append(not denied)
    return values[0] if values and all(v == values[0] for v in values) else None


def prior_count(text: str):
    """A first visit or application does not establish a first violation."""
    history = re.sub(r"(?:방문|입국|신청|연장|알바|근무|취업|상담|신고)(?:이|가|은|는)?\s*(?:이번이\s*)?처음|(?:이번이\s*)?처음(?:으로)?\s*(?:방문|입국|신청|한국|연장|상담|알바|근무|취업|신고)", " ", text)
    first = re.search(r"처음(?:이고|입니다|이에요|이예요|이에여)|이번이\s*처음|초범|첫\s*(?:위반|적발)|(?:전력|위반\s*(?:이력|전력)|위반한\s*적|걸린\s*적|처벌\s*받은\s*적)(?:은|이|도)?\s*(?:없|0회)", history)
    counts = {int(n) for n in re.findall(r"(?:(?:과거|이전)(?:에)?\s*(?=\d+\s*(?:회|번)\s*(?:위반|적발|처분))|(?:위반(?:한\s*적|\s*전력|\s*이력)?|전력)(?:은|이)?\s*)(\d+)\s*(?:회|번)(?!\s*(?:방문|연장|신청|입국|출국|상담))", history)}
    if first:
        counts.add(0)
    if 0 in counts and re.search(r"(?:처음|초범|첫\s*위반)(?:은|이|도)?\s*(?:아니|아닙|아닌|아님)", history):
        return None
    return next(iter(counts)) if len(counts) == 1 else None


def without_birth_dates(text: str) -> str:
    return re.sub(
        r"(?:생년월일|출생일)\s*[:：]?\s*\d{4}[-./년]\s*\d{1,2}[-./월]\s*\d{1,2}일?"
        r"|(?<!\d)\d{2,4}\s*(?:[./-]\d{1,2}[./-]\d{1,2}|년(?:\s*\d{1,2}월\s*\d{1,2}일)?)\s*(?:출생|생(?!활|계|각))",
        " ", text,
    )


_DAY_WORDS = {"하루": 1, "이틀": 2, "사흘": 3, "나흘": 4, "닷새": 5, "엿새": 6, "이레": 7,
              "여드레": 8, "아흐레": 9, "열흘": 10, "보름": 15, "스무날": 20, "일주일": 7}
_COUNTS = {"한": 1, "두": 2, "세": 3, "석": 3, "네": 4, "넉": 4}


def relevant_duration_text(text: str) -> str:
    """Mirror the browser's enforcement-intake.js, leaving the original facts intact."""
    text = re.sub(r"(\d+)\s+주", r"\1주", without_birth_dates(text))
    text = re.sub(r"(?:매주|주당|일주일에|한\s*주에|(?<!\d)주)\s*[1-7]\s*일(?:씩)?", " ", text)
    text = re.sub(r"(?:하루|일주일|한\s*달)에\s*\d+\s*시간", " ", text)
    text = re.sub(r"(?:(?<![가-힣])|(?<=된지|난지)|(?<=만료후))(?:" + "|".join(_DAY_WORDS) + r")(?!에|마다|치|씩)",
                  lambda m: str(_DAY_WORDS[m[0]]) + "일", text)
    text = re.sub(r"(한|두|세|석|네|넉)\s*(개월|달|주)(?!일?에|마다|씩|민|소|말|택|변)(?:일|간)?",
                  lambda m: str(_COUNTS[m[1]]) + m[2], text)
    text = re.sub(r"(?:입국(?:한)?|거주한|한국에?\s*(?:온|들어온|산)|이사한|입원한|입소한)\s*지\s*(?:약\s*)?\d+\s*(?:년(?:\s*\d+\s*개월)?|개월|달|주|일)", " ", text)
    text = re.sub(r"\d+\s*(?:년|개월|달|주|일)\s*(?:간|동안|째)?\s*(?=살았|살고|거주했|거주하|거주\s*중|합법적으로\s*체류|입원|입소|치료|요양|재학)", " ", text)
    text = re.sub(r"(?:입원|입소|치료|요양|재학|국내\s*거주)\s*(?:기간)?\s*(?:이|은|:)?\s*\d+\s*(?:년|개월|달|주|일)", " ", text)
    return re.sub(r"\d+\s*(?:년|개월|달|주|일)\s*전(?!\s*부터)", " ", text)
