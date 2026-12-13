/* Short, explicit choices for local practice and a single coach request. */
(function () {
  'use strict';
  const keys='local share privacy cancel drafts clear confirm practiced language light'.split(' ');
  const lines={
    ko:'기기에서 점검|이번 질문과 답변을 외부 AI에 보내는 데 동의합니다.|이름, 주소, 연락처, 신분증 번호는 빼 주세요.|요청 취소|답변과 연습 표시는 이 화면에서만 유지됩니다.|연습 기록 지우기|이 화면의 답변과 연습 표시를 모두 지울까요?|연습한 질문|언어|밝기 전환',
    en:'Check on this device|I agree to send this question and answer to an external AI.|Remove names, addresses, contact details and ID numbers.|Cancel request|Answers and practice marks stay on this page only.|Clear practice|Clear all answers and practice marks on this page?|Questions practiced|Language|Toggle brightness',
    'zh-CN':'在本机检查|我同意将本次问题和回答发送给外部 AI。|请删除姓名、地址、联系方式和证件号码。|取消请求|回答和练习标记仅在本页保留。|清除练习记录|清除本页所有回答和练习标记？|已练习问题|语言|切换亮度',
    'zh-TW':'在本機檢查|我同意將本次問題和回答傳送給外部 AI。|請移除姓名、地址、聯絡方式和證件號碼。|取消請求|回答和練習標記僅在本頁保留。|清除練習紀錄|清除本頁所有回答和練習標記？|已練習問題|語言|切換亮度',
    ja:'この端末で確認|今回の質問と回答を外部 AI に送ることに同意します。|氏名、住所、連絡先、身分証の番号は入力しないでください。|送信を中止|回答と練習の印はこのページだけに残ります。|練習記録を消す|このページの回答と練習の印をすべて消しますか？|練習した質問|言語|明るさを切り替える',
    vi:'Kiểm tra trên thiết bị|Tôi đồng ý gửi câu hỏi và câu trả lời này cho AI bên ngoài.|Hãy bỏ tên, địa chỉ, thông tin liên hệ và số giấy tờ tùy thân.|Hủy yêu cầu|Câu trả lời và dấu luyện tập chỉ nằm trên trang này.|Xóa bài tập|Xóa mọi câu trả lời và dấu luyện tập trên trang này?|Câu đã luyện|Ngôn ngữ|Đổi độ sáng',
    id:'Periksa di perangkat ini|Saya setuju mengirim pertanyaan dan jawaban ini ke AI eksternal.|Hapus nama, alamat, kontak, dan nomor identitas.|Batalkan permintaan|Jawaban dan tanda latihan hanya ada di halaman ini.|Hapus latihan|Hapus semua jawaban dan tanda latihan di halaman ini?|Soal yang dilatih|Bahasa|Ubah kecerahan',
    tl:'Suriin sa device|Pumapayag akong ipadala ang tanong at sagot na ito sa panlabas na AI.|Alisin ang pangalan, tirahan, kontak at numero ng ID.|Kanselahin|Dito lang sa pahina ang mga sagot at marka ng pagsasanay.|Burahin ang pagsasanay|Burahin ang lahat ng sagot at marka sa pahinang ito?|Mga tanong na nasanay|Wika|Baguhin ang liwanag',
    ru:'Проверить на устройстве|Я согласен отправить этот вопрос и ответ внешнему ИИ.|Уберите имена, адреса, контакты и номера документов.|Отменить запрос|Ответы и отметки остаются только на этой странице.|Очистить историю|Удалить все ответы и отметки с этой страницы?|Пройдено вопросов|Язык|Изменить яркость',
    fr:'Vérifier sur cet appareil|J’accepte l’envoi de cette question et de ma réponse à une IA externe.|Retirez les noms, adresses, coordonnées et numéros de pièce d’identité.|Annuler la demande|Les réponses et les exercices restent sur cette page uniquement.|Effacer les exercices|Effacer toutes les réponses et marques de cette page ?|Questions travaillées|Langue|Changer la luminosité',
    es:'Revisar en este dispositivo|Acepto enviar esta pregunta y mi respuesta a una IA externa.|Omite los nombres, direcciones, datos de contacto y números de identificación.|Cancelar solicitud|Las respuestas y marcas de práctica solo se mantienen en esta página.|Borrar la práctica|¿Borrar todas las respuestas y marcas de esta página?|Preguntas practicadas|Idioma|Cambiar brillo',
    ar:'التحقق على الجهاز|أوافق على إرسال هذا السؤال والإجابة إلى ذكاء اصطناعي خارجي.|احذف الأسماء والعناوين وبيانات الاتصال وأرقام الهوية.|إلغاء الطلب|تبقى الإجابات وعلامات التدريب في هذه الصفحة فقط.|مسح التدريب|هل تريد مسح جميع الإجابات وعلامات التدريب في هذه الصفحة؟|أسئلة تدربت عليها|اللغة|تبديل السطوع',
    de:'Auf diesem Gerät prüfen|Ich stimme zu, diese Frage und Antwort an eine externe KI zu senden.|Namen, Adressen, Kontaktdaten und Ausweisnummern entfernen.|Anfrage abbrechen|Antworten und Übungsmarkierungen bleiben nur auf dieser Seite.|Übungen löschen|Alle Antworten und Markierungen auf dieser Seite löschen?|Geübte Fragen|Sprache|Helligkeit ändern',
    tr:'Bu cihazda kontrol et|Bu soru ve yanıtın harici bir yapay zekâya gönderilmesini kabul ediyorum.|Ad, adres, iletişim bilgileri ve kimlik numaralarını kaldırın.|İsteği iptal et|Yanıtlar ve alıştırma işaretleri yalnızca bu sayfada tutulur.|Alıştırmaları temizle|Bu sayfadaki tüm yanıtlar ve işaretler silinsin mi?|Çalışılan sorular|Dil|Parlaklığı değiştir',
    uk:'Перевірити на пристрої|Я погоджуюся надіслати це запитання й відповідь зовнішньому ШІ.|Видаліть імена, адреси, контакти й номери документів.|Скасувати запит|Відповіді та позначки зберігаються лише на цій сторінці.|Очистити вправи|Видалити всі відповіді й позначки на цій сторінці?|Опрацьовані запитання|Мова|Змінити яскравість'
  };
  const copy=new Map(Object.entries(lines).map(([lang,line])=>{
    const fields=line.split('|');
    return [lang,Object.freeze(Object.fromEntries(keys.map((key,i)=>[key,fields[i]])))];
  }));
  window.VisableInterviewText = locale=>copy.get(locale)||copy.get('en');
})();
