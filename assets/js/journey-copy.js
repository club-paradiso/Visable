/* Navigation and controls only. Never translate evidence with UI strings. */
(function () {
  'use strict';
  const keys = 'docs legal interview offices next more back detail all guide status tool source search close retry scope'.split(' ');
  const rows = {
    ko:'서류 사전|법령·판례 찾기|귀화 면접 연습|대행기관 전체 목록|절차 찾기|더 보기|뒤로|자세히 보기|전체|절차|체류자격|도구|공식 자료|검색|닫기|다시 시도|서류의 일반적인 설명입니다. 제출 여부와 조건은 신청할 업무의 안내와 공식 원문에서 확인하세요.',
    en:'Document library|Laws and cases|Interview practice|Agency directory|Find a procedure|Show more|Back|View details|All|Procedures|Status|Tools|Sources|Search|Close|Retry|General descriptions only. Check your procedure and the official text for submission requirements.',
    'zh-CN':'材料库|法规与判例|入籍面试练习|代办机构目录|查找手续|更多|返回|查看详情|全部|手续|居留资格|工具|官方资料|搜索|关闭|重试|仅提供材料的一般说明。请根据所办手续和官方原文确认提交条件。',
    'zh-TW':'文件庫|法規與判例|入籍面試練習|代辦機構目錄|查找手續|更多|返回|查看詳情|全部|手續|居留資格|工具|官方資料|搜尋|關閉|重試|僅提供文件的一般說明。請根據所辦手續和官方原文確認提交條件。',
    vi:'Thư viện giấy tờ|Luật và án lệ|Luyện phỏng vấn nhập tịch|Danh bạ đại lý|Tìm thủ tục|Xem thêm|Quay lại|Chi tiết|Tất cả|Thủ tục|Tư cách|Công cụ|Nguồn|Tìm kiếm|Đóng|Thử lại|Mô tả chung. Kiểm tra điều kiện nộp theo thủ tục và văn bản chính thức.',
    id:'Pustaka dokumen|Hukum dan putusan|Latihan wawancara|Daftar agen|Cari prosedur|Lainnya|Kembali|Lihat detail|Semua|Prosedur|Status|Alat|Sumber|Cari|Tutup|Coba lagi|Penjelasan umum. Periksa persyaratan dokumen dalam prosedur dan naskah resmi.',
    ja:'書類ガイド|法令・判例|帰化面接の練習|取次機関一覧|手続を探す|もっと見る|戻る|詳細を見る|すべて|手続|在留資格|ツール|公式資料|検索|閉じる|再試行|一般的な説明です。提出条件は申請手続の案内と公式原文をご確認ください。',
    tl:'Gabay sa dokumento|Batas at kaso|Ensayo sa panayam|Mga ahensya|Hanapin ang proseso|Higit pa|Bumalik|Detalye|Lahat|Proseso|Katayuan|Mga tool|Sanggunian|Hanapin|Isara|Subukan muli|Pangkalahatang paliwanag. Suriin ang opisyal na teksto at proseso para sa mga kinakailangan.',
    ru:'Справочник документов|Законы и решения|Подготовка к интервью|Список агентств|Найти процедуру|Ещё|Назад|Подробнее|Все|Процедуры|Статус|Сервисы|Источники|Поиск|Закрыть|Повторить|Общее описание. Условия подачи уточняйте в процедуре и официальном источнике.',
    ar:'دليل الوثائق|القوانين والأحكام|تدريب المقابلة|دليل الوكالات|البحث عن إجراء|المزيد|رجوع|التفاصيل|الكل|الإجراءات|الإقامة|أدوات|المصادر|بحث|إغلاق|إعادة المحاولة|شرح عام. تحقّق من متطلبات التقديم في الإجراء والنص الرسمي.',
    fr:'Guide des documents|Lois et jurisprudence|Préparer l’entretien|Annuaire des agences|Trouver une démarche|Voir plus|Retour|Détails|Tout|Démarches|Statut|Outils|Sources|Rechercher|Fermer|Réessayer|Description générale. Vérifiez les conditions de dépôt de votre démarche dans le texte officiel.',
    es:'Guía de documentos|Leyes y sentencias|Practicar la entrevista|Directorio de agencias|Buscar un trámite|Ver más|Volver|Detalles|Todo|Trámites|Estatus|Servicios|Fuentes|Buscar|Cerrar|Reintentar|Descripción general. Consulte el trámite y el texto oficial para verificar los requisitos de presentación.',
    de:'Dokumentenhilfe|Gesetze und Urteile|Interview üben|Agenturverzeichnis|Verfahren finden|Mehr|Zurück|Details|Alle|Verfahren|Status|Dienste|Quellen|Suche|Schließen|Erneut versuchen|Allgemeine Hinweise. Prüfen Sie die Anforderungen für Ihr Verfahren im amtlichen Text.',
    tr:'Belge rehberi|Yasalar ve kararlar|Mülakat alıştırması|Acente dizini|İşlem bul|Daha fazla|Geri|Ayrıntılar|Tümü|İşlemler|Statü|Araçlar|Kaynaklar|Ara|Kapat|Tekrar dene|Genel açıklamadır. Teslim şartlarını işlem kılavuzundan ve resmî metinden kontrol edin.',
    uk:'Довідник документів|Закони та рішення|Підготовка до співбесіди|Перелік агентств|Знайти процедуру|Більше|Назад|Докладніше|Усе|Процедури|Статус|Сервіси|Джерела|Пошук|Закрити|Повторити|Загальний опис. Умови подання уточнюйте в процедурі та офіційному джерелі.'
  };
  // Keep statutory wording in its original language. These are controls and
  // scope notices only, never a translation of an eligibility requirement.
  const fileKeys = 'blank fill zoom fit notes examples caution verify failed'.split(' ');
  const files = {
    ko:'빈 서식 보기|서식 작성|확대|화면에 맞추기|준비 참고사항|자료에 나온 예시|주의할 점|해당 업무의 최신 원문을 확인하세요.|자료를 불러올 수 없어요.',
    en:'View blank form|Fill in form|Zoom in|Fit to width|Preparation notes|Examples in this source|Things to check|Check the latest source for your procedure.|Could not load this reference.',
    'zh-CN':'查看空白表格|填写表格|放大|适应宽度|准备须知|资料中的示例|注意事项|请查看所办手续的最新原文。|无法加载资料。',
    'zh-TW':'查看空白表格|填寫表格|放大|符合寬度|準備須知|資料中的例子|注意事項|請查看所辦手續的最新原文。|無法載入資料。',
    ja:'空の書式を見る|書式に記入|拡大|幅に合わせる|準備の参考|資料の例|注意点|手続きに関する最新の原文を確認してください。|資料を読み込めませんでした。',
    vi:'Xem mẫu trống|Điền mẫu|Phóng to|Vừa chiều rộng|Lưu ý chuẩn bị|Ví dụ trong tài liệu|Điều cần kiểm tra|Xem bản mới nhất cho thủ tục của bạn.|Không tải được tài liệu.',
    id:'Lihat formulir kosong|Isi formulir|Perbesar|Sesuaikan lebar|Catatan persiapan|Contoh dari sumber|Hal yang perlu diperiksa|Periksa sumber terbaru untuk prosedur Anda.|Sumber tidak dapat dimuat.',
    tl:'Tingnan ang blangkong form|Punan ang form|Palakihin|Iangkop sa lapad|Gabay sa paghahanda|Halimbawa sa sanggunian|Mga dapat suriin|Suriin ang pinakabagong sanggunian para sa proseso mo.|Hindi ma-load ang sanggunian.',
    ru:'Посмотреть бланк|Заполнить форму|Увеличить|По ширине|Подготовка|Примеры из источника|На что обратить внимание|Проверьте последнюю версию источника для вашей процедуры.|Не удалось загрузить источник.',
    ar:'عرض نموذج فارغ|تعبئة النموذج|تكبير|ملاءمة العرض|ملاحظات التحضير|أمثلة من المصدر|ما يجب التحقق منه|راجع أحدث مصدر لإجراء معاملتك.|تعذّر تحميل المرجع.',
    fr:'Voir le formulaire vierge|Remplir le formulaire|Agrandir|Ajuster à la largeur|Préparation|Exemples du document|Points à vérifier|Consultez la dernière version de la source pour votre démarche.|Impossible de charger la source.',
    es:'Ver formulario en blanco|Rellenar formulario|Ampliar|Ajustar al ancho|Preparación|Ejemplos de la fuente|Qué comprobar|Consulte la última versión de la fuente para su trámite.|No se pudo cargar la fuente.',
    de:'Leeres Formular ansehen|Formular ausfüllen|Vergrößern|An Breite anpassen|Vorbereitung|Beispiele aus der Quelle|Wichtige Hinweise|Prüfen Sie die aktuelle Quelle für Ihr Verfahren.|Quelle konnte nicht geladen werden.',
    tr:'Boş formu görüntüle|Formu doldur|Yakınlaştır|Genişliğe sığdır|Hazırlık notları|Kaynaktaki örnekler|Kontrol edilecekler|İşleminiz için en güncel kaynağı kontrol edin.|Kaynak yüklenemedi.',
    uk:'Переглянути бланк|Заповнити форму|Збільшити|За шириною|Підготовка|Приклади з джерела|Що перевірити|Перевірте останню редакцію джерела для вашої процедури.|Не вдалося завантажити джерело.'
  };
  const questions = {
    ko:['배우자의 국적과 체류자격 확인하기','외국인등록증으로 어떤 일을 하시나요?'],
    en:['Check your spouse’s nationality and status','What do you need to do with your residence card?'],
    'zh-CN':['确认配偶的国籍与居留资格','您要办理哪项外国人登录证业务？'],
    'zh-TW':['確認配偶的國籍和居留資格','您要辦理哪項外國人登錄證業務？'],
    vi:['Kiểm tra quốc tịch và tư cách lưu trú của vợ/chồng','Bạn muốn làm gì với thẻ cư trú?'],
    id:['Periksa kewarganegaraan dan status tinggal pasangan','Apa yang ingin Anda lakukan dengan kartu tinggal?'],
    ja:['配偶者の国籍と在留資格を確認する','外国人登録証についてどの手続きが必要ですか？'],
    tl:['Tingnan ang nasyonalidad at katayuan ng asawa','Ano ang kailangan mo para sa iyong residence card?'],
    ru:['Уточните гражданство и статус супруга или супруги','Что нужно сделать с картой иностранца?'],
    ar:['تحقّق من جنسية الزوج أو الزوجة ونوع الإقامة','ما الإجراء المطلوب لبطاقة الإقامة؟'],
    fr:['Vérifier la nationalité et le statut du conjoint','Que souhaitez-vous faire avec votre carte de séjour ?'],
    es:['Consulta la nacionalidad y el estatus de tu cónyuge','¿Qué trámite necesitas para la tarjeta de residencia?'],
    de:['Staatsangehörigkeit und Status des Ehepartners prüfen','Worum geht es bei Ihrer Aufenthaltskarte?'],
    tr:['Eşinizin vatandaşlığını ve ikamet statüsünü kontrol edin','İkamet kartınızla ilgili hangi işlem gerekiyor?'],
    uk:['Уточніть громадянство й статус чоловіка чи дружини','Що треба зробити з карткою іноземця?']
  };
  const copy = new Map(Object.entries(rows).map(([locale, line]) => {
    const values = (line+'|'+files[locale]).split('|').concat(questions[locale]);
    return [locale,Object.freeze(Object.fromEntries(keys.concat(fileKeys,['familyQuestion','cardQuestion']).map((key,i)=>[key,values[i]])))];
  }));
  // Additional top-level labels for navigation, based on the Korean headings.
  // They carry no eligibility rules or official-translation status. Keeping the
  // English and existing curated portal terms separate also preserves provenance.
  const languages = ["de", "es", "fr", "ru", "tl", "tr", "uk"];
  const families = {
    'A-1': ["Diplomatischer Dienst", "Diplomacia", "Diplomatie", "Дипломатическая служба", "Diplomasya", "Diplomasi", "Дипломатична служба"],
    'A-2': ["Amtliche Tätigkeit", "Servicio oficial", "Mission officielle", "Служебная деятельность", "Opisyal na tungkulin", "Resmî görev", "Службова діяльність"],
    'A-3': ["Aufenthalt nach Abkommen", "Estancia por convenio", "Séjour en vertu d’un accord", "Пребывание по соглашению", "Pananatili sa ilalim ng kasunduan", "Anlaşma kapsamında ikamet", "Перебування за угодою"],
    'B-1': ["Visumfreiheit nach Abkommen", "Exención de visado por convenio", "Exemption de visa par accord", "Безвизовый въезд по соглашению", "Walang visa sa ilalim ng kasunduan", "Anlaşma ile vize muafiyeti", "Безвізовий в’їзд за угодою"],
    'B-2': ["Visumfreier Tourismus und Transit", "Turismo y tránsito sin visado", "Tourisme et transit sans visa", "Туризм и транзит без визы", "Turismo at transit nang walang visa", "Vizesiz turizm ve transit", "Туризм і транзит без візи"],
    'C-1': ["Kurzzeitige Berichterstattung", "Cobertura periodística de corta duración", "Reportage de courte durée", "Краткосрочная работа журналиста", "Panandaliang pag-uulat ng balita", "Kısa süreli habercilik", "Короткострокова робота журналіста"],
    'C-3': ["Kurzbesuch", "Visita de corta duración", "Visite de courte durée", "Краткосрочный визит", "Maikling pagbisita", "Kısa süreli ziyaret", "Короткостроковий візит"],
    'C-4': ["Kurzzeitbeschäftigung", "Trabajo de corta duración", "Emploi de courte durée", "Краткосрочная работа", "Panandaliang trabaho", "Kısa süreli çalışma", "Короткострокова робота"],
    'D-1': ["Kultur und Kunst", "Cultura y arte", "Culture et arts", "Культура и искусство", "Kultura at sining", "Kültür ve sanat", "Культура й мистецтво"],
    'D-2': ["Studium", "Estudios universitarios", "Études supérieures", "Обучение в вузе", "Pag-aaral sa kolehiyo o unibersidad", "Yükseköğrenim", "Навчання у закладі вищої освіти"],
    'D-3': ["Technische Ausbildung im Betrieb", "Formación técnica en empresas", "Formation technique en entreprise", "Производственная стажировка", "Teknikal na pagsasanay sa industriya", "İşletmede teknik eğitim", "Виробниче стажування"],
    'D-4': ["Allgemeine Ausbildung und Sprachkurse", "Formación general y cursos de idiomas", "Formation générale et cours de langue", "Общая подготовка и языковые курсы", "Pangkalahatang pagsasanay at kurso sa wika", "Genel eğitim ve dil kursları", "Загальна підготовка та мовні курси"],
    'D-5': ["Journalistische Tätigkeit", "Actividad periodística", "Activité journalistique", "Журналистская деятельность", "Pamamahayag", "Gazetecilik", "Журналістська діяльність"],
    'D-6': ["Religiöse Tätigkeit", "Actividad religiosa", "Activité religieuse", "Религиозная деятельность", "Gawaing panrelihiyon", "Dinî faaliyetler", "Релігійна діяльність"],
    'D-7': ["Unternehmensinterne Entsendung", "Traslado dentro de la empresa", "Mutation au sein de l’entreprise", "Перевод внутри компании", "Paglipat sa loob ng kompanya", "Şirket içi görevlendirme", "Переведення в межах компанії"],
    'D-8': ["Unternehmensinvestition", "Inversión empresarial", "Investissement en entreprise", "Инвестиции в предприятие", "Pamumuhunan sa negosyo", "Şirket yatırımı", "Інвестиції в підприємство"],
    'D-9': ["Handel und Geschäftsführung", "Comercio y gestión empresarial", "Commerce et gestion d’entreprise", "Торговля и управление бизнесом", "Kalakalan at pamamahala ng negosyo", "Ticaret ve işletme yönetimi", "Торгівля й управління бізнесом"],
    'D-10': ["Arbeitssuche", "Búsqueda de empleo", "Recherche d’emploi", "Поиск работы", "Paghahanap ng trabaho", "İş arama", "Пошук роботи"],
    'E-1': ["Hochschullehre", "Profesorado universitario", "Enseignement universitaire", "Преподавание в вузе", "Pagtuturo sa unibersidad", "Üniversitede öğretim üyeliği", "Викладання у закладі вищої освіти"],
    'E-2': ["Fremdsprachenunterricht", "Enseñanza de idiomas extranjeros", "Enseignement des langues étrangères", "Преподавание иностранного языка", "Pagtuturo ng wikang banyaga", "Yabancı dil öğretimi", "Викладання іноземної мови"],
    'E-3': ["Forschung", "Investigación", "Recherche scientifique", "Научные исследования", "Pananaliksik", "Araştırma", "Наукові дослідження"],
    'E-4': ["Technische Anleitung", "Asesoramiento técnico", "Encadrement technique", "Техническое консультирование", "Pagtuturong teknikal", "Teknik rehberlik", "Технічне консультування"],
    'E-5': ["Fachberufe mit Berufszulassung", "Profesiones reguladas", "Professions réglementées", "Регулируемая профессиональная деятельность", "Propesyong may lisensya", "Ruhsata tabi meslekler", "Регульована професійна діяльність"],
    'E-6': ["Kunst und Unterhaltung", "Arte y espectáculos", "Arts et spectacles", "Искусство и выступления", "Sining at pagtatanghal", "Sanat ve gösteri", "Мистецтво й виступи"],
    'E-7': ["Speziell ausgewiesene Tätigkeiten", "Actividades específicamente designadas", "Activités spécialement désignées", "Специально определённые виды деятельности", "Mga partikular na itinalagang gawain", "Özel olarak belirlenmiş faaliyetler", "Спеціально визначені види діяльності"],
    'E-8': ["Saisonarbeit", "Trabajo de temporada", "Travail saisonnier", "Сезонная работа", "Pana-panahong trabaho", "Mevsimlik çalışma", "Сезонна робота"],
    'E-9': ["Beschäftigung außerhalb der Fachberufe", "Empleo no especializado", "Emploi non spécialisé", "Неспециализированная работа", "Trabahong di-espesyalista", "Uzmanlık gerektirmeyen iş", "Неспеціалізована робота"],
    'E-10': ["Arbeit als Besatzungsmitglied auf See", "Trabajo como tripulante de buque", "Emploi à bord d’un navire", "Работа в составе экипажа судна", "Trabaho bilang tripulante ng barko", "Gemi mürettebatı olarak çalışma", "Робота в екіпажі судна"],
    'F-1': ["Familienbesuch und Zusammenleben", "Visita y convivencia familiar", "Visite et vie en famille", "Посещение семьи и совместное проживание", "Pagbisita at paninirahan kasama ang pamilya", "Aile ziyareti ve birlikte yaşama", "Відвідування родини та спільне проживання"],
    'F-2': ["Aufenthalt als Einwohner", "Residencia", "Résidence", "Проживание", "Paninirahan", "İkamet", "Проживання"],
    'F-3': ["Begleitende Familienangehörige", "Familiares acompañantes", "Famille accompagnante", "Сопровождающие члены семьи", "Kasamang miyembro ng pamilya", "Eşlik eden aile üyeleri", "Члени сім’ї, які супроводжують"],
    'F-4': ["Koreanischstämmige aus dem Ausland", "Personas de origen coreano en el extranjero", "Personnes d’origine coréenne à l’étranger", "Зарубежные соотечественники корейского происхождения", "Mga taong may lahing Koreano mula sa ibang bansa", "Yurt dışındaki Kore kökenliler", "Закордонні співвітчизники корейського походження"],
    'F-5': ["Daueraufenthalt", "Residencia permanente", "Résidence permanente", "Постоянное проживание", "Permanenteng paninirahan", "Daimî ikamet", "Постійне проживання"],
    'F-6': ["Einwanderung durch Heirat", "Inmigración por matrimonio", "Immigration par mariage", "Иммиграция по браку", "Imigrasyon sa pamamagitan ng kasal", "Evlilik yoluyla göç", "Імміграція через шлюб"],
    'G-1': ["Sonstige Aufenthaltsgründe", "Otros motivos de estancia", "Autres motifs de séjour", "Другие основания пребывания", "Iba pang dahilan ng pananatili", "Diğer ikamet nedenleri", "Інші підстави перебування"],
    'H-1': ["Working Holiday", "Vacaciones y trabajo", "Vacances-travail", "Рабочие каникулы", "Bakasyon at trabaho", "Çalışma tatili", "Робочі канікули"],
    'H-2': ["Besuch mit Beschäftigung", "Visita con empleo", "Visite avec emploi", "Визит с трудоустройством", "Pagbisita na may trabaho", "Çalışma amaçlı ziyaret", "Візит із працевлаштуванням"],
  };
  const codes = Object.freeze(Object.keys(families));
  function get(code, locale) {
    const i = languages.indexOf(locale);
    if (i < 0 || !Object.hasOwn(families, code)) return '';
    return families[code][i];
  }
  // An abbreviated Korean heading omitted the past-tense qualifier.
  // Stay manual (2026-11-02 p.540), visa manual (2026-10-19 p.394).
  // Limit this gloss to the observed label. A future edition wins.
  function display(code, lang, label) {
    if (code==='F-4-41' && lang==='ko' && label==='재외동포 본인 (국적 보유자)') {
      return '재외동포 본인 (출생 시 한국 국적, 이후 외국 국적 취득)';
    }
    return label;
  }
  window.VisableStatusLabels = Object.freeze({ codes, get, display });
  window.VisableJourneyText = (lang = document.documentElement.lang) => copy.get(lang) || copy.get('en');
})();
