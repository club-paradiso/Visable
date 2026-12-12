/* Address attachments live only in the current form page. One worker per read,
   terminated on cancel, timeout, navigation and success. No JUSO lookup. */
(function () {
  'use strict';
  const labels = {
    ja: ["準備に戻る", "写真から住所を入力", "写真を選択", "撮影", "書類の写真", "原本をダウンロード", "削除", "90°回転", "向きを戻す", "韓国語の住所を読み取る", "キャンセル", "閉じる", "原本と照合して住所を修正してください。真偽や適格性の確認はできません。", "確認した住所でこの欄を置き換える", "書式に反映", "写真を開いています…", "韓国語OCRを準備中…", "住所を読み取っています…", "住所が見つかりません。再試行するか手入力してください。", "接続と写真を確認するか手入力してください。", "追加できません。形式とサイズを確認してください。", "JPEG・PNGの静止画を3枚まで、各8 MiB・1600万画素以下。PDFは手入力してください。", "写真や入力値はこのページ内だけで使います。書式PDFには添付されません。", "長すぎます。内容を確認してください。", "コントラストを上げる", "写真を選んでプレビューします。", "現在の値", "ページ"],
    tl: ["Bumalik sa paghahanda", "Ilagay ang address mula sa larawan", "Pumili ng larawan", "Kamera", "Mga larawan ng dokumento", "I-download ang orihinal", "Alisin", "Iikot nang 90°", "Ibalik ang anggulo", "Basahin ang address sa Korean", "Kanselahin", "Isara", "Ihambing at iwasto ang address ayon sa orihinal. Hindi matitiyak ng OCR ang pagiging tunay o pagiging karapat-dapat.", "Palitan ang laman ng patlang ng address na sinuri ko", "Ilagay sa form", "Binubuksan ang larawan…", "Inihahanda ang Korean OCR…", "Binabasa ang address…", "Walang nakitang address. Subukang muli o i-type ito.", "Suriin ang koneksyon at larawan o i-type ito.", "Hindi maidagdag. Suriin ang format at laki.", "Hanggang 3 larawang JPEG o PNG, bawat isa hanggang 8 MiB at 16 MP. I-type ang mula sa PDF.", "Sa pahinang ito lang ginagamit ang larawan at datos. Hiwalay ang larawan sa PDF ng form.", "Masyadong mahaba. Suriin ang laman.", "Dagdagan ang contrast", "Pumili ng larawang titingnan.", "Kasalukuyang laman", "pahina"],
    id: ["Kembali ke persiapan", "Isi alamat dari foto", "Pilih foto", "Kamera", "Foto dokumen", "Unduh asli", "Hapus", "Putar 90°", "Atur ulang rotasi", "Baca alamat berbahasa Korea", "Batal", "Tutup", "Cocokkan dan perbaiki alamat sesuai dokumen asli. OCR tidak menilai keaslian atau kelayakan.", "Ganti isi kolom dengan alamat yang saya periksa", "Terapkan ke formulir", "Membuka foto…", "Menyiapkan OCR Korea…", "Membaca alamat…", "Alamat tidak ditemukan. Coba lagi atau ketik sendiri.", "Periksa koneksi dan foto atau ketik sendiri.", "Gagal menambah foto. Periksa format dan ukuran.", "Maks. 3 foto tunggal JPEG/PNG, masing-masing maks. 8 MiB dan 16 MP. Untuk PDF, ketik manual.", "Foto dan data hanya digunakan di halaman ini. Foto tidak dilampirkan ke PDF formulir.", "Terlalu panjang. Periksa isi kolom.", "Tingkatkan kontras", "Pilih foto untuk pratinjau.", "Isi saat ini", "halaman"],
    ru: ["К моей подготовке", "Адрес с фотографии", "Выбрать фото", "Камера", "Фото документов", "Скачать оригинал", "Удалить", "Повернуть на 90°", "Сбросить поворот", "Прочитать адрес на корейском", "Отмена", "Закрыть", "Сверьте адрес с оригиналом и исправьте ошибки. Подлинность и соответствие не проверяются.", "Заменить содержимое поля проверенным адресом", "Применить", "Открываем фото…", "Загружаем распознавание корейского…", "Читаем адрес…", "Адрес не найден. Повторите или введите вручную.", "Проверьте соединение и фото или введите адрес вручную.", "Проверьте размер и формат фото.", "До 3 отдельных фото JPEG/PNG, каждое до 8 MiB и 16 Мп. Из PDF введите вручную.", "Фото и данные используются только на этой странице. Фото не добавляются в PDF формы.", "Слишком длинно. Проверьте текст.", "Усилить контраст", "Выберите фото для просмотра.", "Текущее значение", "стр."],
    fr: ["Retour à ma préparation", "Saisir l’adresse à partir d’une photo", "Choisir des photos", "Appareil photo", "Photos de documents", "Télécharger l’original", "Retirer", "Tourner de 90°", "Orientation d’origine", "Lire l’adresse en coréen", "Annuler", "Fermer", "Comparez avec l’original et corrigez l’adresse. La reconnaissance ne vérifie ni l’authenticité ni l’admissibilité.", "Remplacer ce champ par l’adresse vérifiée", "Appliquer au formulaire", "Ouverture de la photo…", "Chargement du lecteur coréen…", "Lecture de l’adresse…", "Adresse introuvable. Réessayez ou saisissez-la.", "Vérifiez la connexion et la photo ou saisissez l’adresse.", "Ajout impossible. Vérifiez le format et la taille.", "3 photos JPEG/PNG fixes maximum, chacune de 8 MiB et 16 Mpx au plus. Saisie manuelle pour les PDF.", "Photos et données restent sur cette page. Les photos sont séparées du formulaire PDF.", "Texte trop long. Vérifiez le champ.", "Renforcer le contraste", "Sélectionnez une photo à afficher.", "Valeur actuelle", "page"],
    es: ["Volver a mi preparación", "Completar la dirección desde una foto", "Elegir fotos", "Cámara", "Fotos de documentos", "Descargar original", "Quitar", "Girar 90°", "Restablecer giro", "Leer la dirección en coreano", "Cancelar", "Cerrar", "Compare y corrija la dirección con el original. El reconocimiento no verifica autenticidad ni requisitos.", "Reemplazar el campo con la dirección revisada", "Aplicar al formulario", "Abriendo foto…", "Preparando el lector de coreano…", "Leyendo la dirección…", "No se encontró dirección. Reintente o escríbala.", "Revise la conexión y la foto o escriba la dirección.", "No se pudo añadir. Revise formato y tamaño.", "Hasta 3 fotos JPEG/PNG fijas, de 8 MiB y 16 MP como máximo cada una. Transcriba los PDF a mano.", "Las fotos y los datos solo se usan en esta página. Las fotos van separadas del PDF del formulario.", "Texto demasiado largo. Revise el contenido.", "Aumentar contraste", "Elija una foto para verla.", "Valor actual", "página"],
    de: ["Zurück zur Vorbereitung", "Adresse aus Foto eintragen", "Fotos auswählen", "Kamera", "Dokumentfotos", "Original herunterladen", "Entfernen", "90° drehen", "Drehung zurücksetzen", "Koreanische Adresse lesen", "Abbrechen", "Schließen", "Adresse mit dem Original abgleichen und korrigieren. Echtheit und Berechtigung werden nicht geprüft.", "Feld mit der geprüften Adresse ersetzen", "Ins Formular übernehmen", "Foto wird geöffnet…", "Koreanische Texterkennung wird geladen…", "Adresse wird gelesen…", "Keine Adresse erkannt. Erneut versuchen oder selbst eingeben.", "Verbindung und Foto prüfen oder Adresse eingeben.", "Foto konnte nicht hinzugefügt werden. Format und Größe prüfen.", "Bis zu 3 einzelne JPEG/PNG-Fotos mit je maximal 8 MiB und 16 MP. Angaben aus PDF bitte selbst eingeben.", "Fotos und Angaben bleiben auf dieser Seite. Fotos werden nicht dem Formular-PDF angehängt.", "Zu lang. Bitte den Inhalt prüfen.", "Kontrast erhöhen", "Foto für Vorschau auswählen.", "Aktueller Wert", "Seite"],
    tr: ["Hazırlığıma dön", "Adresi fotoğraftan gir", "Fotoğraf seç", "Kamera", "Belge fotoğrafları", "Orijinali indir", "Kaldır", "90° döndür", "Döndürmeyi sıfırla", "Korece adresi oku", "İptal", "Kapat", "Adresi aslıyla karşılaştırıp düzeltin. Belge gerçekliği ve uygunluk doğrulanmaz.", "Bu alanı kontrol ettiğim adresle değiştir", "Forma uygula", "Fotoğraf açılıyor…", "Korece okuyucu yükleniyor…", "Adres okunuyor…", "Adres bulunamadı. Tekrar deneyin veya elle girin.", "Bağlantıyı ve fotoğrafı kontrol edin veya elle girin.", "Eklenemedi. Biçim ve boyutu kontrol edin.", "En çok 3 ayrı JPEG/PNG fotoğrafı, her biri en çok 8 MiB ve 16 MP. PDF için elle girin.", "Fotoğraf ve veriler sadece bu sayfada kullanılır. Fotoğraflar form PDF’sine eklenmez.", "Metin çok uzun. İçeriği kontrol edin.", "Kontrastı artır", "Önizleme için fotoğraf seçin.", "Geçerli değer", "sayfa"],
    uk: ["До моєї підготовки", "Адреса з фото", "Вибрати фото", "Камера", "Фото документів", "Завантажити оригінал", "Видалити", "Повернути на 90°", "Скинути поворот", "Прочитати адресу корейською", "Скасувати", "Закрити", "Звірте адресу з оригіналом і виправте помилки. Справжність і відповідність не перевіряються.", "Замінити вміст поля перевіреною адресою", "Внести у форму", "Відкриваємо фото…", "Завантажуємо корейський розпізнавач…", "Читаємо адресу…", "Адресу не знайдено. Спробуйте ще раз або введіть вручну.", "Перевірте з’єднання та фото або введіть вручну.", "Не вдалося додати фото. Перевірте формат і розмір.", "До 3 окремих фото JPEG/PNG, кожне до 8 MiB і 16 Мп. Дані з PDF введіть вручну.", "Фото та дані використовуються лише на цій сторінці. Фото не додаються до PDF форми.", "Задовгий текст. Перевірте вміст поля.", "Збільшити контраст", "Виберіть фото для перегляду.", "Поточне значення", "стор."],
    ko: ['내 준비로 돌아가기','주소 사진에서 입력','사진 선택','촬영','서류 사진','원본 내려받기','삭제','90° 회전','원본 방향','한국어 주소 읽기','취소','닫기','주소 후보를 원본과 대조하고 수정하세요. 진위나 적합성은 확인하지 않아요.','확인한 주소로 이 칸을 바꿉니다','서식에 반영','사진을 여는 중…','한국어 인식 엔진 준비 중…','주소 읽는 중…','주소를 찾지 못했어요. 다시 시도하거나 직접 입력하세요.','인식할 수 없어요. 연결과 사진을 확인하거나 직접 입력하세요.','사진을 추가하지 못했어요. 형식과 크기를 확인하세요.','JPEG·PNG 한 장씩 최대 3개, 각 8 MiB·1,600만 화소 이하. PDF는 직접 입력하세요.','사진과 입력값은 이 페이지에서만 사용해요. 서식 PDF에는 사진이 첨부되지 않아요.','주소가 너무 길어요. 서식에 들어갈 내용을 다시 확인하세요.','글자 대비 높이기','사진을 선택하면 여기에 표시돼요.','기존 값','장'],
    en: ['Back to my preparation','Fill from an address photo','Choose photos','Camera','Document photos','Download original','Remove','Rotate 90°','Reset rotation','Read Korean address','Cancel','Close','Compare the address with the original and edit it. OCR cannot verify authenticity or eligibility.','Replace this field with the address I checked','Apply to form','Opening photo…','Loading Korean OCR…','Reading address…','No address found. Retry or type it yourself.','Could not read it. Check the connection and photo, or type the address.','Could not add a photo. Check format and size.','Up to 3 single images, JPEG/PNG, 8 MiB and 16 MP each. For PDFs enter the address manually.','Photos and values stay on this page. Photos are separate from the form PDF.','Too long. Check what fits in the form.','Increase contrast','Select a photo to preview it.','Current value','page'],
    'zh-CN': ['返回我的准备','从地址照片填写','选择照片','拍照','文件照片','下载原件','移除','旋转90°','重置旋转','识别韩文地址','取消','关闭','请与原件核对并修改地址。识别结果不能证明真伪或资格。','用已核对的地址替换此栏','填入表格','正在打开照片…','正在加载韩文识别引擎…','正在识别地址…','未找到地址，请重试或手动输入。','无法识别。请检查网络和照片，或手动输入。','无法添加照片，请检查格式和大小。','最多3张单页JPEG或PNG，每张不超过8 MiB和1600万像素。PDF请手动输入。','照片和输入值仅在本页使用，照片不会附在表格PDF中。','地址过长，请检查填写内容。','增强对比度','请选择照片进行预览。','原有内容','页'],
    vi: ['Về phần chuẩn bị','Điền từ ảnh địa chỉ','Chọn ảnh','Chụp ảnh','Ảnh giấy tờ','Tải ảnh gốc','Xóa','Xoay 90°','Đặt lại góc','Đọc địa chỉ tiếng Hàn','Hủy','Đóng','Đối chiếu và sửa địa chỉ theo bản gốc. OCR không xác thực giấy tờ hay điều kiện.','Thay nội dung ô này bằng địa chỉ đã kiểm tra','Điền vào mẫu','Đang mở ảnh…','Đang tải OCR tiếng Hàn…','Đang đọc địa chỉ…','Không tìm thấy địa chỉ. Thử lại hoặc nhập tay.','Kiểm tra kết nối và ảnh hoặc nhập tay.','Không thêm được ảnh. Kiểm tra định dạng và kích thước.','Tối đa 3 ảnh đơn JPEG/PNG, mỗi ảnh tối đa 8 MiB và 16 MP. Với PDF, hãy nhập tay.','Ảnh và dữ liệu chỉ dùng trên trang này. Ảnh không được gắn vào mẫu PDF.','Quá dài. Hãy kiểm tra nội dung.','Tăng độ tương phản','Chọn ảnh để xem trước.','Giá trị hiện tại','trang'],
    ar: ['العودة إلى التحضير','التعبئة من صورة العنوان','اختيار الصور','التقاط صورة','صور المستندات','تنزيل الأصل','إزالة','تدوير ٩٠°','إعادة الاتجاه','قراءة العنوان الكوري','إلغاء','إغلاق','راجع العنوان وعدّله بمقارنته بالأصل. القراءة لا تثبت صحة الوثيقة أو الأهلية.','استبدال محتوى الحقل بالعنوان الذي راجعته','تطبيق على النموذج','فتح الصورة…','تحميل قارئ الكورية…','قراءة العنوان…','لم يتم العثور على عنوان. حاول مجدداً أو أدخله يدوياً.','تحقق من الاتصال والصورة أو أدخل العنوان يدوياً.','تعذرت إضافة الصورة. تحقق من الحجم والصيغة.','حتى ٣ صور مفردة JPEG أو PNG بحد أقصى 8 MiB و16 ميغابكسل لكل صورة. أدخل بيانات PDF يدوياً.','تُستخدم الصور والبيانات في هذه الصفحة فقط. الصور منفصلة عن ملف النموذج.','النص طويل جداً. راجع محتوى الحقل.','زيادة التباين','اختر صورة لمعاينتها.','القيمة الحالية','صفحة']
  };
  const keys = 'back open add camera title original remove rotate reset read cancel close hint confirm apply opening loading reading empty error invalid limits privacy long contrast blank current page'.split(' ');
  function copy(lang, key) {
    const pack = labels[lang === 'zh-TW' ? 'zh-CN' : lang] || labels.en;
    const str = pack[keys.indexOf(key)];
    return lang === 'zh-TW' && window.ParadisoZhT ? window.ParadisoZhT.convert(str) : str;
  }
  const sessions = new Map();
  const targetKeys = { F01: ['new_address', 'korean_address'], F04: ['residence_korea'], F06: ['r_addr'], F08: ['new_address'], F12: ['address_korea'] };
  const target = (id, fields) => fields.find(field => targetKeys[id]?.includes(field.key));
  let active;
  function close() { if (active) active(); }
  function reset(id) { close(); if (id) sessions.delete(id); else sessions.clear(); }

  // Reject oversized raster headers BEFORE allocating decoded pixel buffers.
  // Only single-frame PNG and common JPEG SOF markers are accepted.
  async function validate(file) {
    if (!file.size || file.size > 8 * 1024 * 1024) throw Error();
    const view = new DataView(await file.arrayBuffer());
    const u32 = i => view.getUint32(i), u16 = i => view.getUint16(i);
    const u8 = i => view.getUint8(i);
    const check = (w, h, type) => {
      if (!w || !h || w*h > 16000000 || Math.max(w,h) > 8192 || (file.type && file.type !== type)) throw Error();
      return type;
    };
    if (u32(0) === 0x89504e47 && u32(4) === 0x0d0a1a0a && u32(8) === 13 && u32(12) === 0x49484452) {
      for (let i = 33, count = 0; i + 12 <= file.size && count < 4096; count++) {
        const type = u32(i+4);
        if (type === 0x6163544c) throw Error(); // acTL
        i += u32(i) + 12;
        if (type === 0x49454e44 && i === file.size) return check(u32(16),u32(20),'image/png');
      }
    } else if (u16(0) === 0xffd8 && u16(file.size-2) === 0xffd9) {
      for (let i = 2, count = 0; i < file.size && count < 4096; count++) {
        if (u8(i++) !== 0xff) break;
        while (u8(i) === 0xff) i++;
        const type = u8(i++), size = u16(i);
        if (size < 2 || type === 0xda || i + size > file.size) break;
        if ([0xc0,0xc1,0xc2].includes(type)) return check(u16(i+5),u16(i+3),'image/jpeg');
        i += size;
      }
    }
    throw Error();
  }
  async function preview(file, angle, contrast, canvas, signal) {
    const image = new Image(), url = URL.createObjectURL(file);
    try {
      image.src = url;
      await image.decode();
      if (signal.aborted) return;
      const w = image.naturalWidth, h = image.naturalHeight;
      if (!w || !h || w*h > 16000000) throw Error();
      const scale = Math.min(1, 2000 / Math.max(w,h));
      canvas.width = Math.max(1, Math.round((angle % 180 ? h : w)*scale));
      canvas.height = Math.max(1, Math.round((angle % 180 ? w : h)*scale));
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.translate(canvas.width/2,canvas.height/2);
      ctx.rotate(angle * Math.PI/180);
      if (contrast && 'filter' in ctx) ctx.filter = 'grayscale(1) contrast(1.5)';
      ctx.drawImage(image, -w*scale/2, -h*scale/2, w*scale, h*scale);
    } finally { URL.revokeObjectURL(url); image.removeAttribute('src'); }
  }

  // Pinned Tesseract.js 6.0.1 worker protocol. Own the Worker from construction
  // so a slow core/model download can be cancelled before initialization.
  async function recognize(canvas, signal, reading) {
    let runtime = new URL('assets/forms/ocr/', location.href);
    let workerUrl = new URL('worker.min.js', runtime), core = runtime.href, lang = core;
    if (['localhost','127.0.0.1','[::1]'].includes(location.hostname)
      && !(await fetch(workerUrl,{method:'HEAD',signal})).ok) {
      // Raw source test server. Production builds include only copy-ocr.mjs outputs.
      runtime = new URL('node_modules/', location.href);
      workerUrl = new URL('tesseract.js/dist/worker.min.js', runtime);
      core = new URL('tesseract.js-core/', runtime).href;
      lang = new URL('@tesseract.js-data/kor/4.0.0_best_int/', runtime).href;
    }
    const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    const image = new Uint8Array(await png.arrayBuffer());
    if (signal.aborted) throw Error();
    const worker = new Worker(workerUrl);
    let seq = 0;
    function send(action, payload) {
      if (signal.aborted) throw Error();
      const jobId = String(++seq);
      return new Promise((resolve, reject) => {
        const fail = () => reject(Error());
        signal.addEventListener('abort', fail, {once:true});
        worker.onerror = worker.onmessageerror = fail;
        worker.onmessage = ({data}) => {
          if (!data || data.jobId !== jobId || data.workerId !== 'address' || data.action !== action) return;
          if (data.status === 'resolve') resolve(data.data);
          else if (data.status !== 'progress') fail();
        };
        worker.postMessage({workerId:'address', jobId, action, payload}, action === 'recognize' ? [image.buffer] : []);
      });
    }
    try {
      await send('load',{options:{lstmOnly:true,corePath:core,logging:false}});
      await send('loadLanguage',{langs:'kor',options:{langPath:lang,cacheMethod:'none',gzip:true,lstmOnly:true}});
      await send('initialize',{langs:'kor',oem:1,config:{}});
      reading();
      const result = await send('recognize',{image,options:{tessedit_pageseg_mode:'6'},output:{text:true}});
      if (typeof result?.text !== 'string' || result.text.length > 50000) throw Error();
      return window.JusoOCRCore.extractCandidates([{text:result.text, confidence:result.confidence}], 4);
    } finally { worker.terminate(); }
  }

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    Object.assign(node, attrs);
    node.append(...children);
    return node;
  }
  function button(id, lang, field, fieldLabel, old, applyValue) {
    const tr = key => copy(lang, key);
    const make = (key, onclick, style = '') => el('button', {type:'button', className:'fh-btn ' + style, onclick}, tr(key));
    const open = make('open', show, 'fh-open-docs');
    open.setAttribute('aria-haspopup','dialog');
    function show() {
      close();
      if (!sessions.has(id)) sessions.set(id, {files:[], index:0});
      const session = sessions.get(id);
      const files = session.files;
      let task, timer, loaded = false, link;
      const dialog = el('dialog',{className:'fh-docs', lang:labels[lang] || lang === 'zh-TW' ? lang : 'en'});
      dialog.setAttribute('aria-labelledby','fhDocTitle');
      function release() {
        if (link) { URL.revokeObjectURL(link); link = null; }
        original.removeAttribute('href');
        canvas.width = canvas.height = 1;
        loaded = false;
      }
      function teardown() {
        cancel();
        release();
        dialog.close();
        dialog.remove();
        active = null;
        if (open.isConnected) open.focus();
      }
      const list = el('ol', {className:'fh-doc-list'});
      const canvas = el('canvas', {width:1,height:1,hidden:true});
      canvas.setAttribute('role','img');
      const placeholder = el('p',{},tr('blank'));
      const status = el('p',{role:'status',className:'fh-doc-status'});
      status.setAttribute('aria-live','polite');
      const original = el('a',{className:'fh-btn'},tr('original'));
      const remove = make('remove',() => {
        files.splice(session.index,1); select(Math.max(0,session.index-1));
      });
      const read = make('read',run,'fh-btn-primary');
      const stop = make('cancel',() => { cancel(); status.textContent = tr('cancel'); read.focus(); });
      const choices = el('div',{className:'fh-doc-choices'});
      const value = el(field.type === 'textarea' ? 'textarea' : 'input',{dir:'auto',autocomplete:'off',spellcheck:false,id:'fhDocValue'});
      if (field.type === 'textarea') value.rows = 3;
      const checked = el('input',{type:'checkbox',id:'fhDocCheck'});
      const apply = make('apply',() => {
        if (apply.disabled || !checked.checked) return;
        const text = value.value.trim();
        teardown();
        applyValue(text);
      },'fh-btn-primary');
      apply.id = 'fhDocApply'; read.id = 'fhDocRead'; stop.id = 'fhDocStop';
      const error = el('p',{id:'fhDocError', role:'alert'});
      value.setAttribute('aria-describedby','fhDocError');
      const controls = el('div',{className:'fh-doc-tools'}, original,remove);
      const contrast = el('input',{type:'checkbox'});
      const enhance = el('label',{hidden:!('filter' in canvas.getContext('2d'))},contrast,tr('contrast'));
      const edit = el('div',{className:'fh-doc-tools'},
        make('rotate',() => adjust(90)),make('reset',() => adjust(0)),enhance);
      const panel = el('section',{className:'fh-doc-verify'},
        el('p',{},tr('hint')),read,stop,status,choices,
        el('label',{htmlFor:'fhDocValue'},fieldLabel),value,error,
        old ? el('p',{dir:'auto'},tr('current')+' · '+old) : '',
        el('label',{},checked,tr('confirm')),apply);
      function validateValue() {
        const tooLong = value.value.trim().length > (field.maxLen || 120);
        error.textContent = tooLong ? tr('long') : '';
        value.setAttribute('aria-invalid',String(tooLong));
        apply.disabled = !!task || !checked.checked || !value.value.trim() || tooLong;
      }
      function update() {
        const item = files[session.index];
        list.replaceChildren();
        files.forEach((entry,index) => {
          const entryBtn = el('button',{type:'button',dir:'auto',onclick:() => select(index)},entry.file.name,
            el('small',{},'1 '+tr('page')+' · '+entry.type.split('/')[1].toUpperCase()));
          entryBtn.setAttribute('aria-pressed',String(index === session.index));
          list.append(el('li',{},entryBtn));
        });
        placeholder.hidden = !!item;
        controls.hidden = !item;
        edit.hidden = original.hidden = !loaded;
        canvas.hidden = !loaded;
        read.disabled = !loaded || !!task;
        stop.hidden = !task;
        value.disabled = checked.disabled = !!task || !item;
        for (const input of dialog.querySelectorAll('.fh-doc-import button, .fh-doc-tools button, .fh-doc-tools input')) input.disabled = !!task;
        validateValue();
      }
      function cancel() {
        clearTimeout(timer);
        if (task) task.abort();
        task = null;
        update();
      }
      function begin() {
        cancel();
        task = new AbortController();
        update();
        return task.signal;
      }
      function resetValue() {
        value.value = '';
        checked.checked = false;
        choices.replaceChildren();
        const item = files[session.index];
        if (item) { item.draft = ''; item.candidates = []; }
        validateValue();
      }
      function adjust(delta) {
        const item = files[session.index];
        item.angle = delta ? (item.angle + delta) % 360 : 0;
        item.contrast = contrast.checked;
        resetValue();
        select(session.index);
      }
      function setDraft() {
        checked.checked = false;
        files[session.index].draft = value.value;
        validateValue();
      }
      function showCandidates(item) {
        choices.replaceChildren();
        for (const text of item.candidates.length > 1 ? item.candidates : []) {
          choices.append(el('button',{type:'button',lang:'ko',dir:'ltr',onclick:() => {
            value.value = text; setDraft(); value.focus();
          }},text));
        }
      }
      async function select(index) {
        cancel(); release();
        session.index = index;
        const item = files[index];
        choices.replaceChildren(); checked.checked = false;
        value.value = item?.draft || '';
        status.textContent = '';
        if (!item) return update();
        showCandidates(item);
        contrast.checked = item.contrast;
        const signal = begin();
        status.textContent = tr('opening');
        try {
          await preview(item.file,item.angle,item.contrast,canvas,signal);
          if (signal.aborted) return;
          canvas.setAttribute('aria-label',item.file.name);
          link = URL.createObjectURL(item.file);
          original.href = link;
          original.download = 'attachment-'+(index+1)+(item.type==='image/png'?'.png':'.jpg');
          loaded = true;
          status.textContent = '';
        } catch { if (!signal.aborted) { files.splice(index,1); await select(0); status.textContent = tr('invalid'); } }
        finally { if (!signal.aborted) cancel(); }
      }
      function picker(camera) {
        const input = el('input',{type:'file',accept:'image/jpeg,image/png',multiple:!camera,hidden:true});
        if (camera) input.setAttribute('capture','environment');
        input.onchange = async () => {
          const incoming = Array.from(input.files);
          input.value = '';
          if (!incoming.length) return;
          if (files.length + incoming.length > 3) { status.textContent = tr('invalid'); return; }
          const signal = begin();
          status.textContent = tr('opening');
          const batch = [];
          try {
            for (const file of incoming) {
              const type = await validate(file);
              if (signal.aborted) return;
              batch.push({file,type,angle:0,contrast:false,draft:'',candidates:[]});
            }
            const first = files.length;
            files.push(...batch);
            await select(first);
          } catch { if (!signal.aborted) { cancel(); status.textContent = tr('invalid'); } }
        };
        return el('div',{},input,make(camera?'camera':'add',() => input.click()));
      }
      async function run() {
        const item = files[session.index];
        const signal = begin();
        resetValue();
        status.textContent = tr('loading');
        timer = setTimeout(() => { cancel(); status.textContent = tr('error'); },90000);
        try {
          const results = await recognize(canvas, signal, () => { if (!signal.aborted) status.textContent = tr('reading'); });
          if (signal.aborted) return;
          item.candidates = results.map(result => result.text);
          showCandidates(item);
          value.value = item.candidates[0] || '';
          setDraft();
          status.textContent = value.value ? '' : tr('empty');
        } catch { if (!signal.aborted) status.textContent = tr('error'); }
        finally { if (!signal.aborted) { cancel(); value.focus({preventScroll:true}); value.scrollIntoView({block:'nearest'}); } }
      }
      value.oninput = setDraft;
      checked.onchange = validateValue;
      contrast.onchange = () => { if (loaded) adjust(360); };
      dialog.append(
        el('header',{},el('h2',{id:'fhDocTitle'},tr('title')),make('close',teardown)),
        el('div',{className:'fh-doc-grid'},
          el('section',{},el('div',{className:'fh-doc-import'},picker(false),picker(true)),
            el('p',{},tr('limits')),list,controls,el('p',{},tr('privacy'))),
          el('section',{className:'fh-doc-source'},placeholder,canvas,edit), panel));
      dialog.oncancel = event => {event.preventDefault(); teardown();};
      document.body.append(dialog);
      active = teardown;
      dialog.showModal();
      select(session.index);
    }
    return open;
  }
  window.VisableFormDocuments = {button,target,close,reset,copy};
})();
