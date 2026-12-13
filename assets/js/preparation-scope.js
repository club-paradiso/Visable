/* Shared between search, preparation and the older scenario picker. Keep the
   ask-for-help sentence usable even when the user has no code at all. */
var PrepScope = (() => {
  'use strict';
  const keys = ['unset', 'unknown', 'hint', 'ask', 'next', 'edit', 'target', 'scope', 'unsure', 'more'];
  const rows = {
    ko: [
      '아직 선택 안 함', '코드를 모르겠어요',
      '세부 유형에 따라 서류가 달라질 수 있어요. 모르는 코드는 추측해서 고르지 마세요.',
      '“이 일을 하려면 어떤 체류자격과 세부 유형을 확인해야 하나요? 제 경우에 필요한 서류는 무엇인가요?”',
      '내 준비에서 일정부터 정리하기', '선택 바꾸기', '어떤 자격으로 바꾸고 싶으세요?',
      '아래는 참고할 수 있는 안내입니다. 개인별 서류 목록은 아직 확정할 수 없어요.',
      '어떤 상황인지 모르겠어요', '더 보기'
    ],
    en: [
      'Not selected yet', 'I don’t know the code',
      'Documents can vary by subtype. Leave the code open if you are unsure.',
      '“Which status and subtype should I check for this task? Which documents apply to my case?”',
      'Start with a date in My preparation', 'Change selection', 'Which status do you want to switch to?',
      'This is general guidance. We can’t confirm your personal document list yet.',
      'I’m not sure which case applies', 'Show more'
    ],
    'zh-CN': [
      '尚未选择', '我不知道代码', '不同细分类别的材料可能不同。不确定时请勿猜选。', '“办理这项业务要确认哪种居留资格和细分类别？我的情况需要哪些材料？”',
      '先在我的准备中安排日期', '更改选择', '您希望变更为什么居留资格？', '以下仅供参考，暂时无法确认您的个人材料清单。',
      '我不确定符合哪种情况', '显示更多'
    ],
    'zh-TW': [
      '尚未選擇', '我不知道代碼', '不同細分類別的文件可能不同。不確定時請勿猜選。', '「辦理這項業務要確認哪種居留資格和細分類別？我的情況需要哪些文件？」',
      '先在我的準備中安排日期', '變更選擇', '您希望變更為哪種居留資格？', '以下僅供參考，暫時無法確認您的個人文件清單。',
      '我不確定符合哪種情況', '顯示更多'
    ],
    vi: [
      'Chưa chọn', 'Tôi không biết mã', 'Giấy tờ có thể khác nhau theo từng loại cụ thể. Đừng đoán mã nếu chưa chắc.', '“Tôi cần xác nhận tư cách lưu trú và loại cụ thể nào cho việc này? Trường hợp của tôi cần giấy tờ gì?”',
      'Bắt đầu bằng cách đặt ngày ở mục chuẩn bị', 'Đổi lựa chọn', 'Bạn muốn chuyển sang tư cách lưu trú nào?', 'Đây là hướng dẫn chung. Chưa thể xác nhận danh sách giấy tờ riêng của bạn.',
      'Tôi chưa biết trường hợp nào áp dụng', 'Xem thêm'
    ],
    ar: [
      'لم يتم الاختيار بعد', 'لا أعرف الرمز', 'قد تختلف المستندات حسب الفئة الفرعية. لا تخمّن الرمز إذا لم تكن متأكدًا.', '«ما نوع الإقامة وفئتها الفرعية التي يجب التحقق منها لهذا الإجراء؟ ما المستندات المطلوبة في حالتي؟»',
      'ابدأ بتحديد موعد في تحضيراتي', 'تغيير الاختيار', 'إلى أي نوع إقامة تريد التغيير؟', 'هذه معلومات عامة. لا يمكننا تأكيد قائمة المستندات الخاصة بحالتك بعد.',
      'لا أعرف أيّ حالة تنطبق عليّ', 'عرض المزيد'
    ],
    ja: [
      '未選択', 'コードが分かりません', '細かい区分によって必要書類が異なる場合があります。不明なコードを推測で選ばないでください。', '「この手続きではどの在留資格と細かい区分を確認すればよいですか。私の場合、どの書類が必要ですか。」',
      'まず準備画面で日付を設定する', '選択を変更', 'どの在留資格に変更したいですか？', '一般的な案内です。個別の必要書類はまだ確定できません。',
      'どの状況に当てはまるか分かりません', 'もっと見る'
    ],
    id: [
      'Belum dipilih', 'Saya tidak tahu kodenya', 'Dokumen dapat berbeda menurut subjenis. Jangan menebak kode jika tidak yakin.', '“Status izin tinggal dan subjenis apa yang perlu saya periksa untuk urusan ini? Dokumen apa yang saya perlukan?”',
      'Mulai dengan tanggal di Persiapan saya', 'Ubah pilihan', 'Anda ingin beralih ke status apa?', 'Ini panduan umum. Daftar dokumen khusus untuk Anda belum dapat dipastikan.',
      'Saya belum tahu situasi yang sesuai', 'Lihat lainnya'
    ],
    fr: [
      'Pas encore sélectionné', 'Je ne connais pas le code', 'Les documents peuvent varier selon la sous-catégorie. En cas de doute, ne devinez pas le code.', '« Quel statut de séjour et quelle sous-catégorie dois-je vérifier pour cette démarche ? Quels documents faut-il dans mon cas ? »',
      'Commencer par une date dans Mes démarches', 'Modifier le choix', 'Quel statut souhaitez-vous obtenir ?', 'Ces indications sont générales. La liste des documents pour votre cas reste à confirmer.',
      'Je ne sais pas quel cas me concerne', 'Afficher plus'
    ],
    es: [
      'Sin seleccionar', 'No sé el código', 'Los documentos pueden variar según el subtipo. Si no sabes el código, no lo adivines.', '«¿Qué estatus de residencia y subtipo debo confirmar para este trámite? ¿Qué documentos necesito en mi caso?»',
      'Empezar con una fecha en Mis trámites', 'Cambiar selección', '¿A qué estatus quieres cambiar?', 'Esta orientación es general. Aún no podemos confirmar la lista de documentos para tu caso.',
      'No sé qué caso me corresponde', 'Ver más'
    ],
    de: [
      'Noch nicht gewählt', 'Ich kenne den Code nicht', 'Die Unterlagen können je nach Unterkategorie variieren. Raten Sie den Code nicht.', '„Welchen Aufenthaltsstatus und welche Unterkategorie muss ich dafür prüfen? Welche Unterlagen brauche ich in meinem Fall?“',
      'Zuerst ein Datum in Meine Vorbereitung festlegen', 'Auswahl ändern', 'Zu welchem Status möchten Sie wechseln?', 'Dies sind allgemeine Hinweise. Ihre persönliche Dokumentenliste steht noch nicht fest.',
      'Ich weiß nicht, welcher Fall zutrifft', 'Mehr anzeigen'
    ],
    tr: [
      'Henüz seçilmedi', 'Kodu bilmiyorum', 'Belgeler alt türe göre değişebilir. Emin değilseniz kodu tahmin etmeyin.', '“Bu işlem için hangi ikamet statüsünü ve alt türü doğrulamalıyım? Benim durumumda hangi belgeler gerekli?”',
      'Hazırlıklarımda bir tarih belirleyerek başla', 'Seçimi değiştir', 'Hangi statüye geçmek istiyorsunuz?', 'Bu genel bir rehberdir. Size özel belge listesi henüz doğrulanamıyor.',
      'Hangi durumun geçerli olduğunu bilmiyorum', 'Daha fazla göster'
    ],
    tl: [
      'Hindi pa pinili', 'Hindi ko alam ang code', 'Maaaring mag-iba ang mga dokumento ayon sa partikular na uri. Huwag hulaan ang code.', '“Anong katayuan sa pananatili at partikular na uri ang dapat kong tiyakin para dito? Anong mga dokumento ang kailangan sa kaso ko?”',
      'Magtakda muna ng petsa sa aking paghahanda', 'Baguhin ang pinili', 'Sa anong katayuan mo gustong lumipat?', 'Pangkalahatang gabay ito. Hindi pa matitiyak ang listahan ng mga dokumento para sa iyo.',
      'Hindi ko alam kung aling sitwasyon ang angkop', 'Tingnan pa'
    ],
    ru: [
      'Ещё не выбрано', 'Я не знаю код', 'Документы могут различаться в зависимости от подкатегории. Не угадывайте код.', '«Какой статус пребывания и подкатегорию нужно уточнить для этой процедуры? Какие документы нужны в моём случае?»',
      'Сначала указать дату в разделе «Мои задачи»', 'Изменить выбор', 'На какой статус вы хотите перейти?', 'Это общая информация. Список документов для вашего случая пока не подтверждён.',
      'Я не знаю, какой случай подходит', 'Показать ещё'
    ],
    uk: [
      'Ще не вибрано', 'Я не знаю код', 'Документи можуть відрізнятися залежно від підкатегорії. Не вгадуйте код.', '«Який статус перебування та підкатегорію слід уточнити для цієї процедури? Які документи потрібні в моєму випадку?»',
      'Спочатку вказати дату в розділі «Мої справи»', 'Змінити вибір', 'На який статус ви хочете перейти?', 'Це загальна інформація. Перелік документів для вашого випадку ще не підтверджено.',
      'Не знаю, яка ситуація підходить', 'Показати ще'
    ]
  };
  function copy(lang) {
    const row = Object.hasOwn(rows, lang) ? rows[lang] : rows.en;
    return Object.fromEntries(keys.map((key, i) => [key, row[i]]));
  }
  // An expiry for a permanent resident is a card date, never the end of
  // status. The same annotation is used on the status and scenario screens.
  const permanent = code => /^F-5(?:$|[-\s])/.test(code);
  // Keep existing plans editable if the optional scenario bundle is offline.
  function cardText(lang) {
    return window.VisableChecklistText?.(lang) || {
      cardDate: '영주증 만료일',
      checkCardDate: '영주증의 날짜를 확인하세요',
      restrictionF5Note: '영주(F-5) 체류기간은 제한이 없습니다. 영주증은 유효기간이 끝나기 전까지 재발급받아야 합니다.'
    };
  }
  function cardNotice(host, lang) {
    const labels = cardText(lang);
    const note = document.createElement('aside');
    note.className = 'permanent-notice';
    const p = document.createElement('p');
    p.className = 'restriction-note';
    p.textContent = labels.restrictionF5Note;
    note.append(p);
    const law = '출입국관리법';
    // NLIC as checked on 2026-12-13. Link to the current text directly.
    for (const [title, article] of [[law, '제10조의3'], [law, '제33조'], [law+' 시행령', '제42조의2']]) {
      const link = document.createElement('a');
      link.href = 'https://www.law.go.kr/법령/' + title.replace(/ /g, '') + '/' + article;
      link.textContent = title + ' ' + article;
      link.lang = 'ko';
      link.dir = 'ltr';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      note.append(link);
    }
    host.append(note);
    return note;
  }
  return Object.freeze({copy, permanent, cardNotice, cardText});
})();
