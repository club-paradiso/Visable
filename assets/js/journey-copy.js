/* Navigation and controls only. Never translate evidence with UI strings. */
(function () {
  'use strict';
  const keys = 'docs legal interview offices next more back detail all guide status tool source search close retry scope'.split(' ');
  const rows = {
    ko:'서류 사전|법령·판례 찾기|귀화 면접 연습|대행기관 전체 목록|절차 찾기|더 보기|뒤로|자세히 보기|전체|절차|체류자격|도구|공식 자료|검색|닫기|다시 시도|서류의 일반적인 설명입니다. 제출 여부와 조건은 신청할 업무의 안내와 공식 원문에서 확인하세요.',
    en:'Document library|Laws and cases|Interview practice|Agency directory|Find a procedure|Show more|Back|View details|All|Procedures|Status|Tools|Sources|Search|Close|Retry|General descriptions only. Check your procedure and the official text for submission requirements.',
    'zh-CN':'材料库|法规与判例|入籍面试练习|代办机构目录|查找手续|更多|返回|查看详情|全部|手续|居留资格|工具|官方资料|搜索|关闭|重试|仅提供材料的一般说明。请根据所办手续和官方原文确认提交条件。',
    'zh-TW':'文件庫|法規與判例|入籍面試練習|代辦機構目錄|查找手續|更多|返回|查看詳情|全部|手續|居留資格|工具|官方資料|搜尋|關閉|重試|僅提供文件的一般說明。請根據所辦手續和官方原文確認提交條件。',
    vi:'Thư viện giấy tờ|Luật và án lệ|Luyện phỏng vấn nhập tịch|Danh bạ đại lý|Tìm thủ tục|Xem thêm|Quay lại|Chi tiết|Tất cả|Thủ tục|Tư cách|Công cụ|Nguồn|Tìm kiếm|Đóng|Thử lại|Mô tả chung. Kiểm tra điều kiện nộp theo thủ tục và văn bản chính thức.',
    id:'Pustaka dokumen|Hukum dan putusan|Latihan wawancara|Daftar agen|Cari prosedur|Lainnya|Kembali|Lihat detail|Semua|Prosedur|Status|Alat|Sumber|Cari|Tutup|Coba lagi|Penjelasan umum. Periksa persyaratan dokumen dalam prosedur dan naskah resmi.',
    ja:'書類ガイド|法令・判例|帰化面接の練習|取次機関一覧|手続を探す|もっと見る|戻る|詳細を見る|すべて|手続|在留資格|ツール|公式資料|検索|閉じる|再試行|一般的な説明です。提出条件は申請手続の案内と公式原文をご確認ください。',
    tl:'Gabay sa dokumento|Batas at kaso|Ensayo sa panayam|Mga ahensya|Hanapin ang proseso|Higit pa|Bumalik|Detalye|Lahat|Proseso|Katayuan|Mga tool|Sanggunian|Hanapin|Isara|Subukan muli|Pangkalahatang paliwanag. Suriin ang opisyal na teksto at proseso para sa mga kinakailangan.',
    ru:'Справочник документов|Законы и решения|Подготовка к интервью|Список агентств|Найти процедуру|Ещё|Назад|Подробнее|Все|Процедуры|Статус|Сервисы|Источники|Поиск|Закрыть|Повторить|Общее описание. Условия подачи уточняйте в процедуре и официальном источнике.',
    ar:'دليل الوثائق|القوانين والأحكام|تدريب المقابلة|دليل الوكالات|البحث عن إجراء|المزيد|رجوع|التفاصيل|الكل|الإجراءات|الإقامة|أدوات|المصادر|بحث|إغلاق|إعادة المحاولة|شرح عام. تحقّق من متطلبات التقديم في الإجراء والنص الرسمي.',
    fr:'Guide des documents|Lois et jurisprudence|Préparer l’entretien|Annuaire des agences|Trouver une démarche|Voir plus|Retour|Détails|Tout|Démarches|Statut|Outils|Sources|Rechercher|Fermer|Réessayer|Description générale. Vérifiez les conditions de dépôt de votre démarche dans le texte officiel.',
    es:'Guía de documentos|Leyes y sentencias|Practicar la entrevista|Directorio de agencias|Buscar un trámite|Ver más|Volver|Detalles|Todo|Trámites|Estatus|Servicios|Fuentes|Buscar|Cerrar|Reintentar|Descripción general. Consulte el trámite y el texto oficial para verificar los requisitos de presentación.',
    de:'Dokumentenhilfe|Gesetze und Urteile|Interview üben|Agenturverzeichnis|Verfahren finden|Mehr|Zurück|Details|Alle|Verfahren|Status|Dienste|Quellen|Suche|Schließen|Erneut versuchen|Allgemeine Hinweise. Prüfen Sie die Anforderungen für Ihr Verfahren im amtlichen Text.',
    tr:'Belge rehberi|Yasalar ve kararlar|Mülakat alıştırması|Acente dizini|İşlem bul|Daha fazla|Geri|Ayrıntılar|Tümü|İşlemler|Statü|Araçlar|Kaynaklar|Ara|Kapat|Tekrar dene|Genel açıklamadır. Teslim şartlarını işlem kılavuzundan ve resmî metinden kontrol edin.',
    uk:'Довідник документів|Закони та рішення|Підготовка до співбесіди|Перелік агентств|Знайти процедуру|Більше|Назад|Докладніше|Усе|Процедури|Статус|Сервіси|Джерела|Пошук|Закрити|Повторити|Загальний опис. Умови подання уточнюйте в процедурі та офіційному джерелі.'
  };
  const copy = new Map(Object.entries(rows).map(([locale, line]) => {
    const values = line.split('|');
    return [locale,Object.freeze(Object.fromEntries(keys.map((key,i)=>[key,values[i]])))];
  }));
  window.VisableJourneyText = (lang = document.documentElement.lang) => copy.get(lang) || copy.get('en');
})();
