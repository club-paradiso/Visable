"""Conservative Korean fact polarity; kept in parity with enforcement-language.js.

Negated and planned events are not completed violations. This module does not
select legal provisions or infer administrative outcomes.
"""
import re

DENIED_MOVE = re.compile(r"(?:(?:이직|근무처\s*변경)(?:을|은|한|이)?|회사를?\s*옮긴)\s*(?:건|것은|게|사실이)?\s*(?:아닌|아니|아닙|아님)|(?:이직|근무처\s*변경)(?:을|은)?\s*(?:안\s*했|하지\s*않)")
NON_EVENT_PATTERNS = (
    DENIED_MOVE.pattern,
    r"[A-H]\s*-?\s*\d{1,2}(?:\s*-\s*\d{1,2})?\s*(?:가|이|는|은)?\s*(?:아니라|아닌|아니에요|아닙니다)",
    r"(?:불법체류|초과\s*체류|오버스테이)\s*(?:은|는|이|가)?\s*(?:아니\w*|아닙니다|안\s*했\w*|하지\s*않\w*)",
    r"체류기간(?:이|은)?\s*(?:아직\s*)?(?:안\s*지났\w*|지나지\s*않\w*|만료되지\s*않\w*)",
    r"(?:허가\s*없이|무허가로?)[^,.!?]{0,45}?(?:일한\s*적(?:은|이)?\s*없\w*|일하지\s*않\w*|근무하지\s*않\w*)",
    r"허가(?:를)?\s*안\s*받은\s*(?:건|것은)\s*아니\w*",
    r"(?:허가\s*없이|무허가로?)[^,.!?]{0,35}?(?:(?<![가-힣\d])일|근무|취업|알바)(?:을|를)?\s*할\s*(?:예정|계획|생각)\w*",
    r"(?:허가\s*없이|무허가로?)[^,.!?]{0,35}?(?:일하면|근무하면|알바하면|취업하면|일할\s*경우|근무할\s*경우)",
    r"체류기간(?:이|은)?[^,.!?]{0,15}?(?:만료되면|만료될\s*경우)",
)


def factual_text(text: str) -> str:
    for pattern in NON_EVENT_PATTERNS:
        text = re.sub(pattern, " ", text, flags=re.I)
    return text


_INVESTIGATION_EVENT = r"(?:사범\s*)?조사(?!표|서류|기관|업체|자료)|적발|단속(?![^,;.?!\n]{0,18}적발)|걸렸|출입국[^,;.?!\n]{0,12}?(?:연락|통보)"
_INVESTIGATION_OUTCOME = re.compile(r"(?:결과|처분|결정|결론|통지서|범칙금)(?=[은는이가을를도만\s]|$)")
_INVESTIGATION_COMPLETED = re.compile(r"^\s*(?:을|를|은|는|도|이|가)?\s*(?:(?:이미|벌써|어제|오늘|지난주|실제로|직접)\s*)*(?:받(?:은\s*적(?:은|이)?\s*있|았|앗|아|는\s*중|고\s*있|음)|(?:시작|개시|진행)\s*(?:이|은|는)?\s*(?:됐|됏|됬|되었|된|됨|했|함|하고\s*있|중)|중(?:[이에입요]|\s|$)|(?:됐|됏|됬|되었|된|됨|당했|당함|받았|받음)|(?:에서|에)?\s*걸렸)")


_NEGATION_MODIFIER = r"(?:아직|전혀|아예|하나도|딱히|별로|여태(?:껏)?|지금까지|한\s*번도|단\s*한\s*번도)"
_DENIAL_PATTERNS = (
    re.compile(r"안\s*(?:했|받|하|시작|됐|됏|됬|됨|된|왓|왔|이뤄|이루어|진행)|못\s*(?:했|받)|(?:하지|받지|오지|되지|시작하지|진행하지)\s*(?:않|못|안)"),
    re.compile(rf"적(?:은|이|도)?(?:\s*{_NEGATION_MODIFIER})*\s*(?:없|업[서써])"),
    re.compile(rf"^(?:\s*(?:연락|통보|전화|문자|사실|이력|경험|을|를|은|는|도|이|가|{_NEGATION_MODIFIER}))*\s*(?:없|업[서써])"),
    re.compile(rf"(?:시작\s*된|개시\s*된|진행\s*된|이뤄진|이루어진|받은|걸린|당한|된|한|온)\s*(?:게|것|건|일|바|사실)(?:이|가|은|는|도)?(?:\s*{_NEGATION_MODIFIER})*\s*(?:없|업[서써]|아니|아닙|아님)"),
)


