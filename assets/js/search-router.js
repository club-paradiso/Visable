/* ============================================================================
 * Visable — search intent router (procedure-first)
 * ----------------------------------------------------------------------------
 * A query is not "a visa code plus a keyword". This layer extracts, separately:
 *
 *   status / substatus      (codes, aliases — via VisableStatusGuidance.interpret)
 *   procedure               (object × action composition, then keyword fallback)
 *   object                  (card, passport, address, school, name, residence proof)
 *   office                  (관할 관서 lexicon from data/local-practice-202609.json)
 *   program                 (special status programs; user programs such as GKS)
 *   user conditions         (reissue reason, kind of change)
 *   natural-language intent (question form + facet: documents / fee / how / …)
 *
 * and classifies the query into one of
 *
 *   STATUS_ONLY · STATUS_PROCEDURE · PROCEDURE_ONLY · ADMINISTRATIVE_TASK ·
 *   NATURAL_LANGUAGE_QUESTION · SPECIAL_PROGRAM · AMBIGUOUS · UNKNOWN
 *
 * The procedure registry in the guidance bundle (procedure_registry) says what
 * context each procedure needs (STATUS_INDEPENDENT … CONTEXT_DEPENDENT). The
 * router turns that into `needs` so the resolver can serve a status-independent
 * baseline (card reissue, address report) instead of asking for a code that
 * would not change the answer.
 *
 * Pure: exposed on globalThis.VisableSearchRouter for Node tests. No DOM.
 * ========================================================================== */
