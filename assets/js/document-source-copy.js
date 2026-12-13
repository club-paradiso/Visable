/* Source-reading labels shared by the public checklists and Waymaker.
   These are interface strings. Preserve the names and text in the manual. */
(() => {
  'use strict';
  const keys = 'readTerms relatedTerms relatedHint noTerm sourceText sourceManual'.split(' ');
  const entries = {
    ko: [
      '용어와 근거',
      '관련 용어',
      '이 항목과 관련된 말의 뜻입니다. 실제로 제출할 서류와 인정되는 대안은 원문에서 확인하세요.',
      '이 항목만을 위한 설명은 확인되지 않았어요. 아래 원문과 담당 기관에서 제출 조건을 확인하세요.',
      '체크리스트 원문',
      '관련 매뉴얼',
    ],
    en: [
      'Terms and source',
      'Related terms',
      'These words help explain the entry. Check the source for the actual documents and any accepted alternatives.',
      'A separate explanation for this entry is unavailable. Check the text below and ask your office what applies.',
      'Checklist text',
      'Related manual',
    ],
    'zh-CN': [
      '用语和出处',
      '相关用语',
      '这些词有助于理解此项。实际提交材料和可接受的替代材料请查看原文。',
      '暂无此项的单独说明。请查看下方原文并向主管机构确认提交条件。',
      '清单原文',
      '相关手册',
    ],
    'zh-TW': [
      '用語及出處',
      '相關用語',
      '這些詞有助於理解此項。實際應交文件及可接受的替代文件請查看原文。',
      '暫無此項的個別說明。請查閱下方原文並向主管機關確認提交條件。',
      '清單原文',
      '相關手冊',
    ],
    vi: [
      'Thuật ngữ và nguồn',
      'Từ liên quan',
      'Các từ này giúp bạn hiểu mục trên. Xem bản gốc để biết giấy tờ cần nộp và các lựa chọn thay thế được chấp nhận.',
      'Chưa có giải thích riêng cho mục này. Xem bản gốc bên dưới và hỏi cơ quan phụ trách về điều kiện nộp.',
      'Nội dung gốc',
      'Sổ tay liên quan',
    ],
    id: [
      'Istilah dan sumber',
      'Istilah terkait',
      'Istilah ini membantu memahami butir di atas. Periksa sumber untuk dokumen yang harus diserahkan dan alternatif yang diterima.',
      'Penjelasan khusus untuk butir ini belum tersedia. Periksa teks di bawah dan tanyakan persyaratan ke kantor yang menangani.',
      'Teks daftar periksa',
      'Panduan terkait',
    ],
    ja: [
      '用語と出典',
      '関連用語',
      '項目に関係する用語です。実際の提出書類や認められる代替書類は原文で確認してください。',
      'この項目に固有の説明は確認できません。下の原文を読み、提出条件を管轄窓口で確認してください。',
      'チェックリスト原文',
      '関連マニュアル',
    ],
    tl: [
      'Mga termino at batayan',
      'Kaugnay na termino',
      'Tulong ang mga salita sa pag-unawa sa aytem. Suriin sa orihinal ang mga dokumentong kailangan at mga katanggap-tanggap na kapalit.',
      'Walang hiwalay na paliwanag para sa aytem na ito. Basahin ang teksto at itanong sa tanggapan kung ano ang kailangan.',
      'Orihinal na talaan',
      'Kaugnay na gabay',
    ],
    ru: [
      'Термины и источник',
      'Связанные термины',
      'Эти слова помогут понять пункт. Уточните в источнике, что нужно подать и какие замены допускаются.',
      'Отдельного пояснения к этому пункту нет. Прочтите текст ниже и уточните условия подачи в своём отделении.',
      'Исходный текст перечня',
      'Связанное руководство',
    ],
    fr: [
      'Termes et source',
      'Termes associés',
      'Ces termes aident à comprendre cette ligne. Vérifiez les pièces requises et les alternatives admises dans le texte source.',
      'Pas de notice spécifique pour cette ligne. Lisez le texte ci-dessous et confirmez les conditions auprès du service compétent.',
      'Texte de la liste',
      'Manuel associé',
    ],
    es: [
      'Términos y fuente',
      'Términos relacionados',
      'Estos términos ayudan a entender el punto. Consulta la fuente para saber qué presentar y qué alternativas se admiten.',
      'No hay una explicación específica para este punto. Lee el texto y confirma las condiciones con tu oficina.',
      'Texto de la lista',
      'Manual relacionado',
    ],
    ar: [
      'المصطلحات والمصدر',
      'مصطلحات ذات صلة',
      'هذه الكلمات تساعدك على فهم البند. راجع النص الأصلي لمعرفة الوثائق المطلوبة والبدائل المقبولة.',
      'لا يوجد شرح مستقل لهذا البند. راجع النص أدناه وتأكّد من شروط التقديم لدى المكتب المختص.',
      'النص الأصلي للقائمة',
      'الدليل ذو الصلة',
    ],
    de: [
      'Begriffe und Quelle',
      'Verwandte Begriffe',
      'Diese Wörter erläutern den Eintrag. Welche Unterlagen und Alternativen anerkannt werden, steht im Original.',
      'Für diesen Eintrag gibt es keine gesonderte Erläuterung. Lesen Sie den Text und klären Sie die Bedingungen mit Ihrer zuständigen Stelle.',
      'Wortlaut der Checkliste',
      'Zugehöriges Handbuch',
    ],
    tr: [
      'Terimler ve kaynak',
      'İlgili terimler',
      'Bu terimler maddeyi anlamanıza yardımcı olur. Gerekli belgeleri ve kabul edilen alternatifleri kaynaktan kontrol edin.',
      'Bu maddeye özel açıklama yok. Aşağıdaki metni okuyun ve koşulları yetkili birimden doğrulayın.',
      'Özgün liste metni',
      'İlgili kılavuz',
    ],
    uk: [
      'Терміни й джерело',
      'Пов’язані терміни',
      'Ці слова пояснюють пункт. Перевірте в джерелі, що потрібно подати та які заміни дозволено.',
      'Окремого пояснення для цього пункту немає. Перегляньте текст нижче й уточніть умови подання у своєму відділенні.',
      'Текст переліку',
      'Відповідний посібник',
    ],
  };
  const copy = new Map(
    Object.entries(entries).map(([lang, row]) => {
      if (row.length !== keys.length) throw Error('Missing source labels');
      return [lang, Object.freeze(Object.fromEntries(keys.map((key, i) => [key, row[i]])))];
    }),
  );
  window.VisableSourceText = (lang) => copy.get(lang) || copy.get('en');
})();
