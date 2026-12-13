/* Private, local next steps. Only navigation prompts from the public catalogue.
 * Never build advice, derive eligibility or attach a procedure to an API request. */
(() => {
  'use strict';
  const keys = [
    'unavailable',
    'edit',
    'local',
    'network',
    'timeout',
    'limited',
    'manual',
    'reference',
    'keep',
    'useStatus',
    'skipStatus',
    'beforeSend',
    'localNote',
  ];
  const rows = {
    ko: '답변을 받지 못했어요|질문 확인·수정|직접 확인하는 방법|연결을 확인하고 다시 시도해 주세요.|응답이 늦어 대기를 중지했어요.|잠시 후 다시 시도해 주세요.|공식 매뉴얼|서류 설명|질문을 입력창에 남겨 두었어요.|현재 체류자격에 {code} 입력|코드 없이 계속|전송하지 않고 절차 찾기|전송 없이 이 기기에서 찾은 안내 경로입니다. 질문을 고치면 다시 찾을 수 있어요.',
    en: 'We couldn’t get an answer|Review or edit question|Check on your own|Check your connection and try again.|We stopped waiting for a response.|Please try again later.|Official manual|Document details|Your question is still in the input box.|Use {code} as the current status|Continue without a code|Find steps without sending|These links were found on this device. Edit your question to start again.',
    'zh-CN':
      '未能获取回答|查看或修改问题|自行查询|请检查网络连接后重试。|等待回复超时。|请稍后重试。|官方手册|文件说明|问题保留在输入框中。|将 {code} 作为当前居留资格|不填代码，继续|不发送问题，查看办理步骤|这些链接是在本机上查找的。修改问题即可重新查找。',
    'zh-TW':
      '未能取得回答|查看或修改問題|自行查詢|請檢查網路連線後重試。|等待回覆逾時。|請稍後再試。|官方手冊|文件說明|問題保留在輸入框中。|將 {code} 作為目前居留資格|不填代碼，繼續|不傳送問題，查看辦理步驟|這些連結是在本機上查找的。修改問題即可重新查找。',
    ja: '回答を取得できませんでした|質問を確認・修正|自分で確認する|接続を確認して再度お試しください。|応答を待つ時間を超えました。|しばらくしてから再度お試しください。|公式マニュアル|書類の説明|質問は入力欄に残っています。|現在の在留資格に {code} を使う|コードなしで続ける|送信せずに手続きを探す|この端末で案内先を探しました。質問を編集すると探し直せます。',
    vi: 'Chưa nhận được câu trả lời|Xem hoặc sửa câu hỏi|Tự kiểm tra|Kiểm tra kết nối rồi thử lại.|Đã hết thời gian chờ phản hồi.|Vui lòng thử lại sau.|Sổ tay chính thức|Chi tiết giấy tờ|Câu hỏi vẫn còn trong ô nhập.|Dùng {code} làm tư cách lưu trú hiện tại|Tiếp tục mà không cần mã|Tìm thủ tục mà không gửi câu hỏi|Các liên kết này được tìm ngay trên thiết bị. Sửa câu hỏi để tìm lại.',
    id: 'Belum mendapat jawaban|Periksa atau ubah pertanyaan|Periksa sendiri|Periksa koneksi Anda dan coba lagi.|Waktu tunggu jawaban habis.|Coba lagi nanti.|Panduan resmi|Rincian dokumen|Pertanyaan masih ada di kolom isian.|Gunakan {code} sebagai status saat ini|Lanjutkan tanpa kode|Cari langkah tanpa mengirim|Tautan ini ditemukan di perangkat ini. Ubah pertanyaan untuk mencari lagi.',
    tl: 'Hindi nakuha ang sagot|Suriin o baguhin ang tanong|Tingnan mismo|Suriin ang koneksyon at subukang muli.|Tapos na ang paghihintay ng sagot.|Subukang muli mamaya.|Opisyal na manwal|Detalye ng dokumento|Nasa kahon pa rin ang tanong mo.|Gamitin ang {code} bilang kasalukuyang katayuan|Magpatuloy nang walang code|Hanapin ang mga hakbang nang hindi ipinapadala|Dito sa device hinanap ang mga link. Baguhin ang tanong para maghanap muli.',
    ru: 'Не удалось получить ответ|Проверить или изменить вопрос|Проверить самостоятельно|Проверьте соединение и повторите попытку.|Время ожидания ответа истекло.|Повторите попытку позже.|Официальное руководство|Описание документа|Вопрос остался в поле ввода.|Использовать {code} как текущий статус|Продолжить без кода|Найти шаги без отправки вопроса|Ссылки найдены на этом устройстве. Измените вопрос для нового поиска.',
    fr: 'Réponse indisponible|Relire ou modifier la question|Vérifier par vous-même|Vérifiez votre connexion et réessayez.|Le délai de réponse est dépassé.|Veuillez réessayer plus tard.|Manuel officiel|Détails du document|Votre question reste dans le champ de saisie.|Utiliser {code} comme statut actuel|Continuer sans code|Chercher sans envoyer la question|Ces liens ont été trouvés sur votre appareil. Modifiez la question pour relancer la recherche.',
    es: 'No se recibió una respuesta|Revisar o editar la pregunta|Consultar por tu cuenta|Comprueba la conexión y vuelve a intentarlo.|Se agotó el tiempo de espera.|Vuelve a intentarlo más tarde.|Manual oficial|Detalles del documento|Tu pregunta sigue en el campo de texto.|Usar {code} como situación de estancia actual|Continuar sin código|Buscar pasos sin enviar la pregunta|Estos enlaces se buscaron en tu dispositivo. Edita la pregunta para volver a buscar.',
    ar: 'تعذر الحصول على إجابة|مراجعة السؤال أو تعديله|تحقق بنفسك|تحقق من الاتصال وحاول مرة أخرى.|انتهت مهلة انتظار الرد.|يرجى المحاولة لاحقًا.|الدليل الرسمي|تفاصيل الوثيقة|لا يزال سؤالك في مربع الإدخال.|استخدام {code} كنوع الإقامة الحالي|المتابعة دون رمز|البحث عن الخطوات دون إرسال السؤال|عثرنا على هذه الروابط على جهازك. عدّل السؤال للبحث مجددًا.',
    de: 'Keine Antwort erhalten|Frage prüfen oder ändern|Selbst nachsehen|Prüfen Sie die Verbindung und versuchen Sie es erneut.|Die Wartezeit ist abgelaufen.|Bitte versuchen Sie es später erneut.|Offizielles Handbuch|Angaben zum Dokument|Ihre Frage steht noch im Eingabefeld.|{code} als aktuellen Status verwenden|Ohne Code fortfahren|Schritte finden, ohne die Frage zu senden|Diese Links wurden auf Ihrem Gerät ermittelt. Ändern Sie die Frage, um erneut zu suchen.',
    tr: 'Yanıt alınamadı|Soruyu incele veya düzenle|Kendiniz kontrol edin|Bağlantınızı kontrol edip tekrar deneyin.|Yanıt bekleme süresi doldu.|Lütfen daha sonra tekrar deneyin.|Resmî kılavuz|Belge ayrıntıları|Sorunuz hâlâ giriş alanında.|Mevcut statü olarak {code} kullan|Kod olmadan devam et|Soruyu göndermeden adımları bul|Bu bağlantılar cihazınızda bulundu. Yeniden aramak için soruyu değiştirin.',
    uk: 'Не вдалося отримати відповідь|Перевірити чи змінити запитання|Перевірити самостійно|Перевірте з’єднання та повторіть спробу.|Час очікування відповіді вичерпано.|Повторіть спробу пізніше.|Офіційний посібник|Опис документа|Запитання залишилося в полі введення.|Використати {code} як поточний статус|Продовжити без коду|Знайти кроки без надсилання запитання|Посилання знайдено на цьому пристрої. Щоб шукати знову, змініть запитання.',
  };
  const labels = new Map(
    Object.entries(rows).map(([lang, row]) => {
      const values = row.split('|');
      if (values.length !== keys.length) throw Error('Missing Waymaker text');
      return [lang, Object.freeze(Object.fromEntries(keys.map((k, i) => [k, values[i]])))];
    }),
  );
  const copy = (lang) => labels.get(lang) || labels.get('en');
  const named = new Map([
    ['registration', 'registration'],
    ['residence_report', 'address'],
    ['extension', 'extension'],
    ['status_change', 'status_change'],
    ['workplace_change', 'workplace'],
    ['workplace_report', 'workplace'],
  ]);
  // A topic is an offer of navigation only. In particular, registration must
  // never come from a substring of "residence card", and a missing document
  // isn't necessarily a residence card. Two different tasks require a choice.
  function topic(text) {
    const route = window.VisableSearchRouter?.route(text);
    if (!route) return '';
    const value = text.normalize('NFKC').toLowerCase();
    if (
      route.objects.passport ||
      route.procedure === 'registration_info_report' ||
      /거소증|국내거소신고증|재외동포.{0,4}신고증/.test(value)
    )
      return 'review';
    if (route.procedure === 'card_reissue' && !route.objects.card) return 'review';
    if (
      route.procedure === 'extension' &&
      /(?:자격|비자)\s*변경|(?:change|switch).{0,12}(?:status|visa)/.test(value)
    )
      return 'review';
    if (route.procedure === 'card_reissue') return 'card_reissue';
    if (route.procedureAmbiguous && route.objects.card) return 'card';
    if (named.has(route.procedure)) return named.get(route.procedure);
    if (route.objects.card) return 'card';
    return '';
  }
  const node = (parent, tag, label, css) => {
    const el = document.createElement(tag);
    if (label) el.textContent = label;
    if (css) el.className = css;
    parent.appendChild(el);
    return el;
  };

  function start(text, lang) {
    // Choices already made in this tab are still editable, and must not be
    // asked again. Drop the association as soon as the draft is edited.
    const explicit = window.WaymakerWorkspace?.sharedGuide() || window.WaymakerStart?.selection(text);
    if (explicit) {
      const { goal, branch } = explicit;
      if (goal === 'stay')
        return branch === 'same' ? 'extension' : branch === 'change' ? 'status_change' : 'review';
      if (goal === 'work' && branch) return branch;
      if (goal === 'papers' && branch) return branch;
      return { job: 'workplace', move: 'address', lost: 'card_reissue' }[goal] || goal;
    }
    const tr = (key) => window.VisableEasyText(lang, key);
    const v = text.trim().toLowerCase();
    if (
      /이미\s*결혼|결혼(했|을|한|해|후|비자)|배우자|남편과|아내와|\b(?:married|marriage|spouse|wife|husband)\b/.test(
        v,
      )
    )
      return 'marriage';
    if (
      /(?:어떤\s*비자|비자\s*종류|체류\s*자격).{0,20}(?:모르|몰라)|don.t know.{0,20}(?:visa|status)/.test(v)
    )
      return 'unknown';
    if (/더.{0,5}(?:있고|머물|살고|체류)|stay (?:in korea )?longer/.test(v) || v === tr('stay').toLowerCase())
      return 'stay';
    if (/일하고\s*싶|취업하고\s*싶|want to work/.test(v) || v === tr('work').toLowerCase()) {
      if (/입국\s*전|(?:아직|지금)\s*해외|before entering/.test(v)) return 'abroad';
      if (/지금\s*한국에\s*(?:있|살)|(?:currently|already) in korea/.test(v)) return 'here';
      return 'work';
    }
    return window.WaymakerWorkspace?.detectGoal(text) || 'review';
  }

  function statusChoice(text, lang) {
    if (!window.VisablePreparationTransfer) return;
    const roles = window.VisableSearchRouter?.statusRoles(text, new Set(window.VisablePrep?.codes || []));
    if (!roles || roles.needsRoleConfirmation || roles.statusCodes.length !== 1) return;
    const code = roles.statusCodes[0];
    const words = copy(lang);
    return {
      code,
      use: words.useStatus.replace('{code}', '\u2066' + code + '\u2069'),
      skip: words.skipStatus,
    };
  }

  function show(card, text, lang, kind) {
    if (!window.VisableEasyText || !window.VisableJourneyText) return;
    const tr = (key) => window.VisableEasyText(lang, key);
    const menu = window.VisableJourneyText(lang);
    const words = copy(lang);
    const labels = window.PrepCopy?.[lang] || window.PrepCopy?.en;
    const tasks = window.PrepGuideCopy?.[lang] || window.PrepGuideCopy?.en;
    const preview = kind === 'local';
    const root = node(card, preview ? 'div' : 'section', '', preview ? 'wm-local-body' : 'wm-continue');
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    if (!preview) {
      const edit = node(root, 'button', words.edit, 'wm-edit-draft');
      edit.type = 'button';
      const input = document.getElementById('aiQ');
      edit.onclick = () => {
        // Do not resend, resurrect an old draft, or overwrite a later question.
        if (input.disabled) return;
        input.focus({ preventScroll: true });
        input.scrollIntoView({ block: 'center' });
      };
    }
    const region = node(root, 'div', '', 'wm-suggestions');
    if (!preview) node(region, 'h3', words.local);
    const body = node(region, 'div');
    const launch = (to, name, params) => {
      const link = node(body, 'a', name);
      const url = new URL(to, location.href);
      url.searchParams.set('lang', lang);
      if (params && window.VisablePreparationTransfer) {
        for (const [key, value] of params) url.searchParams.set(key, value);
        link.href = url.href;
        window.VisablePreparationTransfer.bind(link);
      } else link.href = url.href;
      return link;
    };
    // A single mention may refer to a goal, relative or example. It does
    // not establish the current status of the person preparing a task.
    const guide = window.WaymakerWorkspace?.sharedGuide();
    const mentioned = !guide && statusChoice(text, lang);
    const first = !tasks || !labels || kind === 'limit' ? 'review' : start(text, lang);
    function task(id) {
      const params = new URLSearchParams({ procedure: id });
      const byStatus = ['address', 'registration', 'extension'].includes(id);
      const name = [labels[id] || tasks[id], labels.checklist].join(' · ');
      if (byStatus && mentioned) {
        node(body, 'p', name);
        const choice = new URLSearchParams(params);
        choice.set('current', mentioned.code);
        launch('prepare.html', mentioned.use, choice).className = 'wm-use-status';
        launch('prepare.html', mentioned.skip, params).className = 'wm-use-status';
        return;
      }
      const confirmed =
        byStatus && guide?.status === 'exact' && window.VisablePreparationTransfer ? guide.current : '';
      if (confirmed) params.set('current', confirmed);
      launch('prepare.html', confirmed ? confirmed + ' · ' + name : name, params);
    }
    function option(label, id) {
      const button = node(body, 'button', label);
      button.type = 'button';
      button.dataset.wmRoute = id;
      button.onclick = () => render(id, true);
    }
    function render(step, focus = false) {
      body.replaceChildren();
      let ask = false;
      function question(title, choices) {
        ask = true;
        node(body, 'p', title);
        for (const [id, label] of choices) option(label, id);
      }
      switch (step) {
        case 'stay':
          question(tr('stayQ'), [
            ['extension', tr('same')],
            ['status_change', tr('change')],
            ['review', tr('unsure')],
          ]);
          break;
        case 'work':
          question(tr('workQ'), [
            ['here', tr('here')],
            ['abroad', tr('abroad')],
            ['review', tr('unsure')],
          ]);
          break;
        case 'card':
          question(menu.cardQuestion, [
            ['card_reissue', tasks.card_reissue],
            ['registration', labels.registration],
            ['review', tr('unsure')],
          ]);
          break;
        case 'extension':
        case 'address':
        case 'registration':
        case 'card_reissue':
        case 'status_change':
        case 'statusChange':
          task(step === 'statusChange' ? 'status_change' : step);
          break;
        case 'here':
        case 'abroad':
        case 'workplace':
          node(body, 'p', tr(step === 'here' ? 'workInfo' : step === 'abroad' ? 'visaInfo' : 'jobInfo'));
          launch('ai.html?nav=1', menu.next);
          break;
        case 'marriage':
          node(body, 'p', menu.familyQuestion);
          launch('ai.html?nav=1', menu.next);
          break;
        case 'unknown':
          node(body, 'p', tr('limits'));
          launch('index.html#easy-start', tr('start'));
          break;
        case 'nationality':
          launch('new-home.html', 'New Home');
          break;
        case 'form':
          launch('form-helper.html', menu.fill);
          break;
        case 'list':
        case 'documents':
          launch('immigration-checklists.html', labels.checklist);
          break;
        default:
          launch('index.html#easy-start', tr('start'));
      }
      if (!ask) {
        launch('manual.html', words.manual);
        const phone = node(body, 'a', tr('office'));
        phone.href = 'tel:1345';
        if (step !== first) option(menu.back, first);
      }
      if (focus) {
        body.tabIndex = -1;
        body.focus({ preventScroll: true });
        body.scrollIntoView({ block: 'nearest' });
      }
    }
    render(first);
    if (preview) node(root, 'p', words.localNote, 'wm-local-note');
  }
  const procedures = new Map([
    ['체류기간 연장허가', 'extension'],
    ['외국인등록', 'registration'],
    ['체류자격 변경허가', 'status_change'],
  ]);
  const confirmed = (src) =>
    src?.verified === true &&
    src.title === '외국인체류 안내매뉴얼' &&
    procedures.has(src.procedure) &&
    !!window.VisablePrep?.code(src.visa_code);
  function explain(li, it, src, bucket, title, lang) {
    const docs = window.VisableDocuments;
    if (!docs || !window.VisableSourceText || !confirmed(src) || bucket === 'missing_or_unverified') return;
    const item = String(it.label || it.source_text || '').trim();
    const raw = String(it.source_text || item).trim();
    if (!item || !raw) return;
    const status = src.visa_code;
    const procedure = procedures.get(src.procedure);
    // An unqualified "application" does not identify a form. The explicit
    // Annex number can be read as Form 34 in a stay procedure.
    const ref =
      item === '신청서 (별지 34호 서식)' && raw === item
        ? docs.reference('통합신청서', status)
        : docs.id(null, { label: item, status, procedure });
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'pa-doc-help';
    control.setAttribute('aria-haspopup', 'dialog');
    const meaning = ref ? copy(lang).reference : window.VisableSourceText(lang).sourceText;
    control.setAttribute('aria-label', item + ' · ' + meaning);
    const label = li.querySelector('.pa-doc-label');
    label.replaceWith(control);
    control.append(label);
    docs.bind(control, ref, {
      task: [status, src.scope, src.procedure].filter(Boolean).join(' · '),
      applies: title,
      procedure,
      item,
      language: 'ko',
      condition: it.condition ? String(it.condition) : '',
      source: {
        status,
        location: [src.edition, src.page_range && 'p. ' + src.page_range].filter(Boolean).join(' · '),
        section: [src.title, src.section].filter(Boolean).join(' · '),
        scenario: src.scope,
        text: raw,
        citation: src,
      },
    });
  }
  function sources(box, src, lang) {
    const route = window.VisableManualReaderRoute;
    if (!box || !route || !confirmed(src)) return;
    function action(title, url) {
      const a = node(box, 'a', title, 'pa-source-action');
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.href = url;
    }
    const pdf = route.citedStayPdf(src);
    if (pdf) action('PDF · ' + src.edition + ' · p. ' + src.page_range, pdf);
    const status = src.visa_code;
    const href = route.href(status, procedures.get(src.procedure), {
      base: 'manual.html?lang=' + encodeURIComponent(lang),
      domain: 'stay',
    });
    if (href && window.VisableSourceText)
      action(window.VisableSourceText(lang).sourceManual + ' · ' + route.chapterFor(status), href);
  }
  window.WaymakerOptions = Object.freeze({ copy, show, topic, explain, sources, statusChoice });
})();
