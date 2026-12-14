// Public snapshots only. Download runs on user action, never on SW install or navigation.
(function () {
  'use strict';
  const prefix = 'visable-public-v1-';
  const marker = pkg => '.offline-' + pkg;
  const active = prefix + 'active';
  const manualIndex = 'assets/js/manual-offline-index.json';
  const dictionaryIndex = 'assets/js/document-offline-index.json';
  const dictionary = new Set([
    'doc_master.json','data/doc_guide.json','data/document_help.json','data/document_forms.json',
    ...'ko en zh-CN zh-TW vi id ja tl ru fr es ar de tr uk'.split(' ').map(lang=>'data/document_terms/'+lang+'.json')
  ]);
  // Only the known public texts, never URLs or paths supplied by the reader.
  function dictionaryFiles(index) {
    const required = new Set(dictionary);
    if (index?.schema !== 1 || !Array.isArray(index.files) || index.files.length !== required.size ||
        !index.files.every(f => Array.isArray(f) && f.length === 3 && required.delete(f[0]) &&
          Number.isSafeInteger(f[1]) && f[1] > 0 && f[1] <= 256*1024 &&
          typeof f[2]==='string' && /^[a-f0-9]{64}$/.test(f[2]))) throw Error('Invalid document set');
    return index.files;
  }
  const shared = [
    'assets/brand/preparation.webmanifest','assets/brand/visable-favicon.svg','assets/brand/visable-favicon.png',
    'assets/brand/visable-wordmark.svg','assets/brand/visable-wordmark-white.svg','assets/brand/logos/visable-wordmark-blue.svg',
    ...['default.svg','stamp.webp','chrome.webp','neon.webp'].map(n => 'assets/brand/themes/coin-' + n)
  ];
  const allowedAsset = /^assets\/(?:css\/(?:preparation(?:-offline)?|manual-(?:reader(?:-staging)?|updates)|service-navigation|visable-(?:foundation|theme-(?:skins|legacy))|ui-consistency|tokens)\.css|js\/(?:checklist-(?:progress|copy)|waymaker-progress|journey-copy|document-library|document-help|preparation-(?:app|store|codes|select|evidence|offline|calendar|locale|guide-copy|guides|transfer|scope|stay(?:-copy|-store)?)|manual-(?:reader(?:-route|-copy|-state|-families|-tables)?|updates)|service-navigation|anchored-overlay|visable-(?:theme|i18n)|ui-pictograms)\.js)$/;
  const allowedData = /^(?:data\/manual-reader\/(?:catalog|search|editorial|chapters\/[vs]\/[\w-]+)\.json|data\/manual-updates\/pending_revisions\.json|assets\/manual-reader\/img\/[\w-]+\.webp)$/;
  const iso = /^\d{4}-\d{2}-\d{2}$/;

  function checkIndex(index) {
    if (index?.schema !== 1 || !Array.isArray(index.editions) || index.editions.length !== 2 ||
      !index.editions.every(d => iso.test(d)) || !Array.isArray(index.files) || !index.files.length || index.files.length > 512 ||
      !index.files.every(f => Array.isArray(f) && f.length === 3 && typeof f[0] === 'string' && allowedData.test(f[0]) && Number.isInteger(f[1]) && f[1] > 0 &&
        f[1] < 10000000 && /^[a-f0-9]{64}$/.test(f[2]))) throw Error('Invalid public corpus');
    const paths = new Set(index.files.map(([path]) => path));
    if (paths.size !== index.files.length || !['data/manual-updates/pending_revisions.json',
      'data/manual-reader/catalog.json','data/manual-reader/search.json','data/manual-reader/editorial.json']
      .every(path => paths.has(path))) throw Error('Incomplete public corpus');
    return index;
  }
  // The index may itself have been truncated or combined with a newer edition.
  // Check its coverage against the verified content before publishing it.
  function checkReferences(path, body, edition, paths) {
    if (path === 'data/manual-reader/catalog.json') {
      const catalog = JSON.parse(new TextDecoder().decode(body));
      if ([catalog.sources.v.date, catalog.sources.s.date].join('/') !== edition ||
          !Array.isArray(catalog.chapters) || !catalog.chapters.length) throw Error('Invalid catalog');
      for (const chapter of catalog.chapters) {
        for (const tab of ['v','s']) {
          if (chapter[tab] && !paths.has('data/manual-reader/chapters/' + tab + '/' + chapter.key + '.json'))
            throw Error('Missing chapter');
        }
      }
    } else if (path.startsWith('data/manual-reader/chapters/')) {
      const json = new TextDecoder().decode(body);
      for (const [, id] of json.matchAll(/data-img=\\"([\w-]+)\\"/g)) {
        if (!paths.has('assets/manual-reader/img/' + id + '.webp')) throw Error('Missing image');
      }
    }
  }
  async function get(path, signal) {
    const response = await fetch(path, {cache:'no-store', credentials:'omit', redirect:'error', referrerPolicy:'no-referrer', signal});
    if (!response.ok || response.type === 'opaque' || response.headers.has('X-Visable-Edition')) throw Error('Unavailable');
    const mime = response.headers.get('Content-Type') || '';
    if ((path.endsWith('.html') && !mime.startsWith('text/html')) ||
        (path.endsWith('.js') && !/javascript|ecmascript/i.test(mime)) ||
        (path.endsWith('.css') && !mime.startsWith('text/css')) ||
        (!path.endsWith('.html') && mime.startsWith('text/html'))) throw Error('Invalid content type');
    return response;
  }
  async function digest(bytes) {
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
  }
  // Readers check the published cache while an update downloads separately.
  // Serialize only cleanup with those checks: opening a just-deleted cache
  // would otherwise silently create an empty replacement.
  const inventoryLock = pkg => prefix + 'inventory-' + pkg;
  async function read(pkg) {
    const response = await caches.match(marker(pkg), {cacheName:active});
    if (!response) return null;
    const meta = await response.json();
    if (typeof meta.name !== 'string' || !meta.name.startsWith(prefix + pkg + '-') ||
        !Number.isSafeInteger(meta.bytes) || !Number.isSafeInteger(meta.count) || typeof meta.edition !== 'string' ||
        typeof meta.date !== 'string' || !iso.test(meta.date)) throw Error('Damaged metadata');
    if (!await caches.has(meta.name) || (await (await caches.open(meta.name)).keys()).length !== meta.count) throw Error('Missing files');
    return meta;
  }
  async function cleanup(pkg, keep) {
    await navigator.locks.request(inventoryLock(pkg), async () => {
      for (const k of await caches.keys()) if (k.startsWith(prefix + pkg + '-') && k !== keep) await caches.delete(k);
    });
  }
  async function waitForWorker(signal) {
    // The browser owns registration. Cancel only our wait and release the
    // package lock even when serviceWorker.ready never settles.
    signal.throwIfAborted();
    let timer, abort;
    const stopped = new Promise((_, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener('abort', abort, {once:true});
      timer = setTimeout(() => reject(Error('Worker not ready')), 30000);
    });
    try {
      const registration = await Promise.race([stopped, navigator.serviceWorker.register('./preparation-sw.js', {
        scope:'./', updateViaCache:'none'
      })]);
      await Promise.race([stopped, navigator.serviceWorker.ready]);
      if (registration.waiting) throw Error('Update waiting');
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    }
  }
  async function replace(pkg, signal, show) {
    await waitForWorker(signal);
    signal.throwIfAborted();
    const page = pkg + '.html';
    const shell = await get(page, signal);
    const html = await shell.text();
    const headers = new Headers({'Content-Type':'text/html; charset=UTF-8'});
    for (const key of ['Content-Security-Policy','Referrer-Policy','Permissions-Policy','Cross-Origin-Opener-Policy','Cross-Origin-Embedder-Policy','X-Content-Type-Options','X-Frame-Options']) {
      if (shell.headers.has(key)) headers.set(key, shell.headers.get(key));
    }
    if (!html.includes('<head>') || !html.includes('assets/js/preparation-offline.js') ||
        !html.includes(pkg === 'manual' ? 'assets/js/manual-reader.js' : 'assets/js/preparation-app.js')) throw Error('Invalid app shell');
    const paths = new Set(shared);
    for (const match of html.matchAll(/(?:src|href)="\/(assets\/visable-(?:wordmark(?:-white)?|favicon)-[\w-]{6,32}\.svg)"/g)) paths.add(match[1]);
    for (const match of html.matchAll(/(?:src|href)="(?:\.\/)?(assets\/(?:css|js)\/[^"?]+)(?:\?[^"]*)?"/g)) {
      if (!allowedAsset.test(match[1])) throw Error('Unknown shell asset');
      paths.add(match[1]);
    }
    let edition = '', files = [];
    if (pkg === 'manual') {
      const index = checkIndex(await (await get(manualIndex, signal)).json());
      edition = index.editions.join('/');
      files = index.files;
    }
    if (paths.has('assets/js/document-library.js')) {
      files = files.concat(dictionaryFiles(await (await get(dictionaryIndex,signal)).json()));
    }
    const references = new Set(files.map(([path]) => path));
    const name = prefix + pkg + '-' + crypto.randomUUID();
    const cache = await caches.open(name);
    const queue = Array.from(paths, path => [path]).concat(files);
    let count = 0, bytes = 0, failed = false;
    try {
      // A new cache is invisible to the worker until every file verifies.
      await cache.put(page, new Response(html, {headers}));
      bytes = new TextEncoder().encode(html).length;
      const total = queue.length;
      const download = async () => {
        while (!failed && queue.length) {
          const [path, length, checksum] = queue.shift();
          const response = await get(path, signal);
          const body = await response.arrayBuffer();
          if (!body.byteLength || (checksum && (length !== body.byteLength || await digest(body) !== checksum))) throw Error('Edition incomplete');
          if (dictionary.has(path)) JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body));
          else if (checksum) checkReferences(path, body, edition, references);
          // Avoid persisting arbitrary response headers, cookies and redirects.
          const type = response.headers.get('Content-Type');
          await cache.put(path, new Response(body, {headers:{'Content-Type':type || 'application/octet-stream'}}));
          bytes += body.byteLength;
          show(++count, total);
        }
      };
      const tasks = Array.from({length:4}, () => download().catch(err => { failed = true; throw err; }));
      const problem = (await Promise.allSettled(tasks)).find(r => r.status === 'rejected');
      if (problem) throw problem.reason;
      signal.throwIfAborted();
      const date = new Date().toISOString().slice(0, 10);
      const metadata = {name, date, edition, bytes, count:count + 1};
      const store = await caches.open(active);
      signal.throwIfAborted();
      await store.put(marker(pkg), new Response(JSON.stringify(metadata)));
    } catch (e) {
      await caches.delete(name);
      throw e;
    }
    await cleanup(pkg, name);
  }

  const translations = {
    fr:["Accès hors ligne", "Préparation · liste et impression", "Recherche en coréen (~7 Mo)", "Seules les ressources publiques sont téléchargées. Enregistrez vos tâches séparément sur cet appareil. Formulaires, consultations et vérifications officielles nécessitent une connexion.", "Enregistrer", "Mettre à jour", "Supprimer", "Annuler", "Non enregistré", "Enregistré le", "Éditions visa / séjour", "Hors ligne · actualité non vérifiable.", "En ligne", "Enregistrement hors ligne indisponible.", "Vérifiez la connexion et l’espace, puis réessayez. Fermez les autres onglets pour la mise à jour.", "Copie incomplète. Mettez-la à jour ou supprimez-la.", "Copie modifiée dans un autre onglet.", "Espace disponible estimé", "Installer l’application", "Mise à jour en attente. Terminez votre travail et rouvrez les onglets.", "Nouvelle édition disponible. Mettez à jour la copie."],
    ja:["オフライン利用", "準備リストと印刷", "韓国語の本文検索（約 7 MB）", "公開資料のみ保存します。進捗は別途この端末に保存してください。書式、相談、公式照会には接続が必要です。", "保存", "更新", "削除", "キャンセル", "未保存", "保存日", "査証 / 滞在の版", "オフライン · 最新かどうか確認できません。", "オンライン", "この環境では保存できません。", "空き容量と接続を確認し、更新時は他のタブを閉じて再試行してください。", "データが不完全です。更新または削除してください。", "他のタブで変更されました。", "推定空き容量", "アプリをインストール", "更新待ちです。作業後にすべてのタブを閉じて開き直してください。", "新版があります。保存した資料を更新してください。"],
    id:["Akses luring", "Persiapan · daftar dan cetak", "Cari teks Korea (~7 MB)", "Hanya materi publik yang disimpan. Simpan tugas secara terpisah di perangkat ini. Formulir, konsultasi, dan pemeriksaan resmi memerlukan koneksi.", "Simpan", "Perbarui", "Hapus", "Batal", "Belum disimpan", "Disimpan", "Edisi visa / izin tinggal", "Luring · versi terkini tidak dapat diperiksa.", "Daring", "Penyimpanan luring tidak tersedia.", "Periksa ruang dan koneksi lalu coba lagi. Tutup tab lain saat memperbarui.", "Salinan tidak lengkap. Perbarui atau hapus.", "Salinan diubah di tab lain.", "Perkiraan ruang tersisa", "Instal aplikasi", "Pembaruan menunggu. Selesaikan pekerjaan, tutup semua tab, lalu buka lagi.", "Edisi baru tersedia. Perbarui salinan."],
    es:["Acceso sin conexión", "Preparación · lista e impresión", "Buscar texto en coreano (~7 MB)", "Solo se guardan recursos públicos. Guarda las tareas por separado en este dispositivo. Los formularios, consultas y trámites oficiales requieren conexión.", "Guardar", "Actualizar", "Eliminar", "Cancelar", "Sin guardar", "Fecha de guardado", "Ediciones de visado / estancia", "Sin conexión · no se puede verificar la vigencia.", "En línea", "No se puede guardar sin conexión.", "Comprueba el espacio y la conexión. Cierra las demás pestañas al actualizar y vuelve a intentarlo.", "Copia incompleta. Actualízala o elimínala.", "Otra pestaña modificó la copia.", "Espacio libre estimado", "Instalar aplicación", "Actualización pendiente. Termina el trabajo, cierra todas las pestañas y vuelve a abrirlas.", "Hay una edición nueva. Actualiza la copia."],
    de:["Offlinezugriff", "Vorbereitung · Liste und Druck", "Koreanischen Text durchsuchen (~7 MB)", "Nur öffentliche Inhalte werden gespeichert. Aufgaben separat auf diesem Gerät speichern. Formulare, Beratung und amtliche Abfragen benötigen eine Verbindung.", "Speichern", "Aktualisieren", "Löschen", "Abbrechen", "Nicht gespeichert", "Gespeichert am", "Ausgaben Visum / Aufenthalt", "Offline · Aktualität nicht prüfbar.", "Online", "Offlinespeicher nicht verfügbar.", "Speicherplatz und Verbindung prüfen und erneut versuchen. Andere Tabs beim Aktualisieren schließen.", "Kopie unvollständig. Aktualisieren oder löschen.", "Kopie in anderem Tab geändert.", "Geschätzter freier Speicher", "App installieren", "Aktualisierung steht aus. Arbeit abschließen, alle Tabs schließen und neu öffnen.", "Neue Ausgabe verfügbar. Kopie aktualisieren."],
    ru:["Без интернета", "Подготовка · список и печать", "Поиск по корейскому тексту (~7 МБ)", "Сохраняются только общедоступные материалы. Задачи сохраните на устройстве отдельно. Бланки, консультации и официальные проверки требуют подключения.", "Сохранить", "Обновить", "Удалить", "Отмена", "Не сохранено", "Дата сохранения", "Редакции визы / пребывания", "Нет сети · актуальность не проверена.", "В сети", "Локальное хранение недоступно.", "Проверьте место и сеть, затем повторите. При обновлении закройте другие вкладки.", "Копия неполная. Обновите или удалите её.", "Копия изменена в другой вкладке.", "Примерно свободно", "Установить приложение", "Есть обновление. Завершите работу, закройте и снова откройте все вкладки.", "Доступна новая редакция. Обновите копию."],
    uk:["Без інтернету", "Підготовка · список і друк", "Пошук у корейському тексті (~7 МБ)", "Зберігаються лише публічні матеріали. Окремо збережіть завдання на пристрої. Бланки, консультації й офіційні перевірки вимагають підключення.", "Зберегти", "Оновити", "Видалити", "Скасувати", "Не збережено", "Дата збереження", "Редакції візи / перебування", "Немає мережі · актуальність не перевірено.", "У мережі", "Збереження недоступне.", "Перевірте місце та мережу й повторіть спробу. Під час оновлення закрийте інші вкладки.", "Копія неповна. Оновіть або видаліть її.", "Копію змінено в іншій вкладці.", "Приблизно вільно", "Встановити застосунок", "Очікує оновлення. Завершіть роботу, закрийте та знову відкрийте вкладки.", "Доступна нова редакція. Оновіть копію."],
    tr:["Çevrimdışı erişim", "Hazırlık · liste ve yazdırma", "Korece metinde ara (~7 MB)", "Yalnızca herkese açık içerik kaydedilir. Görevleri bu cihaza ayrıca kaydedin. Formlar, danışma ve resmî sorgular bağlantı gerektirir.", "Kaydet", "Güncelle", "Sil", "İptal", "Kaydedilmedi", "Kayıt tarihi", "Vize / ikamet sürümleri", "Çevrimdışı · güncellik doğrulanamıyor.", "Çevrimiçi", "Çevrimdışı depolama kullanılamıyor.", "Alanı ve bağlantıyı kontrol edip yeniden deneyin. Güncelleme sırasında diğer sekmeleri kapatın.", "Kopya eksik. Güncelleyin veya silin.", "Kopya başka sekmede değişti.", "Tahmini boş alan", "Uygulamayı yükle", "Güncelleme bekliyor. İşinizi bitirip tüm sekmeleri kapatın ve yeniden açın.", "Yeni sürüm var. Kopyayı güncelleyin."],
    tl:["Gamitin nang offline", "Paghahanda · listahan at pag-print", "Hanapin sa tekstong Koreano (~7 MB)", "Mga pampublikong materyal lamang ang sine-save. Hiwalay na i-save ang mga gawain sa device. Kailangan ng koneksiyon para sa mga form, konsultasyon at opisyal na pagberipika.", "I-save", "I-update", "Alisin", "Kanselahin", "Hindi naka-save", "Petsa ng pag-save", "Edisyon ng visa / pananatili", "Offline · hindi masuri kung napapanahon.", "Online", "Hindi magagamit ang offline storage.", "Suriin ang espasyo at koneksiyon, saka subukan muli. Isara ang ibang tab kapag nag-a-update.", "Kulang ang kopya. I-update o alisin ito.", "Binago ang kopya sa ibang tab.", "Tinatayang natitirang espasyo", "I-install ang app", "May nakabinbing update. Tapusin ang gawain, isara at buksan muli ang lahat ng tab.", "May bagong edisyon. I-update ang kopya."],
    ko:['오프라인 이용','내 준비 · 목록과 인쇄','매뉴얼 · 한국어 본문 검색 (약 7 MB)','공개 자료만 저장합니다. 준비 기록은 별도로 기기 저장을 선택해야 합니다. 서식·상담·공식 조회는 온라인에서 이용하세요.','저장','갱신','삭제','취소','저장 안 됨','저장일','사증 / 체류 판본','오프라인 · 최신 여부를 확인할 수 없습니다.','온라인','이 환경에서는 오프라인 저장을 사용할 수 없습니다.','저장 공간과 연결을 확인하고 다시 시도하세요. 갱신 중이면 다른 탭을 닫아 주세요.','자료가 불완전합니다. 갱신하거나 삭제하세요.','다른 탭에서 변경했습니다. 열어 둔 화면은 그대로 유지됩니다.','사용 가능 공간 (추정)','앱 설치','새 버전이 대기 중입니다. 작업을 마친 뒤 모든 탭을 닫고 다시 여세요.','새 판본이 있습니다. 저장된 자료를 갱신하세요.'],
    en:['Offline access','My tasks · list and print','Manual · search Korean text (~7 MB)','Only public resources are saved. Save tasks separately on this device to reopen them. Forms, consultations and official checks require a connection.','Save','Update','Remove','Cancel','Not saved','Saved','Visa / stay editions','Offline · currency cannot be checked.','Online','Offline storage is unavailable here.','Check storage and connection, then retry. Close other tabs if updating.','Incomplete copy. Update or remove it.','Another tab changed the copy. Open pages remain unchanged.','Estimated space left','Install app','Update waiting. Finish your work, close all tabs and reopen.','New edition available. Update your copy.'],
    vi:['Dùng ngoại tuyến','Hồ sơ · danh sách và in','Tra cứu tài liệu tiếng Hàn (~7 MB)','Chỉ lưu tài liệu công khai. Lưu riêng tiến độ trên thiết bị. Biểu mẫu, tư vấn và tra cứu chính thức cần kết nối.','Lưu','Cập nhật','Xóa','Hủy','Chưa lưu','Đã lưu','Thị thực / lưu trú','Ngoại tuyến · không thể kiểm tra bản mới.','Trực tuyến','Không thể lưu ngoại tuyến.','Kiểm tra kết nối, dung lượng và thử lại. Đóng các tab khác nếu đang cập nhật.','Bản sao thiếu. Cập nhật hoặc xóa.','Tab khác đã thay đổi bản sao.','Dung lượng còn lại ước tính','Cài đặt','Có bản mới. Hoàn tất công việc, đóng và mở lại các tab.','Có ấn bản mới. Hãy cập nhật.'],
    'zh-CN':['离线使用','我的准备 · 清单和打印','韩文手册检索（约 7 MB）','只保存公开资料。请另行选择在设备上保存进度。表格、咨询及官方查询需联网。','保存','更新','删除','取消','未保存','保存日期','签证 / 居留版本','离线 · 无法确认是否最新。','在线','无法离线保存。','请检查存储空间和网络后重试。更新时请关闭其他标签页。','保存不完整。请更新或删除。','其他标签页更改了副本。','预计可用空间','安装应用','有更新。请完成工作后关闭所有标签页并重新打开。','有新版本，请更新。'],
    'zh-TW':['離線使用','我的準備 · 清單和列印','韓文手冊檢索（約 7 MB）','只儲存公開資料。請另行選擇在裝置上儲存進度。表格、諮詢及官方查詢需連線。','儲存','更新','刪除','取消','未儲存','儲存日期','簽證 / 居留版本','離線 · 無法確認是否最新。','線上','無法離線儲存。','請檢查儲存空間和網路後重試。更新時請關閉其他分頁。','儲存不完整。請更新或刪除。','其他分頁更改了副本。','預計可用空間','安裝應用程式','有更新。請完成工作後關閉所有分頁並重新開啟。','有新版本，請更新。'],
    ar:['الاستخدام دون اتصال','التحضير والطباعة','البحث في الدليل الكوري (حوالي 7 MB)','يتم حفظ المواد العامة فقط. اختر حفظ المهام على الجهاز بشكل منفصل. النماذج والاستشارات والتحقق الرسمي تتطلب اتصالاً.','حفظ','تحديث','حذف','إلغاء','غير محفوظ','تاريخ الحفظ','إصدارات التأشيرة والإقامة','دون اتصال · يتعذر التأكد من حداثة المعلومات.','متصل','التخزين غير متاح هنا.','تحقق من المساحة والشبكة وأعد المحاولة. أغلق علامات التبويب الأخرى عند التحديث.','نسخة ناقصة. حدّثها أو احذفها.','تغيرت النسخة في نافذة أخرى.','المساحة المتبقية المقدرة','تثبيت التطبيق','تحديث متاح. أكمل العمل ثم أغلق النوافذ وأعد فتحها.','يتوفر إصدار جديد. حدّث النسخة.']
  };
  const copyNotice = {
    ko:'저장본 · 최신 여부를 확인할 수 없습니다.', en:'Saved copy · freshness unknown.',
    es:'Copia guardada · vigencia sin verificar.', fr:'Copie enregistrée · actualité non vérifiée.',
    de:'Gespeicherte Kopie · Aktualität ungeprüft.', ja:'保存したデータ · 最新かどうか未確認です。',
    id:'Salinan tersimpan · kebaruan belum diperiksa.', ru:'Сохранённая копия · актуальность не проверена.',
    uk:'Збережена копія · актуальність не перевірено.', tr:'Kayıtlı kopya · güncelliği doğrulanmadı.',
    tl:'Naka-save na kopya · hindi tiyak kung napapanahon.', vi:'Bản đã lưu · chưa xác minh tính cập nhật.',
    'zh-CN':'已保存的副本 · 未确认是否为最新版本。','zh-TW':'已儲存的副本 · 未確認是否為最新版本。',
    ar:'نسخة محفوظة · لم يتم التحقق من حداثتها.'
  };
  let snapshot = document.querySelector('meta[name="visable-snapshot"]')?.content;
  let install = null;
  const mounts = new Map();
  function visit(fn) {
    for (const [host, view] of mounts) {
      if (!host.isConnected || !host.contains(view.panel)) mounts.delete(host);
      else fn(view);
    }
  }
  navigator.serviceWorker?.addEventListener('message', event => {
    if (event.source !== navigator.serviceWorker.controller || event.data?.type !== 'visable-snapshot' ||
        !iso.test(event.data.date) || snapshot === event.data.date) return;
    snapshot = event.data.date;
    visit(view => view.status());
  });
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); install = e; visit(v => v.refresh()); });
  addEventListener('online', () => visit(v => v.refresh()));
  addEventListener('offline', () => visit(v => v.refresh()));
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(prefix) : null;
  if (channel) channel.onmessage = () => visit(v => v.refresh(true));

  function mount(host, lang) {
    if (!host) return;
    const t = Object.hasOwn(translations, lang) ? translations[lang] : translations.en;
    const panel = document.createElement('details');
    panel.lang = t === translations.en ? 'en' : lang;
    panel.className = 'prep-offline';
    panel.innerHTML = '<summary>' + t[0] + ' <span></span></summary><p>' + t[3] + '</p>' +
      '<div class="offline-packages"></div><p class="offline-storage"></p><p role="status"></p><button type="button" hidden>' + t[18] + '</button>';
    const summary = panel.querySelector('summary span');
    summary.setAttribute('aria-live','polite');
    function status() {
      summary.textContent = navigator.onLine ? t[12] : t[11];
      if (snapshot) summary.textContent += ' · ' + t[9] + ' ' + snapshot + ' (UTC)' +
        (navigator.onLine ? ' · ' + (copyNotice[panel.lang] || copyNotice.en) : '');
    }
    const message = panel.querySelector('[role=status]');
    const installButton = panel.querySelector('button');
    const box = panel.querySelector('.offline-packages');
    installButton.onclick = async () => {
      if (!install) return;
      await install.prompt();
      install = null;
      installButton.hidden = true;
    };
    const rows = ['prepare','manual'].map((pkg, i) => {
      const row = document.createElement('div');
      row.className = 'offline-row';
      row.dataset.package = pkg;
      row.innerHTML = '<div><a href="' + pkg + '.html">' + t[i + 1] + '</a><small></small></div><button type="button" data-save></button><button type="button" data-delete hidden>' + t[6] + '</button>';
      box.append(row);
      const save = row.querySelector('[data-save]');
      const del = row.querySelector('[data-delete]');
      del.setAttribute('aria-label', t[6] + ' · ' + t[i + 1]);
      const info = row.querySelector('small');
      let controller = null, revision = 0;
      async function run(remove) {
        if (controller) { controller.abort(); return; }
        revision++;
        controller = new AbortController();
        message.textContent = '';
        save.textContent = t[7];
        save.setAttribute('aria-label', t[7] + ' · ' + t[i + 1]);
        del.disabled = true;
        try {
          await navigator.locks.request(prefix + pkg, {ifAvailable:true}, async lock => {
            if (!lock) throw Error('Busy');
            if (remove) {
              await (await caches.open(active)).delete(marker(pkg));
              await cleanup(pkg);
            } else await replace(pkg, controller.signal, (n, total) => { info.textContent = n + ' / ' + total; });
          });
          channel?.postMessage('changed');
        } catch (err) {
          message.textContent = err.name === 'AbortError' ? t[7] : t[14];
        } finally {
          controller = null;
          del.disabled = false;
          await refresh();
        }
      }
      save.onclick = () => run(false);
      del.onclick = () => run(true);
      return async () => {
        const ticket = ++revision;
        let meta = null, damaged = false;
        try {
          meta = await navigator.locks.request(inventoryLock(pkg), {mode:'shared'}, () => read(pkg));
        } catch { damaged = true; }
        if (controller || ticket !== revision) return;
        info.textContent = damaged ? t[15] : !meta ? t[8] :
          t[9] + ' ' + meta.date + ' (UTC) · ' + (meta.bytes / 1000000).toFixed(2) + ' MB' +
          (meta.edition ? ' · ' + t[10] + ' ' + meta.edition.split('/').join(' / ') : '');
        save.disabled = !navigator.onLine;
        save.textContent = meta || damaged ? t[5] : t[4];
        save.setAttribute('aria-label', save.textContent + ' · ' + t[i + 1]);
        del.hidden = !(meta || damaged);
        if (meta?.edition && navigator.onLine && panel.open) {
          try {
            const index = checkIndex(await (await get(manualIndex)).json());
            if (ticket === revision && panel.open && index.editions.join('/') !== meta.edition) message.textContent = t[20];
          } catch { /* Offline state remains visible even if update check fails. */ }
        }
      };
    });
    async function refresh(changed) {
      status();
      installButton.hidden = !install;
      if (changed) message.textContent = t[16];
      try {
        if (!navigator.serviceWorker || !navigator.locks || !window.caches || !crypto.randomUUID) throw Error('Unsupported');
        box.hidden = false;
        await Promise.all(rows.map(update => update()));
        if ((await navigator.serviceWorker.getRegistration('./'))?.waiting) message.textContent = t[19];
      } catch { box.hidden = true; message.textContent = t[13]; }
      try {
        const {usage, quota} = await navigator.storage.estimate();
        if (Number.isFinite(quota - usage)) panel.querySelector('.offline-storage').textContent = t[17] + ' ' + Math.floor((quota - usage) / 1000000) + ' MB';
      } catch { /* Optional estimate, no storage permission requested. */ }
    }
    const docs=window.VisableJourneyText?.(lang)?.docs;
    if (docs) {
      const available = document.createElement('p');
      available.textContent = docs+' · '+t[0]+' (≈ 250 KB)';
      panel.querySelector('p').after(available);
    }
    host.replaceChildren(panel);
    mounts.set(host, {panel, refresh, status});
    panel.ontoggle = () => { if (panel.open) refresh(); };
    refresh();
  }
  function notice(lang,date) {
    const t=Object.hasOwn(translations, lang) ? translations[lang] : translations.en;
    const saved=iso.test(date)?date:snapshot;
    return saved ? t[9]+' '+saved+' (UTC) · '+t[3] : '';
  }
  window.VisableOffline = {mount,notice};
})();
