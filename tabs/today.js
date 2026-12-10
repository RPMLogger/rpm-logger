// four screws like the Calendar's (user, 2026-11-04)
var TD_BOLTS = '<span class="td-bolt" style="left:8px;top:10px"></span><span class="td-bolt" style="left:8px;bottom:10px"></span>' +
  '<span class="td-bolt" style="right:8px;top:10px"></span><span class="td-bolt" style="right:8px;bottom:10px"></span>';
// ─── TABS / TODAY.JS ────────────────────────────────────────────────────────
// Today (2026-10-06): a glance at the day. Today's students in lesson order,
// one under the other: name · Quick look, then their Lessons log and Last HW
// (import.js's _imStudentHtml, no buttons; no Notes since 2026-10-09).
// Everyone loads as soon as the tab opens. Resets by day: a new day starts empty and reads the
// calendar again. One card at a time (2026-10-09): the names in the list at
// the top are buttons; one opens that student's card, another swaps to theirs.
// The reads already ran, so it opens at once.

var _td = { day: null, data: {}, sel: null };   // data: key → { lessons, hw, detail, failed }; sel: the open card's key

function _tdYmd() {
  var d = new Date(), m = d.getMonth() + 1, dd = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (dd < 10 ? '0' + dd : dd);
}

// Loading inside the Glance plate, so it is the plate's width from the start (user, 2026-11-16: it came out wider, then shrank).
var _TD_LOADING = '<div class="td-wk-box td-plate"><div class="empty-state rpm-loading">Loading</div></div>';
function initTodayTab() {
  _imIn = 'today';
  var day = _tdYmd();
  if (_td.day !== day) _td = { day: day, data: {}, sel: null };
  var body = document.getElementById('todayBody');
  // The calendar read (fetchWeekStudents) is from an earlier day: read it again.
  if (window._weekFetchedDay && window._weekFetchedDay !== day) {
    body.innerHTML = _TD_LOADING;
    var url = getScriptUrl(); if (url) fetchWeekStudents(url);
    return;
  }
  if (!window._weekFetchedDay) { body.innerHTML = _TD_LOADING; return; }
  _tdRender();
  _tdHolCheck();   // the holiday reminder window, once a day
}

// fetchWeekStudents (core/api.js) calls this once today's students are in.
function _tdWeekReady() {
  var p = document.getElementById('tab-home');   // Glance lives in Home (2026-11-24)
  if (p && p.classList.contains('active')) initTodayTab();
  // Import's card list puts today's students first: redraw it once the week is read.
  var ip = document.getElementById('tab-import');
  if (ip && ip.classList.contains('active') && !_imOpen && _imRoster) _imRenderCards();
}

// One colour for every Today card (2026-10-09, was one per student): red on
// the card's edge, the name, and its badge in the list at the top.
var TD_COLOR = 'oklch(0.5 0.15 29)';
function _tdColor() { return TD_COLOR; }

function _tdTime(iso) {
  var m = String(iso || '').match(/T(\d{2}):(\d{2})/);
  if (!m) return '';
  var h = parseInt(m[1], 10);
  return ((h % 12) || 12) + ':' + m[2] + ' ' + (h >= 12 ? 'PM' : 'AM');
}

// Today and This Week on ONE plate, side by side with a divider between (user, 2026-11-16; were two stacked boxes).
function _tdPlate(today) {
  // The tab is "Glance" now (user, 2026-11-16): GLANCE the red title, today's date page its icon; Today and
  // This Week are subtitles in the columns, no icons.
  var now = new Date();
  return '<div class="td-wk-box td-plate">' + TD_BOLTS + '' +   // no title line: the dates sit beside Today and This Week (user, 2026-11-24)
    '<div class="td-day-cal"><div class="td-hol-mo">' + MONTHS[now.getMonth()] + '</div><div class="td-hol-dd">' + now.getDate() + '</div></div>' +
    '<hr class="divider td-glance-rule">' +   // full-length line under the icon, over both columns (user, 2026-11-16)
    '<div class="td-cols">' + today + '<div class="td-col-div"></div>' + _tdWeekSection() + '</div></div>';
}

