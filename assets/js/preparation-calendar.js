// @ts-check
/** @typedef {{id:string, date:string, type:string, memo?:string,alarm?:number}} CalendarItem */
// The profile and its calendar must agree around midnight in the local time zone.
function visableCalendarLocalDay() {
  const now = new Date();
  return [String(now.getFullYear()).padStart(4,'0'), String(now.getMonth()+1).padStart(2,'0'),
    String(now.getDate()).padStart(2,'0')].join('-');
}
/** @param {string} iso */
function validCalendarDay(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso < '0001-01-01' || iso > '9999-12-30') return false;
  const d = new Date(iso+'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === iso;
}
/**
 * @param {(type:string)=>string} typeLabel
 * @param {(key:string, fallback:string)=>string} rtx
 */
function createVisableCalendar(typeLabel, rtx) {
  /** @param {string} date */
  function daysUntil(date) {
    return (Date.parse(date+'T00:00:00Z') - Date.parse(localDay()+'T00:00:00Z')) / 86400000;
  }
  /** @param {number} n */
  function ddayLabel(n) { return n === 0 ? 'D-DAY' : n > 0 ? 'D-' + n : 'D+' + Math.abs(n); }
  // Calendar dates have no time zone. Never convert local midnight to UTC.
  /** @param {string} date */
  function exclusiveEnd(date) {
    var next = new Date(date + 'T00:00:00Z');
    next.setUTCDate(next.getUTCDate() + 1);
    return next.toISOString().slice(0, 10).replace(/-/g, '');
  }
  function localDay() { return visableCalendarLocalDay(); }
  /** @param {string} s */
  function escapeText(s) {
    return s.replace(/([,;\\])/g, '\\$1').replace(/\r\n?|\n/g, '\\n');
  }
  /** RFC 5545 limits a physical line to 75 octets, including continuation
   * spaces. Never divide a multi-byte character between two lines.
   * @param {string} line */
  function fold(line) {
    var bytes = 0, result = '';
    for (const char of line) {
      const point = char.codePointAt(0) || 0;
      const width = point < 128 ? 1 : point < 2048 ? 2 : point < 65536 ? 3 : 4;
      if (bytes + width > 75) { result += '\r\n '; bytes = 1; }
      result += char;
      bytes += width;
    }
    return result;
  }
  /** @param {CalendarItem} item */
  function buildIcs(item) {
    if (!validCalendarDay(item.date) || !/^[a-z0-9_-]{1,128}$/i.test(item.id)) throw new RangeError('Invalid calendar item');
    var d = item.date.replace(/-/g, '');
    var dEnd = exclusiveEnd(item.date);
    var stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    var summary = (typeLabel(item.type) || rtx('reminderFallbackLabel', '기한 알림')) + (item.memo ? ' - ' + item.memo : '');
    summary = escapeText(summary);
    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Paradiso//Deadline Reminder//KO',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:' + item.id + '@paradiso',
      'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + d,
      'DTEND;VALUE=DATE:' + dEnd,
      'SUMMARY:' + summary,
      'DESCRIPTION:' + escapeText(rtx('reminderCalendarDesc', 'Visable 기한 알림'))
    ];
    // Existing tools retain their two original alerts. My Stay's explicit
    // choice is a single offset, with 0 meaning no requested alarm.
    if (item.alarm === undefined) lines.push(
      'BEGIN:VALARM',
      'TRIGGER:-P7D',
      'ACTION:DISPLAY',
      'DESCRIPTION:' + summary + ' ' + escapeText(rtx('reminderBefore7', '(7일 전)')),
      'END:VALARM',
      'BEGIN:VALARM',
      'TRIGGER:-P1D',
      'ACTION:DISPLAY',
      'DESCRIPTION:' + summary + ' ' + escapeText(rtx('reminderBefore1', '(1일 전)')),
      'END:VALARM'
    );
    else if (Number.isInteger(item.alarm) && item.alarm>0 && item.alarm<=90) {
      lines.push('BEGIN:VALARM','TRIGGER:-P'+item.alarm+'D','ACTION:DISPLAY','DESCRIPTION:'+summary,'END:VALARM');
    }
    lines.push('END:VEVENT','END:VCALENDAR');
    return lines.map(fold).join('\r\n') + '\r\n';
  }
  /** @param {CalendarItem} item */
  function downloadIcs(item) {
    var blob = new Blob([buildIcs(item)], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'visable-calendar.ics';
    document.body.appendChild(a);
    try { a.click(); } finally {
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
    }
  }
  /** @param {CalendarItem} item */
  function googleCalUrl(item) {
    if (!validCalendarDay(item.date)) throw new RangeError('Invalid calendar date');
    var d = item.date.replace(/-/g, '');
    var dEnd = exclusiveEnd(item.date);
    // Free text stays out of the URL even if a caller passed a whole item.
    var title = typeLabel(item.type) || rtx('reminderFallbackLabel', '기한 알림');
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE'
      + '&text=' + encodeURIComponent(title)
      + '&dates=' + d + '/' + dEnd
      + '&details=' + encodeURIComponent(rtx('reminderCalendarDesc', 'Visable 기한 알림'));
  }

  return {daysUntil, ddayLabel, localDay, downloadIcs, googleCalUrl, buildIcs, exclusiveEnd};
}
Object.assign(window, {VisableCalendar: {create:createVisableCalendar, valid:validCalendarDay}});
