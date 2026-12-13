// @ts-nocheck
import "../../assets/js/preparation-calendar.js";
/**
 * Deadline reminders (Phase 3, moved verbatim from index.html lines 25978-26288).
 * Preserves the original reminder key, with conflict checks and scoped calendar exports; it uses the inline globals tx() and getLanguageOption() (compatibility
 * surface, ADR-009) and the shared localStorage keys paradisoReminders / paradisoReminderBannerDismiss.
 * It used to run at parse time; as a module it runs after parsing, before DOMContentLoaded and before
 * the i18n packs load — the same state it saw before (Korean fallbacks until paradiso-language-applied).
 * Covered by tests/golden/specs/reminders.spec.mjs.
 */

/* === Deadline reminder feature ===
 * Stores user-entered deadlines in localStorage (key: paradisoReminders).
 * On every visit, shows a banner if any deadline is within 30 days.
 * Each saved item can be exported to the user's calendar via .ics download
 * or Google Calendar deep link — those native calendars fire the actual
 * reminders, subject to their import and notification settings.
 */
(function () {
  'use strict';
  var STORAGE_KEY = 'paradisoReminders';
  var DISMISS_KEY = 'paradisoReminderBannerDismiss';
  /* Korean fallbacks keep first paint sane if this runs before i18n packs load;
     the paradiso-language-applied listener re-renders with pack text after. */
  var TYPE_LABELS = {
    visa: '체류기간 만료일',
    arc: '외국인등록증 갱신일',
    appointment: '방문 예약 날짜'
  };
  var TYPE_INDEX = { visa: 0, arc: 1, appointment: 2 };
  function rtx(key, fallback) {
    try { var v = tx(key); return v === key ? fallback : v; } catch (e) { return fallback; }
  }
  function typeLabel(type) {
    var idx = TYPE_INDEX[type];
    try {
      var arr = tx('reminderTypeLabels');
      if (idx !== undefined && Array.isArray(arr) && arr[idx]) return arr[idx];
    } catch (e) {}
    return TYPE_LABELS[type] || rtx('reminderTypeShort', '기한');
  }

  var form = document.getElementById('reminderForm');
  if (!form) return;
  var typeEl = document.getElementById('reminderType');
  var dateEl = document.getElementById('reminderDate');
  var memoEl = document.getElementById('reminderMemo');
  var errorEl = document.getElementById('reminderFormError');
  var successEl = document.getElementById('reminderSaveStatus');
  var listEl = document.getElementById('reminderItems');
  var emptyEl = document.getElementById('reminderEmpty');
  var banner = document.getElementById('reminderBanner');
  var bannerText = document.getElementById('reminderBannerText');
  var bannerClose = document.getElementById('reminderBannerClose');
  var submitEl = form.querySelector('[type="submit"]');
  var cancelEditEl = document.getElementById('reminderCancelEdit');
  var editingId = null;

  var MAX_ALARMS = [0,1,3,7,14,30,60,90];
  var editingSnapshot = '';
  var successTimer;
  var memoVisibility = document.getElementById('reminderShowMemo');
  var memoOption = document.getElementById('reminderShowMemoLabel');
  var alarmEl = document.getElementById('reminderAlarm');
  var stayLink = document.getElementById('reminderStay');

  function syncMemo() {
    memoOption.hidden = !memoEl.value.trim();
    if (memoOption.hidden) memoVisibility.checked = false;
  }
  function resetEditState() {
    editingId = null;
    editingSnapshot = '';
    form.reset();
    syncMemo();
    clearError();
    if (submitEl) submitEl.textContent = rtx('reminderSubmit', '이 기기에 저장');
    if (cancelEditEl) cancelEditEl.hidden = true;
  }
  function clearError() {
    errorEl.hidden = true;
    for (const input of [typeEl, dateEl, memoEl]) input.removeAttribute('aria-invalid');
  }
  function problem(key, input) {
    successEl.hidden = true;
    errorEl.textContent = rtx(key, '저장 상태를 확인하세요.');
    errorEl.hidden = false;
    if (input) {
      input.setAttribute('aria-invalid','true');
      input.focus();
    } else {
      errorEl.tabIndex = -1;
      errorEl.focus();
    }
    return false;
  }

  // Older versions used exactly the same key. Keep unrecognised properties
  // on an edit and never turn malformed data into an empty writeable list.
  function valid(item) {
    return !!item && typeof item.id === 'string' && /^[\w-]{1,128}$/.test(item.id)
      && Object.prototype.hasOwnProperty.call(TYPE_LABELS, item.type)
      && typeof item.date === 'string' && window.VisableCalendar.valid(item.date)
      && (item.memo == null || typeof item.memo === 'string')
      && (item.showMemo === undefined || typeof item.showMemo === 'boolean')
      && (item.alarm === undefined || MAX_ALARMS.includes(item.alarm));
  }
  function read() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var values = raw === null ? [] : JSON.parse(raw);
      var items = Array.isArray(values) ? values.filter(valid) : [];
      var safe = Array.isArray(values) && items.length === values.length &&
        new Set(items.map(it => it.id)).size === items.length;
      return {items, raw, safe};
    } catch (e) {
      return {items:[], safe:false, blocked: !(e instanceof SyntaxError)};
    }
  }
  function save(snapshot, items) {
    if (!snapshot.safe) return problem(snapshot.blocked ? 'reminderErrSave' : 'reminderConflict');
    try {
      if (localStorage.getItem(STORAGE_KEY) !== snapshot.raw) return problem('reminderConflict');
      var next = JSON.stringify(items);
      localStorage.setItem(STORAGE_KEY, next);
      if (localStorage.getItem(STORAGE_KEY) !== next) return problem('reminderErrSave');
      return true;
    } catch (e) { return problem('reminderErrSave'); }
  }
  function uid() { return 'r_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  const {daysUntil, ddayLabel, localDay, downloadIcs, googleCalUrl} =
    window.VisableCalendar.create(typeLabel, rtx);
  function formatReminderDate(isoDate) {
    var d = new Date(isoDate + 'T00:00:00');
    try {
      var langOpt = (typeof getLanguageOption === 'function') ? getLanguageOption() : null;
      return d.toLocaleDateString(langOpt ? langOpt.html : 'ko', { year: 'numeric', month: 'long', day: 'numeric' });
    } catch (e) {
      return d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
    }
  }
  function urgency(n) {
    if (n < 0) return 'past';
    if (n <= 7) return 'urgent';
    if (n <= 30) return 'soon';
    return 'ok';
  }

  function render() {
    stayLink.href = 'prepare.html?lang=' + encodeURIComponent(document.documentElement.lang || 'ko') + '#stay-schedule';
    var snapshot = read();
    if (!snapshot.safe) {
      errorEl.textContent = rtx(snapshot.blocked ? 'reminderErrSave' : 'reminderConflict', '저장 상태를 확인하세요.');
      errorEl.hidden = false;
    }
    var items = snapshot.items.slice().sort(function (a, b) {
      return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    });
    listEl.innerHTML = '';
    if (items.length === 0) {
      emptyEl.hidden = !snapshot.safe;
    } else {
      emptyEl.hidden = true;
      items.forEach(function (item) {
        var n = daysUntil(item.date);
        var li = document.createElement('li');
        li.className = 'p-reminder-item';

        var info = document.createElement('div');
        var head = document.createElement('div');
        head.className = 'p-reminder-item__head';
        var typeSpan = document.createElement('span');
        typeSpan.className = 'p-reminder-item__type';
        typeSpan.textContent = typeLabel(item.type);
        head.appendChild(typeSpan);
        if (item.memo) {
          var memoSpan = document.createElement('span');
          memoSpan.className = 'p-reminder-item__memo';
          memoSpan.textContent = item.memo;
          head.appendChild(memoSpan);
        }
        info.appendChild(head);
        var dateP = document.createElement('div');
        dateP.className = 'p-reminder-item__date';
        const option = Array.from(alarmEl.options).find(x =>
          x.value === (item.alarm === undefined ? 'default' : String(item.alarm)));
        dateP.textContent = formatReminderDate(item.date) + (option ? ' · ' + option.textContent : '');
        info.appendChild(dateP);
        li.appendChild(info);

        var dday = document.createElement('span');
        dday.className = 'p-reminder-item__dday';
        dday.dataset.urgency = urgency(n);
        dday.textContent = ddayLabel(n);
        li.appendChild(dday);

        var actions = document.createElement('div');
        actions.className = 'p-reminder-item__actions';

        var icsBtn = document.createElement('button');
        icsBtn.type = 'button';
        icsBtn.className = 'p-reminder-item__btn p-reminder-item__btn--primary';
        icsBtn.textContent = rtx('reminderIcsBtn', '내 캘린더에 저장');
        icsBtn.addEventListener('click', function () { downloadIcs(item); });
        actions.appendChild(icsBtn);

        var gBtn = document.createElement('a');
        gBtn.href = 'https://calendar.google.com/';
        gBtn.target = '_blank';
        gBtn.rel = 'noopener noreferrer';
        gBtn.className = 'p-reminder-item__btn';
        // No per-user URL for crawlers, previews, copy-link or middle click.
        gBtn.addEventListener('click', function (event) {
          event.preventDefault();
          var url = googleCalUrl({id:item.id, date:item.date, type:item.type});
          var preview = new URL(url).searchParams;
          if (confirm(['Google Calendar', preview.get('text'), item.date, preview.get('details')].join('\n'))) {
            window.open(url, '_blank', 'noopener,noreferrer');
          }
        });
        gBtn.textContent = rtx('reminderGcalBtn', 'Google 캘린더에 추가');
        actions.appendChild(gBtn);

        var editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'p-reminder-item__btn';
        editBtn.textContent = rtx('reminderEditBtn', 'Edit');
        editBtn.addEventListener('click', function () {
          clearError();
          successEl.hidden = true;
          editingId = item.id;
          editingSnapshot = JSON.stringify(item);
          alarmEl.value = item.alarm === undefined ? 'default' : String(item.alarm);
          memoVisibility.checked = item.showMemo !== false;
          typeEl.value = item.type;
          dateEl.value = item.date;
          memoEl.value = item.memo || '';
          syncMemo();
          if (submitEl) submitEl.textContent = rtx('reminderUpdateBtn', 'Save changes');
          if (cancelEditEl) cancelEditEl.hidden = false;
          form.scrollIntoView({ behavior: 'instant', block: 'center' });
          typeEl.focus();
        });
        actions.appendChild(editBtn);

        var delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'p-reminder-item__btn p-reminder-item__btn--danger';
        delBtn.textContent = rtx('reminderDeleteBtn', '삭제');
        delBtn.addEventListener('click', function () {
          if (!confirm(rtx('reminderDeleteConfirm', '이 기한을 삭제하시겠습니까?'))) return;
          var latest = read();
          var original = latest.items.find(it => it.id === item.id);
          if (JSON.stringify(original) !== JSON.stringify(item)) return problem('reminderConflict');
          if (!save(latest, latest.items.filter(it => it.id !== item.id))) return;
          successEl.hidden = true;
          if (editingId === item.id) resetEditState();
          render();
          typeEl.focus();
        });
        actions.appendChild(delBtn);

        li.appendChild(actions);
        listEl.appendChild(li);
      });
    }
    showBanner();
  }

  function showBanner() {
    if (!banner) return;
    var today = localDay();
    var dismissed = null;
    try { dismissed = localStorage.getItem(DISMISS_KEY); } catch (e) { dismissed = null; }
    if (dismissed === today) { banner.hidden = true; return; }
    var items = read().items.map(function (it) {
      return { it: it, n: daysUntil(it.date) };
    }).filter(function (x) { return x.n >= 0 && x.n <= 30; })
      .sort(function (a, b) { return a.n - b.n; });
    if (items.length === 0) { banner.hidden = true; return; }
    var first = items[0];
    var label = typeLabel(first.it.type);
    var memo = first.it.memo && first.it.showMemo !== false ? ' (' + first.it.memo + ')' : '';
    var dleft = first.n === 0 ? rtx('reminderBannerToday', '오늘이에요') : rtx('reminderBannerDaysLeft', '{days}일 남았어요').replace('{days}', first.n);
    bannerText.textContent = label + memo + ' — ' + dleft + '.';
    banner.hidden = false;
  }

  if (bannerClose) {
    bannerClose.addEventListener('click', function () {
      var today = localDay();
      try { localStorage.setItem(DISMISS_KEY, today); } catch (e) {}
      banner.hidden = true;
    });
  }

  if (cancelEditEl) cancelEditEl.addEventListener('click', resetEditState);
  form.addEventListener('input', function () {
    clearError();
    successEl.hidden = true;
    syncMemo();
  });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    clearError();
    var type = typeEl.value;
    var date = dateEl.value;
    var memo = (memoEl.value || '').trim();
    if (!Object.prototype.hasOwnProperty.call(TYPE_LABELS,type)) return problem('reminderErrType', typeEl);
    if (!window.VisableCalendar.valid(date)) return problem('reminderErrDate', dateEl);
    var snapshot = read();
    if (!snapshot.safe) return problem(snapshot.blocked ? 'reminderErrSave' : 'reminderConflict');
    var items = snapshot.items;
    var original = editingId ? items.find(item => item.id === editingId) : null;
    if (editingId && JSON.stringify(original) !== editingSnapshot) return problem('reminderConflict');
    if (memo !== original?.memo &&
        (memo.length > 40 || /@|(?:\d[\s.+()/-]*){7,}|[a-z]\d{3}[a-z]\d{4}/i.test(memo.normalize('NFKC')))) {
      return problem('reminderNoPersonal',memoEl);
    }
    var update = { type, date, memo, showMemo: !!memo && memoVisibility.checked };
    if (alarmEl.value !== 'default' && MAX_ALARMS.includes(Number(alarmEl.value))) update.alarm = Number(alarmEl.value);
    if (original) {
      items = items.map(function (item) {
        if (item.id !== editingId) return item;
        var entry = Object.assign({}, item, update, {updatedAt: Date.now()});
        if (alarmEl.value === 'default') delete entry.alarm;
        return entry;
      });
    } else {
      items.push(Object.assign({id:uid(),createdAt:Date.now()},update));
    }
    if (!save(snapshot,items)) return;
    resetEditState();
    render();
    successEl.hidden = false;
    clearTimeout(successTimer);
    successTimer = setTimeout(function () { successEl.hidden = true; }, 3500);
  });

  window.addEventListener('storage', function (event) {
    if (event.key === STORAGE_KEY || event.key === null) render();
  });
  window.addEventListener('pageshow', function (event) { if (event.persisted) render(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) showBanner(); });
  window.addEventListener('paradiso-language-applied', function () {
    if (submitEl) submitEl.textContent = editingId ? rtx('reminderUpdateBtn', 'Save changes') : rtx('reminderSubmit', 'Save reminder');
    if (cancelEditEl) cancelEditEl.textContent = rtx('reminderCancelEdit', 'Cancel edit');
    render();
  });
  render();
})();