_DISCLOSURE_EVENT = r"자진\s*(?:신고|출석|출국|방문)|스스로\s*(?:신고|출석|방문)|(?:먼저|스스로)\s*출입국(?:관서|사무소|청)?에\s*(?:(?:직접|전화로|방문해서)\s*)?(?:신고|알렸)|출입국(?:관서|사무소|청)?에\s*(?:제가\s*)?(?:먼저|스스로)\s*(?:신고|알렸)|(?:적발|단속)(?:되기)?\s*전에\s*(?:제가\s*)?먼저\s*신고"
_DISCLOSURE_COMPLETED = re.compile(r"^\s*(?:를|을|는|은|도|만)?\s*(?:(?:이미|직접|어제|오늘|먼저|바로|다|접수까지)\s*)*(?:했|하였|함|마쳤|완료|끝났|접수됐|접수했|다녀왔|드렸|한\s*(?:뒤|후|상태)|후(?:에|\s|$))")


def event_value(text: str, event: str, *, investigation: bool = False) -> bool | None:
    """Return stated polarity. Plans, unresolved mentions and conflicts stay unknown."""
    values = []
    for clause in re.split(r"[,;!。！\n]|(?<=[?？])|(?<=[가-힣])\.|(?<=[았었했됐렸였없있])(?:고|는데)|지만|그러나|그런데|다만", text):
        match = re.search(event, clause)
        if not match:
            continue
        context = clause[:match.start()]
        clause = clause[match.end():]
        if event == _DISCLOSURE_EVENT and re.search(r"(?:친구|동료|지인|사장|남편|아내|부모|가족|자녀|자식|대리인|다른\s*사람)(?:은|는|이|가)\s*(?:(?!저는|제가|나는|내가).)*$", context):
            continue
        if investigation:
            if re.search(r"(?:(?:과거|예전|이전|지난번)(?:에도|에는|엔|에)?|(?<![가-힣])전에)\s*(?:딱\s*)?(?:(?:\d+|[한두세])\s*(?:회|번)\s*)?$", context):
                continue
            if re.search(r"(?:친구|동료|지인|사장|남편|아내|부모|가족|다른\s*사람)(?:은|는|이|가)(?:(?!저는|제가|나는|내가).)*$", context):
                continue
            if match[0] == "걸렸" and re.search(r"(?:시간|분|초|일|주|달|개월|년|오래|며칠|하루|이틀|사흘|나흘|닷새|엿새|이레|여드레|아흐레|열흘|보름)(?:이|가)?\s*$", context):
                continue
            clause = _INVESTIGATION_OUTCOME.split(clause, maxsplit=1)[0]
        if event == _DISCLOSURE_EVENT:
            clause = re.sub(r"^\s*(?:를\s*)?하려다가?\s*(?=못\s*했)", "", clause)
        if re.search(r"예정|계획|생각|하려|할까|하면|되면|해야|해도|할지|[할될]\s*경우|받을|했나요|했는지|여부|받았나요|할\s*건|될까|될지|하나요|받으면|하고\s*싶|하러\s*갈|할\s*수|[?？]|모르|모릅|몰라|불확실|없(?:지|진)\s*않|확인\s*(?:중|전|이\s*안)|기억(?:이|은)?\s*안|같아|듯(?:해|합|하|요)|(?:라|다)고\s*(?:들었|하던데)|대요|래요", clause):
            continue
        if re.search(r"^\s*(?:을|를|은|는|도|이|가)?\s*(?:(?:아직|이제)\s*)?(?:되기|받기|시작(?:되기)?)?\s*전(?:에|이|이라|입|[ ,.]|$)|(?:시작|개시)\s*전(?:에|이|이라|입|\s|$)", clause):
            continue
        if any(pattern.search(clause) for pattern in _DENIAL_PATTERNS):
            values.append(False)
        elif event == _DISCLOSURE_EVENT:
            if match[0].endswith("알렸") or _DISCLOSURE_COMPLETED.search(clause):
                values.append(True)
        elif not investigation or match[0] == "걸렸" or _INVESTIGATION_COMPLETED.search(clause):
            values.append(True)
    return values[0] if values and all(v == values[0] for v in values) else None


def investigation_value(text: str) -> bool | None:
    """Require evidence of a start, rather than a mention, appointment or outcome."""
    return event_value(text, _INVESTIGATION_EVENT, investigation=True)