(function (root) {
  'use strict';

  var INTENTS = ['STATUS_ONLY', 'STATUS_PROCEDURE', 'PROCEDURE_ONLY', 'ADMINISTRATIVE_TASK', 'NATURAL_LANGUAGE_QUESTION', 'SPECIAL_PROGRAM', 'AMBIGUOUS', 'UNKNOWN'];

  /* ------------------------------------------------------------- lexicons -- */
  var OBJECTS = {
    card: ['외국인등록증', '등록증', '거소증', '영주증', 'arc', 'residence card', 'registration card', 'alien card', 'alien registration', 'foreigner card', 'id card', '外国人登录证', '登录证', '居留卡', '外国人居留证', 'thẻ cư trú', 'thẻ người nước ngoài', 'thẻ arc', 'kartu tinggal', 'kartu registrasi orang asing', 'kartu arc', 'بطاقة الإقامة', 'بطاقة تسجيل الأجانب', 'بطاقة أجنبي', 'بطاقة الهوية', 'بطاقة arc', '外国人登録証', '登録証', '在留カード'],
    registration_info: ['외국인등록사항', '등록사항', 'registration information', 'registered information', 'registration details', '登录事项', '外国人登录事项', 'thông tin đăng ký người nước ngoài', 'informasi registrasi', 'بيانات تسجيل الأجانب', 'معلومات التسجيل', 'تفاصيل التسجيل', '登録事項', '外国人登録事項'],
    passport: ['여권', 'passport', '护照', '護照', 'hộ chiếu', 'paspor', 'جواز السفر', 'جواز سفر', 'パスポート', '旅券'],
    address: ['주소', '체류지', '거주지', '이사', '전입', 'address', 'moved', 'moving', 'new place', 'relocat', '地址', '住址', '居住地', '搬家', '迁入', 'địa chỉ', 'chuyển nhà', 'nơi cư trú', 'alamat', 'tempat tinggal', 'pindah rumah', 'عنوان', 'مكان الإقامة', 'تغيير السكن', 'نقل سكن', '住所', '居住地', '引越し', '引っ越し'],
    school: ['학교', '전학', '소속기관', '소속 기관', 'school', 'university', 'institution', '学校', '大学', '机构', 'trường học', 'đại học', 'cơ quan', 'sekolah', 'universitas', 'lembaga', 'جامعة', 'مدرسة', 'مؤسسة تعليمية'],
    name: ['이름', '성명', '개명', '국적 변경', '국적이 바뀌', '생년월일', 'my name', 'nationality change', 'date of birth', '姓名', '改名', '国籍变更', 'họ tên', 'đổi tên', 'thay đổi quốc tịch', 'nama', 'ganti nama', 'perubahan kewarganegaraan', 'اسم', 'تغيير الاسم', 'تغيير الجنسية', 'تاريخ الميلاد', '氏名', '改名', '国籍変更'],
    residence_proof: ['체류지입증', '체류지 입증', '체류지 증명', '체류지서류', '체류지 서류', '거주 증명', '주거 증명', '임대차', '숙소제공', 'proof of residence', 'lease', 'housing proof', 'proof of address', '滞留地证明', '居住证明', '租房合同', '租赁合同', 'chứng minh nơi cư trú', 'hợp đồng thuê nhà', 'bukti tempat tinggal', 'surat sewa rumah', 'إثبات الإقامة', 'عقد إيجار', 'عقد سكن', 'إثبات السكن', '滞在地立証書類', '賃貸借契約書', '居住証明'],
  };
  var ACTIONS = {
    reissue: ['재발급', '다시 발급', '재 발급', '잃어버', '잃었', '분실', '없어졌', '훼손', '헐어', '헐었', '찢어', '깨졌', '망가', '기재란', '적는 난', 'reissue', 're-issue', 'reissuance', 'lost', 'missing', 'damaged', 'broken', 'worn', 'replace', 'replacement', 'new card', '补发', '补办', '重新补发', '遗失', '丢失', '破损', '损坏', 'cấp lại', 'làm lại', 'bị mất', 'làm mất', 'bị hỏng', 'hư hỏng', 'penerbitan ulang', 'cetak ulang', 'hilang', 'kehilangan', 'rusak', 'إعادة إصدار', 'فقدان', 'ضياع', 'مفقود', 'تالف', 'كسر', 'تلف', 'استبدال', '再交付', '再発行', '紛失', '破損'],
    register: ['외국인등록', '외국인 등록', '등록하', '등록 하', '발급받', '발급 받', '신규 발급', '처음 발급', '처음 받', 'register', 'registration', 'first card', 'get a card', 'apply for a card', '外国人登录', '新办', '首次办理', '申领', 'đăng ký cư trú', 'đăng ký người nước ngoài', 'làm thẻ lần đầu', 'cấp mới', 'pendaftaran orang asing', 'buat kartu pertama', 'bikin kartu baru', 'تسجيل الأجانب', 'تسجيل الإقامة', 'إصدار بطاقة أولى', 'تسجيل', '外国人登録', '新規登録'],
    change: ['변경', '바꾸', '바뀌', '바꿨', '바꿔', '신고', '갱신', '수정', '업데이트', 'change', 'changed', 'update', 'report', 'renewed passport', 'new passport', '变更', '更改', '换签', '修改', '申报', 'thay đổi', 'chuyển đổi', 'khai báo', 'cập nhật', 'ubah', 'mengubah', 'perubahan', 'lapor', 'pembaruan', 'تغيير', 'تعديل', 'تبديل', 'إبلاغ', 'تحديث', '在留資格変更', '資格変更', '変更', '申告'],
    extend: ['연장', '기간 연장', 'extend', 'extension', 'renew', '延期', '续签', '延长', 'gia hạn', 'kéo dài thời gian cư trú', 'perpanjang', 'perpanjangan izin tinggal', 'perpanjangan visa', 'perpanjangan', 'تجديد', 'تمديد', 'تمديد الإقامة', 'تجديد التأشيرة', '在留期間更新', '期間更新', '更新', '期間延長', '延長'],
    move: ['이사', '이사했', '이사 했', '전입', 'moved', 'move', 'relocat', '搬家', '搬迁', 'chuyển nhà', 'chuyển địa chỉ', 'pindah', 'pindah rumah', 'نقل سكن', 'تغيير السكن', 'انتقال', '引越し', '引っ越し', '転居'],
  };
  var QUESTION_RE = /\?|؟|？|어떻게|어떡|뭐\s*필요|무엇|무슨|필요해|필요한가|필요하나|필요할까|필요 ?해요|얼마|되나요|되나|될까|돼\b|돼요|할 수 있|하려면|할려면|하고 싶|알려|가능해|가능한가|맞지|맞나|맞아|아닌가|\bhow\b|\bwhat\b|\bwhich\b|\bcan i\b|\bdo i\b|\bneed\b|\bshould\b|\bis it\b|\bare\b.*\brequired\b|怎么|如何|什么|需要什么|多少钱|可以吗|行不行|能否|làm sao|thế nào|cần gì|bao nhiêu|được không|có được không|bagaimana|gimana|apa saja|berapa|bisa tidak|apakah bisa|كيف|ماذا|هل يمكن|كم|ما هي|ما هو|هل أحتاج/i;
  var FACETS = [
    ['fee', /수수료|비용|얼마|납부|수입인지|면제|감경|할인|\bfee\b|\bcost\b|\bprice\b|\bpay\b|exempt|费用|手续费|多少钱|lệ phí|chi phí|tiền|biaya|tarif|ongkos|رسوم|تكلفة|كم يكلف/i],
    ['documents', /서류|준비물|준비해|챙겨|뭐 필요|필요한 것|필요해|입증|증명서|사본|원본|documents?|papers?|\bneed\b|\bbring\b|prepare|checklist|材料|文件|材料清单|hồ sơ|giấy tờ|dokumen|berkas|syarat|أوراق|مستندات|وثائق|متطلبات/i],
    ['deadline', /기한|언제까지|며칠|일 이내|기간 안|deadline|within \d+|how long|by when|期限|截止时间|几天以内|thời hạn|hạn chót|trong vòng|tenggat|batas waktu|berapa hari|مهلة|كم يوم|خلال|موعد نهائي/i],
    ['eligibility', /가능|되나|될까|할 수 있|허용|자격이 되|해도 되|can i|allowed|eligible|possible|可以吗|具备资格|được không|có được|bisa tidak|bolehkah|هل يجوز|هل يحق|مسموح/i],
    ['how', /어떻게|어떡|절차|방법|순서|어디서|어디에|\bhow\b|\bwhere\b|process|procedure|steps|怎么|如何|流程|在哪|办理方式|thế nào|làm sao|thủ tục|ở đâu|bagaimana|cara|prosedur|di mana|كيف|طريقة|إجراءات|أين/i],
  ];
  var USER_PROGRAMS = [
    { id: 'gks', terms: ['gks', '정부초청장학', '정부 초청 장학', '정부초청 장학', 'korean government scholarship', 'government scholarship', '국비장학생', '국비 장학생'], statusCandidates: ['D-2', 'D-4'] },
  ];
  var PASSPORT_ONLY_REISSUE = /여권\s*(재발급|갱신|renew)|passport\s*(renew|reissue)|(تجديد|إعادة إصدار)\s*جواز\s*السفر/i;
  // Readers often omit accents or punctuation. Restrict the extra vocabulary
  // to complete phrases so a second task, code or a completed replacement can
  // still be resolved by the normal object/action and status classifiers.
  var passportPhotos = [
    '여권 사진','여권용 사진','여권 사진 사이즈','여권 사진 크기','여권 사진 규격','여권 사진 조건',
    'passport photo','passport picture','passport photo size','passport photo requirements','photo for passport','photo for my passport',
    '护照照片','護照照片','パスポート写真','パスポート用写真','ảnh hộ chiếu','foto paspor',
    'larawan sa pasaporte','фото на паспорт','photo de passeport','foto de pasaporte',
    'صورة جواز السفر','Passfoto','pasaport fotoğrafı'
  ];
  var passportQuestions = [
    '여권 만료','여권 만료일','여권 만료 기간','여권이 만료됐어요','여권이 곧 만료돼요','여권 기간 연장',
    '여권 분실','여권을 잃어버렸어요','여권을 잃어버렸습니다','여권 분실했어요','여권을 잃었어요',
    'passport renewal','passport replacement','passport expired','passport expiry','passport lost','passport expires soon',
    'my passport expired','my passport is expiring','my passport expires soon','my passport is lost',
    'i lost my passport','lost my passport','i need a new passport','i want a new passport','apply for a new passport',
    'how to get a new passport','i want to renew my passport','i need to renew my passport',
    'renew my passport','renew passport','replace my passport','reissue passport','reissue my passport',
    '护照到期','护照过期','护照遗失','护照更新','护照换发','换发护照','更新护照',
    '護照到期','護照過期','護照遺失','護照更新','護照換發','更換護照',
    'パスポート更新','パスポートの更新','パスポート再発行','パスポート紛失','パスポート期限切れ',
    'gia hạn hộ chiếu','cấp lại hộ chiếu','mất hộ chiếu','hộ chiếu hết hạn',
    'perpanjang paspor','perpanjangan paspor','paspor hilang','paspor kedaluwarsa',
    'nawala ang pasaporte','pag-renew ng pasaporte','замена паспорта','продление паспорта','паспорт просрочен',
    'заміна паспорта','поновлення паспорта','паспорт прострочений',
    'renouvellement du passeport','renouveler mon passeport','renouveler le passeport','passeport expiré',
    'renovar mi pasaporte','renovar el pasaporte','renovar pasaporte','pasaporte vencido','pasaporte caducado',
    'تجديد جواز السفر','فقدان جواز السفر','انتهت صلاحية جواز السفر',
    'Reisepass verlängern','Reisepass abgelaufen','Reisepass erneuern','pasaport yenileme','pasaportumun süresi doldu'
  ];
  var passportHints;
  function topicKey(value) {
    return fold(lower(value).normalize('NFKC')).replace(/[\s.?!。؟]+/g,'');
  }
  function passportTopic(value) {
    if (!value || value.length > 74) return '';
    if (!passportHints) {
      passportHints = new Map();
      passportPhotos.forEach(function (s) { passportHints.set(topicKey(s),'passport_photo'); });
      passportQuestions.forEach(function (s) { passportHints.set(topicKey(s),'passport_reissue'); });
    }
    var key=topicKey(value);
    if (/^여권(?:을|이)?(?:새로)?(?:재발급|다시발급|갱신|발급|신청|만들|바꾸)(?:받고|하고|고|받아야|해야|하는|받는|하기|신청)?(?:싶어요?|싶습니다|방법|절차|하려면|받으려면|려면|해요)?$/.test(key)) return 'passport_reissue';
    return passportHints.get(key)||'';
  }
  var FORM_WORDS = /원본|사본|original|copy|copies|photocop/i;
  // Everyday phrasings the procedure keywords (근무처 변경, 이직, 외국인등록) do not cover. They are
  // consulted only when nothing else matched, so an explicit procedure word always wins.
  var WORKPLACE_MOVE = /(직장|회사|일자리|근무지|일터)\s*(을|를|이|가)?\s*(바꾸|바꿨|바꿔|바뀌|바뀐|옮기|옮겼|옮겨|옮길|변경)|\b(change|changed|changing|switch|switched|switching)\s+(my\s+|of\s+)?(job|jobs|employer|company)\b|换工作|换雇主|chuyển\s+(nơi\s+làm\s+việc|công\s+việc)|pindah\s+kerja|تغيير\s+مكان\s+العمل/i;
  var FIRST_ARRIVAL = /처음|최초|입국\s*(후|하고|해서|했)|한국에\s*(와서|왔|도착)|막\s*왔|\bfirst\b|just arrived|newly arrived|after arriving/i;

  /* ---------------------------------------------- more UI languages ------ */
  // ru · fr · es · de · tr · uk · tl. Search vocabulary only (how people name a card, a move, an
  // extension); the procedures, documents and sources stay those of the bundle.
  var MORE_OBJECTS = {
    card: ['вид на жительство', 'карта иностранца', 'карточка иностранца', 'регистрационная карта', 'посвідка на проживання', 'картка іноземця', 'картки іноземця', 'реєстраційна картка', 'carte de séjour', 'titre de séjour', "carte d'étranger", "carte d'enregistrement", 'tarjeta de residencia', 'tarjeta de extranjero', 'tarjeta de registro', 'aufenthaltskarte', 'aufenthaltstitel', 'ausländerausweis', 'registrierungskarte', 'ikamet kartı', 'oturma kartı', 'yabancı kartı', 'kayıt kartı', 'kard ng paninirahan', 'arc card'],
    registration_info: ['регистрационные данные', 'данные регистрации', 'реєстраційні дані', "informations d'enregistrement", "données d'enregistrement", 'datos de registro', 'registrierungsdaten', 'meldedaten', 'kayıt bilgileri', 'impormasyon sa rehistro'],
    passport: ['паспорт', 'passeport', 'pasaporte', 'reisepass', 'pasaport'],
    address: ['адрес', 'место жительства', 'адреса', 'місце проживання', 'adresse', 'dirección', 'domicilio', 'wohnort', 'wohnsitz', 'adres', 'tirahan'],
    school: ['школа', 'университет', 'учебное заведение', 'університет', 'навчальний заклад', 'école', 'université', 'établissement scolaire', 'escuela', 'universidad', 'institución educativa', 'schule', 'universität', 'hochschule', 'okul', 'üniversite', 'paaralan', 'unibersidad', 'eskwelahan'],
    name: ['смена имени', 'фамилия', 'дата рождения', 'смена гражданства', 'зміна імені', 'прізвище', 'дата народження', 'changement de nom', 'date de naissance', 'changement de nationalité', 'cambio de nombre', 'fecha de nacimiento', 'cambio de nacionalidad', 'namensänderung', 'geburtsdatum', 'isim değişikliği', 'doğum tarihi', 'uyruk değişikliği', 'pangalan', 'petsa ng kapanganakan'],
    residence_proof: ['договор аренды', 'подтверждение места жительства', 'договір оренди', 'підтвердження місця проживання', 'contrat de location', 'justificatif de domicile', "attestation d'hébergement", 'contrato de alquiler', 'contrato de arrendamiento', 'comprobante de domicilio', 'mietvertrag', 'wohnungsgeberbestätigung', 'wohnsitznachweis', 'kira sözleşmesi', 'ikamet belgesi', 'kontrata ng upa', 'patunay ng tirahan']
  };
  var MORE_ACTIONS = {
    reissue: ['перевыпуск', 'повторная выдача', 'потерял', 'потеряла', 'утерян', 'утеря', 'повреждён', 'поврежден', 'восстановить карт', 'повторна видача', 'перевипуск', 'загубив', 'загубила', 'загубленої', 'втрачен', 'пошкоджен', 'perdu', 'perdue', 'perte', 'duplicata', 'remplacement', 'endommagé', 'endommagée', 'volé', 'volée', 'perdí', 'pérdida', 'extravío', 'reposición', 'duplicado', 'dañada', 'dañado', 'robada', 'robado', 'verloren', 'verlust', 'neuausstellung', 'ersatzkarte', 'beschädigt', 'gestohlen', 'kaybettim', 'kayboldu', 'kayıp', 'hasarlı', 'çalındı', 'nawala', 'nawawala', 'nasira', 'napinsala', 'kapalit'],
    register: ['регистрация иностранца', 'зарегистрироваться', 'первичная регистрация', 'получить карту', 'реєстрація іноземця', 'зареєструватися', 'отримати картку', 'enregistrement des étrangers', "s'enregistrer", 'première carte', 'obtenir une carte', 'registro de extranjeros', 'registrarme', 'registrarse', 'primera tarjeta', 'obtener la tarjeta', 'ausländerregistrierung', 'registrieren', 'erste karte', 'yabancı kaydı', 'kayıt olmak', 'kayıt yaptırmak', 'ilk kart', 'magparehistro', 'pagpaparehistro', 'unang card'],
    change: ['изменение', 'изменить', 'смена', 'сменить', 'поменять', 'зміна', 'змінити', 'поміняти', 'changement', 'changer', 'modifier', 'modification', 'déclarer', 'cambio', 'cambiar', 'modificar', 'notificar', 'änderung', 'ändern', 'wechsel', 'wechseln', 'melden', 'değişiklik', 'değiştirmek', 'değiştirme', 'değiştirdim', 'bildirim', 'palitan', 'pagbabago', 'baguhin', 'iulat'],
    extend: ['продление', 'продлить', 'продлевать', 'продовження', 'продовжити', 'prolongation', 'prolonger', 'renouvellement', 'renouveler', 'prórroga', 'prorrogar', 'renovación', 'renovar', 'extensión', 'verlängerung', 'verlängern', 'uzatma', 'uzatmak', 'süre uzatımı', 'kalış süresini uzat', 'pagpapalawig', 'palawigin'],
    move: ['переезд', 'переехал', 'переехала', 'переїзд', 'переїхав', 'переїхала', 'déménagement', 'déménagé', 'déménager', 'mudanza', 'me mudé', 'mudarme', 'umzug', 'umgezogen', 'umziehen', 'taşındım', 'taşınma', 'taşınmak', 'lumipat ng bahay', 'lumipat ako']
  };
  Object.keys(MORE_OBJECTS).forEach(function (k) { OBJECTS[k] = OBJECTS[k].concat(MORE_OBJECTS[k]); });
  Object.keys(MORE_ACTIONS).forEach(function (k) { ACTIONS[k] = ACTIONS[k].concat(MORE_ACTIONS[k]); });
  var MORE_QUESTION = /как |как$|что нужно|сколько|можно ли|какие |як |скільки|чи можна|які |comment |combien|quels|quelles|puis-je|est-ce que|cómo|cuánto|cuánta|qué |puedo|necesito|\bwie\b|\bwas\b|kann ich|welche|brauche ich|nasıl|ne kadar|hangi|gerekir mi|mıyım|miyim|paano|magkano|ano ang|pwede ba|kailangan ba|lam sao|the nao|can gi|bao nhieu|duoc khong|co duoc khong/i;
  QUESTION_RE = new RegExp(QUESTION_RE.source + '|' + MORE_QUESTION.source, 'i');
  var MORE_FACETS = {
    fee: 'пошлин|стоимост|сколько стоит|збір|вартість|скільки коштує|frais|coût|combien coûte|tarif|tasa|costo|cuánto cuesta|gebühr|kosten|was kostet|harç|ücret|ne kadar tutar|bayad|magkano|le phi|chi phi',
    documents: 'документ|справк|документи|документів|pièces|justificatif|documents requis|documentos|requisitos|unterlagen|dokumente|belge|evrak|dokumento|requirements|ho so|giay to',
    deadline: 'срок|до какого|термін|до якого|délai|date limite|plazo|fecha límite|frist|bis wann|süre|son tarih|deadline|hanggang kailan|thoi han|han chot',
    eligibility: 'можно ли|разрешено|чи можна|дозволено|puis-je|ai-je le droit|autorisé|puedo|está permitido|darf ich|ist es erlaubt|yapabilir miyim|izin var mı|pwede ba|maaari ba|duoc khong',
    how: 'как |порядок|процедур|як |порядок дій|comment |procédure|démarche|cómo|procedimiento|trámite|\\bwie\\b|ablauf|verfahren|nasıl|prosedür|işlem|paano|proseso|lam sao|the nao|thu tuc'
  };
  FACETS.forEach(function (f) { if (MORE_FACETS[f[0]]) f[1] = new RegExp(f[1].source + '|' + MORE_FACETS[f[0]], 'i'); });
  WORKPLACE_MOVE = new RegExp(WORKPLACE_MOVE.source + '|сменить работ|смена работодател|поменять работ|змінити робот|зміна роботодавц|changer d.employeur|changer de travail|changer d.emploi|cambiar de trabajo|cambiar de empleador|cambio de empleador|arbeitgeber wechseln|arbeitgeberwechsel|job wechseln|stelle wechseln|iş değiştir|işveren değiştir|işyeri değiş|lumipat ng trabaho|magpalit ng trabaho|palit ng employer|chuyen noi lam viec|chuyen cong viec|doi cong ty|nhay viec', 'i');
  FIRST_ARRIVAL = new RegExp(FIRST_ARRIVAL.source + '|впервые|только приехал|только что приехал|вперше|щойно приїхав|première fois|je viens d.arriver|primera vez|acabo de llegar|zum ersten mal|gerade angekommen|neu angekommen|ilk kez|yeni geldim|unang beses|kararating|lan dau|moi den', 'i');

  /* ------------------------------------------------------------- folding -- */
  // Lets the same lexicon match how people actually type: no Vietnamese tones ("gia han"), no
  // accents (prorroga, verlangerung), Turkish dotless i, ß, ё, Arabic without hamza/harakat, and
  // Traditional Chinese (folded to the Simplified lexicon via ParadisoZhT when it is loaded).
  // A query whose fold is itself (Korean, plain English) is matched exactly as before.
  function fold(text) {
    var s = String(text == null ? '' : text);
    if (typeof s.normalize === 'function') s = s.normalize('NFKC');
    // Compound words are also published with non-breaking hyphens
    // ("Registration-information report"). Fold only Latin word
    // boundaries. Status codes such as E-7-4 remain untouched.
    s = s.toLowerCase().replace(/([a-z])[\s‐‑‒–—―−﹣－-]+(?=[a-z])/g, '$1 ');
    var Z = root.ParadisoZhT;
    if (Z && typeof Z.toSimplified === 'function') s = Z.toSimplified(s);
    if (typeof s.normalize === 'function') s = s.normalize('NFD').replace(/([a-z])[̀-ͯ]+/g, '$1').normalize('NFC');
    return s.replace(/đ/g, 'd').replace(/ı/g, 'i').replace(/ß/g, 'ss').replace(/ё/g, 'е')
      .replace(/[ً-ْـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
  }
  // The text the lexicons see: the query, plus its folded form when that differs.
  function matchText(text) { var f = fold(text); return f === text ? text : text + '\n' + f; }
  // Every lexicon also carries the folded spelling of each term.
  function withFolded(list) {
    var out = list.slice(), seen = {};
    list.forEach(function (t) { seen[lower(t)] = true; });
    list.forEach(function (t) { var f = fold(t); if (!seen[f]) { seen[f] = true; out.push(f); } });
    return out;
  }
  Object.keys(OBJECTS).forEach(function (k) { OBJECTS[k] = withFolded(OBJECTS[k]); });
  Object.keys(ACTIONS).forEach(function (k) { ACTIONS[k] = withFolded(ACTIONS[k]); });
  USER_PROGRAMS.forEach(function (p) { p.terms = withFolded(p.terms); });

  function lower(s) { return String(s || '').toLowerCase(); }
  function hasTerm(text, term) {
    var word = lower(term);
    if (word === 'arc') return /(^|[^a-z])arc($|[^a-z])/.test(text);
    if (word === 'lease') return /(^|[^a-z])lease($|[^a-z])/.test(text);
    return text.indexOf(word) >= 0;
  }
  function findTerms(text, list) { var hits = []; list.forEach(function (t) { if (hasTerm(text, t)) hits.push(t); }); return hits; }
  function longest(hits) { return hits.slice().sort(function (a, b) { return b.length - a.length; })[0] || null; }

  /* --------------------------------------------------------- extraction -- */
  function extractObjects(text) {
    var out = {};
    Object.keys(OBJECTS).forEach(function (k) { var h = findTerms(text, OBJECTS[k]); if (h.length) out[k] = longest(h); });
    return out;
  }
  function stripObjects(text, objects) {
    var out = text;
    Object.keys(objects).forEach(function (k) { OBJECTS[k].forEach(function (t) { out = out.split(lower(t)).join(' '); }); });
    return out;
  }
  function extractActions(text) {
    var out = {};
    Object.keys(ACTIONS).forEach(function (k) { var h = findTerms(text, ACTIONS[k]); if (h.length) out[k] = longest(h); });
    return out;
  }
  function extractOffice(text, localPractice) {
    var offices = (localPractice && localPractice.offices) || [];
    var best = null;
    offices.forEach(function (o) {
      (o.aliases || []).forEach(function (a) {
        var al = lower(a);
        if (al.length < 2) return;
        // Korean aliases match as substrings ("제주에서"); Latin aliases need word boundaries ("jeju" not "jejudo…")
        var ok = /[a-z]/.test(al) ? new RegExp('(^|[^a-z])' + al.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z])').test(text) : text.indexOf(al) >= 0;
        if (ok && (!best || al.length > best.alias.length)) best = { id: o.id, name_ko: o.name_ko, name_en: o.name_en, alias: al };
      });
    });
    return best;
  }
  function extractUserProgram(text) {
    for (var i = 0; i < USER_PROGRAMS.length; i++) { if (findTerms(text, USER_PROGRAMS[i].terms).length) return USER_PROGRAMS[i]; }
    return null;
  }
  var REISSUE_REASON_FALLBACK = {
    lost: ['분실', '잃어버', '잃었', '없어졌', 'lost', 'missing', '遗失', '丢失', 'mất', 'bị mất', 'hilang', 'kehilangan', 'فقدان', 'مفقود', 'ضياع'],
    damaged: ['훼손', '헐', '찢어', '깨졌', '망가', 'damaged', 'broken', 'worn', '破损', '损坏', 'hỏng', 'bị hỏng', 'rusak', 'تالف', 'تلف', 'مكسور'],
    no_space: ['기재란', '적는 난', '칸이 부족', 'no space', '满页', 'hết chỗ', 'penuh', 'لا توجد مساحة'],
    status_change: ['자격 변경 후', '자격변경 후', 'after status change', '变更加签后', 'sau khi đổi visa', 'setelah ganti visa', 'بعد تغيير الإقامة'],
    info_change: ['이름 바뀌', '개명', '국적 변경', '국적이 바뀌', 'name change', '改名', 'đổi tên', 'ganti nama', 'تغيير الاسم']
  };
  [['lost', ['потерял', 'потеряла', 'утерян', 'утеря', 'загубив', 'загубила', 'загубленої', 'втрачен', 'perdu', 'perdue', 'perte', 'perdí', 'pérdida', 'extravío', 'verloren', 'verlust', 'kaybettim', 'kayboldu', 'kayıp', 'nawala', 'nawawala', 'volé', 'robada', 'robado', 'gestohlen', 'çalındı', 'украден', 'вкраден']],
   ['damaged', ['повреждён', 'поврежден', 'пошкоджен', 'endommagé', 'endommagée', 'dañada', 'dañado', 'beschädigt', 'hasarlı', 'nasira', 'napinsala']]].forEach(function (x) {
    REISSUE_REASON_FALLBACK[x[0]] = REISSUE_REASON_FALLBACK[x[0]].concat(x[1]);
  });
  Object.keys(REISSUE_REASON_FALLBACK).forEach(function (k) { REISSUE_REASON_FALLBACK[k] = withFolded(REISSUE_REASON_FALLBACK[k]); });

  function extractReissueReason(text, bundle) {
    var dim = bundle && bundle.reissue_reason;
    var best = null;
    if (dim) {
      dim.options.forEach(function (o) { (o.aliases || []).forEach(function (a) { var al = lower(a); if (hasTerm(text, al) && (!best || al.length > best.len)) best = { id: o.id, len: al.length }; }); });
    }
    Object.keys(REISSUE_REASON_FALLBACK).forEach(function (rid) {
      REISSUE_REASON_FALLBACK[rid].forEach(function (a) {
        var al = lower(a);
        if (hasTerm(text, al) && (!best || al.length > best.len)) best = { id: rid, len: al.length };
      });
    });
    return best ? best.id : null;
  }
  function facetOf(text) {
    for (var i = 0; i < FACETS.length; i++) { if (FACETS[i][1].test(text)) return FACETS[i][0]; }
    return null;
  }

  /* ------------------------------------------------- procedure composition -- */
  // Returns { procedure, candidates, why } from object × action, or null to fall back to keywords.
  function composeProcedure(text, objects, actions) {
    if (objects.passport && /대사관|영사관|embassy|consulate/i.test(text) && /갱신|재발급|renew|reissue/i.test(text) && !/신고|report|등록사항/i.test(text)) {
      return { procedure: null, candidates: [], why: 'passport_issuance_authority', hint: 'passport_reissue' };
    }
    if (objects.card && FIRST_ARRIVAL.test(text) && /신청|발급|apply|get|issue/i.test(text) && !actions.reissue) {
      return { procedure: 'registration', candidates: ['registration'], why: 'object:card+first application' };
    }
    // A particle or intervening words ("여권을 다시 발급", "renew my
    // passport") must not let the fallback keyword 재발급 mean an ARC.
    if (objects.passport && (actions.reissue || PASSPORT_ONLY_REISSUE.test(text) ||
        /갱신|renew|re[ -]?issue|재발행|만료|expired?/i.test(text)) &&
        !objects.card && !objects.registration_info && !actions.change) {
      return { procedure: null, candidates: [], why: 'passport_reissue_is_not_immigration', hint: 'passport_reissue' };
    }
    if (objects.registration_info) return { procedure: 'registration_info_report', candidates: ['registration_info_report'], why: 'object:registration_info' };
    if (objects.passport && (actions.change || actions.reissue) && (objects.card || actions.change)) {
      // "여권 바뀌었어", "외국인등록증에 여권번호 바꾸려면", "여권 재발급 후 신고" → registration-information report
      return { procedure: 'registration_info_report', candidates: ['registration_info_report'], why: 'object:passport+change', changeKind: 'passport' };
    }
    if (objects.card && actions.reissue) return { procedure: 'card_reissue', candidates: ['card_reissue'], why: 'object:card+reissue' };
    if (objects.card && actions.register && !actions.reissue) return { procedure: 'registration', candidates: ['registration'], why: 'object:card+register' };
    if (objects.card && !actions.register && !actions.change && !actions.extend) {
      return { procedure: null, candidates: ['card_reissue', 'registration'], why: 'object:card only', ambiguous: true };
    }
    if (actions.reissue && !objects.passport && !objects.school && !objects.address) return { procedure: 'card_reissue', candidates: ['card_reissue'], why: 'action:reissue (card assumed)', assumedObject: 'card' };
    // "체류지 입증서류" is a document about the address, not an address change: only an explicit move/change makes it a report.
    if (objects.address && !(objects.residence_proof && !actions.move && !actions.change) && (actions.change || actions.move || !actions.extend)) return { procedure: 'residence_report', candidates: ['residence_report'], why: 'object:address' };
    if (objects.school && actions.change) return { procedure: 'registration_info_report', candidates: ['registration_info_report'], why: 'object:school+change', changeKind: 'school' };
    if (objects.name && actions.change) return { procedure: 'registration_info_report', candidates: ['registration_info_report'], why: 'object:name+change', changeKind: 'name' };

    // 1. Extension: actions.extend without passport-only reissue
    if (actions.extend && !objects.passport) {
      return { procedure: 'extension', candidates: ['extension'], why: 'action:extend' };
    }

    // 2. Status change intent: requires explicit status/visa change phrase
    var STATUS_CHANGE_TERMS = /换签|换签证|chuyển\s*đổi\s*visa|chuyển\s*đổi\s*tư\s*cách|chuyen\s*doi\s*(visa|tu\s*cach)|смена\s*(статуса|визы)|изменение\s*статуса|сменить\s*визу|зміна\s*(статусу|візи)|змінити\s*візу|changement\s*de\s*(statut|visa)|changer\s*de\s*(statut|visa)|cambio\s*de\s*(estatus|visa|visado)|cambiar\s*de\s*(estatus|visa|visado)|statuswechsel|visumwechsel|statusänderung|statusanderung|(statü|statu|vize)\s*değişikliği|(statu|vize)\s*degisikligi|palit\s*ng\s*(visa|status)|pagpapalit\s*ng\s*(visa|status)|ganti\s*visa|ubah\s*status|تغيير\s*(وضع\s*الإقامة|التأشيرة|الإقامة)|체류자격\s*변경|자격\s*변경|在留資格変更|資格変更|\bstatus\s*change\b|\bchange\s*status\b|\bchange\s*visa\b|\bswitch\s*visa\b/i;
    var hasVisaOrStatusWord = /비자|체류자격|자격|visa|status|tư\s*cách|tu\s*cach|виз|статус|віз|visado|visum|vize|statut|estatus|statü|إقامة|تأشيرة|滞留资格|签证|在留資格|在留/i.test(text);
    if (STATUS_CHANGE_TERMS.test(text) || (actions.change && hasVisaOrStatusWord && !objects.card && !objects.passport && !objects.school && !objects.name && !objects.address)) {
      return { procedure: 'status_change', candidates: ['status_change'], why: 'action:change_status' };
    }

    return null;
  }

  // Match a complete procedure name, with at most one known code. A
  // "registration card" alone must not resolve to a registration procedure.
  var taskNames;
  function taskKey(s) {
    return topicKey(s).replace(/['’·:]/g, '');
  }
  function namedProcedure(interp) {
    if (!root.VisableProcedureNames || !interp.query || interp.query.length > 100 ||
        interp.unknownCodes.length || interp.codes.length > 1) return null;
    var token = interp.codes[0];
    if (token && (token.fromAlias || token.fromUnknown)) return null;
    var label = interp.query;
    if (token) label = label.slice(0, token.at) + label.slice(token.end);
    if (!taskNames) {
      taskNames = new Map();
      Object.keys(root.VisableProcedureNames).forEach(function (id) {
        root.VisableProcedureNames[id].forEach(function (term) {
          var k = taskKey(term);
          taskNames.set(k, taskNames.has(k) && taskNames.get(k) !== id ? null : id);
        });
      });
    }
    return taskNames.get(taskKey(label));
  }

  function registryFor(bundle, procedure) {
    var reg = (bundle && bundle.procedure_registry) || [];
    for (var i = 0; i < reg.length; i++) if (reg[i].procedure === procedure) return reg[i];
    return null;
  }

  /* ----------------------------------------------------------------- route -- */
  // Direction, not mention order, assigns a pair. Consumers without the full
  // guidance interpreter must provide a Set of known, exact public codes.
  function statusRoles(query, knownCodes, parsed) {
    var q = String(query || '').replace(/[‐‑‒–—―−﹣－]/g, '-');
    var tokens = [], unknown = false;
    if (parsed) {
      tokens = parsed.codes.filter(function (c) { return !c.fromUnknown && !c.fromAlias; });
      unknown = parsed.unknownCodes.length > 0;
    } else if (knownCodes && typeof knownCodes.has === 'function') {
      q = q.replace(/\bnot\s+[A-Z]-\d+(?:-[A-Z0-9]+)?\b|[A-Z]-\d+(?:-[A-Z0-9]+)?\s*(?:은|는|이|가)?\s*(?:말고|아니라|아닌|아님)/gi, ' ');
      var re = /(^|[^a-z0-9])([a-z]-?\d{1,2}(?:-[a-z0-9]+)?)(?![a-z0-9])/gi, match;
      while ((match = re.exec(q))) {
        var code = match[2].toUpperCase().replace(/^([A-Z])(\d)/, '$1-$2');
        if (!knownCodes.has(code)) { unknown = true; continue; }
        if (!tokens.some(function (t) { return t.code === code; })) tokens.push({ code: code, at: re.lastIndex - match[2].length, end: re.lastIndex });
      }
    }
    var codes = tokens.map(function (c) { return c.code; });
    var result = { currentStatus: null, targetStatus: null, statusCodes: codes, needsRoleConfirmation: unknown || codes.length > 1 };
    if (unknown || codes.length !== 2) return result;
    var a = tokens[0], b = tokens[1];
    var between = q.slice(a.end, b.at).trim(), after = q.slice(b.end).trim();
    var prefix = q.slice(0, a.at);
    if (/비교|차이|\b(?:vs\.?|or|versus|compare|between)\b|또는|아니면|比较|比較/i.test(q)) return result;
    if (/적혀|표기|printed|written/i.test(q)) return result;
    var direct = /^(?:->|→|⇒|to|into|sang|ke|至|到|转为|轉為|换成|換成|إلى|الى|から|에서|부터|на|vers|a|à)$/i.test(between);
    var change = /변경|바꾸|바꿀|바꿔|바꿨|전환|\bchange\b|\bswitch\b|chuyển|chuyen|ganti|ubah|变更|换签|換簽|変更|تغيير|смен|змін|changer|changement|cambiar|cambio|wechsel|ändern|değiş|degis|palit/i.test(q);
    var from = /^(?:에서|부터|から)/.test(between) || /(?:\bfrom|từ|dari|현재(?:는)?|지금(?:은)?)\s*$/i.test(prefix);
    var to = /^(?:으로|로|へ|に)/.test(after) || /(?:->|→|\bto|\bsang|\bke|\binto)\s*$/i.test(between);
    var reverse = /(?:\bto|\binto|목표)\s*$/i.test(prefix) || /^(?:으로|로|へ|に)/.test(between) || /(?:\bfrom|현재(?:는)?)\s*$/i.test(between) || /^(?:에서|부터|から)/.test(after);
    if (reverse && !(from || to) && (change || /\bfrom$/i.test(between))) {
      result.currentStatus = b.code; result.targetStatus = a.code;
    } else if (!reverse && ((direct && !/^(?:에서|부터|から|a|à|на)$/i.test(between)) || (change && (direct || from || to)) || (from && to))) {
      result.currentStatus = a.code; result.targetStatus = b.code;
    } else return result;
    result.needsRoleConfirmation = false;
    return result;
  }

  // A signal for the guided question only, not a procedure or a status
  // assignment. Explicit procedure names remain ordinary search shortcuts.
  function isJobSwitch(query) {
    var text = matchText(lower(String(query || '').trim()));
    if (/근무처\s*(변경|추가|신고)|체류\s*자격\s*변경|(?:change|switch|changing)\s+(?:my\s+|of\s+)?(?:visa|status)|workplace (?:change|report)|(?:이직|직장\s*변경)\s*(?:말고|아니|안\s*해)/i.test(text)) return false;
    return WORKPLACE_MOVE.test(text) ||
      /이직|(?:직장|회사|근무지|일자리|일터)\s*(?:을|를|이|가)?\s*(?:바꿀|옮깁|옮길|옮긴|바꿉)|(?:다른|새)\s*회사(?:로|에)|\b(?:change|changed|changing|switch|switched|switching)\s+(?:my\s+)?workplace\b|\b(?:new employer|another company)\b|転職|転社|職場を変|换公司|換公司|換工作|換雇主|تغيير صاحب العمل/i.test(text);
  }

  function route(query, bundle, opts) {
    opts = opts || {};
    var SG = root.VisableStatusGuidance;
    var q = String(query || '').trim();
    var text = matchText(lower(SG && SG.positiveQuery ? SG.positiveQuery(q) : q));
    var interp = SG && typeof SG.interpret === 'function' ? SG.interpret(q, bundle, { noRouter: true }) : { query: q, codes: [], aliasCandidates: [], aliasQuestion: null, procedure: null, program: null, preAnswers: {}, keywords: [], confidence: 'LOW', unknownCodes: [] };
    var objects = extractObjects(text);
    // Actions are matched on the text with the object words removed, so "외국인등록증" never yields the
    // action "외국인등록" and "registration card" never yields "registration".
    var actions = extractActions(stripObjects(text, objects));
    // Completed passport replacement differs from a request to issue a passport.
    if (objects.passport) {
      if (/여권(?:을|이)?\s*(?:새로\s*(?:만들었|받았|발급\s*받았)|(?:재발급|갱신)\s*(?:했|받았))|(?:got|received) (?:a |my )?new passport|renewed my passport/i.test(text)) actions.change = ['passport'];
      // 갱신 also belongs to the "change" lexicon. An application for a
      // renewal is not itself a report of an already completed change.
      else if (/갱신/.test(text) && !/신고|변경|바뀌|바꿨|바꿔|등록사항|report/i.test(text)) delete actions.change;
    }
    if (!objects.passport && /^(?:(?:한국에?서?\s*)?(?:좀\s*)?더\s*(?:오래\s*)?(?:있|머물|살)고\s*싶(?:어|어요|습니다)?|(?:비자|체류\s*기간)(?:가|이)?\s*(?:곧|이제)\s*(?:끝나|끝나요|만료돼요)|(?:i want to )?stay longer(?: in korea)?|my visa (?:is expiring|expires) soon)[.!?。 ]*$/i.test(text.trim())) actions.extend = ["extension"];
    var named = namedProcedure(interp);
    // An exact reissue label contains more than a card name. Only that
    // complete label can supply this action when a verb is unfamiliar.
    if (named === 'card_reissue' && objects.card && !actions.reissue) actions.reissue = 'card_reissue';
    var topic=passportTopic(q);
    var composed = topic ? {procedure:null, candidates:[], hint:topic, why:'passport_standalone'} : composeProcedure(text, objects, actions);
    if (named && !composed?.ambiguous && !composed?.hint && named !== composed?.procedure) {
      composed = { procedure: named, candidates: [named], why: 'explicit_procedure_name' };
      if (named === 'registration_info_report' && objects.passport) composed.changeKind = 'passport';
    }
    var procedure = composed && composed.procedure ? composed.procedure : ((composed && (composed.ambiguous || composed.hint)) ? null : interp.procedure);
    var candidates = composed && composed.candidates && composed.candidates.length ? composed.candidates : (procedure ? [procedure] : []);
    // Two explicitly requested procedures need a choice, not whichever object's
    // keyword happened to win. Completed background events do not trigger this.
    if (/(?:연장|extend|extension)[^.!?]{0,20}(?:하고|및|그리고|\band\b)[^.!?]{0,30}(?:주소|체류지|address)[^.!?]{0,15}(?:변경|신고|change|report)/i.test(text)) {
      procedure = null; candidates = ['extension', 'residence_report'];
      composed = { ambiguous: true, why: 'multiple_requested_procedures' };
    }
    // A keyword-only "registration" hit caused by an object word (arc / residence card) is not a procedure.
    if (!composed && interp.procedure === 'registration' && objects.card && !actions.register) { procedure = null; candidates = ['card_reissue', 'registration']; composed = { ambiguous: true, why: 'keyword registration from object word' }; }
    if (!procedure && !candidates.length && !composed) {
      if (WORKPLACE_MOVE.test(text)) { procedure = 'workplace_change'; candidates = [procedure]; composed = { procedure: procedure, candidates: candidates, why: 'phrase:workplace move' }; }
      else if (actions.register && FIRST_ARRIVAL.test(text) && !objects.school && !objects.passport) { procedure = 'registration'; candidates = [procedure]; composed = { procedure: procedure, candidates: candidates, why: 'phrase:first registration' }; }
    }
    var office = extractOffice(text, opts.localPractice || (bundle && bundle.local_practice) || null);
    var userProgram = extractUserProgram(text);
    var isQuestion = QUESTION_RE.test(q) || QUESTION_RE.test(text) || (q.length > 18 && /[가-힣]{2,}(요|죠|어|까|나)\s*$/.test(q));
    var facet = isQuestion ? facetOf(text) : facetOf(text);
    var roles = interp.roles || statusRoles(q, null, interp);
    var status = interp.codes.length ? interp.codes[0].code : null;
    if (roles.targetStatus && procedure !== 'status_change') {
      // The user also specified another task. Ask which status it concerns.
      roles.currentStatus = null; roles.targetStatus = null; roles.needsRoleConfirmation = true;
    }
    if (roles.statusCodes.length === 1 && !roles.needsRoleConfirmation) {
      if (procedure === 'status_change') roles.targetStatus = status;
      else roles.currentStatus = status;
    }
    if (roles.statusCodes.length > 1 && roles.needsRoleConfirmation) status = null;
    var statusExact = !!(status && interp.codes[0].exact);
    // A user program can stand in for the status family (GKS → student statuses) so the question is not a dead end.
    var aliasQuestion = interp.aliasQuestion || null;
    var statusCandidates = interp.aliasCandidates || [];
    if (!status && !aliasQuestion && !procedure && !interp.unknownCodes.length &&
        /^(?:결혼(?:했어요|했습니다|했는데 어떤 절차가 필요한가요)|i (?:just )?got married)[.?! ]*$/i.test(text.trim())) {
      const spouse = bundle?.aliases?.find(a=>a.terms.includes('배우자'));
      if (spouse) { aliasQuestion=spouse; statusCandidates=spouse.candidates; }
    }
    if (!status && !aliasQuestion && userProgram && userProgram.statusCandidates && bundle && bundle.aliases) {
      var studentAlias = bundle.aliases.filter(function (a) { return a.candidates.join(',') === userProgram.statusCandidates.join(','); })[0];
      if (studentAlias) { aliasQuestion = studentAlias; statusCandidates = studentAlias.candidates; }
    }
    var conditions = {};
    if (procedure === 'card_reissue' || (candidates.indexOf('card_reissue') >= 0)) { var r = extractReissueReason(text, bundle); if (r) conditions.reissue_reason = r; }
    if (composed && composed.changeKind) conditions.change_kind = composed.changeKind;
    if (objects.residence_proof) conditions.document_focus = 'residence_proof';
    if (userProgram) conditions.program = userProgram.id;
    // False-premise questions without a procedure: never confirm a universal rule. The renderer answers with the
    // procedure-specific evidence the bundle actually holds (form varies by procedure; office ≠ baseline).
    var hint = composed && composed.hint || null;
    if (!procedure && !candidates.length && FORM_WORDS.test(text) && (objects.passport || objects.residence_proof || objects.card)) hint = 'form_varies';
    if (!procedure && office && objects.residence_proof) hint = 'local_premise';
    var registry = procedure ? registryFor(bundle, procedure) : null;
    var requirement = registry ? registry.context_requirement : null;
    var needs = [];
    if (procedure && !status && !aliasQuestion) {
      if (requirement === 'STATUS_INDEPENDENT' || requirement === 'STATUS_OPTIONAL') { /* nothing blocks */ }
      else needs.push('status');
    }
    // classification
    var structure;
    if (interp.program && !procedure && !status) structure = 'SPECIAL_PROGRAM';
    else if (procedure && (status || aliasQuestion)) structure = 'STATUS_PROCEDURE';
    else if (procedure && !status) structure = (requirement === 'STATUS_INDEPENDENT' || requirement === 'STATUS_OPTIONAL') ? 'ADMINISTRATIVE_TASK' : 'PROCEDURE_ONLY';
    else if (!procedure && candidates.length > 1) structure = 'AMBIGUOUS';
    else if (!procedure && status) structure = 'STATUS_ONLY';
    else if (!procedure && aliasQuestion) structure = 'AMBIGUOUS';
    else structure = 'UNKNOWN';
    var intent = isQuestion && structure !== 'UNKNOWN' ? 'NATURAL_LANGUAGE_QUESTION' : structure;
    if (isQuestion && structure === 'UNKNOWN') intent = 'UNKNOWN';
    var confidence = 'LOW';
    if (procedure && (status || requirement === 'STATUS_INDEPENDENT' || requirement === 'STATUS_OPTIONAL')) confidence = 'HIGH';
    else if (procedure || status || interp.program) confidence = 'MEDIUM';
    if (composed && composed.assumedObject) confidence = 'MEDIUM';
    if (roles.needsRoleConfirmation) confidence = 'LOW';
    return {
      query: q, intent: intent, structure: structure, isQuestion: isQuestion, facet: facet,
      currentStatus: roles.currentStatus, targetStatus: roles.targetStatus,
      statusCodes: roles.statusCodes, needsRoleConfirmation: roles.needsRoleConfirmation,
      status: status, statusExact: statusExact, statusCandidates: statusCandidates, aliasQuestion: aliasQuestion,
      substatus: statusExact ? status : null,
      namedProcedure: !!named && named === procedure,
      procedure: procedure, procedureCandidates: candidates, procedureAmbiguous: !!(composed && composed.ambiguous),
      procedureWhy: composed ? composed.why : (interp.procedure ? 'keyword' : null), hint: hint, hintObject: hint === 'form_varies' ? (objects.passport ? 'passport' : (objects.residence_proof ? 'residence_proof' : 'card')) : null,
      object: Object.keys(objects)[0] || null, objects: objects, actions: actions,
      office: office, program: interp.program || null, userProgram: userProgram ? userProgram.id : null,
      conditions: conditions, contextRequirement: requirement, registry: registry, needs: needs,
      confidence: confidence, interp: interp,
    };
  }

  // Route on the relationships in a question, never length alone. Short factual
  // questions and one status change stay in the deterministic search.
  function assessComplexity(query) {
    var q = String(query || '').trim();
    var topics = [
      /연장|만료|extend|extension|expir/i,
      /자격\s*변경|비자\s*변경|change\s*(my\s*)?(visa|status)|switch\s*(visa|status)/i,
      /출국|재입국|돌아오|다녀|leave\s*korea|re.?entry|travel|return\s*to/i,
      /이사|주소|전입|address|moved/i,
      /취업|근무처|이직|알바|아르바이트|workplace|employer|part.time|job/i,
      /혼인|결혼|이혼|배우자|marri|divorc|spouse/i,
      /등록증|외국인등록|residen(t|ce)\s*(card|registration)|\barc\b/i
    ].filter(function (re) { return re.test(q); }).length;
    var linked = /동시에|그리고|그런데|하지만|만약|경우|중인데|하면서|하고.*(싶|해야|가능|하려)|뒤에|전에|후에|if\b|while\b|but\b|before\b|after\b|at the same time/i.test(q);
    var questions = (q.match(/[?？]/g) || []).length;
    var codes = q.toUpperCase().match(/[A-H]\s*-\s*\d{1,2}(?:\s*-\s*(?:\d+|T))?/g) || [];
    var compare = /비교|차이|다른\s*점|어느|어떤.*(유리|낫)|중.*(유리|낫)|compare|differen|\bvs\.?(?=\s|$)|versus|which.*(better|best)/i.test(q);
    var exception = /거절|불허|위반|초과체류|불법체류|기간.*(넘|지났)|refus|denied|overstay|violation/i.test(q);
    var complex = (topics >= 2 && (linked || questions >= 2)) || (codes.length >= 2 && compare) || (exception && topics >= 2 && q.length >= 35);
    return { complex: complex, reason: complex ? (compare ? 'comparison' : exception ? 'exception' : 'multiple_procedures') : 'single_lookup', topics: topics };
  }

  var api = { fold: fold, passportTopic: passportTopic, isJobSwitch: isJobSwitch, route: route, statusRoles: statusRoles, assessComplexity: assessComplexity, INTENTS: INTENTS, WORKPLACE_MOVE: WORKPLACE_MOVE, FIRST_ARRIVAL: FIRST_ARRIVAL, OBJECTS: OBJECTS, ACTIONS: ACTIONS, facetOf: facetOf, extractOffice: extractOffice, composeProcedure: composeProcedure, registryFor: registryFor };
  root.VisableSearchRouter = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
