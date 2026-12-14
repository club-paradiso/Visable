/* Waymaker workspace text. Reuse the public catalogue for procedure names.
   Locale changes affect labels only. Never translate a cited document here. */
(() => {
  'use strict';
  const data = new Map();
  function add(keys, translations) {
    const fields = keys.split(' ');
    for (const [lang, value] of Object.entries(translations)) {
      if (!data.has(lang)) data.set(lang, {});
      const row = value.split('|');
      if (row.length !== fields.length) throw Error('Incomplete Waymaker translation');
      fields.forEach((key, index) => {
        data.get(lang)[key] = row[index];
      });
    }
  }
  add(
    'send stop modeFastTitle modeBasicTitle modeLabel answerLanguage welcomeAria placeholderFollowup aiSummary ready loading done languageNote',
    {
      ko: '전송|대기 중지|빠른 답변|정밀 답변|답변 방식|답변 언어|예시 질문|이어서 질문하기…|AI 요약|질문할 수 있어요|자료 확인 중…|답변 도착|일부 안내와 원문은 한국어나 영어로 표시될 수 있어요.',
      en: 'Send|Stop waiting|Quick|Thorough|Answer style|Reply in|Example questions|Ask a follow-up…|AI summary|Ready|Checking sources…|Answer received|Some guidance and sources may appear in Korean or English.',
      'zh-CN':
        '发送|停止等待|快速答复|详细答复|答复方式|答复语言|示例问题|继续提问…|AI 摘要|可以提问|正在核对资料…|已收到答复|部分说明和原文可能以韩语或英语显示。',
      'zh-TW':
        '傳送|停止等待|快速答覆|詳細答覆|答覆方式|答覆語言|範例問題|繼續提問…|AI 摘要|可以提問|正在核對資料…|已收到答覆|部分說明和原文可能以韓語或英語顯示。',
      ja: '送信|待機を停止|速く|詳しく|回答方法|回答言語|質問の例|続けて質問する…|AI による要約|質問できます|資料を確認中…|回答が届きました|一部の案内や原文は韓国語または英語で表示されます。',
      vi: 'Gửi|Dừng chờ|Nhanh|Chi tiết|Cách trả lời|Trả lời bằng|Câu hỏi mẫu|Hỏi tiếp…|AI tóm tắt|Sẵn sàng|Đang kiểm tra nguồn…|Đã nhận câu trả lời|Một số nội dung có thể hiển thị bằng tiếng Hàn hoặc tiếng Anh.',
      id: 'Kirim|Berhenti menunggu|Cepat|Rinci|Jenis jawaban|Bahasa jawaban|Contoh pertanyaan|Tanyakan lagi…|Ringkasan AI|Siap|Memeriksa sumber…|Jawaban diterima|Beberapa informasi dan sumber mungkin dalam bahasa Korea atau Inggris.',
      tl: 'Ipadala|Itigil ang paghihintay|Mabilis|Detalyado|Uri ng sagot|Wika ng sagot|Halimbawang tanong|Magtanong pa…|Buod ng AI|Handa na|Sinusuri ang mga sanggunian…|Dumating na ang sagot|Maaaring nasa Korean o Ingles ang ilang gabay at sanggunian.',
      ru: 'Отправить|Остановить ожидание|Быстро|Подробно|Режим ответа|Язык ответа|Примеры вопросов|Задать ещё вопрос…|Краткий ответ ИИ|Можно задать вопрос|Проверка источников…|Ответ получен|Часть материалов может быть на корейском или английском языке.',
      fr: 'Envoyer|Arrêter|Rapide|Détaillé|Mode de réponse|Répondre en|Exemples de questions|Poser une autre question…|Résumé par IA|Prêt|Vérification des sources…|Réponse reçue|Certains contenus peuvent apparaître en coréen ou en anglais.',
      es: 'Enviar|Dejar de esperar|Rápida|Detallada|Tipo de respuesta|Idioma|Preguntas de ejemplo|Hacer otra pregunta…|Resumen de IA|Todo listo|Consultando fuentes…|Respuesta recibida|Parte de la información puede aparecer en coreano o inglés.',
      ar: 'إرسال|إيقاف الانتظار|سريع|مفصّل|أسلوب الرد|لغة الرد|أسئلة نموذجية|اطرح سؤالًا آخر…|ملخّص بالذكاء الاصطناعي|جاهز|جارٍ التحقق من المصادر…|وصل الرد|قد تظهر بعض الإرشادات والمصادر بالكورية أو الإنجليزية.',
      de: 'Senden|Warten beenden|Schnell|Genau|Antwortart|Antwort auf|Beispielfragen|Weiterfragen…|KI-Zusammenfassung|Bereit|Quellen werden geprüft…|Antwort erhalten|Einige Hinweise und Quellen erscheinen auf Koreanisch oder Englisch.',
      tr: 'Gönder|Beklemeyi bırak|Hızlı|Ayrıntılı|Yanıt biçimi|Yanıt dili|Örnek sorular|Başka bir soru sorun…|Yapay zekâ özeti|Hazır|Kaynaklar kontrol ediliyor…|Yanıt geldi|Bazı bilgiler ve kaynaklar Korece veya İngilizce olabilir.',
      uk: 'Надіслати|Не чекати|Швидко|Докладно|Режим відповіді|Мова відповіді|Приклади запитань|Поставити ще запитання…|Підсумок ШІ|Можна запитувати|Перевірка джерел…|Відповідь отримано|Деякі матеріали можуть відображатися корейською чи англійською.',
    },
  );
  add(
    'modeFastSub modeBasicSub ctxStatus ctxGoal questionBox unknownStatus summarySource seen verified fastChip basicChip',
    {
      ko: '간단한 질문에 빠르게 답해요. 필요하면 정밀 답변으로 넘어가요.|관련 자료를 더 꼼꼼히 확인해요.|질문 속 자격|목표|상황을 적어 주세요|질문에서 확인|공식 자료 기반 안내|참고 안내|공식 매뉴얼 확인됨|빠른 답변|정밀 답변',
      en: 'A quick answer for simple questions. May switch to a thorough check.|Checks the relevant sources more carefully.|Codes mentioned|Goal|Describe your situation|From the question|Guidance from official sources|Reference guidance|Checked against the official manual|Quick answer|Thorough answer',
      'zh-CN':
        '快速回答简单问题，必要时进行详细核查。|更仔细地核对相关资料。|提及的资格|目标|请描述您的情况|从问题中识别|基于官方资料的指引|参考指引|已核对官方手册|快速答复|详细答复',
      'zh-TW':
        '快速回答簡單問題，必要時進行詳細核查。|更仔細地核對相關資料。|提及的資格|目標|請描述您的情況|從問題中識別|基於官方資料的指引|參考指引|已核對官方手冊|快速答覆|詳細答覆',
      ja: '簡単な質問にすばやく回答し、必要に応じて詳しく確認します。|関連資料をより詳しく確認します。|質問中の資格|目的|状況を入力してください|質問から確認|公的資料に基づく案内|参考情報|公式マニュアルと照合済み|簡潔な回答|詳しい回答',
      vi: 'Trả lời nhanh, kiểm tra kỹ hơn khi cần.|Kiểm tra kỹ các nguồn liên quan.|Mã đã nêu|Mục tiêu|Mô tả tình huống|Theo câu hỏi|Hướng dẫn từ nguồn chính thức|Thông tin tham khảo|Đã đối chiếu sổ tay chính thức|Trả lời nhanh|Trả lời chi tiết',
      id: 'Menjawab pertanyaan sederhana dengan cepat. Dapat beralih ke pemeriksaan rinci.|Memeriksa sumber terkait lebih teliti.|Kode disebutkan|Tujuan|Ceritakan situasi Anda|Dari pertanyaan|Panduan dari sumber resmi|Informasi acuan|Diperiksa dengan panduan resmi|Jawaban cepat|Jawaban rinci',
      tl: 'Mabilis sa simpleng tanong. Masusuri nang mas detalyado kung kailangan.|Mas masusing pagsusuri ng mga sanggunian.|Mga code sa tanong|Layunin|Ilarawan ang sitwasyon mo|Mula sa tanong|Gabay mula sa opisyal na sanggunian|Gabay lamang|Nasuri sa opisyal na manwal|Mabilis na sagot|Detalyadong sagot',
      ru: 'Быстрый ответ на простые вопросы. При необходимости — подробная проверка.|Более тщательная проверка источников.|Коды в вопросе|Цель|Опишите ситуацию|Из вопроса|Сведения из официальных источников|Для справки|Сверено с официальным руководством|Быстрый ответ|Подробный ответ',
      fr: 'Réponse rapide aux questions simples, avec vérification détaillée si nécessaire.|Vérification plus approfondie des sources.|Codes cités|Objectif|Décrivez votre situation|Selon la question|D’après les sources officielles|À titre indicatif|Vérifié dans le manuel officiel|Réponse rapide|Réponse détaillée',
      es: 'Respuesta rápida para preguntas sencillas. Se amplía la revisión si hace falta.|Revisión más exhaustiva de las fuentes.|Códigos indicados|Objetivo|Describe tu situación|Según la pregunta|Guía basada en fuentes oficiales|Información orientativa|Verificado con el manual oficial|Respuesta rápida|Respuesta detallada',
      ar: 'رد سريع للأسئلة البسيطة مع فحص مفصل عند الحاجة.|فحص أدق للمصادر ذات الصلة.|الرموز المذكورة|الهدف|صِف وضعك|بحسب السؤال|إرشادات من مصادر رسمية|للاسترشاد فقط|تمت المقارنة بالدليل الرسمي|رد سريع|رد مفصل',
      de: 'Schnelle Antwort auf einfache Fragen. Bei Bedarf wird genauer geprüft.|Relevante Quellen werden genauer geprüft.|Genannte Codes|Ziel|Schildern Sie Ihre Situation|Aus der Frage|Hinweise aus amtlichen Quellen|Zur Orientierung|Mit offiziellem Handbuch abgeglichen|Kurze Antwort|Ausführliche Antwort',
      tr: 'Basit sorulara hızlı yanıt. Gerekirse ayrıntılı incelemeye geçilir.|İlgili kaynakları daha ayrıntılı inceler.|Sorudaki kodlar|Amaç|Durumunuzu anlatın|Sorudan|Resmî kaynaklara dayalı rehber|Bilgilendirme|Resmî kılavuzla karşılaştırıldı|Hızlı yanıt|Ayrıntılı yanıt',
      uk: 'Швидка відповідь на прості запитання. За потреби проводиться докладна перевірка.|Докладніша перевірка відповідних джерел.|Коди в запитанні|Мета|Опишіть ситуацію|Із запитання|Дані з офіційних джерел|Для довідки|Звірено з офіційним посібником|Швидка відповідь|Докладна відповідь',
    },
  );
  add('footer quotaText composerHint', {
    ko: '이 서비스는 공개 법령·매뉴얼을 바탕으로 한 참고용 정보 제공 도구이며, 법적 상담이나 민원 대행이 아닙니다. 답변은 법적 효력이 없으며, 최종 판단은 HiKorea·1345·관할 출입국기관에서 확인하세요. 개별 상담은 자격을 갖춘 전문가에게 문의하세요.|오늘 {n}회 남음|Enter 전송 · Shift+Enter 줄바꿈',
    en: 'Waymaker offers information based on public laws and manuals. It does not give legal advice or file applications. Confirm details with the immigration office, HiKorea, 1345 or a qualified professional.|{n} left today|Enter to send · Shift+Enter for a new line',
    'zh-CN':
      '指南依据公开法令和手册，仅供参考，不提供法律咨询或代办服务。请向管辖出入境机关、HiKorea、1345 或合资格的专业人士核实。|今日剩余 {n} 次|Enter 发送 · Shift+Enter 换行',
    'zh-TW':
      '指南依據公開法令和手冊，僅供參考，不提供法律諮詢或代辦服務。請向管轄出入境機關、HiKorea、1345 或合資格的專業人士核實。|今日剩餘 {n} 次|Enter 傳送 · Shift+Enter 換行',
    ja: '公開法令とマニュアルに基づく参考情報です。法律相談や申請代行は行いません。管轄の出入国機関、HiKorea、1345 または有資格の専門家に確認してください。|本日あと {n} 回|Enter で送信 · Shift+Enter で改行',
    vi: 'Thông tin tham khảo dựa trên luật và sổ tay công khai. Waymaker không tư vấn pháp lý hoặc nộp hồ sơ thay bạn. Hãy xác nhận với cơ quan xuất nhập cảnh, HiKorea, 1345 hoặc chuyên gia có chuyên môn.|Hôm nay còn {n} lượt|Enter để gửi · Shift+Enter để xuống dòng',
    id: 'Informasi ini merujuk pada peraturan dan panduan publik. Waymaker tidak memberikan nasihat hukum atau mengajukan permohonan. Konfirmasikan ke kantor imigrasi, HiKorea, 1345, atau tenaga ahli yang berwenang.|Sisa {n} hari ini|Enter untuk kirim · Shift+Enter untuk baris baru',
    tl: 'Batay sa mga pampublikong batas at manwal ang impormasyon. Walang serbisyong legal o paghahain ng aplikasyon dito. Tiyakin sa tanggapan ng imigrasyon, HiKorea, 1345 o isang kwalipikadong propesyonal.|{n} pa ngayong araw|Enter para ipadala · Shift+Enter para sa bagong linya',
    ru: 'Справочная информация по открытым законам и руководствам. Waymaker не оказывает юридические услуги и не подаёт заявления. Уточняйте детали в миграционной службе, HiKorea, 1345 или у квалифицированного специалиста.|Сегодня осталось {n}|Enter — отправить · Shift+Enter — новая строка',
    fr: 'Indications fondées sur des lois et manuels publics. Waymaker ne donne pas de conseil juridique et ne dépose pas de dossier. Vérifiez auprès du service d’immigration, de HiKorea, du 1345 ou d’un professionnel qualifié.|Encore {n} aujourd’hui|Entrée pour envoyer · Maj+Entrée pour une nouvelle ligne',
    es: 'Información basada en leyes y manuales públicos. Waymaker no presta asesoría jurídica ni presenta solicitudes. Confirma los detalles con la oficina de inmigración, HiKorea, 1345 o un profesional cualificado.|Quedan {n} hoy|Intro para enviar · Mayús+Intro para otra línea',
    ar: 'معلومات إرشادية من القوانين والأدلة العامة. لا يقدم Waymaker استشارات قانونية ولا يقدّم الطلبات نيابةً عنك. تحقق من مكتب الهجرة المختص أو HiKorea أو 1345 أو خبير مؤهل.|المتبقي اليوم {n}|Enter للإرسال · Shift+Enter لسطر جديد',
    de: 'Hinweise nach öffentlichen Gesetzen und Handbüchern. Waymaker bietet weder Rechtsberatung noch Antragsvertretung. Fragen Sie bei der Ausländerbehörde, bei HiKorea, unter 1345 oder einer qualifizierten Fachkraft nach.|Heute noch {n}|Enter zum Senden · Umschalt+Enter für eine neue Zeile',
    tr: 'Bilgiler halka açık yasa ve kılavuzlara dayanır. Waymaker hukuki danışmanlık vermez veya adınıza başvuru yapmaz. Göçmenlik ofisi, HiKorea, 1345 ya da yetkili bir uzmanla teyit edin.|Bugün {n} kaldı|Göndermek için Enter · Yeni satır için Shift+Enter',
    uk: 'Довідкова інформація за відкритими законами й посібниками. Waymaker не надає юридичних консультацій і не подає заяв. Уточніть відомості в міграційній службі, HiKorea, 1345 або у кваліфікованого фахівця.|Сьогодні залишилося {n}|Enter — надіслати · Shift+Enter — новий рядок',
  });
  add('shorten dailyLimit', {
    ko:'질문을 {n}자 이내로 줄여 주세요.|오늘 보낼 수 있는 질문 수에 도달했어요.',
    en:'Shorten your question to {n} characters or fewer.|You’ve reached today’s question limit.',
    'zh-CN':'请将问题缩短至 {n} 个字符以内。|今天的提问次数已达上限。',
    'zh-TW':'請將問題縮短至 {n} 個字元以內。|今天的提問次數已達上限。',
    ja:'質問を {n} 文字以内にしてください。|本日の質問回数の上限に達しました。',
    vi:'Vui lòng rút gọn câu hỏi còn tối đa {n} ký tự.|Bạn đã dùng hết hạn mức câu hỏi hôm nay.',
    id:'Persingkat pertanyaan hingga maksimal {n} karakter.|Anda telah mencapai batas pertanyaan hari ini.',
    tl:'Paikliin ang tanong sa {n} character o mas kaunti.|Naabot mo na ang limitasyon ng mga tanong para sa araw na ito.',
    ru:'Сократите вопрос до {n} символов.|Вы достигли дневного лимита вопросов.',
    fr:'Limitez votre question à {n} caractères.|Vous avez atteint la limite de questions pour aujourd’hui.',
    es:'Acorta tu pregunta a un máximo de {n} caracteres.|Hoy ya alcanzaste el límite de preguntas.',
    ar:'يرجى اختصار سؤالك إلى {n} حرفًا أو أقل.|بلغت الحد اليومي للأسئلة.',
    de:'Kürzen Sie Ihre Frage auf höchstens {n} Zeichen.|Sie haben die heutige Höchstzahl an Fragen erreicht.',
    tr:'Sorunuzu en fazla {n} karakter olacak şekilde kısaltın.|Bugünkü soru sınırına ulaştınız.',
    uk:'Скоротіть запитання до {n} символів.|Ви вичерпали денний ліміт запитань.'
  });
  add('titleSub',{
    ko:'공개 법령·매뉴얼을 참고합니다. AI 답변은 법적 효력이 없습니다.',
    en:'We consult public laws and manuals. AI answers have no legal effect.',
    'zh-CN':'参考公开法令和手册。AI 答复没有法律效力。',
    'zh-TW':'參考公開法令和手冊。AI 答覆沒有法律效力。',
    vi:'Tham khảo luật và sổ tay công khai. Câu trả lời của AI không có hiệu lực pháp lý.',
    ja:'公開法令やマニュアルを参照します。AI の回答に法的効力はありません。',
    id:'Merujuk pada aturan dan panduan publik. Jawaban AI tidak mengikat secara hukum.',
    tl:'Batay sa batas at manwal. Walang legal na bisa ang sagot ng AI.',
    ru:'Используются открытые законы и руководства. Ответ ИИ не имеет юридической силы.',
    fr:'Lois et manuels publics à l’appui. Les réponses de l’IA n’ont pas de valeur juridique.',
    es:'Se consultan leyes y manuales públicos. Las respuestas de IA no tienen validez legal.',
    ar:'نراجع القوانين والأدلة العامة. لا أثر قانونيًا لردود الذكاء الاصطناعي.',
    de:'Wir nutzen öffentliche Gesetze und Handbücher. KI-Antworten sind rechtlich unverbindlich.',
    tr:'Kamuya açık yasalar ve kılavuzlar esas alınır. Yapay zekâ yanıtları hukuken bağlayıcı değildir.',
    uk:'Використовуються відкриті закони й посібники. Відповідь ШІ не має юридичної сили.'
  });
  const ui = (lang) => data.get(lang) || data.get('en');
  // Register at DOM ready, after all shared dictionaries have loaded. Keep
  // the legacy fallbacks available for a partially cached app shell.
  function install({ shell, buckets, procedures, modes, chips, footer }) {
    const easy = window.VisableEasyText,
      journey = window.VisableJourneyText;
    if (!journey || !easy || !window.WaymakerNavigator || !window.VisableConsentCopy) return;
    for (const [lang, labels] of data) {
      const key = lang === 'zh-CN' ? 'zh' : lang === 'zh-TW' ? 'zhHant' : lang;
      const menu = journey(lang);
      const prep = window.PrepCopy?.[lang],
        guides = window.PrepGuideCopy?.[lang];
      const nav = window.WaymakerNavigator.STRINGS[lang];
      const tr = (name) => easy(lang, name);
      const decision = window.VisableConsentCopy(lang)[4];
      const fill = (dest, fields) => {
        for (const [name, text] of Object.entries(fields)) {
          if (dest[name] && text && typeof text === 'string') dest[name][key] = text;
        }
      };
      fill(shell, {
        ...labels,
        sendAria: labels.send,
        systemStatus: labels.ready,
        inputLabel: labels.questionBox,
        composerDetect: tr('codeReview'),
        ctxMissing: tr('check'),
        placeholder: tr('askStay'),
      });
      footer[key] = labels.footer;
      fill(buckets, { verified: labels.verified });
      fill(modes, { fast: labels.fastChip, basic: labels.basicChip });
      if (['ko', 'en', 'zh', 'zhHant'].includes(key) || !nav || !prep) continue;
      fill(shell, {
        routesLabel: menu.more,
        routesAria: menu.more,
        navChat: 'Waymaker',
        navChatDesc: labels.questionBox,
        navNavigator: menu.next,
        navNavigatorDesc: nav.stepProcedure,
        navResearch: menu.legal,
        navResearchDesc: tr('sources'),
        navForms: menu.fill,
        navFormsDesc: nav.officialForm,
        navInterview: menu.interview,
        navInterviewDesc: 'New Home',
        navMore: menu.more,
        prepare: prep.my,
        trustTitle: labels.summarySource,
        trustBody: decision,
        trustNote: tr('office'),
        trustAria: labels.seen,
        quotaLabel: labels.quotaText.replace('{n}', '…'),
      });
      fill(buckets, {
        sources: menu.source,
        common: nav.grpCommon,
        required: nav.grpRequired,
        conditional: nav.grpConditional,
        additional: nav.grpAdditional,
        missing_or_unverified: nav.secVerify,
        user_next_actions: nav.secNext,
        uncertainty_flags: menu.caution,
        required_documents: nav.secDocs,
      });
      fill(procedures, {
        '체류기간 연장허가': prep.extension,
        외국인등록: prep.registration,
        '체류자격 변경허가': guides?.status_change,
      });
      const d2 = 'D-2 · ' + prep.extension;
      const f6 = 'F-6 · ' + prep.extension;
      chips[lang] = [
        [d2 + ' · ' + nav.secDocs, d2 + '. ' + tr('list') + '. ' + tr('ask')],
        ['E-7 · ' + tr('job'), 'E-7 · ' + tr('askJob')],
        [f6, f6 + '. ' + tr('ask')],
        ['HiKorea · ' + prep.visit, 'HiKorea · ' + prep.visit + '. ' + tr('ask')],
      ];
    }
  }
  window.WaymakerUI = Object.freeze({ ui, install });
})();
