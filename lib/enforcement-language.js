'use strict';
// Fact-polarity parity with backend/services/enforcement_language.py.
const NON_EVENT_PATTERNS = [
  /[A-H]\s*-?\s*\d{1,2}(?:\s*-\s*\d{1,2})?\s*(?:가|이|는|은)?\s*(?:아니라|아닌|아니에요|아닙니다)/gi,
  /(?:불법체류|초과\s*체류|오버스테이)\s*(?:은|는|이|가)?\s*(?:아니[가-힣]*|아닙니다|안\s*했[가-힣]*|하지\s*않[가-힣]*)/gi,
  /체류기간(?:이|은)?\s*(?:아직\s*)?(?:안\s*지났[가-힣]*|지나지\s*않[가-힣]*|만료되지\s*않[가-힣]*)/gi,
  /(?:허가\s*없이|무허가로?)[^,.!?]{0,45}?(?:일한\s*적(?:은|이)?\s*없[가-힣]*|일하지\s*않[가-힣]*|근무하지\s*않[가-힣]*)/gi,
  /허가(?:를)?\s*안\s*받은\s*(?:건|것은)\s*아니[가-힣]*/gi,
  /(?:허가\s*없이|무허가로?)[^,.!?]{0,35}?(?:일할|근무할|취업할)\s*(?:예정|계획|생각)[가-힣]*/gi,
  /(?:허가\s*없이|무허가로?)[^,.!?]{0,35}?(?:일하면|근무하면|알바하면|취업하면|일할\s*경우|근무할\s*경우)/gi,
  /체류기간(?:이|은)?[^,.!?]{0,15}?(?:만료되면|만료될\s*경우)/gi,
];
function factualText(text) {
  for (const pattern of NON_EVENT_PATTERNS) text = text.replace(pattern, ' ');
  return text;
}
function eventValue(text, event) {
  const values = [];
  for (let clause of text.split(/[,;!?。！？\n]|(?<=[가-힣])\.|(?<=[았었했])(?:고|는데)|지만|그러나/)) {
    const match = clause.match(event);
    if (!match) continue;
    clause = clause.slice(match.index + match[0].length);
    if (/예정|계획|생각|하려|할까|하면|되면|해야|해도|할지|[할될]\s*경우|받을|했나요|했는지|여부|받았나요|할\s*건|될까|될지|하나요|받으면|하고\s*싶|하러\s*갈|할\s*수/.test(clause)) continue;
    if (/^\s*(?:되기|받기|을\s*받기|시작(?:되기)?)?\s*전(?:에|이|이라|입|[ ,.]|$)/.test(clause)) continue;
    // "아직 시작된 게 없다" denies the event. A pending decision after
    // "조사를 받았는데" must not negate the investigation.
    const denied = /안\s*(?:했|받|하|시작|됐|왔)|못\s*(?:했|받)|(?:하지|받지|오지|되지)\s*(?:않|못)|적(?:은|이|도)?\s*없/.test(clause)
      || /^(?:\s*(?:연락|통보|전화|사실|이력|경험|을|를|은|는|도|이|가|아직|전혀))*\s*없/.test(clause)
      || /(?:시작된|진행된|이뤄진|이루어진|받은|걸린|당한|된|한|온)\s*(?:게|것|건|일|바|사실)(?:이|은|도)?\s*(?:없|아니|아닙|아님)/.test(clause);
    values.push(!denied);
  }
  return values.length && values.every((v) => v === values[0]) ? values[0] : null;
}

// A first visit or application does not establish a first violation.
function priorCount(text) {
  const history = text.replace(/(?:방문|입국|신청|연장|알바|근무|취업|상담|신고)(?:이|가|은|는)?\s*(?:이번이\s*)?처음|(?:이번이\s*)?처음(?:으로)?\s*(?:방문|입국|신청|한국|연장|상담|알바|근무|취업|신고)/g, ' ');
  const first = /처음(?:이고|입니다|이에요|이예요|이에여)|이번이\s*처음|초범|첫\s*(?:위반|적발)|(?:전력|위반\s*(?:이력|전력)|위반한\s*적|걸린\s*적|처벌\s*받은\s*적)(?:은|이|도)?\s*(?:없|0회)/.test(history);
  const counts = new Set([...history.matchAll(/(?:(?:과거|이전)(?:에)?\s*(?=\d+\s*(?:회|번)\s*(?:위반|적발|처분))|(?:위반(?:한\s*적|\s*전력|\s*이력)?|전력)(?:은|이)?\s*)(\d+)\s*(?:회|번)(?!\s*(?:방문|연장|신청|입국|출국|상담))/g)].map(m => Number(m[1])));
  if (first) counts.add(0);
  if (counts.has(0) && /(?:처음|초범|첫\s*위반)(?:은|이|도)?\s*(?:아니|아닙|아닌|아님)/.test(history)) return null;
  return counts.size === 1 ? [...counts][0] : null;
}
module.exports = { factualText, eventValue, priorCount };
