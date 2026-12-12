/* Address attachments live only in the current form page. One worker per read,
   terminated on cancel, timeout, navigation and success. No JUSO lookup. */
(function () {
  'use strict';
  const labels = {
    "ja": ["準備に戻る","写真・PDFから住所を入力","写真を選択","撮影","住所のある書類","原本をダウンロード","削除","90°回転","向きを戻す","韓国語の住所を読み取る","キャンセル","閉じる","原本と照合して住所を修正してください。真偽や適格性の確認はできません。","確認した住所でこの欄を置き換える","書式に反映","ファイルを開いています…","韓国語OCRを準備中…","住所を読み取っています…","住所が見つかりません。再試行するか手入力してください。","接続と写真を確認するか手入力してください。","ファイル数、形式とサイズを確認してください。","最大3件、各8 MiBまで。JPEG・静止PNGは1600万画素、パスワードなしのPDFは20ページまで。","ファイルと入力値はこのページ内だけで使用し、添付しません。PDFの注釈や入力欄は表示されない場合があります。","長すぎます。内容を確認してください。","コントラストを上げる","ファイルを選んでプレビューします。","現在の値","ページ","PDFを開けません。別のページか写真を選ぶか、手入力してください。"],
    "tl": ["Bumalik sa paghahanda","Ilagay ang address mula sa larawan o PDF","Pumili ng larawan","Kamera","Mga dokumentong may address","I-download ang orihinal","Alisin","Iikot nang 90°","Ibalik ang anggulo","Basahin ang address sa Korean","Kanselahin","Isara","Ihambing at iwasto ang address ayon sa orihinal. Hindi matitiyak ng OCR ang pagiging tunay o pagiging karapat-dapat.","Palitan ang laman ng patlang ng address na sinuri ko","Ilagay sa form","Binubuksan ang file…","Inihahanda ang Korean OCR…","Binabasa ang address…","Walang nakitang address. Subukang muli o i-type ito.","Suriin ang koneksyon at larawan o i-type ito.","Suriin ang dami, format at laki ng mga file.","Hanggang 3 file, tig-8 MiB. JPEG o static PNG hanggang 16 MP, PDF na walang password hanggang 20 pahina.","Dito lang ginagamit ang mga file at datos at hindi ikinakabit. Maaaring hindi lumabas ang mga tala at field ng PDF sa preview.","Masyadong mahaba. Suriin ang laman.","Dagdagan ang contrast","Pumili ng file para makita ito.","Kasalukuyang laman","Pahina","Hindi mabuksan ang PDF. Pumili ng ibang pahina o larawan o i-type ang address."],
    "id": ["Kembali ke persiapan","Isi alamat dari foto atau PDF","Pilih foto","Kamera","Dokumen beralamat","Unduh asli","Hapus","Putar 90°","Atur ulang rotasi","Baca alamat berbahasa Korea","Batal","Tutup","Cocokkan dan perbaiki alamat sesuai dokumen asli. OCR tidak menilai keaslian atau kelayakan.","Ganti isi kolom dengan alamat yang saya periksa","Terapkan ke formulir","Membuka berkas…","Menyiapkan OCR Korea…","Membaca alamat…","Alamat tidak ditemukan. Coba lagi atau ketik sendiri.","Periksa koneksi dan foto atau ketik sendiri.","Periksa jumlah, format, dan ukuran berkas.","Maksimal 3 berkas, masing-masing 8 MiB. JPEG atau PNG statis hingga 16 MP, PDF tanpa kata sandi hingga 20 halaman.","Berkas dan data hanya di halaman ini dan tidak dilampirkan. Catatan dan kolom PDF mungkin tidak terlihat.","Terlalu panjang. Periksa isi kolom.","Tingkatkan kontras","Pilih berkas untuk pratinjau.","Isi saat ini","Halaman","PDF tidak bisa dibuka. Pilih halaman lain, foto, atau ketik alamat."],
    "ru": ["К моей подготовке","Адрес из фото или PDF","Выбрать фото","Камера","Документы с адресом","Скачать оригинал","Удалить","Повернуть на 90°","Сбросить поворот","Прочитать адрес на корейском","Отмена","Закрыть","Сверьте адрес с оригиналом и исправьте ошибки. Подлинность и соответствие не проверяются.","Заменить содержимое поля проверенным адресом","Применить","Открытие файла…","Загружаем распознавание корейского…","Читаем адрес…","Адрес не найден. Повторите или введите вручную.","Проверьте соединение и фото или введите адрес вручную.","Проверьте количество, формат и размер файлов.","До 3 файлов по 8 МиБ. JPEG или статический PNG до 16 Мп, PDF без пароля до 20 страниц.","Файлы и данные остаются на странице и не прикрепляются. Примечания и поля PDF могут не отображаться.","Слишком длинно. Проверьте текст.","Усилить контраст","Выберите файл для просмотра.","Текущее значение","Страница","Не удалось открыть PDF. Выберите другую страницу, фото или введите адрес вручную."],
    "fr": ["Retour à ma préparation","Adresse depuis une photo ou un PDF","Choisir des photos","Appareil photo","Justificatifs avec adresse","Télécharger l’original","Retirer","Tourner de 90°","Orientation d’origine","Lire l’adresse en coréen","Annuler","Fermer","Comparez avec l’original et corrigez l’adresse. La reconnaissance ne vérifie ni l’authenticité ni l’admissibilité.","Remplacer ce champ par l’adresse vérifiée","Appliquer au formulaire","Ouverture du fichier…","Chargement du lecteur coréen…","Lecture de l’adresse…","Adresse introuvable. Réessayez ou saisissez-la.","Vérifiez la connexion et la photo ou saisissez l’adresse.","Vérifiez le nombre, le format et la taille des fichiers.","3 fichiers de 8 Mio chacun au maximum. JPEG ou PNG fixe de 16 Mpx maximum ou PDF sans mot de passe de 20 pages maximum.","Les fichiers et données restent ici, sans pièce jointe. Les annotations et champs PDF peuvent être invisibles dans l’aperçu.","Texte trop long. Vérifiez le champ.","Renforcer le contraste","Choisissez un fichier à afficher.","Valeur actuelle","Page","Impossible d’ouvrir le PDF. Changez de page, utilisez une photo ou saisissez l’adresse."],
    "es": ["Volver a mi preparación","Dirección desde foto o PDF","Elegir fotos","Cámara","Documentos con dirección","Descargar original","Quitar","Girar 90°","Restablecer giro","Leer la dirección en coreano","Cancelar","Cerrar","Compare y corrija la dirección con el original. El reconocimiento no verifica autenticidad ni requisitos.","Reemplazar el campo con la dirección revisada","Aplicar al formulario","Abriendo archivo…","Preparando el lector de coreano…","Leyendo la dirección…","No se encontró dirección. Reintente o escríbala.","Revise la conexión y la foto o escriba la dirección.","Comprueba la cantidad, el formato y el tamaño.","Hasta 3 archivos de 8 MiB cada uno. JPEG o PNG estático de hasta 16 MP o PDF sin contraseña de hasta 20 páginas.","Los archivos y datos solo se usan aquí y no se adjuntan. La vista previa puede omitir notas y campos del PDF.","Texto demasiado largo. Revise el contenido.","Aumentar contraste","Elige un archivo para verlo.","Valor actual","Página","No se pudo abrir el PDF. Cambia de página, elige una foto o escribe la dirección."],
    "de": ["Zurück zur Vorbereitung","Adresse aus Foto oder PDF","Fotos auswählen","Kamera","Dokumente mit Adresse","Original herunterladen","Entfernen","90° drehen","Drehung zurücksetzen","Koreanische Adresse lesen","Abbrechen","Schließen","Adresse mit dem Original abgleichen und korrigieren. Echtheit und Berechtigung werden nicht geprüft.","Feld mit der geprüften Adresse ersetzen","Ins Formular übernehmen","Datei wird geöffnet…","Koreanische Texterkennung wird geladen…","Adresse wird gelesen…","Keine Adresse erkannt. Erneut versuchen oder selbst eingeben.","Verbindung und Foto prüfen oder Adresse eingeben.","Anzahl, Format und Größe der Dateien prüfen.","Bis zu 3 Dateien mit je 8 MiB. JPEG oder statisches PNG bis 16 MP, PDF ohne Passwort bis 20 Seiten.","Dateien und Eingaben bleiben hier und werden nicht angehängt. PDF-Notizen und Felder können in der Vorschau fehlen.","Zu lang. Bitte den Inhalt prüfen.","Kontrast erhöhen","Datei für Vorschau wählen.","Aktueller Wert","Seite","PDF lässt sich nicht öffnen. Andere Seite oder Foto wählen oder Adresse eingeben."],
    "tr": ["Hazırlığıma dön","Fotoğraf veya PDF’den adres gir","Fotoğraf seç","Kamera","Adres içeren belgeler","Orijinali indir","Kaldır","90° döndür","Döndürmeyi sıfırla","Korece adresi oku","İptal","Kapat","Adresi aslıyla karşılaştırıp düzeltin. Belge gerçekliği ve uygunluk doğrulanmaz.","Bu alanı kontrol ettiğim adresle değiştir","Forma uygula","Dosya açılıyor…","Korece okuyucu yükleniyor…","Adres okunuyor…","Adres bulunamadı. Tekrar deneyin veya elle girin.","Bağlantıyı ve fotoğrafı kontrol edin veya elle girin.","Dosya sayısını, biçimini ve boyutunu kontrol edin.","En çok 3 dosya, her biri 8 MiB. JPEG veya sabit PNG en çok 16 MP, şifresiz PDF en çok 20 sayfa.","Dosyalar ve bilgiler yalnızca bu sayfada kalır, forma eklenmez. PDF notları ve alanları önizlemede görünmeyebilir.","Metin çok uzun. İçeriği kontrol edin.","Kontrastı artır","Önizleme için dosya seçin.","Geçerli değer","Sayfa","PDF açılamadı. Başka sayfa veya fotoğraf seçin ya da adresi yazın."],
    "uk": ["До моєї підготовки","Адреса з фото чи PDF","Вибрати фото","Камера","Документи з адресою","Завантажити оригінал","Видалити","Повернути на 90°","Скинути поворот","Прочитати адресу корейською","Скасувати","Закрити","Звірте адресу з оригіналом і виправте помилки. Справжність і відповідність не перевіряються.","Замінити вміст поля перевіреною адресою","Внести у форму","Відкриття файлу…","Завантажуємо корейський розпізнавач…","Читаємо адресу…","Адресу не знайдено. Спробуйте ще раз або введіть вручну.","Перевірте з’єднання та фото або введіть вручну.","Перевірте кількість, формат і розмір файлів.","До 3 файлів по 8 МіБ. JPEG або статичний PNG до 16 Мп, PDF без пароля до 20 сторінок.","Файли та дані лише на цій сторінці, без вкладень. Примітки й поля PDF можуть не відображатися.","Задовгий текст. Перевірте вміст поля.","Збільшити контраст","Виберіть файл для перегляду.","Поточне значення","Сторінка","Не вдалося відкрити PDF. Виберіть іншу сторінку, фото або введіть адресу вручну."],
    "ko": ["내 준비로 돌아가기","사진·PDF에서 주소 입력","사진 선택","촬영","주소가 있는 서류","원본 내려받기","삭제","90° 회전","원본 방향","한국어 주소 읽기","취소","닫기","주소 후보를 원본과 대조하고 수정하세요. 진위나 적합성은 확인하지 않아요.","확인한 주소로 이 칸을 바꿉니다","서식에 반영","파일을 여는 중…","한국어 인식 엔진 준비 중…","주소 읽는 중…","주소를 찾지 못했어요. 다시 시도하거나 직접 입력하세요.","인식할 수 없어요. 연결과 사진을 확인하거나 직접 입력하세요.","파일을 추가하지 못했어요. 개수와 형식, 크기를 확인하세요.","최대 3개, 각 8 MiB 이하. JPEG·정적 PNG는 1,600만 화소, 암호 없는 PDF는 20쪽까지 가능해요.","파일과 입력값은 이 페이지에서만 사용해요. 서식에 첨부되지 않아요. PDF 주석·입력란은 미리보기에서 빠질 수 있어요.","주소가 너무 길어요. 서식에 들어갈 내용을 다시 확인하세요.","글자 대비 높이기","파일을 선택하면 여기에 표시돼요.","기존 값","쪽","이 PDF를 열 수 없어요. 다른 쪽이나 사진을 선택하거나 직접 입력하세요."],
    "en": ["Back to my preparation","Fill address from photo or PDF","Choose photos","Camera","Address documents","Download original","Remove","Rotate 90°","Reset rotation","Read Korean address","Cancel","Close","Compare the address with the original and edit it. OCR cannot verify authenticity or eligibility.","Replace this field with the address I checked","Apply to form","Opening file…","Loading Korean OCR…","Reading address…","No address found. Retry or type it yourself.","Could not read it. Check the connection and photo, or type the address.","Cannot add file. Check the number, format and size.","Up to 3 files, 8 MiB each. JPEG or static PNG up to 16 MP, or an unlocked PDF up to 20 pages.","Files and values stay on this page. Originals are separate from the form. PDF notes and form fields may not appear in previews.","Too long. Check what fits in the form.","Increase contrast","Select a file to preview it.","Current value","Page","Cannot open this PDF. Try another page, choose a photo or type the address."],
    "zh-CN": ["返回我的准备","从照片或PDF填写地址","选择照片","拍照","地址文件","下载原件","移除","旋转90°","重置旋转","识别韩文地址","取消","关闭","请与原件核对并修改地址。识别结果不能证明真伪或资格。","用已核对的地址替换此栏","填入表格","正在打开文件…","正在加载韩文识别引擎…","正在识别地址…","未找到地址，请重试或手动输入。","无法识别。请检查网络和照片，或手动输入。","无法添加文件。请检查数量、格式和大小。","最多3个文件，每个不超过8 MiB。JPEG或静态PNG不超过1600万像素，无密码PDF不超过20页。","文件和输入值仅在本页使用，不附在表格中。预览可能不显示PDF批注或表单字段。","地址过长，请检查填写内容。","增强对比度","选择文件进行预览。","原有内容","页","无法打开PDF。请换页、选择照片或手动输入。"],
    "vi": ["Về phần chuẩn bị","Nhập địa chỉ từ ảnh hoặc PDF","Chọn ảnh","Chụp ảnh","Giấy tờ có địa chỉ","Tải ảnh gốc","Xóa","Xoay 90°","Đặt lại góc","Đọc địa chỉ tiếng Hàn","Hủy","Đóng","Đối chiếu và sửa địa chỉ theo bản gốc. OCR không xác thực giấy tờ hay điều kiện.","Thay nội dung ô này bằng địa chỉ đã kiểm tra","Điền vào mẫu","Đang mở tệp…","Đang tải OCR tiếng Hàn…","Đang đọc địa chỉ…","Không tìm thấy địa chỉ. Thử lại hoặc nhập tay.","Kiểm tra kết nối và ảnh hoặc nhập tay.","Kiểm tra số lượng, định dạng và kích thước tệp.","Tối đa 3 tệp, mỗi tệp 8 MiB. JPEG hoặc PNG tĩnh tối đa 16 MP, PDF không mật khẩu tối đa 20 trang.","Tệp và dữ liệu chỉ dùng ở trang này, không đính kèm. Bản xem trước có thể thiếu ghi chú và ô điền PDF.","Quá dài. Hãy kiểm tra nội dung.","Tăng độ tương phản","Chọn tệp để xem.","Giá trị hiện tại","Trang","Không mở được PDF. Chọn trang khác, dùng ảnh hoặc nhập tay."],
    "ar": ["العودة إلى التحضير","تعبئة العنوان من صورة أو PDF","اختيار الصور","التقاط صورة","مستندات العنوان","تنزيل الأصل","إزالة","تدوير ٩٠°","إعادة الاتجاه","قراءة العنوان الكوري","إلغاء","إغلاق","راجع العنوان وعدّله بمقارنته بالأصل. القراءة لا تثبت صحة الوثيقة أو الأهلية.","استبدال محتوى الحقل بالعنوان الذي راجعته","تطبيق على النموذج","جارٍ فتح الملف…","تحميل قارئ الكورية…","قراءة العنوان…","لم يتم العثور على عنوان. حاول مجدداً أو أدخله يدوياً.","تحقق من الاتصال والصورة أو أدخل العنوان يدوياً.","تحقق من عدد الملفات وصيغتها وحجمها.","حتى 3 ملفات، لكل منها 8 MiB. صور JPEG أو PNG ثابتة حتى 16 MP أو PDF بلا كلمة مرور حتى 20 صفحة.","تبقى الملفات والقيم في هذه الصفحة ولا تُرفق بالنموذج. قد لا تظهر التعليقات وحقول PDF في المعاينة.","النص طويل جداً. راجع محتوى الحقل.","زيادة التباين","اختر ملفًا لمعاينته.","القيمة الحالية","الصفحة","تعذر فتح PDF. اختر صفحة أخرى أو صورة أو أدخل العنوان يدويًا."]
  };
  const listNames = {
    ko:'첨부 목록', en:'Attachment list', ja:'添付一覧', 'zh-CN':'附件清单', vi:'Danh sách tệp', ar:'قائمة المرفقات',
    de:'Anlagenliste', fr:'Liste des pièces', es:'Lista de archivos', ru:'Список вложений', uk:'Список вкладень',
    tl:'Listahan ng file', tr:'Ek listesi', id:'Daftar lampiran'
  };
  const zoomNames = {
    ko:'확대', en:'Zoom', ja:'拡大', 'zh-CN':'缩放', vi:'Thu phóng', ar:'التكبير',
    de:'Zoom', fr:'Zoom', es:'Zoom', ru:'Масштаб', uk:'Масштаб', tl:'Palakihin',
    tr:'Yakınlaştır', id:'Perbesar'
  };
  const keys = 'back open add camera title original remove rotate reset read cancel close hint confirm apply opening loading reading empty error invalid limits privacy long contrast blank current page pdfError'.split(' ');
  function copy(lang, key) {
    const locale = lang === 'zh-TW' ? 'zh-CN' : lang;
    const pack = labels[locale] || labels.en;
    const names = key === 'zoom' ? zoomNames : key === 'list' ? listNames : null;
    const str = names ? names[locale] || names.en : pack[keys.indexOf(key)];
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
      draw(image,w,h,angle,contrast,canvas);
    } finally { URL.revokeObjectURL(url); image.removeAttribute('src'); }
  }
  function draw(image,w,h,angle,contrast,canvas) {
    const scale = Math.min(1, 2000 / Math.max(w,h));
    canvas.width = Math.max(1, Math.round((angle % 180 ? h : w)*scale));
    canvas.height = Math.max(1, Math.round((angle % 180 ? w : h)*scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.translate(canvas.width/2,canvas.height/2);
    ctx.rotate(angle * Math.PI/180);
    if (contrast && 'filter' in ctx) ctx.filter = 'grayscale(1) contrast(1.5)';
    ctx.drawImage(image, -w*scale/2, -h*scale/2, w*scale, h*scale);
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
      let task, timer, loaded = false, link, raster;
      const dialog = el('dialog',{className:'fh-docs', lang:labels[lang] || lang === 'zh-TW' ? lang : 'en'});
      dialog.setAttribute('aria-labelledby','fhDocTitle');
      function release() {
        if (link) { URL.revokeObjectURL(link); link = null; }
        original.removeAttribute('href');
        if (raster) { raster.width = raster.height = 1; raster = null; }
        zoom.value = '100';
        canvas.style.width = '100%';
        viewport.scrollTo(0,0);
        canvas.width = canvas.height = 1;
        loaded = false;
      }
      function teardown() {
        cancel();
        release();
        if (manifestUrl) URL.revokeObjectURL(manifestUrl);
        dialog.close();
        dialog.remove();
        active = null;
        if (open.isConnected) open.focus();
      }
      function filename(entry,index) {
        const extension = entry.count ? '.pdf' : entry.type === 'image/png' ? '.png' : '.jpg';
        return 'attachment-'+(index+1)+extension;
      }
      // Same generic names as the individual downloads. No source file
      // names, address values, page contents or inferred document types.
      const manifest = el('a',{className:'fh-btn',download:'attachments.txt'},tr('list')+' (.txt)');
      const manifestText = el('p',{dir:'auto'});
      const inventory = el('details',{className:'fh-doc-manifest'},el('summary',{},tr('list')),manifestText,manifest);
      let manifestUrl;
      function refreshInventory() {
        inventory.hidden = !files.length || !loaded;
        const content = files.map((entry,i) => filename(entry,i)+' · '+(entry.count || 1)+' '+tr('page')).join('\n');
        if (manifestText.textContent === content) return;
        manifestText.textContent = content;
        if (manifestUrl) URL.revokeObjectURL(manifestUrl);
        manifestUrl = null;
        manifest.removeAttribute('href');
        if (content) {
          manifestUrl = URL.createObjectURL(new Blob([tr('list')+'\n'+content+'\n'],{type:'text/plain;charset=utf-8'}));
          manifest.href = manifestUrl;
        }
      }
      const list = el('ol', {className:'fh-doc-list'});
      const canvas = el('canvas', {width:1,height:1,hidden:true});
      canvas.setAttribute('role','img');
      const viewport = el('div',{className:'fh-doc-viewport',tabIndex:0,dir:'ltr'},canvas);
      viewport.setAttribute('role','region');
      viewport.setAttribute('aria-label',tr('title'));
      // Zoom changes only visual scale, never the OCR source or the download.
      const zoom = el('select',{id:'fhDocZoom'}, ...[100,150,200,300,400].map(percent =>
        el('option',{value:String(percent)},percent+'%')));
      zoom.setAttribute('aria-label',tr('zoom'));
      zoom.onchange = () => { canvas.style.width = zoom.value+'%'; };
      const placeholder = el('p',{},tr('blank'));
      const status = el('p',{role:'status',className:'fh-doc-status'});
      status.setAttribute('aria-live','polite');
      const original = el('a',{className:'fh-btn'},tr('original'));
      const remove = make('remove',() => {
        release();
        files.splice(session.index,1);
        session.index = Math.max(0,session.index-1);
        value.value = ''; choices.replaceChildren(); checked.checked = false;
        select(session.index);
      });
      const read = make('read',run,'fh-btn-primary');
      const stop = make('cancel',() => { cancel(); status.textContent = tr('cancel'); (loaded ? read : dialog.querySelector('.fh-doc-import button')).focus(); });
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
      const pages = el('select',{id:'fhDocPage'});
      const pageLabel = el('label',{},tr('page'),pages);
      const navigation = el('div',{className:'fh-doc-pages',hidden:true},pageLabel,el('label',{},tr('zoom'),zoom));
      pages.onchange = () => {
        const item = files[session.index];
        const page = Number(pages.value);
        if (!task && item?.count && page !== item.page) openPdf(item,page,false);
      };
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
        apply.disabled = !!task || !loaded || !checked.checked || !value.value.trim() || tooLong;
      }
      function update() {
        const item = files[session.index];
        const focusIndex = [...list.querySelectorAll('button')].indexOf(document.activeElement);
        list.replaceChildren();
        files.forEach((entry,index) => {
          const entryBtn = el('button',{type:'button',dir:'auto',onclick:() => select(index)},entry.file.name,
            el('small',{},filename(entry,index)+' · '+(entry.count || 1)+' '+tr('page')));
          entryBtn.setAttribute('aria-pressed',String(index === session.index));
          list.append(el('li',{},entryBtn));
        });
        if (focusIndex >= 0) list.querySelectorAll('button')[focusIndex]?.focus({preventScroll:true});
        navigation.hidden = viewport.hidden = !loaded;
        pageLabel.hidden = !(item?.count > 1);
        if (!pageLabel.hidden) {
          if (pages.length !== item.count) {
            pages.replaceChildren(...Array.from({length:item.count},(_,i) =>
              el('option',{value:String(i+1)},(i+1)+' / '+item.count)));
          }
          pages.value = String(item.page);
          pages.disabled = !!task;
        }
        refreshInventory();
        placeholder.hidden = !!item;
        controls.hidden = !item;
        edit.hidden = original.hidden = !loaded;
        canvas.hidden = !loaded;
        read.disabled = !loaded || !!task;
        stop.hidden = !task;
        value.disabled = checked.disabled = !!task || !loaded;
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
        if (raster) draw(raster,raster.width,raster.height,item.angle,item.contrast,canvas);
        else select(session.index);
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
      // Keep the last usable page on failure. Only commit a new selection
      // after its PDF has parsed and that page has rendered successfully.
      async function openPdf(item,page,add) {
        const signal = begin();
        status.textContent = tr('opening');
        timer = setTimeout(() => { cancel(); status.textContent = tr('pdfError'); },30000);
        try {
          const {scanPage} = await import('./form-pdf-source.mjs');
          if (signal.aborted) return;
          const {canvas:source,count} = await scanPage(item.file,page,signal);
          try {
            if (signal.aborted) return;
            if (page !== item.page) {
              if (item.page) {
                const {angle,contrast,draft,candidates} = item;
                item.drafts.set(item.page,{angle,contrast,draft,candidates});
              }
              Object.assign(item,{page,count},item.drafts.get(page) || {angle:0,contrast:false,draft:'',candidates:[]});
              item.drafts.delete(page);
            }
            if (add) files.push(item);
            display(files.indexOf(item),source);
          } finally { if (raster !== source) source.width = source.height = 1; }
        } catch {
          if (!signal.aborted) status.textContent = tr('pdfError');
        } finally {
          if (!signal.aborted) { cancel(); if (!pageLabel.hidden) pages.focus({preventScroll:true}); }
        }
      }
      function display(index,source) {
        release();
        session.index = index;
        const item = files[index];
        checked.checked = false;
        value.value = item.draft;
        showCandidates(item);
        contrast.checked = item.contrast;
        draw(source,source.width,source.height,item.angle,item.contrast,canvas);
        raster = source;
        canvas.setAttribute('aria-label',item.file.name+' · '+tr('page')+' '+item.page+' / '+item.count);
        link = URL.createObjectURL(item.file);
        original.href = link;
        original.download = filename(item,index);
        loaded = true;
        status.textContent = tr('page')+' '+item.page+' / '+item.count;
      }
      async function select(index) {
        if (files[index]?.count) return openPdf(files[index],files[index].page,false);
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
          original.download = filename(item,index);
          loaded = true;
          status.textContent = '';
        } catch { if (!signal.aborted) { files.splice(index,1); await select(0); status.textContent = tr('invalid'); } }
        finally { if (!signal.aborted) cancel(); }
      }
      function pdfPicker() {
        const input = el('input',{type:'file',accept:'application/pdf',hidden:true});
        input.onchange = () => {
          const file = input.files[0];
          input.value = '';
          if (!file || task) return;
          if (files.length >= 3) { status.textContent = tr('invalid'); return; }
          openPdf({file,type:'application/pdf',drafts:new Map()},1,true);
        };
        return el('div',{},input,el('button',{type:'button',className:'fh-btn',onclick:() => input.click()},'PDF'));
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
          el('section',{},el('div',{className:'fh-doc-import'},picker(false),picker(true),pdfPicker()),
            el('p',{},tr('limits')),list,controls,inventory,el('p',{},tr('privacy'))),
          el('section',{className:'fh-doc-source'},navigation,placeholder,viewport,edit), panel));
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
