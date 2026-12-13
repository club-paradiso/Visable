/* Navigation, not legal translations. Never replace the wording of a source
   or infer that an evidence group is required for a particular applicant. */
(function () {
  'use strict';
  const keys = 'title find ready sections reviewed clear scope fallback recorded now'.split(' ');
  const lines = {
    ko:'국적·귀화 절차 찾기|내 상황에 맞는 경로 찾기|귀화 준비 점검|바로 가기|읽은 항목|표시 지우기|이 화면에서 읽은 항목만 표시해요. 필수서류나 신청 완료를 뜻하지 않아요.|일부 안내는 한국어로 제공됩니다.|자료 확인 당시 표시|현행 법령과 적용일을 원문에서 다시 확인하세요.',
    en:'Korean citizenship and naturalization|Find my route|Check my preparation|Jump to|Reviewed|Clear marks|Marks only track reading on this page. They do not mean a document is required or an application was filed.|Some guidance is available in Korean only.|At the last source check|Check the current law and effective date in the original text.',
    'zh-CN':'韩国国籍与归化|查找适合我的途径|检查归化准备情况|跳转至|已阅读|清除标记|仅标记本页已读项目，不代表必交材料或已提交申请。|部分指南仅提供韩语。|核对资料时的标注|请查阅原文，确认现行法律和施行日期。',
    'zh-TW':'韓國國籍與歸化|尋找適合我的途徑|檢查歸化準備情況|跳至|已閱讀|清除標記|僅標記本頁已讀項目，不代表必交文件或已提出申請。|部分指南僅提供韓語。|核對資料時的標註|請查閱原文，確認現行法律和施行日期。',
    ja:'韓国の国籍・帰化手続き|自分に合う手続きを探す|帰化の準備を確認|項目に移動|確認済み|印を消す|この画面で読んだ項目の印です。必須書類や申請済みの表示ではありません。|一部の案内は韓国語のみです。|資料確認時の表示|原文で現行法と施行日を再確認してください。',
    vi:'Quốc tịch và nhập tịch Hàn Quốc|Tìm hướng phù hợp|Kiểm tra việc chuẩn bị|Đi đến|Đã đọc|Xóa dấu|Dấu chỉ ghi mục đã đọc trên trang này, không có nghĩa là giấy tờ bắt buộc hay đã nộp đơn.|Một số hướng dẫn chỉ có tiếng Hàn.|Khi kiểm tra nguồn|Xem văn bản gốc để kiểm tra luật hiện hành và ngày có hiệu lực.',
    id:'Kewarganegaraan dan naturalisasi Korea|Cari jalur saya|Periksa persiapan|Buka bagian|Sudah dibaca|Hapus tanda|Tanda hanya untuk bacaan di halaman ini. Ini bukan penetapan dokumen wajib atau bukti pengajuan.|Sebagian panduan hanya dalam bahasa Korea.|Saat sumber diperiksa|Periksa hukum yang berlaku dan tanggal berlakunya di sumber asli.',
    tl:'Pagkamamamayan at naturalisasyon sa Korea|Hanapin ang proseso ko|Suriin ang paghahanda|Pumunta sa|Nabasa|Alisin ang marka|Para lang sa nabasa sa pahinang ito. Hindi ito katibayan ng kinakailangang dokumento o pagsusumite.|May mga gabay na nasa Korean lamang.|Noong sinuri ang sanggunian|Tingnan ang umiiral na batas at petsa ng bisa sa orihinal.',
    ru:'Гражданство и натурализация в Корее|Найти мой путь|Проверить подготовку|Перейти к разделу|Прочитано|Снять отметки|Отметки указывают лишь на прочитанное на странице. Они не подтверждают обязательность документов или подачу заявления.|Часть материалов доступна только на корейском.|На момент проверки источника|Уточните действующий закон и дату вступления в силу по оригиналу.',
    fr:'Nationalité et naturalisation en Corée|Trouver ma démarche|Vérifier ma préparation|Aller à|Consulté|Effacer les marques|Ces marques indiquent les éléments lus sur cette page. Elles ne confirment ni une pièce obligatoire ni le dépôt du dossier.|Certains guides ne sont disponibles qu’en coréen.|Lors de la vérification de la source|Vérifiez la loi en vigueur et sa date d’effet dans le texte original.',
    es:'Nacionalidad y naturalización en Corea|Encontrar mi trámite|Revisar mi preparación|Ir a|Leído|Borrar marcas|Las marcas solo indican lo leído en esta página. No confirman que se exija un documento ni que se haya presentado la solicitud.|Parte del contenido solo está en coreano.|Al revisar la fuente|Consulte la ley vigente y la fecha de entrada en vigor en el original.',
    ar:'الجنسية والتجنّس في كوريا|اختيار الإجراء المناسب|مراجعة التحضيرات|الانتقال إلى|تمت القراءة|مسح العلامات|تحدد العلامات ما قرأته في هذه الصفحة فقط، ولا تعني أن الوثيقة مطلوبة أو أن الطلب قُدّم.|بعض الإرشادات متاحة بالكورية فقط.|عند مراجعة المصدر|راجع القانون الساري وتاريخ النفاذ في النص الأصلي.',
    de:'Staatsangehörigkeit und Einbürgerung in Korea|Mein Verfahren finden|Vorbereitung prüfen|Gehe zu|Gelesen|Markierungen löschen|Die Markierungen zeigen nur hier gelesene Punkte an. Sie bestätigen weder Pflichtunterlagen noch einen gestellten Antrag.|Einige Hinweise sind nur auf Koreanisch verfügbar.|Bei Überprüfung der Quelle|Prüfen Sie das geltende Gesetz und das Datum des Inkrafttretens im Original.',
    tr:'Kore vatandaşlığı ve vatandaşlığa geçiş|Uygun yolu bul|Hazırlığımı kontrol et|Bölüme git|Okunanlar|İşaretleri kaldır|İşaretler yalnızca bu sayfada okunanları gösterir. Belge zorunluluğunu veya başvurunun yapıldığını göstermez.|Bazı bilgiler yalnızca Korecedir.|Kaynak kontrol edildiğinde|Güncel yasayı ve yürürlük tarihini özgün metinden kontrol edin.',
    uk:'Громадянство та натуралізація в Кореї|Знайти мій шлях|Перевірити підготовку|Перейти до|Прочитано|Зняти позначки|Позначки вказують лише на прочитані тут пункти. Вони не підтверджують обов’язковість документів або подання заяви.|Частина матеріалів доступна лише корейською.|На час перевірки джерела|Звірте чинний закон і дату набрання чинності з оригіналом.'
  };
  const choices = new Map(Object.entries(lines).map(([code,line]) => {
    const fields=line.split('|');
    return [code,Object.freeze(Object.fromEntries(keys.map((key,i)=>[key,fields[i]])))];
  }));
  window.VisableNationalityText = locale => choices.get(locale) || choices.get('en');
})();
