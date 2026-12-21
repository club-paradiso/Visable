(function () {
  'use strict';
  var labels = {
    ko: ['전체 도구', '비자·체류 검색', 'Waymaker 상담'],
    en: ['All services', 'Visa & stay search', 'Ask Waymaker'],
    'zh-CN': ['全部工具', '签证与居留搜索', '咨询 Waymaker'],
    'zh-TW': ['全部工具', '簽證與居留搜尋', '諮詢 Waymaker'],
    ja: ['すべてのツール', 'ビザ・在留検索', 'Waymaker に相談'],
    vi: ['Tất cả công cụ', 'Tìm visa và cư trú', 'Hỏi Waymaker'],
    id: ['Semua layanan', 'Cari visa dan izin tinggal', 'Tanya Waymaker'],
    ar: ['جميع الخدمات', 'بحث التأشيرة والإقامة', 'اسأل Waymaker'],
    fr: ['Tous les services', 'Visa et séjour', 'Demander à Waymaker'],
    es: ['Todos los servicios', 'Visados y estancia', 'Consultar a Waymaker'],
    de: ['Alle Dienste', 'Visum und Aufenthalt', 'Waymaker fragen'],
    ru: ['Все сервисы', 'Визы и пребывание', 'Спросить Waymaker'],
    tr: ['Tüm hizmetler', 'Vize ve ikamet', "Waymaker’a sor"],
    uk: ['Усі сервіси', 'Візи та перебування', 'Запитати Waymaker'],
    tl: ['Lahat ng serbisyo', 'Visa at pananatili', 'Magtanong sa Waymaker']
  };
  const prep = {ko:'내 준비',en:'My preparation','zh-CN':'我的准备','zh-TW':'我的準備',ja:'準備中の手続き',vi:'Việc của tôi',ar:'تحضيراتي',id:'Persiapan saya',fr:'Mes démarches',es:'Mis trámites',de:'Meine Vorbereitung',ru:'Мои задачи',uk:'Мої справи',tr:'Hazırlıklarım',tl:'Paghahanda ko'};
  // Short visible labels on phones, descriptive names for assistive technology.
  // The address page links directly to forms in place of My preparation.
  const compact = {
    ko: ['전체 도구','검색','내 준비','서류 작성'], en: ['All tools','Search','My tasks','Forms'],
    'zh-CN': ['全部工具','搜索','我的准备','填写表格'], 'zh-TW': ['全部工具','搜尋','我的準備','填寫表格'],
    ja: ['ツール','検索','準備中','書類'], vi: ['Công cụ','Tìm kiếm','Việc của tôi','Biểu mẫu'],
    id: ['Alat','Cari','Persiapan','Formulir'], ar: ['الأدوات','بحث','تحضيراتي','النماذج'],
    fr: ['Outils','Recherche','Démarches','Formulaires'], es: ['Herramientas','Buscar','Mis trámites','Formularios'],
    de: ['Dienste','Suche','Aufgaben','Formulare'], ru: ['Сервисы','Поиск','Мои дела','Бланки'],
    tr: ['Araçlar','Ara','Hazırlık','Formlar'], uk: ['Сервіси','Пошук','Мої справи','Форми'],
    tl: ['Mga tool','Hanapin','Paghahanda','Form'], hi: ['सभी टूल','खोजें','मेरे काम','फ़ॉर्म']
  };
  const navs = document.querySelectorAll('[data-vs-service-nav]');
  navs.forEach(nav => {
    if (nav.querySelector('a[href="form-helper.html"]')) return;
    const a = document.createElement('a');
    a.href = 'prepare.html';
    a.dataset.preparation = '';
    nav.appendChild(a);
  });
  function update() {
    const current = document.documentElement.lang;
    const lang = current === 'zh' ? 'zh-CN' : current;
    const short = compact[lang] || compact.en;
    const names = labels[lang] || (lang === 'hi' ? [short[0], short[1], 'Waymaker'] : labels.en);
    const items = {
      'index.html#csTools': ['layout-grid', names[0], short[0]],
      'index.html': ['search', names[1], short[1]],
      'ai.html': ['compass', names[2], 'Waymaker'],
      'prepare.html': ['clipboard-list', prep[lang] || prep.en, short[2]],
      'form-helper.html': ['file-text', short[3], short[3]]
    };
    navs.forEach(nav => nav.querySelectorAll('a').forEach(link => {
      const path = link.pathname.split('/').pop();
      const item = items[path + link.hash];
      if (!item) return; // Task-specific links keep their own wording and destination.
      const [icon, name, caption] = item;
      link.dataset.service = icon;
      // Keep the visible words in the accessible name at either breakpoint.
      // The longer description remains available on phones and for voice input.
      link.setAttribute('aria-label', name.toLowerCase().includes(caption.toLowerCase()) ? name : caption + ' · ' + name);
      const full = document.createElement('span');
      full.textContent = name;
      const mobile = document.createElement('span');
      mobile.className = 'vs-nav-short';
      mobile.textContent = caption;
      link.replaceChildren(full, mobile);
      const query = lang !== 'ko' && labels[lang] ? '?lang=' + encodeURIComponent(lang) : '';
      link.setAttribute('href', path + query + link.hash);
    }));
  }
  update();
  new MutationObserver(update).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  document.addEventListener('paradiso-language-applied', update);
})();
