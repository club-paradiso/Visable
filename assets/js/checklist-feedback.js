// Interface text only. The selected record and source text remain in Korean.
(function (root) {
  'use strict';
  const copy = Object.create(null);
  function group(keys, rows) {
    for (const [locale, strings] of Object.entries(rows)) {
      const row = copy[locale] || (copy[locale] = {});
      keys.split(' ').forEach((k, i) => {
        row[k] = strings[i];
      });
    }
  }
  group(
    'title note category rating message copy copied failed confirm translation documents search flow other helpful improve confusing',
    {
      ko: [
        '개선 의견',
        '이 기기에만 저장되며 운영자에게 전송되지 않습니다. 이름, 주소, 연락처, 신분증 정보는 적지 마세요.',
        '의견 유형',
        '도움 정도',
        '내용',
        '보고서 복사',
        '클립보드에 복사했어요.',
        '복사할 수 없어요. 내용을 직접 선택하세요.',
        '저장된 의견을 지울까요?',
        '번역과 표현',
        '서류 안내',
        '검색',
        '이용 방법',
        '기타',
        '도움이 됐어요',
        '개선이 필요해요',
        '이해하기 어려워요',
      ],
      en: [
        'Feedback',
        'Saved on this device only. Nothing is sent to the team. Leave out names, addresses, contact details and ID information.',
        'Topic',
        'Usefulness',
        'Comment',
        'Copy report',
        'Copied to clipboard.',
        'Copy failed. Select the text directly.',
        'Delete this saved comment?',
        'Translation or wording',
        'Document guidance',
        'Search',
        'Navigation',
        'Other',
        'Helpful',
        'Needs improvement',
        'Confusing',
      ],
      'zh-CN': [
        '意见',
        '仅保存在此设备上，不发送给运营方。请勿填写姓名、地址、联系方式或证件信息。',
        '主题',
        '帮助程度',
        '内容',
        '复制报告',
        '已复制到剪贴板。',
        '复制失败，请手动选择内容。',
        '删除这条意见？',
        '翻译或用词',
        '材料指南',
        '搜索',
        '页面操作',
        '其他',
        '有帮助',
        '需要改进',
        '难以理解',
      ],
      'zh-TW': [
        '意見',
        '僅儲存在此裝置上，不會傳送給營運方。請勿填寫姓名、地址、聯絡方式或證件資訊。',
        '主題',
        '幫助程度',
        '內容',
        '複製報告',
        '已複製到剪貼簿。',
        '複製失敗，請手動選取內容。',
        '刪除這則意見？',
        '翻譯或用詞',
        '文件指南',
        '搜尋',
        '頁面操作',
        '其他',
        '有幫助',
        '需要改進',
        '難以理解',
      ],
      ja: [
        'ご意見',
        'この端末だけに保存され、運営者には送信されません。氏名、住所、連絡先、身分証の情報は記入しないでください。',
        '種類',
        '役立ち度',
        '内容',
        '報告をコピー',
        'コピーしました。',
        'コピーできません。本文を直接選択してください。',
        'この意見を削除しますか？',
        '翻訳と表現',
        '書類案内',
        '検索',
        '操作',
        'その他',
        '役立った',
        '改善が必要',
        '分かりにくい',
      ],
      vi: [
        'Góp ý',
        'Chỉ lưu trên thiết bị này, không gửi cho ban quản trị. Không ghi tên, địa chỉ, liên hệ hay thông tin định danh.',
        'Chủ đề',
        'Mức hữu ích',
        'Nội dung',
        'Sao chép báo cáo',
        'Đã sao chép.',
        'Không sao chép được. Hãy chọn văn bản.',
        'Xóa góp ý đã lưu?',
        'Dịch thuật',
        'Hồ sơ',
        'Tìm kiếm',
        'Điều hướng',
        'Khác',
        'Hữu ích',
        'Cần cải thiện',
        'Khó hiểu',
      ],
      id: [
        'Masukan',
        'Hanya disimpan di perangkat ini, tidak dikirim ke tim. Jangan tulis nama, alamat, kontak, atau data identitas.',
        'Topik',
        'Manfaat',
        'Komentar',
        'Salin laporan',
        'Disalin.',
        'Gagal menyalin. Pilih teks langsung.',
        'Hapus masukan ini?',
        'Terjemahan',
        'Panduan dokumen',
        'Pencarian',
        'Navigasi',
        'Lainnya',
        'Membantu',
        'Perlu perbaikan',
        'Membingungkan',
      ],
      tl: [
        'Puna',
        'Sa device na ito lang ise-save. Hindi ipapadala sa team. Iwasan ang pangalan, tirahan, contact at detalye ng ID.',
        'Paksa',
        'Tulong',
        'Komento',
        'Kopyahin ang ulat',
        'Nakopya.',
        'Hindi makopya. Piliin ang teksto.',
        'Burahin ang punang ito?',
        'Pagsasalin',
        'Gabay sa dokumento',
        'Paghahanap',
        'Pag-navigate',
        'Iba pa',
        'Nakatulong',
        'Kailangang pagbutihin',
        'Nakalilito',
      ],
      ru: [
        'Отзыв',
        'Только на этом устройстве. Команде ничего не отправляется. Не указывайте имена, адреса, контакты и данные документов.',
        'Тема',
        'Полезность',
        'Комментарий',
        'Скопировать отчёт',
        'Скопировано.',
        'Не удалось скопировать. Выделите текст вручную.',
        'Удалить этот отзыв?',
        'Перевод',
        'Документы',
        'Поиск',
        'Навигация',
        'Другое',
        'Помогло',
        'Нужны улучшения',
        'Непонятно',
      ],
      fr: [
        'Avis',
        'Enregistré sur cet appareil uniquement, sans envoi à l’équipe. Omettez noms, adresses, coordonnées et pièces d’identité.',
        'Sujet',
        'Utilité',
        'Commentaire',
        'Copier le rapport',
        'Copié.',
        'Échec de la copie. Sélectionnez le texte.',
        'Supprimer cet avis ?',
        'Traduction',
        'Documents',
        'Recherche',
        'Navigation',
        'Autre',
        'Utile',
        'À améliorer',
        'Difficile à comprendre',
      ],
      es: [
        'Comentarios',
        'Solo se guardan en este dispositivo. No se envían al equipo. Omite nombres, direcciones, datos de contacto e identificación.',
        'Tema',
        'Utilidad',
        'Comentario',
        'Copiar informe',
        'Copiado.',
        'No se pudo copiar. Selecciona el texto.',
        '¿Borrar el comentario?',
        'Traducción',
        'Documentos',
        'Búsqueda',
        'Navegación',
        'Otro',
        'Útil',
        'Necesita mejoras',
        'Confuso',
      ],
      ar: [
        'ملاحظات',
        'تُحفظ على هذا الجهاز فقط ولا تُرسل إلى الفريق. تجنب الأسماء والعناوين وتفاصيل الاتصال والهوية.',
        'الموضوع',
        'مدى الفائدة',
        'تعليق',
        'نسخ التقرير',
        'تم النسخ.',
        'تعذّر النسخ. حدد النص يدويًا.',
        'حذف هذا التعليق؟',
        'الترجمة',
        'المستندات',
        'البحث',
        'التنقل',
        'غير ذلك',
        'مفيد',
        'يحتاج إلى تحسين',
        'مربك',
      ],
      de: [
        'Rückmeldung',
        'Wird nur auf diesem Gerät gespeichert. Kein Versand an das Team. Namen, Adressen, Kontaktdaten und Ausweisangaben weglassen.',
        'Thema',
        'Nutzen',
        'Kommentar',
        'Bericht kopieren',
        'Kopiert.',
        'Kopieren fehlgeschlagen. Text auswählen.',
        'Kommentar löschen?',
        'Übersetzung',
        'Unterlagen',
        'Suche',
        'Bedienung',
        'Sonstiges',
        'Hilfreich',
        'Verbesserung nötig',
        'Unverständlich',
      ],
      tr: [
        'Görüş',
        'Yalnızca bu cihaza kaydedilir, ekibe gönderilmez. İsim, adres, iletişim ve kimlik bilgileri yazmayın.',
        'Konu',
        'Fayda',
        'Yorum',
        'Raporu kopyala',
        'Kopyalandı.',
        'Kopyalanamadı. Metni seçin.',
        'Bu yorum silinsin mi?',
        'Çeviri',
        'Belgeler',
        'Arama',
        'Gezinme',
        'Diğer',
        'Yararlı',
        'İyileştirilmeli',
        'Karışık',
      ],
      uk: [
        'Відгук',
        'Зберігається лише на цьому пристрої, команді не надсилається. Не вказуйте імен, адрес, контактів і даних посвідчень.',
        'Тема',
        'Користь',
        'Коментар',
        'Копіювати звіт',
        'Скопійовано.',
        'Не вдалося скопіювати. Виділіть текст.',
        'Видалити цей відгук?',
        'Переклад',
        'Документи',
        'Пошук',
        'Навігація',
        'Інше',
        'Корисно',
        'Потрібне покращення',
        'Незрозуміло',
      ],
    },
  );
  for (const row of Object.values(copy)) Object.freeze(row);
  root.VisableChecklistFeedbackText = (lang) => copy[lang] || copy.en;
})(window);

