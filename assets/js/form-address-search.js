/*
 * Visable Form Helper — Korean road-name address lookup (Kakao Postcode Service).
 *
 * Privacy contract: the external Kakao Postcode script is NOT loaded on page boot.
 * It is lazy-loaded only when the user explicitly clicks "도로명주소 찾기" on a
 * Korean address field, and only the address query entered inside the embedded
 * widget is sent to Kakao Postcode Service.
 */
(function () {
  'use strict';

  var SCRIPT_URL = 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';

  var TARGET_KEYS = {
    F01: ['korean_address', 'new_address'],
    F04: ['residence_korea'],
    F06: ['r_addr'],
    F07: ['a_addr', 'g_addr', 'g_work_addr'],
    F08: ['new_address'],
    F11: ['address'],
    F12: ['address_korea'],
    F13: ['address'],
  };

  var KEYS = [
    'openBtn',
    'title',
    'close',
    'loading',
    'privacy',
    'loadError',
    'retry',
    'officialLink',
    'selectedLabel',
    'detailLabel',
    'detailPlaceholder',
    'reSearch',
    'apply',
    'formatHint',
    'lengthStatus',
    'lengthError',
    'printError',
  ];

  var COPY = {
    ko: [
      '도로명주소 찾기',
      '도로명주소 찾기',
      '닫기',
      '도로명주소 검색 창을 불러오는 중…',
      '검색어만 카카오 우편번호 서비스로 전달되며, 작성 중인 서식 내용은 전송되지 않아요.',
      '주소 검색을 불러오지 못했어요. 네트워크 연결을 확인하거나 직접 입력해 주세요.',
      '다시 시도',
      '도로명주소 안내시스템(juso.go.kr) 열기',
      '선택한 도로명주소',
      '상세주소 (동·호수 등, 선택)',
      '예: 101동 202호',
      '다시 검색',
      '주소 적용',
      '적용 후에도 입력칸에서 직접 수정할 수 있어요.',
      "전체 주소: {used} / {max}자",
      "전체 주소가 입력 한도를 초과했어요. 정확한 상세주소를 확인하거나 다시 검색해 주세요. 기존 주소는 변경되지 않았어요.",
      "주소가 PDF 칸에 온전히 들어가지 않거나 인쇄할 수 없는 문자가 있어요. 주소를 확인하고 수정한 후 PDF를 내려받아 주세요.",
    ],
    en: [
      'Search Korean address',
      'Search Korean road address',
      'Close',
      'Loading Korean address search…',
      'Only your address search query is sent to Kakao Postcode Service. Your form entries stay in this browser.',
      'Could not load the address search widget. Check your connection or type the address directly.',
      'Try again',
      'Open official juso.go.kr',
      'Selected road address',
      'Detail address (apt / unit, optional)',
      'e.g. 101동 202호',
      'Search again',
      'Apply address',
      'You can still edit the address directly after applying.',
      "Full address: {used} / {max} characters",
      "The full address exceeds the field limit. Check the detail address or search again. The existing address has not changed.",
      "An address does not fit its PDF field or contains characters that cannot be printed. Check and correct the address before downloading.",
    ],
    'zh-CN': [
      '查找韩国道路名地址',
      '查找韩国道路名地址',
      '关闭',
      '正在加载道路名地址搜索…',
      '仅将搜索关键词发送至 Kakao 邮编服务，不会发送您填写的表单内容。',
      '无法加载地址搜索。请检查网络连接或手动输入地址。',
      '重试',
      '打开官方道路名地址网站 (juso.go.kr)',
      '已选择的道路名地址',
      '详细地址（栋、室等，选填）',
      '例：101동 202호',
      '重新搜索',
      '应用地址',
      '应用后仍可在输入框中直接修改。',
      "完整地址：{used} / {max} 字符",
      "完整地址超出输入限制。请检查详细地址或重新搜索。原地址未更改。",
      "地址无法完整放入 PDF 栏位，或含有无法打印的字符。请核对并修改地址后再下载。",
    ],
    ja: [
      '韓国の道路名住所を検索',
      '韓国の道路名住所を検索',
      '閉じる',
      '住所検索を読み込んでいます…',
      '検索語のみ Kakao 郵便番号サービスに送信され、入力中の書類内容は送信されません。',
      '住所検索を読み込めませんでした。接続を確認するか、直接入力してください。',
      '再試行',
      '公式道路名住所サイト (juso.go.kr) を開く',
      '選択した道路名住所',
      '詳細住所（棟・号室など、任意）',
      '例: 101동 202호',
      '再検索',
      '住所を反映',
      '反映後も入力欄で直接修正できます。',
      "住所全体：{used} / {max} 文字",
      "住所全体が入力上限を超えています。詳細住所を確認するか、再検索してください。元の住所は変更されていません。",
      "住所が PDF 欄に収まらないか、印刷できない文字があります。住所を確認・修正してからダウンロードしてください。",
    ],
    vi: [
      'Tìm địa chỉ đường Hàn Quốc',
      'Tìm địa chỉ đường Hàn Quốc',
      'Đóng',
      'Đang tải công cụ tìm địa chỉ…',
      'Chỉ từ khóa tìm kiếm được gửi tới Kakao Postcode. Dữ liệu biểu mẫu của bạn vẫn ở trình duyệt.',
      'Không thể tải công cụ tìm địa chỉ. Kiểm tra kết nối hoặc nhập trực tiếp.',
      'Thử lại',
      'Mở trang địa chỉ chính thức (juso.go.kr)',
      'Địa chỉ đường đã chọn',
      'Địa chỉ chi tiết (tòa nhà, số phòng — tùy chọn)',
      'VD: 101동 202호',
      'Tìm lại',
      'Áp dụng địa chỉ',
      'Bạn vẫn có thể chỉnh sửa trực tiếp sau khi áp dụng.',
      "Địa chỉ đầy đủ: {used} / {max} ký tự",
      "Địa chỉ đầy đủ vượt quá giới hạn. Hãy kiểm tra địa chỉ chi tiết hoặc tìm lại. Địa chỉ cũ chưa thay đổi.",
      "Địa chỉ không vừa ô PDF hoặc chứa ký tự không thể in. Hãy kiểm tra và sửa địa chỉ trước khi tải xuống.",
    ],
    tl: [
      'Hanapin ang Korean address',
      'Hanapin ang Korean road address',
      'Isara',
      'Nilo-load ang paghahanap ng address…',
      'Ang salitang hinahanap lang ang ipinapadala sa Kakao Postcode. Mananatili sa browser ang iba mong sagot.',
      'Hindi ma-load ang paghahanap ng address. Suriin ang koneksyon o i-type nang direkta.',
      'Subukan muli',
      'Buksan ang opisyal na juso.go.kr',
      'Napiling road address',
      'Detalye ng address (building / unit, opsyonal)',
      'Hal. 101동 202호',
      'Maghanap muli',
      'Ilagay ang address',
      'Maaari mo pa ring i-edit ang address pagkatapos itong ilagay.',
      "Buong address: {used} / {max} character",
      "Lampas sa limitasyon ang buong address. Suriin ang detalye o maghanap muli. Hindi nabago ang dating address.",
      "Hindi kasya ang address sa PDF o may character na hindi mai-print. Suriin at itama ang address bago i-download.",
    ],
    id: [
      'Cari alamat jalan Korea',
      'Cari alamat jalan Korea',
      'Tutup',
      'Memuat pencarian alamat…',
      'Hanya kata kunci alamat yang dikirim ke Kakao Postcode. Isian formulir Anda tetap di browser.',
      'Gagal memuat pencarian alamat. Periksa koneksi atau ketik alamat secara manual.',
      'Coba lagi',
      'Buka situs resmi juso.go.kr',
      'Alamat jalan yang dipilih',
      'Detail alamat (gedung / unit, opsional)',
      'Mis. 101동 202호',
      'Cari lagi',
      'Terapkan alamat',
      'Anda tetap bisa mengedit alamat langsung setelah diterapkan.',
      "Alamat lengkap: {used} / {max} karakter",
      "Alamat lengkap melebihi batas kolom. Periksa detail alamat atau cari lagi. Alamat sebelumnya tidak berubah.",
      "Alamat tidak muat di kolom PDF atau mengandung karakter yang tidak dapat dicetak. Periksa dan perbaiki alamat sebelum mengunduh.",
    ],
    ru: [
      'Поиск адреса в Корее',
      'Поиск корейского дорожного адреса',
      'Закрыть',
      'Загрузка поиска адреса…',
      'В сервис Kakao Postcode передаётся только поисковый запрос. Данные формы остаются в браузере.',
      'Не удалось загрузить поиск адреса. Проверьте подключение или введите адрес вручную.',
      'Повторить',
      'Открыть официальный сайт juso.go.kr',
      'Выбранный дорожный адрес',
      'Уточнение адреса (корпус, квартира — необязательно)',
      'Напр.: 101동 202호',
      'Искать снова',
      'Применить адрес',
      'После применения адрес можно отредактировать вручную.',
      "Полный адрес: {used} / {max} символов",
      "Полный адрес превышает ограничение поля. Проверьте уточнение адреса или выполните поиск снова. Прежний адрес не изменён.",
      "Адрес не помещается в поле PDF или содержит непечатаемые символы. Проверьте и исправьте адрес перед скачиванием.",
    ],
    fr: [
      'Rechercher une adresse coréenne',
      'Rechercher une adresse routière coréenne',
      'Fermer',
      'Chargement de la recherche d’adresse…',
      'Seul votre terme de recherche est envoyé à Kakao Postcode. Vos données de formulaire restent dans le navigateur.',
      'Impossible de charger la recherche d’adresse. Vérifiez votre connexion ou saisissez-la manuellement.',
      'Réessayer',
      'Ouvrir le site officiel juso.go.kr',
      'Adresse sélectionnée',
      'Complément d’adresse (bâtiment, appartement — facultatif)',
      'Ex. : 101동 202호',
      'Rechercher à nouveau',
      'Appliquer l’adresse',
      'Vous pourrez toujours modifier l’adresse directement après.',
      "Adresse complète : {used} / {max} caractères",
      "L’adresse complète dépasse la limite du champ. Vérifiez le complément d’adresse ou relancez la recherche. L’adresse précédente reste inchangée.",
      "Une adresse ne tient pas dans le champ PDF ou contient des caractères non imprimables. Vérifiez et corrigez l’adresse avant le téléchargement.",
    ],
    es: [
      'Buscar dirección en Corea',
      'Buscar dirección vial coreana',
      'Cerrar',
      'Cargando búsqueda de direcciones…',
      'Solo la consulta de dirección se envía a Kakao Postcode. Los datos del formulario permanecen en este navegador.',
      'No se pudo cargar la búsqueda de direcciones. Comprueba tu conexión o escríbela manualmente.',
      'Reintentar',
      'Abrir el sitio oficial juso.go.kr',
      'Dirección seleccionada',
      'Dirección detallada (edificio / unidad, opcional)',
      'Ej.: 101동 202호',
      'Buscar de nuevo',
      'Aplicar dirección',
      'Aún podrás editar la dirección directamente después de aplicarla.',
      "Dirección completa: {used} / {max} caracteres",
      "La dirección completa supera el límite del campo. Comprueba los detalles o busca de nuevo. La dirección anterior no ha cambiado.",
      "Una dirección no cabe en el campo PDF o contiene caracteres que no se pueden imprimir. Comprueba y corrige la dirección antes de descargar.",
    ],
    ar: [
      'البحث عن عنوان كوري',
      'البحث عن عنوان الشارع الكوري',
      'إغلاق',
      'جارٍ تحميل البحث عن العنوان…',
      'يُرسل مصطلح البحث فقط إلى خدمة Kakao Postcode، وتبقى بيانات النموذج داخل المتصفح.',
      'تعذر تحميل البحث عن العنوان. تحقق من الاتصال أو أدخل العنوان يدوياً.',
      'إعادة المحاولة',
      'فتح الموقع الرسمي juso.go.kr',
      'عنوان الشارع المختار',
      'تفاصيل العنوان (المبنى / الشقة — اختياري)',
      'مثال: 101동 202호',
      'البحث مجدداً',
      'تطبيق العنوان',
      'يمكنك تعديل العنوان مباشرة بعد تطبيقه.',
      "العنوان الكامل: {used} / {max} حرفًا",
      "يتجاوز العنوان الكامل الحد المسموح به. تحقق من تفاصيل العنوان أو ابحث مجددًا. لم يتغير العنوان السابق.",
      "لا يتسع حقل PDF للعنوان بالكامل أو يحتوي العنوان على أحرف غير قابلة للطباعة. تحقق من العنوان وصححه قبل التنزيل.",
    ],
    de: [
      'Koreanische Adresse suchen',
      'Koreanische Straßenadresse suchen',
      'Schließen',
      'Adresssuche wird geladen…',
      'Nur der Suchbegriff wird an Kakao Postcode gesendet. Ihre Formularangaben bleiben im Browser.',
      'Adresssuche konnte nicht geladen werden. Verbindung prüfen oder Adresse manuell eingeben.',
      'Erneut versuchen',
      'Offizielle Seite juso.go.kr öffnen',
      'Ausgewählte Straßenadresse',
      'Adresszusatz (Gebäude / Wohnung, optional)',
      'z. B. 101동 202호',
      'Neu suchen',
      'Adresse übernehmen',
      'Sie können die Adresse nach dem Übernehmen weiterhin direkt bearbeiten.',
      "Vollständige Adresse: {used} / {max} Zeichen",
      "Die vollständige Adresse überschreitet das Feldlimit. Prüfen Sie den Adresszusatz oder suchen Sie erneut. Die bisherige Adresse bleibt unverändert.",
      "Eine Adresse passt nicht in das PDF-Feld oder enthält nicht druckbare Zeichen. Prüfen und korrigieren Sie die Adresse vor dem Download.",
    ],
    tr: [
      'Kore adresi ara',
      'Kore yol adresi ara',
      'Kapat',
      'Adres arama yükleniyor…',
      'Yalnızca arama terimi Kakao Postcode servisine gönderilir. Form bilgileriniz tarayıcıda kalır.',
      'Adres arama yüklenemedi. Bağlantınızı kontrol edin veya adresi elle yazın.',
      'Tekrar dene',
      'Resmi juso.go.kr sitesini aç',
      'Seçilen yol adresi',
      'Detay adres (bina / daire, isteğe bağlı)',
      'Örn. 101동 202호',
      'Tekrar ara',
      'Adresi uygula',
      'Uyguladıktan sonra da alanı doğrudan düzenleyebilirsiniz.',
      "Tam adres: {used} / {max} karakter",
      "Tam adres alan sınırını aşıyor. Adres detayını kontrol edin veya yeniden arayın. Önceki adres değişmedi.",
      "Bir adres PDF alanına sığmıyor veya yazdırılamayan karakterler içeriyor. İndirmeden önce adresi kontrol edip düzeltin.",
    ],
    uk: [
      'Пошук адреси в Кореї',
      'Пошук корейської дорожньої адреси',
      'Закрити',
      'Завантаження пошуку адреси…',
      'До сервісу Kakao Postcode передається лише пошуковий запит. Дані форми залишаються у браузері.',
      'Не вдалося завантажити пошук адреси. Перевірте з’єднання або введіть адресу вручну.',
      'Спробувати ще',
      'Відкрити офіційний сайт juso.go.kr',
      'Вибрана дорожня адреса',
      'Додаткова адреса (корпус, квартира — необов’язково)',
      'Напр.: 101동 202호',
      'Шукати знову',
      'Застосувати адресу',
      'Після застосування адресу можна відредагувати вручну.',
      "Повна адреса: {used} / {max} символів",
      "Повна адреса перевищує обмеження поля. Перевірте додаткову адресу або виконайте пошук знову. Попередню адресу не змінено.",
      "Адреса не вміщується в поле PDF або містить символи, які неможливо надрукувати. Перевірте й виправте адресу перед завантаженням.",
    ],
  };

  function copy(lang, key, vars) {
    var locale = lang === 'zh-TW' ? 'zh-CN' : lang;
    var pack = COPY[locale] || COPY.en;
    var idx = KEYS.indexOf(key);
    var str = idx >= 0 ? (pack[idx] || COPY.en[idx] || key) : key;
    if (vars) Object.keys(vars).forEach(function (k) { str = str.split('{' + k + '}').join(String(vars[k])); });
    if (lang === 'zh-TW' && typeof window !== 'undefined' && window.ParadisoZhT) {
      return window.ParadisoZhT.convert(str);
    }
    return str;
  }

  function supports(formId, fieldKey) {
    if (!formId || !fieldKey) return false;
    var list = TARGET_KEYS[formId];
    return Array.isArray(list) && list.indexOf(fieldKey) >= 0;
  }

  function cleanText(s) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  }

  /**
   * Formats a Kakao Postcode oncomplete result + optional detail address into a
   * clean single-line Korean address following MOIS road-name address rules.
   */
  function formatAddress(data, detail) {
    if (!data || typeof data !== 'object') return cleanText(detail);
    var useJibun = data.userSelectedType === 'J' && cleanText(data.jibunAddress);
    var base = useJibun
      ? cleanText(data.jibunAddress)
      : cleanText(data.roadAddress || data.autoRoadAddress || data.jibunAddress || data.address);

    var extraParts = [];
    if (!useJibun) {
      var bname = cleanText(data.bname);
      if (bname && /[동로가]$/.test(bname)) extraParts.push(bname);
      var bldg = cleanText(data.buildingName);
      if (bldg && data.apartment === 'Y' && extraParts.indexOf(bldg) < 0) extraParts.push(bldg);
    }

    var extra = extraParts.length ? '(' + extraParts.join(', ') + ')' : '';
    var detailClean = cleanText(detail);

    if (!base) return detailClean;
    if (detailClean && extra) return base + ', ' + detailClean + ' ' + extra;
    if (detailClean) return base + ', ' + detailClean;
    if (extra) return base + ' ' + extra;
    return base;
  }

  // Use UTF-16 length, just like maxlength and FormEngine.normalizeValue.
  // Count the formatted value (including punctuation and reference items), not raw detail.
  function fitsLimit(address, maxLen) {
    return !Number.isInteger(maxLen) || maxLen <= 0 || address.length <= maxLen;
  }

  function getPostcodeCtor() {
    if (typeof window === 'undefined') return null;
    if (window.kakao && typeof window.kakao.Postcode === 'function') return window.kakao.Postcode;
    if (window.daum && typeof window.daum.Postcode === 'function') return window.daum.Postcode;
    return null;
  }

  var loadPromise = null;

  function loadPostcodeScript() {
    var existing = getPostcodeCtor();
    if (existing) return Promise.resolve(existing);
    if (loadPromise) return loadPromise;

    loadPromise = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = SCRIPT_URL;
      script.async = true;
      script.onload = function () {
        var ctor = getPostcodeCtor();
        if (ctor) resolve(ctor);
        else {
          loadPromise = null;
          reject(new Error('POSTCODE_UNAVAILABLE'));
        }
      };
      script.onerror = function () {
        loadPromise = null;
        script.remove();
        reject(new Error('POSTCODE_LOAD_FAILED'));
      };
      document.head.appendChild(script);
    });
    return loadPromise;
  }

  function darkThemeOptions() {
    if (typeof document === 'undefined') return undefined;
    if (document.body.getAttribute('data-theme') !== 'dark') return undefined;
    return {
      bgColor: '#131a18',
      searchBgColor: '#1b2421',
      contentBgColor: '#17201d',
      pageBgColor: '#131a18',
      textColor: '#eef3f1',
      queryTextColor: '#eef3f1',
      postcodeTextColor: '#8cd3b5',
      emphTextColor: '#8cd3b5',
      outlineColor: '#2f3d38',
    };
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'text') node.textContent = attrs[k];
        else if (k.indexOf('on') === 0 && typeof attrs[k] === 'function') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] === false || attrs[k] == null) {}
        else node.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
      });
    }
    (children || []).forEach(function (c) {
      if (c == null || c === false) return;
      node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return node;
  }

  var activeDialog = null;

  function close() {
    if (!activeDialog) return;
    var dlg = activeDialog;
    activeDialog = null;
    try {
      var detailInput = dlg.querySelector('#fhAddrDetail');
      if (detailInput) detailInput.value = '';
      if (dlg.open) dlg.close();
    } catch (e) {}
    dlg.remove();
  }

  function open(opts) {
    opts = opts || {};
    var lang = opts.lang || 'ko';
    var onApply = typeof opts.onApply === 'function' ? opts.onApply : function () {};
    var returnFocus = opts.triggerEl || null;
    var maxLen = opts.maxLen;

    close();

    var hasModal = typeof window !== 'undefined' && window.HTMLDialogElement && typeof HTMLDialogElement.prototype.showModal === 'function';
    if (!hasModal) {
      loadPostcodeScript().then(function (Postcode) {
        new Postcode({
          theme: darkThemeOptions(),
          oncomplete: function (data) {
            var combined = formatAddress(data, '');
            if (!fitsLimit(combined, maxLen)) {
              window.alert(copy(lang, 'lengthStatus', { used: combined.length, max: maxLen }) + '\n' + copy(lang, 'lengthError'));
              if (returnFocus && returnFocus.isConnected) returnFocus.focus();
              return;
            }
            onApply(combined, data);
          },
        }).open();
      }).catch(function () {});
      return;
    }

    var dialog = el('dialog', {
      'class': 'fh-dialog-root fh-addr-dialog',
      id: 'fhAddressDialog',
      'aria-labelledby': 'fhAddrDialogTitle',
    });

    var statusEl = el('p', { 'class': 'fh-addr-status', role: 'status', 'aria-live': 'polite', text: copy(lang, 'loading') });
    var embedBox = el('div', { 'class': 'fh-addr-embed', id: 'fhAddrEmbed' });
    var errorBox = el('div', { 'class': 'fh-addr-error', hidden: true });
    var detailBox = el('div', { 'class': 'fh-addr-detail', hidden: true });
    var searchStep = el('div', { 'class': 'fh-addr-step-search' }, [statusEl, embedBox, errorBox]);

    var closeBtn = el('button', {
      type: 'button',
      'class': 'fh-btn fh-btn-ghost fh-btn-small fh-addr-close',
      text: copy(lang, 'close'),
      onclick: function () {
        close();
        if (returnFocus && typeof returnFocus.focus === 'function') returnFocus.focus();
      },
    });

    var header = el('header', { 'class': 'fh-addr-head' }, [
      el('h2', { id: 'fhAddrDialogTitle', text: copy(lang, 'title') }),
      closeBtn,
    ]);

    var body = el('div', { 'class': 'fh-addr-body' }, [
      el('p', { 'class': 'fh-addr-privacy', text: copy(lang, 'privacy') }),
      searchStep,
      detailBox,
    ]);

    dialog.appendChild(header);
    dialog.appendChild(body);
    dialog.addEventListener('cancel', function () {
      activeDialog = null;
      dialog.remove();
      if (returnFocus && typeof returnFocus.focus === 'function') returnFocus.focus();
    });
    dialog.addEventListener('click', function (ev) {
      if (ev.target === dialog) {
        close();
        if (returnFocus && typeof returnFocus.focus === 'function') returnFocus.focus();
      }
    });

    document.body.appendChild(dialog);
    activeDialog = dialog;
    dialog.showModal();

    function showDetailStep(data) {
      searchStep.hidden = true;
      detailBox.hidden = false;
      detailBox.innerHTML = '';

      var basePreview = formatAddress(data, '');
      var zone = cleanText(data && data.zonecode);
      var eng = cleanText(data && (data.roadAddressEnglish || data.jibunAddressEnglish));

      var card = el('div', { 'class': 'fh-addr-picked' }, [
        el('div', { 'class': 'fh-addr-picked-head' }, [
          el('span', { 'class': 'fh-addr-picked-label', text: copy(lang, 'selectedLabel') }),
          zone ? el('span', { 'class': 'fh-chip fh-chip-ok', text: zone }) : null,
        ]),
        el('p', { 'class': 'fh-addr-picked-ko', text: basePreview }),
        eng ? el('p', { 'class': 'fh-addr-picked-en', text: eng }) : null,
      ]);

      var detailInput = el('input', {
        type: 'text',
        id: 'fhAddrDetail',
        'class': 'fh-addr-detail-input',
        autocomplete: 'off',
        'aria-describedby': 'fhAddrLength fhAddrLengthError fhAddrFormatHint',
        placeholder: copy(lang, 'detailPlaceholder'),
      });

      var count = el('p', { 'class': 'fh-help', id: 'fhAddrLength', dir: 'auto', role: 'status', 'aria-live': 'polite' });
      var error = el('p', { 'class': 'fh-field-issue', id: 'fhAddrLengthError', role: 'alert' });
      var applyBtn = el('button', {
        type: 'submit',
        'class': 'fh-btn fh-btn-primary',
        id: 'fhAddrApply',
        text: copy(lang, 'apply'),
      });

      function updateLength() {
        var combined = formatAddress(data, detailInput.value);
        var ok = fitsLimit(combined, maxLen);
        var hasLimit = Number.isInteger(maxLen) && maxLen > 0;
        count.hidden = !hasLimit;
        count.textContent = hasLimit ? copy(lang, 'lengthStatus', { used: combined.length, max: maxLen }) : '';
        error.textContent = ok ? '' : copy(lang, 'lengthError');
        detailInput.setAttribute('aria-invalid', String(!ok));
        applyBtn.disabled = !ok;
        return combined;
      }
      detailInput.addEventListener('input', updateLength);

      var formEl = el('form', {
        'class': 'fh-addr-detail-form',
        onsubmit: function (ev) {
          ev.preventDefault();
          var combined = updateLength();
          // Guard submission too (Enter, requestSubmit and programmatic events).
          if (!fitsLimit(combined, maxLen)) { detailInput.focus(); return; }
          if (onApply(combined, data) === false) return;
          close();
        },
      }, [
        card,
        el('label', { 'class': 'fh-addr-detail-label', 'for': 'fhAddrDetail', text: copy(lang, 'detailLabel') }),
        detailInput,
        count,
        error,
        el('p', { 'class': 'fh-help', id: 'fhAddrFormatHint', text: copy(lang, 'formatHint') }),
        el('div', { 'class': 'fh-addr-detail-actions' }, [
          el('button', {
            type: 'button',
            'class': 'fh-btn fh-btn-ghost',
            text: copy(lang, 'reSearch'),
            onclick: function () {
              detailBox.hidden = true;
              searchStep.hidden = false;
              mountEmbed();
            },
          }),
          applyBtn,
        ]),
      ]);

      detailBox.appendChild(formEl);
      updateLength();
      detailInput.focus();
    }

    function showError() {
      statusEl.hidden = true;
      embedBox.hidden = true;
      errorBox.hidden = false;
      errorBox.innerHTML = '';
      errorBox.appendChild(el('p', { text: copy(lang, 'loadError') }));
      errorBox.appendChild(el('div', { 'class': 'fh-addr-error-actions' }, [
        el('button', {
          type: 'button',
          'class': 'fh-btn fh-btn-primary fh-btn-small',
          text: copy(lang, 'retry'),
          onclick: function () { mountEmbed(); },
        }),
        el('a', {
          'class': 'fh-btn fh-btn-ghost fh-btn-small',
          href: 'https://www.juso.go.kr/',
          target: '_blank',
          rel: 'noopener noreferrer',
          text: copy(lang, 'officialLink') + ' ↗',
        }),
      ]));
    }

    function mountEmbed() {
      errorBox.hidden = true;
      embedBox.hidden = false;
      embedBox.innerHTML = '';
      statusEl.hidden = false;
      statusEl.textContent = copy(lang, 'loading');

      loadPostcodeScript().then(function (Postcode) {
        if (activeDialog !== dialog) return;
        statusEl.hidden = true;
        var widget = new Postcode({
          width: '100%',
          height: '100%',
          theme: darkThemeOptions(),
          oncomplete: function (data) {
            if (activeDialog !== dialog) return;
            showDetailStep(data);
          },
        });
        widget.embed(embedBox, { autoClose: false });
      }).catch(function () {
        if (activeDialog !== dialog) return;
        showError();
      });
    }

    mountEmbed();
  }

  function searchIconSvg() {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    var c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', '11');
    c.setAttribute('cy', '11');
    c.setAttribute('r', '7');
    var p = document.createElementNS(ns, 'path');
    p.setAttribute('d', 'm20 20-3.5-3.5');
    svg.appendChild(c);
    svg.appendChild(p);
    return svg;
  }

  function button(lang, onApply, maxLen) {
    var btn = el('button', {
      type: 'button',
      'class': 'fh-btn fh-btn-secondary fh-btn-small fh-addr-search-btn',
      'data-fh-addr-search': '1',
    }, [
      searchIconSvg(),
      el('span', { text: copy(lang, 'openBtn') }),
    ]);
    btn.addEventListener('click', function () {
      open({ lang: lang, onApply: onApply, triggerEl: btn, maxLen: maxLen });
    });
    return btn;
  }

  var api = {
    SCRIPT_URL: SCRIPT_URL,
    TARGET_KEYS: TARGET_KEYS,
    COPY: COPY,
    KEYS: KEYS,
    copy: copy,
    supports: supports,
    formatAddress: formatAddress,
    fitsLimit: fitsLimit,
    open: open,
    close: close,
    button: button,
  };

  if (typeof window !== 'undefined') window.VisableFormAddressSearch = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