function _tdRender() {
  var body = document.getElementById('todayBody');
  if (!body) return;
  var list = todayStudents || [];
  var now = new Date();
  // Today's top part in a box like This Week's under it (user, 2026-10-24): title, calendar, count, list.
  var head = '<div class="td-col td-today-box"><div class="td-sub"><span>Today</span>' +   // a subtitle, no date page: that's Glance's icon now (user, 2026-11-16)
    '<span class="td-top-btns"><button class="link-btn opens-window" onclick="_tdAllOpen()" data-tip="Opens a window.\nToday\'s students: last lesson,\nlast HW and its folders.">Combined</button>' +   // All, left of No show (user, 2026-11-01)
    '</span></div>';   // Zoom + No show moved to the Text templates tab (user, 2026-11-05)
  // A day off (2026-10-08): the resting figure over the line (om-82).
  // A day off: just "0 students", like an empty week (user, 2026-11-24; was the resting figure + "No lessons today!").
  if (!list.length) { body.innerHTML = _tdPlate(head + '<div class="db-cx-head im-sec-head td-count"><label class="field-label db-cx-t">0 students</label></div>' +
    '<hr class="divider td-rule td-rule-top"></div>'); return; }   // "0 students" is enough, no line under it (user, 2026-11-24)
  // At the top (2026-10-06): how many, and a mini list of times + names; a
  // name jumps to its card.
  var mini = '<div class="db-cx-head im-sec-head td-count"><label class="field-label db-cx-t">' + list.length + (list.length === 1 ? ' student' : ' students') + '</label></div>' +
    '<hr class="divider td-rule td-rule-top">' +
    '<div class="db-panel im-list td-mini">' + list.map(function (s, i) {
      // The name in the portal's link-button look, a plain tag since 2026-11-01 (was a button opening its card, 2026-10-09).
      return '<div class="td-mini-row">' +
        '<span class="td-mini-t">' + _tdTime(s.eventDate) + '</span><span class="link-btn td-mini-b td-mini-tag">' + inqEsc(s.name) + '</span></div>';   // a plain name tag, not a button (user, 2026-11-01): All shows their lesson and HW
    }).join('') + '</div></div>';   // the box ends after the list; the open card goes under it
  body.innerHTML = _tdPlate(head + mini);   // the amp went (user, 2026-11-16)   // the Quick look card window is gone: nothing opened it since 2026-11-01 (user, 2026-11-10)
  _imFixTips(body);
  if (typeof _imHhFadeAll === 'function') _imHhFadeAll(body);   // edge fades on the scrolling boxes (2026-12-07)
}

// ── All (user, 2026-11-01) ──────────────────────────────────────────────────
// Today's students in one window, at a glance (user, 2026-11-01; was every student): last lesson, last HW and its
// folder names only. One read of HW Tracking (getHwLog, no filter = every row)
// and each student's last lesson (getPastLessons count=1; was the last 4, user 2026-11-01), six at a time so
// Google isn't hit by all of them at once. Boxes fill in as answers come.
// A name opens that student's lesson log on the Students tab.
// The magnifier on a window too (user, 2026-11-01): the header's is under the window's dark.
// Today's All and the Lessons tab's Last lesson & HW window (user, 2026-11-04).
function _tdMagBtn(w) {
  w.querySelector('.settings-close').insertAdjacentHTML('beforebegin', '<button class="win-mag' + (_magOn ? ' on' : '') + '" data-mag onclick="magToggle()" aria-label="Magnifier" data-tip="Instant.\nMagnifier: rest the pointer on longer text\nfor half a second to see it bigger." data-tip-left><span class="hdr-mag-i"></span></button>');
}
var _tdAll = null;   // { lessons: key → [..] | 'fail', hw: key → row, hwIn }

function _tdAllOpen() {
  var w = _stWin('tdAllWin', 'Today', 'Last lesson & HW', null, '<div id="tdAllBody"><div class="empty-state rpm-loading">Loading</div></div>');
  w.querySelector('.st-win').classList.add('td-all-win');
  _tdMagBtn(w);
  var url = getScriptUrl(), all = _tdAll = { lessons: {}, hw: {}, hwIn: false };
  function go() {
    if (_tdAll !== all) return;
    _tdAllRender();
    fetch(url + '?action=getHwLog')
      .then(function (r) { return r.json(); })
      .then(function (d) {
        // Rows come newest first: the first with HW text, files or links is the last HW.
        (d.success ? d.rows || [] : []).forEach(function (x) {
          var k = _imKey(x.student);
          if (all.hw[k] || !(x.text || (x.files || []).length || (x.links || []).length)) return;
          all.hw[k] = x;
        });
      })
      .catch(function () {})
      .then(function () { all.hwIn = true; if (_tdAll === all) _tdAllRender(); });
    var queue = _tdAllNames();
    function next() {
      var n = queue.shift();
      if (!n || _tdAll !== all || !document.getElementById('tdAllWin')) return;
      fetch(url + '?action=getPastLessons&count=1&studentName=' + encodeURIComponent(n))
        .then(function (r) { return r.json(); })
        .then(function (d) { all.lessons[_imKey(n)] = d.success ? d.lessons || [] : 'fail'; })
        .catch(function () { all.lessons[_imKey(n)] = 'fail'; })
        .then(function () { if (_tdAll === all) { _tdAllRender(); next(); } });
    }
    for (var i = 0; i < 6; i++) next();
  }
  go();
}
// Today's students, in lesson-time order.
function _tdAllNames() { return (todayStudents || []).map(function (s) { return s.name; }); }

