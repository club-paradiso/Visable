/* Shown before a free-text question leaves this conversation. An older
 * browser-wide acceptance must never authorize a new chat on a shared device.
 * This notice does not imply consent to attach a saved task or guide. */
(function () {
  'use strict';
  // title, introduction, transfer, privacy, decision, cancel, agree, withdraw
  const messages = {
    ko: [
      '질문을 보내기 전에', '이 대화에서 질문할 때 적용됩니다.',
      'Visable 서버에 질문과 최근 대화, 선택한 안내를 보냅니다. 질문과 관련 자료는 답변을 위해 외부 AI에 전달될 수 있습니다.',
      '이름, 정확한 주소, 여권번호는 빼 주세요. 서비스 개선을 위한 주제별 통계와 안전 검토를 위한 일부 가림 기록이 남을 수 있습니다.',
      'AI 안내에는 법적 효력이 없습니다. 최종 판단은 관할 기관이 합니다.',
      '돌아가기', '동의하고 계속', 'AI 전송 동의 철회'
    ],
    en: [
      'Before you send', 'This applies to questions in this chat.',
      'Visable receives your question, recent conversation and selected guidance. Your question and relevant material may go to an external AI for an answer.',
      'Omit names, full addresses and passport numbers. Topic statistics and redacted records for safety review may be kept.',
      'AI guidance has no legal effect. The responsible authority makes the final decision.',
      'Go back', 'Agree and continue', 'Withdraw AI consent'
    ],
    'zh-CN': [
      '发送前请确认', '此同意仅适用于当前对话。',
      'Visable 将收到问题、近期对话和选定的指南。为生成回答，问题及相关资料可能会发送至外部 AI。',
      '请勿输入姓名、详细地址和护照号码。可能保留分类统计和用于安全审核的脱敏记录。',
      'AI 建议无法律效力。最终决定由主管机关作出。',
      '返回', '同意并继续', '撤回 AI 发送同意'
    ],
    'zh-TW': [
      '傳送前請確認', '此同意僅適用於目前的對話。',
      'Visable 會收到問題、近期對話及選取的指南。為了產生回答，問題及相關資料可能會傳送至外部 AI。',
      '請勿輸入姓名、詳細地址和護照號碼。可能保留分類統計及供安全審查的遮蔽紀錄。',
      'AI 建議沒有法律效力。最終決定由主管機關作出。',
      '返回', '同意並繼續', '撤回 AI 傳送同意'
    ],
    vi: [
      'Trước khi gửi', 'Chỉ áp dụng cho cuộc trò chuyện này.',
      'Visable nhận câu hỏi, hội thoại gần đây và hướng dẫn đã chọn. Câu hỏi và tài liệu liên quan có thể được gửi đến AI bên ngoài để trả lời.',
      'Không ghi tên, địa chỉ cụ thể hay số hộ chiếu. Hệ thống có thể lưu thống kê chủ đề và bản ghi đã che dữ liệu để kiểm tra an toàn.',
      'Hướng dẫn AI không có hiệu lực pháp lý. Cơ quan phụ trách quyết định cuối cùng.',
      'Quay lại', 'Đồng ý và tiếp tục', 'Rút lại đồng ý dùng AI'
    ],
    id: [
      'Sebelum mengirim', 'Berlaku untuk percakapan ini saja.',
      'Visable menerima pertanyaan, percakapan terakhir, dan panduan pilihan Anda. Pertanyaan dan bahan terkait dapat dikirim ke AI eksternal untuk dijawab.',
      'Jangan masukkan nama, alamat lengkap, atau nomor paspor. Statistik topik dan catatan yang disamarkan untuk pemeriksaan keamanan dapat disimpan.',
      'Panduan AI tidak mengikat secara hukum. Keputusan akhir ada pada instansi terkait.',
      'Kembali', 'Setuju dan lanjutkan', 'Cabut persetujuan AI'
    ],
    ja: [
      '送信前の確認', 'この会話内の質問にのみ適用されます。',
      '質問と直近の会話、選択した案内をVisableに送ります。回答のため、質問と関連資料を外部AIに送る場合があります。',
      '氏名、詳しい住所、旅券番号は入力しないでください。話題別の統計と安全審査用に一部を伏せた記録が残る場合があります。',
      'AIの案内に法的効力はありません。最終判断は管轄機関が行います。',
      '戻る', '同意して続ける', 'AI送信への同意を撤回'
    ],
    tl: [
      'Bago ipadala', 'Para lang ito sa mga tanong sa pag-uusap na ito.',
      'Matatanggap ng Visable ang tanong, kamakailang pag-uusap at napiling gabay. Maaaring ipadala ang tanong at sanggunian sa panlabas na AI para sagutin.',
      'Huwag ilagay ang pangalan, buong tirahan o numero ng pasaporte. Maaaring magtago ng bilang ayon sa paksa at mga talang tinakpan ang ilang detalye para sa kaligtasan.',
      'Walang legal na bisa ang gabay ng AI. Ang kinauukulang ahensiya ang magpapasya.',
      'Bumalik', 'Sumang-ayon at magpatuloy', 'Bawiin ang pahintulot sa AI'
    ],
    ru: [
      'Перед отправкой', 'Согласие действует в этом чате.',
      'Visable получит вопрос, недавние сообщения и выбранную справку. Для ответа вопрос и материалы могут передаваться внешнему ИИ.',
      'Не указывайте имена, точные адреса и номера паспортов. Возможны хранение статистики по темам и записей со скрытыми данными для проверки безопасности.',
      'Справка ИИ не имеет юридической силы. Решение принимает уполномоченный орган.',
      'Назад', 'Согласиться и продолжить', 'Отозвать согласие на ИИ'
    ],
    fr: [
      'Avant l’envoi', 'Votre accord vaut pour cette conversation.',
      'Visable reçoit la question, les échanges récents et le guide sélectionné. La question et les documents utiles peuvent être transmis à une IA externe.',
      'Omettez noms, adresses précises et numéros de passeport. Des statistiques par sujet et des extraits masqués peuvent être conservés pour la sécurité.',
      'Les réponses de l’IA sont sans valeur juridique. L’autorité compétente décide.',
      'Retour', 'Accepter et continuer', 'Retirer l’accord pour l’IA'
    ],
    es: [
      'Antes de enviar', 'Tu consentimiento se aplica a este chat.',
      'Visable recibe tu pregunta, los mensajes recientes y la guía elegida. La pregunta y el material pertinente pueden enviarse a una IA externa para responder.',
      'Omite nombres, direcciones y números de pasaporte. Pueden conservarse estadísticas por tema y registros con datos ocultos para revisar la seguridad.',
      'La guía de la IA carece de efecto legal. La autoridad competente decide.',
      'Volver', 'Aceptar y continuar', 'Retirar el consentimiento para IA'
    ],
    ar: [
      'قبل الإرسال', 'تنطبق الموافقة على هذه المحادثة فقط.',
      'يتلقى Visable السؤال والرسائل الأخيرة والإرشادات المحددة. قد نرسل السؤال والمواد ذات الصلة إلى نظام ذكاء اصطناعي خارجي للإجابة.',
      'لا تكتب الأسماء أو العناوين الدقيقة أو أرقام الجوازات. قد نحتفظ بإحصاءات حسب الموضوع وسجلات مخفية البيانات لمراجعة السلامة.',
      'إرشادات الذكاء الاصطناعي ليست ملزمة قانونًا. القرار للجهة المختصة.',
      'رجوع', 'موافقة ومتابعة', 'سحب الموافقة على الذكاء الاصطناعي'
    ],
    de: [
      'Vor dem Senden', 'Ihre Zustimmung gilt für diesen Chat.',
      'Visable erhält die Frage, letzte Nachrichten und gewählte Hinweise. Frage und relevante Unterlagen können zur Beantwortung an eine externe KI gehen.',
      'Lassen Sie Namen, genaue Adressen und Passnummern weg. Themenstatistiken und geschwärzte Aufzeichnungen für Sicherheitsprüfungen können gespeichert werden.',
      'KI-Hinweise sind rechtlich unverbindlich. Die zuständige Behörde entscheidet.',
      'Zurück', 'Zustimmen und weiter', 'KI-Einwilligung widerrufen'
    ],
    tr: [
      'Göndermeden önce', 'Onay yalnızca bu sohbet için geçerlidir.',
      'Visable sorunuzu, son mesajları ve seçtiğiniz rehberi alır. Yanıt için soru ve ilgili bilgiler harici yapay zekâya iletilebilir.',
      'Ad, tam adres veya pasaport numarası girmeyin. Konu istatistikleri ve güvenlik incelemesi için bilgileri gizlenmiş kayıtlar saklanabilir.',
      'Yapay zekâ önerileri hukuken bağlayıcı değildir. Yetkili kurum karar verir.',
      'Geri dön', 'Onayla ve devam et', 'Yapay zekâ onayını geri al'
    ],
    uk: [
      'Перед надсиланням', 'Згода діє лише в цьому чаті.',
      'Visable отримує запитання, останні повідомлення та вибрану довідку. Запитання й відповідні матеріали можуть надсилатися зовнішньому ШІ для відповіді.',
      'Не вводьте імен, точних адрес чи номерів паспортів. Можуть зберігатися статистика тем і записи з прихованими даними для перевірки безпеки.',
      'Підказки ШІ не мають юридичної сили. Рішення приймає компетентний орган.',
      'Назад', 'Погодитися й продовжити', 'Відкликати згоду на ШІ'
    ]
  };
  window.VisableConsentCopy = (lang) => messages[lang] || messages.en;
})();