// Local feedback has no submission endpoint. Keep the report within the
// fields the user sees, and let them inspect/remove older local records too.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const dialog = $('feedback-dialog');
  const form = $('feedback-form');
  const input = $('fb-comment');
  const button = $('open-feedback-btn');
  const key = 'visable.beta.feedback.v1';
  let c, copy;
  const message = (text) => {
    $('fb-status-message').hidden = !text;
    $('fb-status-message').textContent = text;
  };
  function records() {
    const parsed = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (!Array.isArray(parsed)) throw Error();
    return parsed;
  }
  function write(rows) {
    const serialized = JSON.stringify(rows);
    if (rows.length) localStorage.setItem(key, serialized);
    else localStorage.removeItem(key);
    if ((localStorage.getItem(key) ?? '[]') !== serialized) throw Error();
  }
  function saved() {
    const details = $('fb-stored');
    const list = $('fb-entries');
    list.replaceChildren();
    details.hidden = true;
    try {
      const rows = records();
      if (!rows.length) return;
      details.querySelector('summary').textContent = c.device + ' (' + rows.length + ')';
      details.hidden = false;
      // Render saved notes only after explicit expansion, never on page load.
      if (!details.open) return;
      for (let n = rows.length - 1; n >= 0; n--) {
        const row = rows[n];
        const entry = document.createElement('div');
        const note = document.createElement('p');
        note.dir = 'auto';
        note.textContent = typeof row?.comment === 'string' ? row.comment : c.legacy;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'ic-action';
        remove.textContent = c.remove;
        remove.setAttribute('aria-label', c.remove + ' ' + (n + 1));
        remove.addEventListener('click', () => {
          if (!confirm(copy.confirm)) return;
          try {
            const current = records();
            if (JSON.stringify(current[n]) !== JSON.stringify(row)) {
              message(c.changed);
              saved();
              return;
            }
            current.splice(n, 1);
            write(current);
            message('');
            saved();
            (details.hidden ? input : details.querySelector('summary')).focus();
          } catch {
            message(c.error);
          }
        });
        entry.append(note, remove);
        list.append(entry);
      }
    } catch {
      message(c.error);
    }
  }
  function payload() {
    message('');
    const comment = input.value.normalize('NFKC').trim();
    if (!comment || comment.length > 1500) {
      input.focus();
      return null;
    }
    if (!window.VisableBlockPrivateEntry) {
      message(c.error);
      return null;
    }
    if (window.VisableBlockPrivateEntry(input, comment)) return null;
    return {
      category: $('fb-category').value,
      rating: $('fb-rating').value,
      comment,
      context: { lang: window.VisableI18n.getLocale() },
    };
  }
  button.hidden = false;
  button.addEventListener('click', () => {
    const lang = window.VisableI18n.getLocale();
    c = window.VisableChecklistText(lang);
    copy = window.VisableChecklistFeedbackText(lang);
    for (const el of dialog.querySelectorAll('[data-feedback]')) el.textContent = copy[el.dataset.feedback];
    $('fb-cancel-btn').textContent = window.VisableJourneyText(lang).close;
    $('fb-submit-btn').textContent = c.save;
    message('');
    saved();
    dialog.showModal();
  });
  $('fb-stored').addEventListener('toggle', () => {
    if (dialog.open) saved();
  });
  $('fb-cancel-btn').addEventListener('click', () => dialog.close());
  function clear() {
    form.reset();
    input.dispatchEvent(new Event('visable:clear-private-notice'));
    $('fb-stored').open = false;
    $('fb-entries').replaceChildren();
    message('');
  }
  dialog.addEventListener('close', clear);
  window.addEventListener('pagehide', () => {
    if (dialog.open) dialog.close();
    clear();
  });
  $('fb-copy-btn').addEventListener('click', async () => {
    const record = payload();
    if (!record) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(record, null, 2));
      if (dialog.open) message(copy.copied);
    } catch {
      if (dialog.open) {
        message(copy.failed);
        input.select();
      }
    }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const record = payload();
    if (!record) return;
    try {
      const rows = records();
      rows.push(record);
      write(rows);
      input.value = '';
      saved();
      message(c.device);
    } catch {
      message(c.error);
    }
  });
})();
