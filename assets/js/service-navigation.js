/* The same four destinations across the public apps. Keep the static links
   useful without JS. Each app retains its own language / workflow controls. */
(function () {
  'use strict';
  const labels = {
    ko: ['검색','내 체류','도구'], en: ['Search','My Stay','Tools'],
    hi:['खोज','मेरा प्रवास','साधन'],
    'zh-CN':['搜索','我的居留','工具'], 'zh-TW':['搜尋','我的居留','工具'],
    vi:['Tìm kiếm','Lưu trú','Công cụ'], id:['Cari','Izin tinggal','Alat'],
    ja:['検索','在留管理','ツール'], tl:['Hanapin','Pagtira ko','Mga tool'],
    ru:['Поиск','Мой статус','Сервисы'], ar:['بحث','إقامتي','أدوات'],
    fr:['Recherche','Mon séjour','Outils'], es:['Buscar','Mi estancia','Servicios'],
    de:['Suche','Aufenthalt','Dienste'], tr:['Ara','İkametim','Araçlar'],
    uk:['Пошук','Мій статус','Сервіси']
  };
  const path = location.pathname.split('/').pop() || 'index.html';
  const nested = /\/agency-directory\/(index\.html)?$/.test(location.pathname);
  function update() {
    const locale = document.documentElement.lang;
    const lang = locale === 'zh' ? 'zh-CN' : locale;
    const destination = lang === 'hi' ? 'en' : lang;
    const [search,stay,tools] = Object.hasOwn(labels,lang) ? labels[lang] : labels.en;
    const current = !nested && path === 'index.html' && location.hash !== '#tools' ? 'index.html'
      : ['prepare.html','ai.html'].includes(path) ? path : 'index.html#tools';
    for (const nav of document.querySelectorAll('[data-vs-service-nav]')) {
      const prefix = nested ? '../' : '';
      if (!nav.dataset.mounted) {
        const links = [...nav.children];
        const paths = ['index.html','ai.html','prepare.html','index.html#tools'];
        for (const href of paths) {
          const a = links.find(el => el.getAttribute('href') === prefix+href ||
            (href === 'index.html#tools' && el.getAttribute('href') === 'index.html#csTools')) || document.createElement('a');
          a.dataset.destination = href;
          if (href === 'prepare.html') a.dataset.preparation = '';
          nav.append(a);
        }
        nav.dataset.mounted = 'true';
      }
      for (const a of nav.querySelectorAll('[data-destination]')) {
        const href = a.dataset.destination;
        const name = {'index.html':search,'ai.html':'Waymaker','prepare.html':stay,'index.html#tools':tools}[href];
        if (a.textContent !== name) a.textContent = name;
        const [file, hash] = href.split('#');
        const next = prefix + file + (lang && lang !== 'ko' ? '?lang='+encodeURIComponent(destination) : '') + (hash ? '#'+hash : '');
        if (a.getAttribute('href') !== next) a.setAttribute('href', next);
        if (current === href) a.setAttribute('aria-current', current === path ? 'page' : 'location');
        else a.removeAttribute('aria-current');
      }
    }
  }
  update();
  new MutationObserver(update).observe(document.documentElement, { attributes:true, attributeFilter:['lang'] });
  window.addEventListener('hashchange', update);
  document.addEventListener('visable:home-mounted', update);
  document.addEventListener('visable:guidance-rendered', () => {
    const host = document.getElementById('statusGuidance');
    if (!host || host.querySelector('[data-vs-service-nav]')) return;
    const nav = document.createElement('nav');
    nav.className='vs-service-nav';
    nav.dataset.vsServiceNav='';
    nav.setAttribute('aria-label','Visable');
    nav.lang=document.documentElement.lang;
    nav.dir=document.documentElement.dir||'ltr';
    host.append(nav);
    update();
  });
})();
