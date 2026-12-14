// New Home only. Every translated key is an entire Korean guide sentence.
// The source registry, path identifiers, decisions, dates and answer values
// are never merged into this map. Fail back to the built-in edition.
(function (root) {
  'use strict';
  const languages = new Set('zh-CN zh-TW ja vi tl id ru fr es ar de tr uk'.split(' '));
  const cache = new Map();
  const pending = new Map();

  const tokens = (s) => (s.match(/\d+|\{\w+\}|KIIP/gi) || []).sort().join(' ');

  function valid(value) {
    return (
      typeof value === 'string' &&
      value.length <= 820 &&
      value.trim() &&
      !/[<>\p{Cc}\u200c-\u200f\u202a-\u202e\u2066-\u2069]/u.test(value.replace(/\n/g, ' '))
    );
  }

  function lookup(labels, source) {
    if (typeof source === 'string') return labels.get(source);
    if (Array.isArray(source)) {
      const items = source.map((label) => labels.get(label));
      // Always preserve the identity, order and number of evidence groups.
      if (items.every(Boolean)) return items;
    }
  }

  async function request(language, signal) {
    const response = await fetch('data/i18n/nationality/' + language + '.json', {
      mode: 'same-origin',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal,
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (
      data?.version !== 1 ||
      data.language !== language ||
      !data.labels ||
      typeof data.labels !== 'object' ||
      Array.isArray(data.labels)
    )
      return null;
    const labels = new Map(Object.entries(data.labels));
    // zh-CN fills only missing entries. All other packs cover the full
    // guide. A truncated pack must not mark a Korean sheet as translated.
    if (labels.size < (language === 'zh-CN' ? 166 : 523)) return null;
    for (const [source, value] of labels) {
      if (!valid(value) || !valid(source)) return null;
      if (tokens(value) !== tokens(source)) return null;
    }
    return (source) => lookup(labels, source);
  }

  async function load(language) {
    const controller = root.AbortController && new root.AbortController();
    let timer;
    const limit = new Promise((resolve) => {
      timer = setTimeout(() => {
        resolve(null);
        controller?.abort();
      }, 4500);
    });
    try {
      const find = await Promise.race([request(language, controller?.signal), limit]);
      if (find) cache.set(language, find);
      return find;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  function prepare(language) {
    if (!languages.has(language)) return null;
    if (cache.has(language)) return cache.get(language);
    if (!pending.has(language))
      pending.set(
        language,
        load(language).finally(() => pending.delete(language)),
      );
    return pending.get(language);
  }

  // Supplement the June orientation guide with an explicitly dated edition.
  // These notes have no access to answers, dates, eligibility or task state.
  // Nationality Act, law ID 001435, MST 286415. See docs/simplicity/SOURCES.md.
  const scope = {
    act: {
      ko: '국적법',
      en: 'Nationality Act',
      'zh-CN': '国籍法',
    },
    parentage: {
      ko: '혼인만으로 대한민국 국적을 자동 취득하지 않습니다. 한국 국민과 혼인한 외국인의 간이귀화에는 심사와 허가가 필요합니다. 인지에 의한 취득은 별도 요건을 갖춰 신고하는 절차입니다.',
      en: 'Marriage alone does not confer Korean nationality. Simplified naturalization for a spouse of a Korean citizen requires review and permission. Acquisition by acknowledgment of parentage involves separate conditions and a declaration.',
      'zh-CN':
        '结婚不会自动取得韩国国籍。韩国公民的配偶申请简易归化须经审查和许可。通过认领取得国籍须另行满足条件并申报。',
    },
    family: {
      ko: '부모가 한국 국적을 가졌던 시점과 입양 당시 나이에 따라 확인할 조문이 다릅니다. 먼저 본인의 한국 국적 보유 여부와 당시 적용 법령을 확인하세요.',
      en: 'Which articles to check depends on when a parent held Korean nationality and the age at adoption. First check whether you hold Korean nationality and which law applied at the time.',
      'zh-CN':
        '应核对的条款取决于父母持有韩国国籍的时间及被收养时的年龄。请先确认本人是否有韩国国籍以及当时适用的法规。',
    },
    ordinary: {
      ko: '일반귀화에는 대한민국에서 영주할 수 있는 체류자격이 필요합니다. 간이귀화와 특별귀화는 별도 조항을 확인하세요.',
      en: 'General naturalization requires a status permitting permanent residence in Korea. Check the separate provisions for simplified and special naturalization.',
      'zh-CN': '一般归化要求具备可在韩国永久居留的资格。简易归化和特别归化请另查相应条款。',
    },
    oath: {
      ko: '귀화·국적회복은 원칙적으로 허가 후 국민선서를 하고 증서를 받을 때 국적을 취득합니다. 선서 면제 예외를 확인하세요. 관보 고시는 취득·상실 사실을 알리는 절차입니다.',
      en: 'For naturalization or restoration, nationality is normally acquired on taking the oath and receiving the certificate after approval. Check for exceptions to the oath. The official gazette announces acquisitions and losses.',
      'zh-CN':
        '归化或恢复国籍通常在获批后宣誓并领取证书时取得国籍。请核实例外免誓情形。官报用于公告取得或丧失国籍的事实。',
    },
    foreign: {
      ko: '한국 국적 취득 시 외국 국적이 있으면 원칙적으로 취득일부터 1년 내 외국 국적을 포기해야 합니다. 제10조 제2항 대상자는 같은 기간 안에 불행사서약을 선택할 수 있습니다. 미이행 시 한국 국적을 상실하므로 관할기관에 확인하세요.',
      en: 'If you hold foreign nationality when acquiring Korean nationality, you generally must renounce the foreign nationality within 1 year of acquisition. People covered by Article 10(2) may instead pledge non-exercise in Korea within that period. Noncompliance entails loss of Korean nationality. Check with the competent office.',
      'zh-CN':
        '取得韩国国籍时仍有外国国籍，原则上须自取得韩国国籍之日起1年内放弃外国国籍。符合第10条第2款者可在同一期限内选择宣誓在韩国不行使外国国籍。未履行将丧失韩国国籍，请向主管机关确认。',
    },
    retention: {
      ko: '한국 국민이 자진해 외국 국적을 취득하면 그때 한국 국적을 상실합니다. 제15조 제2항의 경우에는 외국 국적 취득 시부터 6개월 내에 보유 의사를 신고하지 않으면 취득 시로 소급해 상실한 것으로 봅니다. 본인 사례를 관할기관에 확인하세요.',
      en: 'A Korean citizen who voluntarily acquires a foreign nationality loses Korean nationality at that time. In the cases under Article 15(2), failure to declare intent to retain it within 6 months of acquiring the foreign nationality results in loss retroactive to that acquisition. Check your case with the competent office.',
      'zh-CN':
        '韩国公民自愿取得外国国籍时即丧失韩国国籍。第15条第2款所列情形中，若未在取得外国国籍时起6个月内申报保留意愿，视为自取得外国国籍时起丧失韩国国籍。请向主管机关确认个人情况。',
    },
  };
  const articles = new Map([
    ['general', [scope.ordinary, '5', '6', '7']],
    ['marriage', [scope.parentage, '3', '4', '6']],
    ['family', [scope.family, '2', '6', '7', '20']],
    ['special', [null, '7']],
    ['restoration', [scope.oath, '9', '17']],
    ['determination', [null, '20']],
    ['acquisition', [scope.parentage, '3', '4', '6']],
    ['choice', [null, '12', '13']],
    ['loss', [scope.retention, '15', '16']],
    ['renunciation', [null, '14', '14-2']],
    ['retention', [scope.retention, '15']],
    ['dual', [null, '11-2', '12', '13']],
    ['pledge', [scope.foreign, '10']],
    ['eligibility-review', [null, '4', '5', '6', '7']],
    ['after', [scope.oath, '4', '9', '17']],
  ]);
  const groups = new Map([
    ['naturalization-general', 'general'],
    ['naturalization-simplified', 'marriage'],
    ['naturalization-special', 'special'],
    ['talent', 'special'],
    ['gazette', 'after'],
    ['foreign-nat', 'pledge'],
  ]);

  // Some short article addresses did not reliably open the law text.
  // Offer the versioned official link independently of this optional reader.
  // Load the same public file for every topic, with no question data.
  const official = 'https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=286415';
  const actPath = 'data/nationality-act-286415.json';
  const actDigest = 'd2f5e472d12c00e90e38d5a8dd209312aeeed70cf3c87a1c3417b551677031d8';
  let lawRequest;
  let disclosureId = 0;

  async function loadArticles() {
    const controller = new root.AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const response = await fetch(actPath, {
        mode: 'same-origin',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('Edition unavailable');
      const bytes = await response.arrayBuffer();
      const hash = await root.crypto.subtle.digest('SHA-256', bytes);
      const digest = Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
      if (digest !== actDigest) throw new Error('Unrecognized edition');
      return JSON.parse(new TextDecoder().decode(bytes)).articles;
    } finally {
      clearTimeout(timer);
    }
  }

  function articleName(number) {
    const [main, sub] = number.split('-');
    return '제' + main + '조' + (sub ? '의' + sub : '');
  }

  function articleControls(note, numbers, locale) {
    const supported = root.crypto?.subtle?.digest && root.TextDecoder && root.AbortController;
    if (!supported) {
      const references = document.createElement('span');
      references.lang = 'ko';
      references.dir = 'ltr';
      references.className = 'nh-law-numbers';
      references.textContent = numbers.map(articleName).join(' · ');
      note.append(references);
      return;
    }
    const panel = document.createElement('div');
    panel.className = 'nh-law-text';
    panel.id = 'nh-law-' + ++disclosureId;
    panel.hidden = true;
    panel.setAttribute('role', 'region');
    const ui = root.VisableJourneyText(locale);
    let active;
    let revision = 0;

    function reset() {
      ++revision;
      if (active) active.setAttribute('aria-expanded', 'false');
      active = null;
      panel.hidden = true;
      panel.removeAttribute('aria-busy');
      panel.replaceChildren();
    }

    async function read(button, key) {
      const previous = active;
      reset();
      if (button === previous) return;
      const turn = revision;
      active = button;
      button.setAttribute('aria-expanded', 'true');
      panel.hidden = false;
      panel.setAttribute('aria-labelledby', button.id);
      panel.setAttribute('aria-busy', 'true');
      panel.textContent = '…';
      if (!lawRequest)
        lawRequest = loadArticles().catch(() => {
          lawRequest = null;
          return null;
        });
      const data = await lawRequest;
      if (turn !== revision || !panel.isConnected) return;
      panel.removeAttribute('aria-busy');
      panel.replaceChildren();
      const entry = data?.[key];
      if (!entry) {
        const failure = document.createElement('span');
        failure.setAttribute('role', 'alert');
        failure.textContent = ui.failed;
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'nh-btn-sm';
        retry.textContent = ui.retry;
        retry.onclick = () => {
          button.focus({ preventScroll: true });
          reset();
          read(button, key);
        };
        panel.append(failure, retry);
        return;
      }
      const verify = document.createElement('div');
      verify.className = 'nh-law-help';
      verify.textContent = root.VisableNationalityText(locale).now;
      const text = document.createElement('div');
      text.dir = 'ltr';
      text.lang = 'ko';
      text.translate = false;
      text.dataset.s2t = 'off';
      text.className = 'nh-provision';
      text.textContent = entry.body.startsWith(key + '(')
        ? entry.body
        : key + ' ' + entry.title + '\n' + entry.body;
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'nh-btn-sm';
      close.textContent = ui.close;
      close.onclick = () => {
        reset();
        button.focus();
      };
      panel.append(verify, text, close);
    }

    for (const number of numbers) {
      const key = articleName(number);
      const button = document.createElement('button');
      button.type = 'button';
      button.id = panel.id + '-' + number;
      button.lang = 'ko';
      button.dir = 'ltr';
      button.textContent = key;
      button.setAttribute('aria-controls', panel.id);
      button.setAttribute('aria-expanded', 'false');
      if (locale !== 'ko') {
        const label = document.createElement('bdi');
        label.lang = locale;
        label.textContent = '\u00a7 ' + number + ' · ';
        button.prepend(label);
      }
      button.onclick = () => read(button, key);
      note.appendChild(button);
    }
    note.appendChild(panel);
  }

  function reference(key, pick, effective, locale) {
    const source = articles.get(groups.get(key) || key);
    if (!source) return null;
    const [explanation, ...numbers] = source;
    const note = document.createElement('div');
    note.className = 'nh-act';
    note.setAttribute('role', 'note');
    if (explanation) {
      const paragraph = document.createElement('p');
      paragraph.textContent = pick(explanation);
      if (paragraph.textContent === explanation.ko) {
        paragraph.lang = 'ko';
        paragraph.dir = 'ltr';
      }
      note.appendChild(paragraph);
    }
    function link(text, url) {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = text;
      note.appendChild(a);
      return a;
    }
    const title = pick(scope.act);
    const edition = link(title + ' · ' + effective + ' ', official);
    const date = document.createElement('time');
    date.dateTime = date.textContent = '2026-12-03';
    date.dir = 'ltr';
    edition.appendChild(date);
    articleControls(note, numbers, locale);
    return note;
  }

  root.VisableNationalityGuide = Object.freeze({ prepare, reference });
})(window);