// Folder names only, never files (user, 2026-11-01): "HW - OCT 30", then the
// folders inside it, in the Students page's folder look (_dbDetailsFilesHtml).
function _tdAllFolders(paths) {
  // Under a Material sent title, the lesson folders inside the top "HW - OCT 25" folder,
  // one under another, not indented (user, 2026-11-02); files straight in the top
  // folder (no lesson folders) show nothing, no title either (user, 2026-11-02).
  var subs = [];
  paths.forEach(function (x) {
    var p = String(x).split('/'); p.pop();   // the file's name off
    if (!p.length) return;
    if (p[1] && subs.indexOf(p[1]) < 0) subs.push(p[1]);
  });
  if (!subs.length) return '';
  var list = subs.sort(function (a, b) { return a.localeCompare(b, undefined, { numeric: true }); });
  return '<div class="td-all-h td-all-mat"><span class="td-all-lbl">Material sent</span></div><div class="im-hw-files"><span class="db-group">' + list.map(function (n) {
    return '<span class="db-file db-dir">' + DB_FOLDER_GLYPH + '<span style="text-transform:uppercase">' + inqEsc(n) + '</span></span>';
  }).join('') + '</span></div>';
}

// As written, one paragraph (user, 2026-11-08; was a bullet per comma part since 2026-11-02):
// the sheet joins lines with commas, so a comma typed inside a line split it wrongly.
function _tdAllText(t) {
  t = String(t || '').trim();
  return '<div class="td-all-para">' + inqEsc(t.charAt(0).toUpperCase() + t.slice(1)) + '</div>';
}
// One line per comma part, each starting with a capital (user, 2026-11-02). Not used since 2026-11-08.
function _tdAllLines(t) {
  return String(t).split(',').map(function (x) { return x.trim(); }).filter(Boolean)
    .map(function (x) { return '<div class="td-all-li">' + inqEsc(x.charAt(0).toUpperCase() + x.slice(1)) + '</div>'; }).join('');   // each line with a dash in front (user, 2026-11-05)
}

function _tdAllPick(name) {
  var w = document.getElementById('tdAllWin');
  if (w) w.remove();
  switchTab('import');
  _imOpenStudent(name);
}

function _tdAllRender() {
  var box = document.getElementById('tdAllBody');
  if (!box || !_tdAll) return;
  var a = _tdAll, wait = '<div class="im-none rpm-loading is-inline">Loading</div>';
  var day = function (ymd) { var p = String(ymd).split('-'); return MONTHS[parseInt(p[1], 10) - 1] + ' ' + parseInt(p[2], 10); };
  box.innerHTML = !_tdAllNames().length ? '<div class="empty-state">No lessons today!</div>' : _tdAllNames().map(function (n) {
    var k = _imKey(n);
    return _tdAllOneHtml(n, a.lessons[k], a.hw[k], a.hwIn);
  }).join('');   // no line between students, just room (user, 2026-11-01)
}