def disclosure_value(text: str) -> bool | None:
    """A visit, a plan or a question alone does not establish disclosure."""
    own_report = re.sub(
        r"(?:친구|동료|지인)(?:가|이|는|은)\s*(?:먼저\s*출입국(?:관서|사무소|청)?에\s*신고|자진\s*신고)(?:를)?\s*했(?:어요|습니다|고|지만)[.,\s]*(?:저는|나는)\s*(?=(?:아직\s*)?(?:안|못)\s*했)",
        " 저는 자진신고 ", text,
    )
    return event_value(own_report, _DISCLOSURE_EVENT)


def prior_count(text: str):
    """A first visit or application does not establish a first violation."""
    history = re.sub(r"(?:방문|입국|신청|연장|알바|근무|취업|상담|신고|출입국\s*(?:사무소|관서|청)|한국에?\s*(?:온|오는)\s*(?:건|것))(?:이|가|은|는)?\s*(?:이번이\s*)?처음|(?:이번이\s*)?처음(?:으로)?\s*(?:방문|입국|신청|한국|연장|상담|알바|근무|취업|신고)", " ", text)
    counts = set()
    spoken = {"한": 1, "두": 2, "세": 3}
    for clause in re.split(r"[,;!。！\n]|(?<=[?？])|(?<=[가-힣])\.|(?<=[았었했됐렸였없있])(?:고|는데)|지만|그러나|그런데|다만|(?<=[a-zA-Z])\.|(?<=아니)고|(?<=인)데\s*(?=범칙금|벌금|과태료|얼마)", history):
        if re.search(r"(?:친구|동료|지인|사장|가족|다른\s*사람)(?:은|는|이|가)(?:(?!저는|제가|나는|내가).)*$", clause):
            continue
        if re.search(r"[?？]|모르|모릅|몰라|모름|불확실|기억.{0,6}(?:안|않|없)|(?:인|했는|됐는|되었는|있는|없는)지|인가요|했나요|일까|이라면|이면|라면|한다면|일\s*경우|(?:것|거|인|듯)\s*같|듯(?:해|합|하|요)|(?:라|다)고\s*(?:들었|하던데)|대요|래요|같아|없나요|없을까|없(?:지|진)\s*않", clause):
            continue
        if re.fullmatch(r"\s*(?:(?:this is |it is |it's )?my )?first (?:offen[cs]e|violation)\s*\.?\s*", clause, re.I):
            counts.add(0)
        denied = re.search(r"(?:처음|초범|첫\s*위반|(?:두|세)\s*번째\s*위반)(?:은|이|도)?\s*(?:아니|아닙|아닌|아님)", clause)
        if not denied and re.search(r"처음(?:이고|입니다|이에요|이예요|이에여|걸렸)|처음\s+걸렸|이번이\s*처음|초범|첫\s*(?:번째\s*)?(?:위반|적발)|(?:위반|적발)(?:은|이)?\s*처음|(?:전력|위반\s*(?:이력|전력|기록|경험|경력)|위반\s*한\s*적|(?:처벌|처분)\s*받은\s*적)(?:은|이|도)?\s*(?:한\s*번도|전혀|아예)?\s*(?:없|0회)", clause):
            counts.add(0)
        if re.search(r"(?:회|번|위반|적발|처분).{0,12}(?:한\s*건|된\s*건|사실이|적이|한\s*것은|된\s*것은)?\s*(?:아니|아닌|아닙|아님|않았|없었)", clause):
            continue
        for n in re.findall(r"(?:(?:(?:과거|예전|이전|지난번)(?:에도|에는|엔|에)?|(?<![가-힣])전에)\s*(?:딱\s*)?(?=(?:\d+|[한두세])\s*(?:회|번)\s*(?:위반|적발|처분|걸렸))|(?:위반(?:한\s*적|\s*전력|\s*이력)?|전력)(?:은|이)?\s*)(\d+|[한두세])\s*(?:회|번)(?!도|째|\s*(?:방문|연장|신청|입국|출국|상담))", clause):
            counts.add(spoken[n] if n in spoken else int(n))
        if not denied:
            counts.update(spoken[w] - 1 for w in re.findall(r"(두|세)\s*번째\s*위반", clause))
    return next(iter(counts)) if len(counts) == 1 else None