// One student's box: ls = their lessons (newest first), undefined while loading, or 'fail';
// hw = their last HW row; hwIn = the HW read is done. o.noName: no name button (the
// Lessons tab's first look, 2026-11-02, has the name in its title).
function _tdAllOneHtml(n, ls, hw, hwIn, o) {
  o = o || {};
  var a = { hwIn: hwIn }, wait = '<div class="im-none rpm-loading is-inline">Loading</div>';
  var day = function (ymd) { var p = String(ymd).split('-'); return MONTHS[parseInt(p[1], 10) - 1] + ' ' + parseInt(p[2], 10); };
  // One box per student (user, 2026-11-01): Lesson, then HW (no line between, user); one date top right
  // (the HW's own date only when it's another day); titles in the field-label font.
  var l = ls && ls !== 'fail' && ls[0];
  var lm = l && String(l.date || '').replace(/\//g, '').trim().match(/^([A-Za-z]{3})\s*(\d{1,2})$/);
  var lDay = l ? (lm ? lm[1] + ' ' + parseInt(lm[2], 10) : l.date || '') : '';
  var t = l ? _imNoTeacher(l.subject) : '', note = l ? _imTeacherOf(l.subject) : '';
  var lesson = ls === undefined ? wait : ls === 'fail' ? '<div class="im-none">Could not read</div>' : !l ? '<div class="im-none">None</div>' :
    '<div class="td-all-txt">' + (t ? _tdAllText(t) : '—') + '</div>';
  var files = hw && (hw.files || []).length, hDay = hw ? day(hw.date) : '';
  var hwHtml = !a.hwIn ? wait : !hw ? '<div class="im-none">None</div>' :
    (hw.text ? '<div class="td-all-txt">' + _tdAllText(hw.text) + '</div>' : '') +
    (hw.links || []).map(function (x) { return '<div class="im-hw-link"><span>' + (x.kind === 'Video' ? 'Video lesson' : 'Link') + '</span><a href="' + inqEsc(x.url) + '" target="_blank" rel="noopener">' + inqEsc(x.url) + '</a></div>'; }).join('') +
    (files ? _tdAllFolders(hw.files) : '');
  var head = function (label, d) { return '<div class="td-all-h"><span class="td-all-lbl">' + label + (d ? ' - ' + inqEsc(d) : '') + '</span></div>'; };   // the date beside the label, "LESSON - OCT 22" (user, 2026-11-05; was on the right)
  // The name as Today's name button (user, 2026-11-01: kept over a title), opening their
  // lesson log; the other windows' darker box with the grey edge under it (No show's).
  return '<div class="td-all-one">' +
    (o.noName ? '' : '<button class="link-btn td-mini-b td-all-name" onclick="_tdAllPick(' + _auEsc(JSON.stringify(n)) + ')" data-tip="Opens a tab.\nEvery lesson logged for ' + _auEsc(n) + '.">' + inqEsc(n) + '</button>') +
    '<div class="ts-thread tv-rv-thread rv-thread td-all-box">' +
      head('Lesson', lDay) + lesson +
      // The teacher note, for me only (user, 2026-11-08): never in the email.
      (note ? head('Notes to teacher', '') + '<div class="td-all-txt td-all-teach">' + _tdAllText(note) + '</div>' : '') +
      head('HW given', hDay && hDay !== lDay ? hDay : '') + hwHtml +
    '</div>' +
  '</div>';
}

// ── No show text (user, 2026-10-26) ─────────────────────────────────────────
// For a student who can't make it, usually said before the lesson: texts to
// copy and send from Messages. They live in "No Show Texts" (Counter sheet);
// these three are the starting ones until it answers. An edit is kept only on
// Save; Copy saves nothing, and closing drops an unsaved edit.
var TD_NS_TEXTS = [
  "Hi! Sorry you can't make it today.",
  "This could be a good time to review the older material and improve it, or just play anything you enjoy. Just doing that, you will still improve.",
  "Lesson policies are what keep the studio running, so thank you for understanding!"
];
function _tdNsOpen() {
  // The Reviews tab's text template look: the blue bubble, editable, Save + Use on the right.
  _tdNsName = '';
  _stWin('tdNsWin', 'No show', 'Text templates', COMMS_TEXT_ICON,
    _ttPickHtml('ns', function (n) { _tdNsName = n; var b = document.getElementById('tdNsList'); if (b) b.innerHTML = _tdNsHtml(); }) +   // student picker (2026-11-05): "Hi Student!" until picked
    '<div id="tdNsList">' + _tdNsHtml() + '</div>');
  fetch(getScriptUrl() + '?action=getNsTexts')
    .then(function (x) { return x.json(); })
    .then(function (res) {
      if (!res || !res.success || !res.texts || !res.texts.length) return;
      TD_NS_TEXTS = res.texts;
      var box = document.getElementById('tdNsList');
      if (box) box.innerHTML = _tdNsHtml();
    })
    .catch(function () {});   // the starting texts stay
}
var _tdNsName = '';
function _tdNsNamed(t) {   // "Hi!" -> "Hi Student!", "Hi Siena!" once picked; Save takes the name back out
  return t.replace(/^(Hi|Hey|Hello)([!,])/i, '$1 ' + _ttFirst(_tdNsName) + '$2');
}
function _tdNsHtml() {
  return TD_NS_TEXTS.map(function (t, i) {
    t = _tdNsNamed(t);
    return '<div class="en-tpl">' +
      '<div class="en-tpl-top"><span class="field-label">Template ' + (i + 1) + '</span></div>' +
      '<div class="ts-thread tv-rv-thread rv-thread"><div id="tdNsText' + i + '" class="ts-bub tv-rv-bub rv-bub" contenteditable="plaintext-only" spellcheck="false">' + inqEsc(t) + '</div></div>' +
      '<div class="en-tpl-foot"><span class="en-tpl-btns">' +
        '<button class="link-btn" id="tdNsSave' + i + '" onclick="_tdNsSave(' + i + ')" data-tip="Instant.\nSaves this text to No Show Texts (Counter sheet).">Save</button>' +
        _ttUseBtn('tdNsText' + i, 'ns') + '</span></div>' +   // Use: into the Comms text box (was Copy for Messages, 2026-11-05)
    '</div>';
  }).join('');
}
function _tdNsSave(i) {
  var el = document.getElementById('tdNsText' + i), btn = document.getElementById('tdNsSave' + i);
  var win = document.querySelector('#tdNsWin .st-win');
  if (!el || !btn) return;
  var text = el.innerText.replace(/\n+$/, '');
  var f = _ttFirst(_tdNsName);
  text = text.replace(new RegExp('^(Hi|Hey|Hello) ' + f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([!,])', 'i'), '$1$2');   // saved without the picked name
  rpmBusy(win, btn, true, 'Saving');
  fetch(getScriptUrl() + '?action=saveNsText&i=' + i + '&text=' + encodeURIComponent(text))
    .then(function (x) { return x.json(); })
    .then(function (res) {
      if (!res || !res.success) throw new Error(res && res.message || 'Not saved');
      TD_NS_TEXTS[i] = text;
      rpmBusy(win, btn, false);
      btn.textContent = 'Saved';
      setTimeout(function () { btn.textContent = 'Save'; }, 1600);
    })
    .catch(function (e) {
      rpmBusy(win, btn, false);
      rpmAlert({ title: 'Not saved', message: String(e && e.message || e) });
    });
}

// ── Zoom lesson text (user, 2026-11-04) ─────────────────────────────────────
// Pick a student, get the Zoom instructions text (PDF link, big screen, audio,
// the lesson room link, see you, wait up to 5 minutes) to copy into Messages.
// Opened from Comms ▸ Templates; pick the student in the window (2026-11-05). Edit freely; nothing is saved.
var ZM_PDF = 'https://drive.google.com/file/d/1mPU8jM5O71GV7GBV4_Li97KkFRxefDgX/view?usp=sharing';   // the Drive copy (user, 2026-11-21; was GitHub)
var ZM_LINK = 'https://us02web.zoom.us/j/3404335872';
var _zmName = '', _zmTime = '';
function _tdZmOpen() {
  _zmName = ''; _zmTime = '';
  var w = _stWin('tdZmWin', 'Zoom lesson', 'Text templates', COMMS_TEXT_ICON,
    _ttPickHtml('zm', function (n, t) { _zmName = n; _zmTime = t; _tdZmShow(); }) + '<div id="tdZmOut"></div>');   // student picker (2026-11-05): "Hi Student!" until picked
  _tdZmShow();
  return w;
}
function _tdZmText() {   // the user's wording (2026-11-05)
  var first = _ttFirst(_zmName);
  return 'Hi ' + first + '!\n\n' +
    'Please check this quick guide for audio and video settings:\n\n' + ZM_PDF + '\n\n' +
    'The most important things:\n\n' +
    '• Please use a larger screen (laptop, desktop, or tablet—not a phone).\n' +
    '• Please make sure your audio settings are configured as shown in the PDF.\n\n' +
    'Zoom link: ' + ZM_LINK + '\n\n' +
    'See you ' + (_zmTime ? 'at ' + _zmTime : 'soon') + '!\n\n' +
    '(Please allow up to 5 minutes in case I\'m still finishing up with my previous lesson.)';
}
function _tdZmShow() {
  var out = document.getElementById('tdZmOut');
  if (!out) return;
  out.innerHTML = '<div class="en-tpl">' +
    '<div class="ts-thread tv-rv-thread rv-thread"><div id="tdZmText" class="ts-bub tv-rv-bub rv-bub" contenteditable="plaintext-only" spellcheck="false" style="white-space:pre-wrap">' + inqEsc(_tdZmText()) + '</div></div>' +
    '<div class="en-tpl-foot"><span class="en-tpl-btns">' + _ttUseBtn('tdZmText', 'zm') + '</span></div></div>';
}

// ── This Week (2026-10-09 a window, was its own Week tab; 2026-10-24 a box under Today's, the Week button gone) ──
// This week's lessons, Mon–Sun, read-only: one group per day (a day off: one line, a dash for its date), time + name like
// the list at the top of Today. Every day looks the same (no dimming: Today is the tab for today).
function _tdWeekSection() {
  var w = _tdWeekHtml();
  return '<div class="td-col td-week-col"><div class="td-sub"><span>This Week</span>' +
    // Next week (user, 2026-11-19): the Calendar rack's Analyze window, next week's warnings
    '<span class="td-top-btns"><button class="link-btn opens-window" onclick="_calAnalyze()" data-tip="Opens a window.\nNext week\'s warnings, suggestions only.">Next week</button></span></div>' +   // a subtitle, no calendar icon; its dates moved beside GLANCE (user, 2026-11-16)
    w.body + '</div>';
}
function _tdWeekHtml() {
  var list = (typeof weekStudents !== 'undefined' && weekStudents) || [];
  var DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
  var now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var mon = new Date(today); mon.setDate(today.getDate() - (today.getDay() + 6) % 7);
  var sun = new Date(mon); sun.setDate(mon.getDate() + 6);
  function md(d) { return MONTHS[d.getMonth()] + ' ' + d.getDate(); }
  // How many, like Today's "3 students" (the weekly · biweekly line went with the window, 2026-10-24).
  var body = '<div class="db-cx-head im-sec-head td-wk-head"><label class="field-label db-cx-t">' + list.length + (list.length === 1 ? ' student' : ' students') + '</label></div>' +
    '<hr class="divider td-wk-rule">';
  // The calendar read isn't in yet: say so, don't claim an empty week.
  if (!window._weekFetchedDay) body = '<div class="empty-state rpm-loading">Loading</div>';
  // an empty week: "0 students" is enough (user, 2026-11-24; was "No lessons this week")
  DAYS.forEach(function (day, i) {
    var rows = list.filter(function (s) { return s.dayOfWeek === day; });
    if (!list.length) return;
    var d = new Date(mon); d.setDate(mon.getDate() + i);
    body += '<div class="td-wk-day"><label class="field-label"><span class="td-wk-dn">' + day.slice(0, 3) + '</span>' +   // short day (MON), the date in the names' column
      // A day off keeps its date; the dash sits in a lesson row, where a student would be (user, 2026-11-24; was in the date's place).
      '<span class="td-wk-date">' + md(d) + '</span></label>' +
      (rows.length ? rows.map(function (s) {
        return '<div class="td-mini-row"><span class="td-mini-t">' + _tdTime(s.eventDate) + '</span><span class="td-wk-name">' + inqEsc(s.name) + '</span></div>';
      }).join('') : '<div class="td-mini-row"><span class="td-mini-t"></span><span class="td-wk-name td-wk-none">—</span></div>') + '</div>';
  });
  return { body: body, sub: md(mon) + ' – ' + md(sun) };
}

// ── Holiday reminder (2026-10-24) ──
// While a holiday from the Holidays tab (tabs/holidays.js; real dates only, not the "~" school guesses) is
// TD_HOL_DAYS away or less, a plain warning pop-up (rpmAlert) shows over Today, once a day (user, 2026-10-24;
// was a box between Today and This Week, then a portal window): per holiday "Halloween coming up in 7 days" with its date under it, and under that that day's
// lessons from the Calendar tab's week read (getCalendarWeek), so students can be asked ahead.
var TD_HOL_DAYS = 15;   // starts 15 days ahead and counts down each day (user, 2026-10-24)
var _tdHolDay = null;   // the day the reminder was last read for (one read + one pop-up a day)
var TD_MINE_DAYS = 7;   // your own calendar events from 7 days ahead (user, 2026-12-10)

// The pop-up has three parts (user, 2026-12-10): COMING UP (your Doctors / Personal / Gigs events, next
// TD_MINE_DAYS days), NEXT WEEK (the Calendar tab's Analyze warnings not marked Known) and HOLIDAYS.
// All three are read together; the pop-up opens if any has something to say.
function _tdHolCheck() {
  var day = _tdYmd();
  if (_tdHolDay === day) return;
  _tdHolDay = day;
  try { if (localStorage.getItem('tdHolShown') === day) return; } catch (e) {}
  var near = typeof _holUpcoming === 'function' ? _tdHolNear() : [];
  Promise.all([
    near.length ? new Promise(function (res) { _tdHolLoad(near, res); }) : [],
    _tdMineLoad(),
    _tdAzLoad()
  ]).then(function (r) {
    if (_tdYmd() !== day) return;
    var hol = r[0], mine = r[1], az = r[2];
    // nothing real to say → no pop-up (a read that failed alone doesn't open it; it shows inside when it opens)
    if (!hol.length && !(mine && mine.length) && !(az && !az.error && _tdAzOpenItems(az).length)) return;
    _tdHolOpen(hol, mine, az);
    try { localStorage.setItem('tdHolShown', day); } catch (e) {}
  });
}

// Your own events (Doctors, Personal, Gigs) from today to TD_MINE_DAYS ahead → sorted list, or null if unread.
function _tdMineLoad() {
  var url = getScriptUrl();
  if (!url || typeof _calMonday !== 'function') return Promise.resolve(null);
  var now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  var from = _tdHolYmd(today), to = _tdHolYmd(new Date(today.getFullYear(), today.getMonth(), today.getDate() + TD_MINE_DAYS));
  var mons = [_calMonday(0), _calMonday(1)];
  if (_tdHolYmd(_calAddDays(mons[1], 7)) <= to) mons.push(_calMonday(2));
  return Promise.all(mons.map(function (m) {
    return fetch(url + '?action=getOtherCalendarsWeek&weekStart=' + _tdHolYmd(m) + '&cals=doctors,personal,gigs')
      .then(function (r) { return r.json(); });
  })).then(function (rs) {
    if (rs.some(function (r) { return !r.success; })) return null;
    return [].concat.apply([], rs.map(function (r) { return r.events || []; }))
      .filter(function (e) { return e.date >= from && e.date <= to; })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.startMin - b.startMin; });
  }).catch(function () { return null; });
}

// Next week's Analyze result (tabs/calendar.js), or null if the Calendar tab's code isn't there.
function _tdAzLoad() {
  if (typeof _calAzLoad !== 'function') return Promise.resolve(null);
  return new Promise(function (res) { _calAzLoad(res); });
}
function _tdAzOpenItems(az) {
  var known = _calAzKnown();
  return az.items.filter(function (it) { return !known[it.id]; });
}

function _tdHolNear() {
  var now = new Date(), lim = new Date(now.getFullYear(), now.getMonth(), now.getDate() + TD_HOL_DAYS + 1);
  var muted = _tdHolMuted(), all = _holUpcoming().filter(function (e) { return !e.i.approx && !muted[_tdHolKey(e)]; });
  var near = all.filter(function (e) { return e.d < lim; });
  // A holiday inside one that's already warning shows with it (Thanksgiving inside Derin's break, user 2026-11-08).
  var end = near.reduce(function (m, e) { return e.last > m ? e.last : m; }, new Date(0));
  return all.filter(function (e) { return e.d < lim || e.d <= end; });
}

// Personal days and Derin's school don't affect students: no lessons under them (user, 2026-11-08).
function _tdHolPersonal(e) { return e.g && (e.g.tag === 'personal' || e.g.tag === 'Derin'); }

// "Don't warn about it again" silences that holiday for this date only; next year it warns again.
function _tdHolKey(e) { return e.i.n + '|' + _tdHolYmd(e.d); }
function _tdHolMuted() { try { return JSON.parse(localStorage.getItem('tdHolMuted') || '{}'); } catch (e) { return {}; } }
function _tdHolMute(list) {
  var m = _tdHolMuted();
  list.forEach(function (e) { m[_tdHolKey(e)] = 1; });
  try { localStorage.setItem('tdHolMuted', JSON.stringify(m)); } catch (e) {}
}

function _tdHolYmd(d) {
  var m = d.getMonth() + 1, dd = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (dd < 10 ? '0' + dd : dd);
}

// Each holiday's days → the Mondays of their weeks → one getCalendarWeek read per week → cb(items).
function _tdHolLoad(near, cb) {
  var url = getScriptUrl(), weeks = {};
  near.forEach(function (e) {
    if (_tdHolPersonal(e)) return;
    for (var d = new Date(e.d); d <= e.last; d.setDate(d.getDate() + 1)) {
      var mon = new Date(d); mon.setDate(d.getDate() - (d.getDay() + 6) % 7);
      weeks[_tdHolYmd(mon)] = 1;
    }
  });
  function done(events) {
    cb(near.map(function (e) {
      if (_tdHolPersonal(e)) return { e: e, lessons: [] };
      if (!events) return { e: e, lessons: null };
      var from = _tdHolYmd(e.d), to = _tdHolYmd(e.last);
      return { e: e, lessons: events.filter(function (ev) { return ev.date >= from && ev.date <= to && isReal(ev.title); })
                                     .sort(function (a, b) { return a.startMs - b.startMs; }) };
    }));
  }
  if (!url) { done(null); return; }
  Promise.all(Object.keys(weeks).map(function (mon) {
    return fetch(url + '?action=getCalendarWeek&weekStart=' + mon).then(function (r) { return r.json(); })
      .then(function (d) { if (!d.success) throw new Error(d.message); return d.events || []; });
  })).then(function (lists) { done([].concat.apply([], lists)); }).catch(function () { done(null); });
}

// The Today pop-up: COMING UP, NEXT WEEK, HOLIDAYS (user, 2026-12-10; holidays only before).
// hol = [{ e, lessons }], mine = your events or null (unread), az = Analyze result or null.
function _tdHolOpen(items, mine, az) {
  var now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  function md(d) { return MONTHS[d.getMonth()] + ' ' + d.getDate(); }
  function hm(min) { var h = Math.floor(min / 60), m = min % 60; return ((h % 12) || 12) + ':' + (m < 10 ? '0' + m : m) + ' ' + (h >= 12 ? 'PM' : 'AM'); }
  function ymdD(s) { return new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)); }
  function awayTxt(d) { var a = Math.round((d - today) / 86400000); return a <= 0 ? 'today' : a === 1 ? 'tomorrow' : 'in ' + a + ' days'; }
  function dayLbl(d) { return HOL_DAYS[d.getDay()] + ' ' + md(d); }   // "Tue Dec 15"
  function sec(t, sub, body) { return "<div class='td-day-sec'><div class='td-day-h'>" + t + (sub ? "<span> · " + sub + "</span>" : "") + "</div>" + body + "</div>"; }
  var html = '';

  // 1. COMING UP: your own calendars. A title "Dentist - place · phone · 48h notice…" splits into lines,
  // the cancel / notice part in amber (user, 2026-12-10).
  var CAL = { doctors: 'Doctors', personal: 'Personal', gigs: 'Gigs' };
  if (mine === null || mine.length) {
    html += sec('Coming up', 'your calendars, next ' + TD_MINE_DAYS + ' days', mine === null ? "<div class='td-hol-l'>Could not read your calendars</div>" :
      mine.map(function (e) {
        var d = ymdD(e.date), t = String(e.title || '(no title)'), k = t.indexOf(' - ');
        var head = k > 0 ? t.slice(0, k) : t, rest = k > 0 ? t.slice(k + 3).split(' · ') : [];
        return "<div class='td-day-row'><b>" + dayLbl(d) + "</b><span><span class='td-day-tag'>" + (CAL[e.calType] || e.calType) + "</span>" +
          "<em>" + inqEsc(head) + "</em> – <i>" + (e.allDay ? 'all day' : hm(e.startMin)) + "</i>" +
          rest.map(function (p) { return "<span class='td-day-sub" + (/notice|cancel|resched/i.test(p) ? " td-day-warn" : "") + "'>" + inqEsc(p) + "</span>"; }).join('') +
          "</span><i>" + awayTxt(d) + "</i></div>";
      }).join(''));
  }

  // 2. NEXT WEEK: the Analyze warnings not marked Known; Known here marks it in Analyze too.
  if (az) {
    var mon = _calMonday(1), sun = _calAddDays(mon, 6), body;
    if (az.error) body = "<div class='td-hol-l'>" + inqEsc(az.error) + "</div>";
    else {
      var open = _tdAzOpenItems(az);
      body = !open.length ? "<div class='td-hol-l'>All clear for next week</div>" :
        CAL_AZ_RULES.map(function (r) {
          var rows = open.filter(function (it) { return it.rule === r[0]; });
          if (!rows.length) return '';
          return "<div class='td-day-rule'>" + r[1] + "</div>" + rows.map(function (it) {
            return "<div class='td-day-row'><b>" + dayLbl(ymdD(it.date)) + "</b><span>" + it.text + "</span>" +
              "<button class='link-btn td-day-known' data-id='" + inqEsc(it.id) + "' data-tip='Instant.\nHides this warning: you know about it.'>Known</button></div>";
          }).join('');
        }).join('');
      body += "<div class='td-day-foot'><button class='link-btn td-day-open'>Open Next week</button></div>";
    }
    html += sec('Next week', md(mon) + ' – ' + md(sun), body);
  }

  // 3. HOLIDAYS: per holiday its date in red caps, "Halloween coming up in 7 days", that day's lessons, and
  // "Don't warn anymore" (silences that holiday for this date).
  if (items.length) {
    html += sec('Holidays', 'next ' + TD_HOL_DAYS + ' days', items.map(function (x, n) {
      var e = x.e, multi = e.last > e.d;
      var away = Math.round((e.d - today) / 86400000);
      var name = (e.g && e.g.tag === 'Derin' ? 'Derin has ' : '') + '<span class="td-hol-n">' + e.i.n + '</span>';   // "Derin has Thanksgiving Break coming up…" (user, 2026-11-08)
      var line = away <= 0 ? name + ' is today' : name + ' coming up ' + (away === 1 ? 'tomorrow' : 'in ' + away + ' days');
      line = '<span class="td-hol-n td-hol-date">' + md(e.d) + (multi ? '–' + (e.last.getMonth() === e.d.getMonth() ? e.last.getDate() : md(e.last)) : '') + '</span><br>' + line;   // NOV 23–27 in red, the text under it (user, 2026-11-10)
      var lessons = x.lessons === null ? '<div class="td-hol-l">Could not read the calendar</div>'
        : x.lessons.map(function (ev) {
            var d = new Date(ev.startMs);
            return '<div class="td-hol-l">' + (multi ? HOL_DAYS[d.getDay()] + ' ' : '') + hm(ev.startMin) + '  ' + inqEsc(ev.title) + '</div>';
          }).join('');
      return '<div class="td-hol-one"><div class="td-hol-line">' + line + '</div>' +
        lessons + '<button class="link-btn td-hol-mute" data-n="' + n + '">Don\'t warn anymore</button></div>';
    }).join(''));
  }

  // The portal's alert box; ✕, Escape or a click outside closes it until tomorrow. Header TODAY · Dec 10.
  rpmAlert({ title: 'Today', message: ' ', confirmLabel: 'OK', className: 'td-hol-dlg' });
  var box = document.querySelector('.rpm-dlg.td-hol-dlg');
  if (!box) return;
  box.querySelector('.rpm-dlg-msg').innerHTML = html;   // the alert only takes text; the sections go in after
  var ttl = box.querySelector('.rpm-dlg-title');
  if (ttl) ttl.innerHTML = 'Today<span class="td-hol-ttl-d"> · ' + md(today) + '</span>';
  var btn = box.querySelector('.rpm-dlg-btn');
  if (btn) btn.blur();   // the bottom button is hidden (CSS); unfocused so a stray Enter doesn't press it
  function gone(row) {   // a row out; an empty section goes; nothing left closes the pop-up
    var s = row.closest('.td-day-sec');
    row.remove();
    if (s && !s.querySelector('.td-day-row, .td-hol-one, .td-hol-l')) s.remove();
    if (!box.querySelector('.td-day-sec')) { var x = box.querySelector('.rpm-dlg-x'); if (x) x.click(); }
  }
  box.querySelectorAll('.td-hol-mute').forEach(function (b) {
    b.onclick = function () { _tdHolMute([items[+b.dataset.n].e]); gone(b.closest('.td-hol-one')); };
  });
  box.querySelectorAll('.td-day-known').forEach(function (b) {
    b.onclick = function () {
      _calAzSetKnown(b.dataset.id, true);
      var row = b.closest('.td-day-row'), rule = row.previousElementSibling;
      var last = rule && rule.classList.contains('td-day-rule') && (!row.nextElementSibling || !row.nextElementSibling.classList.contains('td-day-row'));
      if (last) rule.remove();   // its rule heading goes with its last row
      gone(row);
    };
  });
  var o = box.querySelector('.td-day-open');
  if (o) o.onclick = function () { var x = box.querySelector('.rpm-dlg-x'); if (x) x.click(); _calAnalyze(); };
}