def without_birth_dates(text: str) -> str:
    return re.sub(
        r"(?:생년월일|출생일)\s*[:：]?\s*\d{4}[-./년]\s*\d{1,2}[-./월]\s*\d{1,2}일?"
        r"|(?<!\d)\d{2,4}\s*(?:[./-]\d{1,2}[./-]\d{1,2}|년(?:\s*\d{1,2}월\s*\d{1,2}일)?)\s*(?:출생|생(?!활|계|각))",
        " ", text,
    )


_DAY_WORDS = {"하루": 1, "이틀": 2, "사흘": 3, "나흘": 4, "닷새": 5, "엿새": 6, "이레": 7,
              "여드레": 8, "아흐레": 9, "열흘": 10, "보름": 15, "스무날": 20, "일주일": 7}
_COUNTS = {"한": 1, "두": 2, "세": 3, "석": 3, "네": 4, "넉": 4, "다섯": 5, "여섯": 6,
           "일곱": 7, "여덟": 8, "아홉": 9, "열": 10, "열한": 11, "열두": 12, "열세": 13, "열네": 14}


def relevant_duration_text(text: str) -> str:
    """Mirror the browser's enforcement-intake.js, leaving the original facts intact."""
    text = re.sub(r"(\d+)\s+주", r"\1주", without_birth_dates(text))
    text = re.sub(r"(?:\d+|[한두세네다섯여섯일곱여덟아홉열스물]{1,4})\s*(?:년|개월|달|일|주)(?:이|가)?\s*아니라\s*(?=\d+\s*(?:년|개월|달|일|주))", " ", text)
    text = re.sub(r"(?:매주|주당|일주일에|한\s*주에|(?<!\d)주)\s*[1-7]\s*일(?:씩)?", " ", text)
    text = re.sub(r"하루\s*(?:급여|수당|일당|시급|임금)|(?:하루에?|일주일에|한\s*달에)\s*\d+(?:\.\d+)?\s*시간", " ", text)
    text = re.sub(r"(?:(?<![가-힣])|(?<=된지|난지)|(?<=만료후))(?:" + "|".join(_DAY_WORDS) + r")(?!에|마다|치|씩)",
                  lambda m: str(_DAY_WORDS[m[0]]) + "일", text)
    text = re.sub(r"(?<![열물른흔쉰순일])((?:열)?(?:한|두|세|네)|석|넉|다섯|여섯|일곱|여덟|아홉|열)\s*(개월|달|주)(?!일?에|마다|씩|민|소|말|택|변)(?:일|간)?",
                  lambda m: str(_COUNTS[m[1]]) + m[2], text)
    text = re.sub(r"(?:서류|증명서|여권)\s*(?:발급|준비|처리)(?:에|이|은|하는\s*데)?\s*\d+\s*(?:일|주|달|개월)(?:이|가)?\s*(?:걸렸|소요)", r" ", text)
    background = r"(?<!\d)\d+\s*(?:년|개월|달|주|일)(?:\s*(?:하고\s*)?\d+\s*(?:년|개월|달|주|일)){0,2}(?:\s*반)?"
    text = re.sub(r"(?:입국(?:한)?|거주한|한국에?\s*(?:온|들어온|산)|이사한|입원한|입소한)\s*지\s*(?:약\s*)?" + background, " ", text)
    text = re.sub(background + r"\s*(?:간|동안|째)?\s*(?=살았|살고|거주했|거주하|거주\s*중|합법적으로\s*체류|입원|입소|치료|요양|재학)", " ", text)
    text = re.sub(r"(?:입원|입소|치료|요양|재학|국내\s*거주)\s*(?:기간)?\s*(?:이|은|:)?\s*" + background, " ", text)
    text = re.sub(r"(\d+)\s*(개월|달)\s*반(?=$|[ .,!?]|이|입|을|쯤|정도|동안|째|지났|됐|초과)", r"\1\2 15일", text)
    text = re.sub(r"\d+\s*(?:일|주|년)\s*반(?=$|[ .,!?]|이|입|을|쯤|정도|동안|째|지났|됐|초과)", r"0일", text)
    text = re.sub(r"비자\s*만료\s*후\s*(\d+\s*일)(?=[^.!?\d]{0,18}[.!?,]\s*(?:허가된\s*)?체류기간(?:도|을|이)?\s*\1\s*(?:넘|초과|지났))", r" ", text)
    return re.sub(r"\d+\s*(?:년|개월|달|주|일)\s*전(?!\s*부터)", " ", text)
