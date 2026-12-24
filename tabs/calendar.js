// ─── TABS / CALENDAR.JS ─────────────────────────────────────────────────────
// Own week grid over the three RPM calendars (Weekly / Biweekly / Trial).
// Mon–Sun columns, 10:30 AM – 9:30 PM rows. Drag a lesson to a new day/hour,
// or click it → Home's Reschedule / Skip popups from tabs/student.js
// (2026-10-05: a drag used to move straight through moveCalendarEvent_ with
// no log; now it goes through Reschedule, so Reschedule Logs records who
// asked and why). Only that occurrence moves. Google stays the source of
// truth, so the sheets and Secretary keep reading it exactly as before.
// Past lessons can't be dragged or clicked (the counter/income recorder already read them).
// With no script URL (localhost preview) it shows sample lessons; drags there
// don't save anywhere. The plain Google embed lives behind "Google view".

var CAL_DAY_START = 10 * 60 + 30;   // 10:30 AM: the header line is the 10:30 line, the hours run on the half hour like the lessons (user, 2026-11-04; was 10 / 9:30)
var CAL_DAY_END   = 21 * 60 + 30;  // 9:30 PM: the bottom line is the 9:30 line, so an 8:30 lesson fits (user, 2026-11-04)
var CAL_HOUR_PX   = 52;
var CAL_SNAP      = 15;            // drag snaps to 15 minutes
// Our own colours, matched to the red: oklch(0.63 0.19 <hue>), only the hue changes (user, 2026-11-02;
// were Google Calendar's #26a69a / #e91e63 / #f4511e). Weekly blue, biweekly pink, trial green
// (amber went brown in the dark fill).
var CAL_COLORS    = { weekly: 'oklch(0.5 0.15 255)', biweekly: 'oklch(0.5 0.15 350)', trial: 'oklch(0.5 0.15 145)' };
var CAL_DAYS      = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
var CAL_MONTHS    = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

// A full week (user, 2026-11-03): the VU's 0 and the L / R bars' end.
var CAL_FULL = 20;
var CAL_KNOB = "<span class='cr-knob'><span class='cr-ticks'></span><span class='cr-kn'></span></span>";

var _calWeekOffset = 0;    // 0 = this week
var _calEvents     = [];
var _calSample     = false;
var _calLoadToken  = 0;    // ignore responses for a week we already left

function initCalendarTab() {
  _calInjectStyle();
  _calLoad();
  _calLoadRoster();
  _calSetView('week');   // the Calendar button always opens the week; Fixed schedule sets FIXED right after (user, 2026-11-18)
}

// ── Views (user, 2026-11-09): WEEK / FIXED / NOTES on the lower rack swap what
// shows under the racks. FIXED borrows the Fixed schedule tab's #fcBody.
var _calView = 'week';
function _calHost(id) {
  var h = document.getElementById(id);
  if (!h) {
    h = document.createElement('div'); h.id = id; h.style.display = 'none';
    var g = document.getElementById('calGoogle');
    g.parentNode.insertBefore(h, g);
  }
  return h;
}
function _calSetView(v) {
  _calView = v;
  var body = document.getElementById('calBody');
  if (!body) return;
  body.classList.toggle('cal-off-week', v !== 'week');
  body.classList.toggle('cal-fixed', v === 'fixed');   // FIXED hides the Calendar's rack (fixedcal.js styles)
  document.querySelectorAll('.cal-views .cr-pb').forEach(function (b) { b.classList.toggle('lit', b.dataset.view === v); });
  var fh = _calHost('calFixedHost'), nh = _calHost('calNotesHost');
  fh.style.display = v === 'fixed' ? '' : 'none';
  nh.style.display = v === 'notes' ? '' : 'none';
  var g = document.getElementById('calGoogle');
  if (g && v !== 'week' && _calGoogleOpen()) _calToggleGoogle();
  if (v === 'fixed') {
    var fc = document.getElementById('fcBody');
    if (fc && fc.parentNode !== fh) fh.appendChild(fc);
    if (typeof initFixedCalTab === 'function') initFixedCalTab();
  }
  if (v === 'notes' && typeof _snOpenView === 'function') _snOpenView(nh);
}

// ── Student picker ──────────────────────────────────────────────────────────
// Counter names (getStudentRoster, shared with Home and the Lessons tab as
// _imRoster), loaded once. Focus shows them all A–Z; typing keeps the names that
// start with it, like the Home box; ↑↓ light one, Enter opens it, Esc closes.

var _calPickHi = 0;

function _calLoadRoster() {
  var url = getScriptUrl();
  if (!url || _imRoster) return;
  fetch(url + '?action=getStudentRoster')
    .then(function(r) { return r.json(); })
    .then(function(d) { if (d.success && !_imRoster) { _imRoster = d.students || []; _calPickRender(); } })
    .catch(function() {});
}

function _calPickMatches() {
  var el = document.getElementById('calPickIn');
  var q = (el ? el.value : '').trim().toLowerCase();
  return (_imRoster || []).filter(function(n) { return !q || n.toLowerCase().indexOf(q) === 0; });
}

function _calPickToggle() {
  var dd = document.getElementById('calPick');
  if (dd && dd.classList.contains('open')) { _calPickClose(); return; }
  _calPickOpen();
  var i = document.getElementById('calPickIn'); if (i) i.focus();
}

function _calPickOpen() {
  var dd = document.getElementById('calPick');
  if (!dd || dd.classList.contains('open')) return;
  dd.classList.add('open');
  document.getElementById('calPickList').hidden = false;
  _calPickHi = 0;
  _calPickRender();
  setTimeout(function() { document.addEventListener('mousedown', _calPickOutside); }, 0);
}

function _calPickClose() {
  var dd = document.getElementById('calPick');
  document.removeEventListener('mousedown', _calPickOutside);
  if (!dd) return;
  dd.classList.remove('open');
  document.getElementById('calPickList').hidden = true;
  document.getElementById('calPickIn').value = '';
}

function _calPickOutside(e) {
  var dd = document.getElementById('calPick');
  if (!dd || !dd.contains(e.target)) _calPickClose();
}

function _calPickRender() {
  var list = document.getElementById('calPickList');
  if (!list || list.hidden) return;
  var m = _calPickMatches();
  if (_calPickHi >= m.length) _calPickHi = 0;
  list.innerHTML = !_imRoster ? "<div class='cash-dd-opt'>Loading…</div>" :
    m.map(function(n, i) {
      return "<button type='button' class='cash-dd-opt" + (i === _calPickHi ? ' hi' : '') + "' onmouseenter='_calPickHover(" + i + ")' onclick='_calPickStudent(" + _auEsc(JSON.stringify(n)) + ")'>" + inqEsc(n) + "</button>";
    }).join('');
  var hi = list.querySelector('.hi');
  if (hi) hi.scrollIntoView({ block: 'nearest' });
}

// Hover only moves the highlight; redrawing the list under the mouse ate the click (user, 2026-11-09: "clicking does nothing")
function _calPickHover(i) {
  _calPickHi = i;
  var opts = document.querySelectorAll('#calPickList .cash-dd-opt');
  for (var k = 0; k < opts.length; k++) opts[k].classList.toggle('hi', k === i);
}

function _calPickKey(e) {
  var m = _calPickMatches();
  if (e.key === 'Escape') { _calPickClose(); e.target.blur(); return; }
  if (!m.length) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); _calPickHi = Math.min(_calPickHi + 1, m.length - 1); _calPickRender(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); _calPickHi = Math.max(_calPickHi - 1, 0); _calPickRender(); }
  else if (e.key === 'Enter') { e.preventDefault(); _calPickStudent(m[Math.min(_calPickHi, m.length - 1)]); }
}

function _calPickStudent(name) {
  _calPickClose();
  document.getElementById('calPickIn').blur();
  _calSchedView(name);
}

// The student's next 12 weeks (user, 2026-11-02): Reschedule / Slot change on
// top, the dates numbered, a line, then the weeks as the Change appointment
// window's strips with nothing to tap.
var _calSvName = '', _calSvWeeks = 12;

function _calSchedView(name, o) {
  o = o || {};
  _calInjectStyle();   // opened from the Lessons tab too (＋ Note), before the Calendar ever drew
  _calSvName = name; _calSvWeeks = 12;
  var w = _stWin('calSvWin', inqEsc(name), o.note ? 'Student note' : 'Schedule', o.note && typeof PEN_ICON === 'string' ? PEN_ICON : CALENDAR_ICON,   // ＋ Note: the pen instead of the calendar (user, 2026-11-10)
    // The Log window's wide look (user, 2026-11-02): left the main column, Calendar view;
    // right a darker 210px column, Reschedule / Slot change at its top and List view,
    // with one line between them running the whole window.
    // Skip · Reschedule · Slot change as three tiles at the top: the choice first (user, 2026-11-20; were two buttons)
    (o.note ? "" : "<div class='cal-sv-tiles'>" +
      "<button class='link-btn opens-window' onclick='_calSvGo(\"skip\")' data-tip='Opens a window.\nSkip one lesson.'>Skip</button>" +
      "<button class='link-btn opens-window' onclick='_calSvGo(\"move\")' data-tip='Opens a window.\nMove one lesson to another day or time.'>Reschedule</button>" +
      "<button class='link-btn opens-window' onclick='_calSvGo(\"slot\")' data-tip='Opens a window.\nChange their regular slot for good.'>Slot change</button>" +
      "<button class='link-btn opens-window' onclick='_calSvGo(\"one\")' data-tip='Opens a window.\nBook one extra lesson. The regular slot stays.' data-tip-left>Single lesson</button></div>") +   // user, 2026-12-13
    "<div class='cal-sv-cols'>" + (typeof _snBandHtml === 'function' ? _snBandHtml(o.from) : '') +
      (o.note ? "<div class='sv-show-row'><button type='button' class='link-btn' onclick='_calSvToggle(this)' data-tip='Instant.\nShows or hides their next 12 weeks.'>Show schedule</button></div>" : "") +   // Take note: the schedule starts closed (user, 2026-11-10)
      "<div class='cal-sv-main'>" +   // Notes across the top (user, 2026-11-10)
      "<div class='cal-sv-t'>Calendar view</div><div id='calSvBody'></div>" +
    "</div><div class='cal-sv-side'>" +
      // Reschedule / Slot change at the top of the right column (user, 2026-11-02; were over Calendar view)
      "<div class='cal-sv-t'>List view</div><div class='cal-sv-dates' id='calSvDates'></div>" +
    "</div></div>");
  w.querySelector('.st-win').classList.add('im-rs-win', 'cal-sv-win');
  if (o.note) {
    var svw = w.querySelector('.st-win');
    svw.classList.add('sv-closed', 'sv-note');
    var bl = svw.querySelector('.sn-bar-l'); if (bl) bl.appendChild(svw.querySelector('.sv-show-row'));   // bottom left, Save note bottom right (user, 2026-11-10)
  }
  if (typeof _snBandInit === 'function') _snBandInit(name);
  if (o.note) setTimeout(function () { var t = document.querySelector('#snBandRows .ll-row'); if (t) t.focus(); }, 30);   // ＋ Note: the box ready to type
  _calSvLoad();
}

// Reschedule = the Change appointment window; Slot change = the Slot change
// tab's window (tabs/slotchange.js), Single lesson that window for one lesson; its student list read first if not yet.
function _calSvToggle(btn) {
  var win = btn.closest('.st-win');
  // The window stays where it is; the schedule opens downward (user, 2026-11-10).
  var top = Math.round(win.getBoundingClientRect().top), ov = win.parentNode;
  var off = top - ov.getBoundingClientRect().top - (parseFloat(getComputedStyle(ov).paddingTop) || 0) - (parseFloat(win.style.marginTop) ? 0 : 0);
  if (!win._svPinned) { ov.style.alignItems = 'flex-start'; win.style.marginTop = Math.round(off) + 'px'; win._svPinned = true; }
  win.style.maxHeight = 'calc(100vh - ' + (top + 20) + 'px)';
  var closed = win.classList.toggle('sv-closed');
  btn.textContent = closed ? 'Show schedule' : 'Hide schedule';
}

function _calSvGo(what) {
  var name = _calSvName;
  var w = document.getElementById('calSvWin');
  if (w) w.remove();
  if (what === 'rs' || what === 'skip' || what === 'move') { _imReschedule(name, { mode: what === 'rs' ? '' : what, onDone: function() { _calLoad(); } }); return; }
  _slcInjectStyle();
  _rpmTpStyle();
  var pick = function() {
    var i = _slc.data.students.map(function(x) { return x.name; }).indexOf(name);
    if (i === -1) { rpmToast('half', 'No regular slot', name + ' has no weekly or biweekly lessons.'); return; }
    _slcPick(i, what === 'one');
  };
  if (_slc.data) { pick(); return; }
  fetch(getScriptUrl() + '?action=getSlotChange')
    .then(function(r) { return r.json(); })
    .then(function(d) { if (!d.success) { rpmToast('fail', 'Unsuccessful', d.message || 'Slot change list did not load.'); return; } _slc.data = d; pick(); })
    .catch(function() { rpmToast('fail', 'Unsuccessful', 'No answer from Google.'); });
}

function _calSvLoad() {
  var url = getScriptUrl(); if (!url) return;
  var name = _calSvName, weeks = _calSvWeeks;
  var dl0 = document.getElementById('calSvDates');
  if (!dl0.firstChild) dl0.innerHTML = "<div class='empty-state rpm-loading'>Loading</div>";
  var box = document.getElementById('calSvBody');
  if (!box.firstChild) box.innerHTML = "<div class='empty-state rpm-loading'>Loading</div>";
  var svWin = document.querySelector('#calSvWin .st-win');
  if (!svWin.classList.contains('sv-closed')) rpmBusy(svWin, null, true, 'Loading');   // Take note with the schedule closed: write at once, it loads behind
  fetch(url + '?action=getStudentLessons&weeks=' + weeks + '&name=' + encodeURIComponent(name))
    .then(function(r) { return r.json(); })
    .then(function(data) {
      var box = document.getElementById('calSvBody');
      if (!box || weeks !== _calSvWeeks || name !== _calSvName) return;   // closed, or another pick meanwhile
      rpmBusy(document.querySelector('#calSvWin .st-win'), null, false);
      if (!data.success) { box.innerHTML = '<div class="empty-state">Error: ' + inqEsc(data.message || 'unknown') + '</div>'; return; }
      var today = _stToday(), monday = _stMondayOf(today), byDate = {}, n = 0, list = '';
      var endYmd = _stYmd(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + weeks * 7));
      (data.lessons || []).forEach(function(l) {
        if (l.date >= endYmd) return;   // past the last week shown
        byDate[l.date] = l;
        if (new Date(l.stamp) < today) return;
        n++;
        // "Sun, Nov 8 at 2:30 PM", the usual US way (user, 2026-11-02)
        // 1. and at darker; the dates one width, so the ats line up (user, 2026-11-02)
        list += "<div><i>" + n + ".</i><span><b>" + inqEsc(l.dateLabel.replace(' ', ', ')) + "</b> <i>at</i> " + inqEsc(l.time) + "</span></div>";
      });
      var dl = document.getElementById('calSvDates');
      dl.innerHTML = list;
      box.innerHTML = '';
      var strips = document.createElement('div');
      strips.className = 'im-rs-strips cal-sv-strips';
      for (var k = 0; k < weeks; k++) {
        strips.appendChild(_stBuildWeekStrip(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + k * 7), byDate, today, data.student || name, { view: true }));
      }
      box.appendChild(strips);
    })
    .catch(function() {
      var box = document.getElementById('calSvBody');
      if (!box) return;
      rpmBusy(document.querySelector('#calSvWin .st-win'), null, false);
      box.innerHTML = '<div class="empty-state">No answer from Google.</div>';
    });
}


// ── Analyze (user, 2026-11-18) ──────────────────────────────────────────────
// Always NEXT week (this week can't be changed any more). Suggestions only, nothing
// is changed. Rules the user picked: 1 lone lesson day, 2 hole in a day, 6 two
// lessons at once, 7 lesson vs Personal / Doctors / Gigs, 8 holiday on a lesson day,
// 10 regular missing (no lesson, no skip / reschedule logged), 12 biweekly on its
// off week. "Known" hides a warning (kept in this browser).
// Your own trips (Travel Agent) come first: "You are off", and a regular slot on a trip day
// is not "missing", whether or not that student has a skip logged (user, 2026-12-23).
var CAL_AZ_RULES = [
  ['off',     'You are off'],
  ['clash',   'Two lessons at once'],
  ['mine',    'Lesson vs your own events'],
  ['holiday', 'Lesson on a holiday'],
  ['missing', 'Regular missing'],
  ['offweek', 'Biweekly on its off week'],
  ['lone',    'Lone lesson day'],
  ['hole',    'Hole in a day']
];
var _calAzShowKnown = false, _calAzLast = null;
function _calAzKnown() {
  try { return JSON.parse(localStorage.getItem('rpmAnalyzeKnown') || '{}') || {}; } catch (e) { return {}; }
}
function _calAzSetKnown(id, on) {
  var k = _calAzKnown();
  if (on) k[id] = 1; else delete k[id];
  try { localStorage.setItem('rpmAnalyzeKnown', JSON.stringify(k)); } catch (e) {}
  _calAzPaint();
}
function _calAzName(s) { return String(s || '').trim().toLowerCase().replace(/\s+/g, ' '); }
function _calAzSame(a, b) {
  a = _calAzName(a); b = _calAzName(b);
  return !!a && !!b && (a === b || a.indexOf(b + ' ') === 0 || b.indexOf(a + ' ') === 0);
}
function _calAzYmd(s) {   // a sheet date as shown ("11/23/2026", "Nov 23, 2026", ...) → yyyy-mm-dd
  var d = new Date(String(s || ''));
  return isNaN(d) ? '' : _calYmd(d);
}

// The Next week window: from the Calendar rack's Analyze knob and Glance's Next week button (user, 2026-11-19).
function _calAnalyze() {
  _calInjectStyle();
  var mon = _calMonday(1), sun = _calAddDays(mon, 6);
  _calAzLast = null;
  var w = _stWin('calAzWin', 'Next week', CAL_MONTHS[mon.getMonth()] + ' ' + mon.getDate() + ' – ' + CAL_MONTHS[sun.getMonth()] + ' ' + sun.getDate(),
    typeof ANALYSIS_ICON === 'string' ? ANALYSIS_ICON : '', "<div id='calAzBody'></div>");
  var win = w.querySelector('.st-win');
  win.classList.add('cal-az-win');
  rpmBusy(win, null, true, 'Analyzing');
  _calAzLoad(function(res) {
    if (!document.getElementById('calAzWin')) return;
    rpmBusy(win, null, false);
    _calAzLast = res;
    _calAzPaint();
  });
}

// Read next week and run the rules; cb(result) where result = { items, notes } or { error }.
function _calAzLoad(cb) {
  var mon = _calMonday(1);
  var url = getScriptUrl();
  if (!url) { cb(_calAzRun(mon, _calSampleEvents(mon), [], _fcSample(), [], [])); return; }
  var get = function(q) { return fetch(url + '?action=' + q).then(function(r) { return r.json(); }).catch(function() { return { success: false, message: 'No answer from Google.' }; }); };
  Promise.all([
    get('getCalendarWeek&weekStart=' + _calYmd(mon)),
    get('getOtherCalendarsWeek&weekStart=' + _calYmd(mon) + '&cals=personal,doctors,gigs,holidays'),
    get('getFixedCalendar'),
    get('getSkipsStudents'),
    get('getTripSummary')
  ]).then(function(r) {
    if (!r[0].success) { cb({ error: 'Next week did not load: ' + (r[0].message || 'unknown') }); return; }
    cb(_calAzRun(mon, r[0].events || [], r[1].success ? r[1].events || [] : null,
      r[2].success ? r[2] : null, r[3].success ? r[3].students || [] : null,
      r[4].success ? (r[4].active || []).concat(r[4].past || []) : null));   // past = archived, which can happen before the trip is over
  });
}

// The rules. Returns { items: [{ id, rule, date, text }], notes: [] }.
function _calAzRun(mon, events, other, fixed, skips, trips) {
  var items = [], notes = [];
  var days = [0, 1, 2, 3, 4, 5, 6].map(function(i) { return _calYmd(_calAddDays(mon, i)); });
  var endYmd = _calYmd(_calAddDays(mon, 7));
  var lessons = events.filter(function(e) { return ['weekly', 'biweekly', 'trial'].indexOf(e.calType) >= 0; })
    .sort(function(a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.startMin - b.startMin; });
  var byDay = {};
  lessons.forEach(function(l) { (byDay[l.date] = byDay[l.date] || []).push(l); });
  var who = function(l) { return "<em class='cal-az-who'>" + _calEsc(l.title) + "</em> – <i>" + _calFmt(l.startMin) + "</i>"; };   // the name a touch brighter than the rest (user, 2026-11-24)
  var dayOf = function(ymd) { return _calDayLabel(new Date(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10))); };
  var add = function(rule, date, key, text) { items.push({ id: rule + '|' + date + '|' + key, rule: rule, date: date, text: text }); };

  // Your trips: off from tripStart up to the day before tripEnd (tripEnd = back teaching)
  var off = {};
  if (trips) {
    trips.forEach(function(t) {
      if (t.isTest || !t.tripStart || !t.tripEnd) return;
      var d = days.filter(function(ymd) { return ymd >= t.tripStart && ymd < t.tripEnd; });
      if (!d.length) return;
      d.forEach(function(ymd) { off[ymd] = true; });
      add('off', d[0], t.tripStart, "<em class='cal-az-who'>" + (d.length === 7 ? "Off all week" : d.length === 1 ? "Off this day" : "Off until " + dayOf(d[d.length - 1])) + "</em>" +
        (t.location ? " – <i>" + _calEsc(t.location) + "</i>" : "") + " – Back teaching " + dayOf(t.tripEnd));
    });
  } else notes.push('Your trips did not load, so days off are not checked.');

  days.forEach(function(ymd) {
    var L = byDay[ymd] || [];
    // 1. Lone lesson day
    if (L.length === 1) add('lone', ymd, L[0].title, "Only one lesson – " + who(L[0]));
    for (var i = 0; i < L.length; i++) {
      // 2. Hole in a day: an hour or more empty between two lessons
      if (i > 0) {
        var gap = L[i].startMin - L[i - 1].endMin;
        if (gap >= 60) add('hole', ymd, L[i - 1].startMin + '-' + L[i].startMin,
          (gap % 60 ? (gap / 60).toFixed(1) : gap / 60) + " hr empty between " + who(L[i - 1]) + " and " + who(L[i]));
      }
      // 6. Two lessons at once
      for (var j = i + 1; j < L.length; j++) {
        if (L[j].startMin < L[i].endMin && L[i].startMin < L[j].endMin)
          add('clash', ymd, L[i].title + '|' + L[j].title, who(L[i]) + " and " + who(L[j]) + " overlap");
      }
    }
  });

  if (other) {
    other.forEach(function(e) {
      var L = byDay[e.date] || [];
      if (!L.length) return;
      // 8. Holiday on a lesson day
      if (e.calType === 'holidays') {
        add('holiday', e.date, e.title, _calEsc(e.title) + " – " + L.length + " lesson" + (L.length > 1 ? "s" : "") + " booked");
        return;
      }
      // 7. Lesson vs Personal / Doctors / Gigs (all-day ones count for the whole day)
      var hit = L.filter(function(l) { return e.allDay || (l.startMin < e.endMin && e.startMin < l.endMin); });
      if (!hit.length) return;
      var cal = { personal: 'Personal', doctors: 'Doctors', gigs: 'Gigs' }[e.calType] || e.calType;
      add('mine', e.date, e.title + '|' + e.startMin,
        cal + " · " + _calEsc(e.title || '(no title)') + " <i>" + (e.allDay ? "all day" : _calFmt(e.startMin)) + "</i> vs " + hit.map(who).join(', '));
    });
  } else notes.push('Personal / Doctors / Gigs / Holidays did not load, rules 7 and 8 not checked.');

  if (fixed && skips) {
    var next = fixed.thisWeek === 'A' ? 'B' : 'A';
    // a skip or a move logged for a date next week excuses a missing lesson; a move INTO next week excuses an off-week one
    var excused = function(name, field) {
      return skips.some(function(s) {
        if (!_calAzSame(s.name, name)) return false;
        var list = field === 'to' ? (s.resched || []) : (s.skips || []).concat(s.resched || []);
        return list.some(function(x) { var y = _calAzYmd(field === 'to' ? x.toDate : x.date); return y >= days[0] && y < endYmd; });
      });
    };
    (fixed.students || []).forEach(function(s) {
      // 10. Regular missing
      if (s.type === 'weekly' || s.week === next) {
        var has = lessons.some(function(l) { return _calAzSame(l.title, s.name); });
        if (!has && !off[days[s.dayIdx]] && !excused(s.name, 'from'))
          add('missing', days[s.dayIdx], s.name, "<em class='cal-az-who'>" + _calEsc(s.name) + "</em> – <i>Usually " + CAL_DAYS[s.dayIdx] + " " + _calFmt(s.startMin) + "</i> – No lesson and no skip logged");
      }
    });
    // 12. Biweekly on its off week
    lessons.forEach(function(l) {
      if (l.calType !== 'biweekly') return;
      var s = (fixed.students || []).filter(function(x) { return x.type === 'biweekly' && _calAzSame(x.name, l.title); })[0];
      if (s && s.week && s.week !== next && !excused(s.name, 'to'))
        add('offweek', l.date, l.title, who(l) + " – A Week " + s.week + " student, next week is Week " + next);
    });
  } else notes.push('Fixed schedule or Skip logs did not load, rules 10 and 12 not checked.');

  return { items: items, notes: notes };
}

function _calAzPaint() {
  var box = document.getElementById('calAzBody');
  if (!box || !_calAzLast) return;
  if (_calAzLast.error) { box.innerHTML = "<div class='empty-state'>" + _calEsc(_calAzLast.error) + "</div>"; return; }
  var known = _calAzKnown(), nKnown = 0, html = '';
  CAL_AZ_RULES.forEach(function(r) {
    var rows = _calAzLast.items.filter(function(it) { return it.rule === r[0]; });
    var open = rows.filter(function(it) { return !known[it.id]; });
    nKnown += rows.length - open.length;
    var show = _calAzShowKnown ? rows : open;
    if (!show.length) return;
    html += "<div class='cal-sv-t'>" + r[1] + "</div><div class='cal-az-list'>" + show.map(function(it) {
      var k = !!known[it.id];
      var d = new Date(+it.date.slice(0, 4), +it.date.slice(5, 7) - 1, +it.date.slice(8, 10));
      return "<div class='cal-az-row" + (k ? " known" : "") + "'><b>" + _calDayLabel(d).replace(' ', ', ') + "</b><span>" + it.text + "</span>" +
        "<button class='link-btn' onclick='_calAzSetKnown(" + JSON.stringify(it.id).replace(/'/g, '&#39;') + "," + !k + ")' data-tip='Instant.\n" + (k ? "Shows this warning again." : "Hides this warning: you know about it.") + "'>" + (k ? "Unmark" : "Known") + "</button></div>";
    }).join('') + "</div>";
  });
  if (!html) html = "<div class='empty-state'>All clear for next week.</div>";
  html += _calAzLast.notes.map(function(n) { return "<div class='cal-az-note'>" + _calEsc(n) + "</div>"; }).join('');
  if (nKnown) html += "<div class='cal-az-foot'><button class='link-btn' onclick='_calAzShowKnown=!_calAzShowKnown;_calAzPaint()'>" +
    (_calAzShowKnown ? "Hide known" : "Show known (" + nKnown + ")") + "</button></div>";
  box.innerHTML = html;
}

// ── Data ────────────────────────────────────────────────────────────────────

// ── The other calendars (user, 2026-11-04) ─────────────────────────────────
// Lessons (weekly / biweekly / trial) come with the week; the rest are fetched
// only when their button is lit, read only (no drag, no click).
var CAL_OTHER = ['birthdays', 'doctors', 'personal', 'gigs'];   // 'holidays' (Google) left the rack 2026-11-20, Holid. = RPM holidays now
var CAL_OTHER_COLORS = { birthdays: 'oklch(0.5 0.032 80)', doctors: 'oklch(0.5 0.15 220)', personal: 'oklch(0.5 0.047 70)', gigs: 'oklch(0.5 0.15 300)', holidays: 'oklch(0.5 0.04 80)' };
var _calOther = [];   // events of the lit other calendars, this week

// RPM holidays (user, 2026-11-20): the Holid. button shows the Holidays tab's own list (tabs/holidays.js
// HOL_GROUPS: General, Personal, Derin's school) as all-day strips, worked out here, no Google calendar.
// Google's Holidays calendar is no longer on the rack (Analyze still reads it).
CAL_OTHER_COLORS.rpmhol = CAL_OTHER_COLORS.holidays;   // same grey as the old Google holidays strips (user, 2026-11-20)
function _calRpmHol(mon) {
  if (typeof HOL_GROUPS === 'undefined') return [];
  var out = [], seen = {}, derinOff = {};
  HOL_GROUPS.forEach(function(g) { g.items.forEach(function(i) { if (i.same) derinOff[i.same] = 1; }); });
  var sun = _calAddDays(mon, 6);
  HOL_GROUPS.forEach(function(g) {
    g.items.forEach(function(i) {
      if (!i.at) return;
      for (var y = mon.getFullYear() - 1; y <= sun.getFullYear(); y++) {
        var d = i.at(y); if (!d) continue;
        for (var k = 0; k < (i.days || 1); k++) {
          var day = new Date(d.getFullYear(), d.getMonth(), d.getDate() + k);
          var idx = Math.round((day - mon) / 86400000);
          if (idx < 0 || idx > 6) continue;
          var title = (g.tag === 'Derin' ? 'Derin: ' : '') + i.n + (derinOff[i.n] && g.tag !== 'Derin' ? ' · Derin closed' : '') + (g.tag === 'Derin' && i.note ? ' · ' + i.note : '');
          if (seen[idx + title]) continue; seen[idx + title] = 1;
          out.push({ calType: 'rpmhol', allDay: true, dayIdx: idx, title: title });
        }
      }
    });
  });
  return out;
}
var _calShowState = null;
function _calShowMap() {
  if (!_calShowState) {
    try { _calShowState = JSON.parse(localStorage.getItem('rpmCalShow') || 'null'); } catch (e) {}
    if (!_calShowState) _calShowState = { weekly: true, biweekly: true, trial: true };
    if (_calShowState.rpmhol === undefined) _calShowState.rpmhol = !!_calShowState.holidays;   // Holid. was Google's holidays until 2026-11-20
  }
  return _calShowState;
}
function _calShown(k) { return !!_calShowMap()[k]; }
function _calToggleCal(k) {
  var m = _calShowMap(); m[k] = !m[k];
  try { localStorage.setItem('rpmCalShow', JSON.stringify(m)); } catch (e) {}
  var b = document.querySelector(".cal-cals [data-cal='" + k + "']"); if (b) b.classList.toggle('lit', m[k]);
  if (CAL_OTHER.indexOf(k) >= 0 && m[k]) _calLoadOther(_calMonday(_calWeekOffset), _calLoadToken);
  else { if (CAL_OTHER.indexOf(k) >= 0) _calOther = _calOther.filter(function(e) { return e.calType !== k; }); _calRenderEvents(); }
}
function _calLoadOther(mon, token) {
  var url  = (document.getElementById('scriptUrl').value || '').trim();
  var want = CAL_OTHER.filter(_calShown);
  if (!url || !want.length) { _calOther = []; _calRenderEvents(); return; }
  fetch(url + '?action=getOtherCalendarsWeek&weekStart=' + _calYmd(mon) + '&cals=' + want.join(','))
    .then(function(r) { return r.json(); })
    .then(function(d) {
      if (token !== _calLoadToken) return;
      if (!d.success) { _calSetStatus(d.message ? 'Other calendars: ' + d.message : 'Other calendars: backend not deployed yet'); return; }
      _calOther = d.events || [];
      _calRenderEvents();
    })
    .catch(function() {});
}

// ── New one-off event (user, 2026-11-04) ───────────────────────────────────
// Personal / Doctors / Gigs only: the lesson calendars keep their own flows
// (Book trial, Slot change, Reschedule) since Secretary, income and the Counter read them.
var _calNeCal = 'personal';
var CAL_NE_LABEL = { personal: 'Personal', doctors: 'Doctors', gigs: 'Gigs' };
// Right-click on a calendar button: New event, only where the portal may write
function _calCalMenu(e, k) {
  e.preventDefault();
  if (typeof commsCloseConvMenu === 'function') commsCloseConvMenu();
  var ok = !!CAL_NE_LABEL[k];
  var menu = document.createElement('div');
  menu.className = 'cm-new-list cm-ctx'; menu.id = 'cmCtx';
  menu.innerHTML = "<button type='button' class='cm-new-opt'" + (ok ? '' : ' disabled') + ">New event</button>" +
    (ok ? '' : "<div class='cal-ctx-note'>" + (k === 'rpmhol' ? 'Edit on the Holidays tab' : k === 'birthdays' || k === 'holidays' ? 'Google fills this one' : 'Lessons use Book / Slot change') + "</div>");
  menu.style.left = e.clientX + 'px'; menu.style.top = e.clientY + 'px';
  document.body.appendChild(menu);
  menu.onclick = function(ev) { if (ok && ev.target.closest('.cm-new-opt')) { menu.remove(); _calNewEvent(k); } };
}
function _calNewEvent(cal) {
  if (cal) _calNeCal = cal;
  var mon = _calMonday(_calWeekOffset), today = new Date();
  var day = _calWeekOffset === 0 ? today : mon;
  var ymd = _calYmd(day);
  var w = _stWin('calNeWin', CAL_NE_LABEL[_calNeCal], 'New event', CALENDAR_ICON,
    "<div class='cal-ne'>" +
      rpmDtpHtml('calNeD', { date: ymd, noTime: true, label: 'Day' }) +   // the day first, above the title (user, 2026-11-05)
      "<div class='field-label'>Title</div><input class='rpm-field' id='calNeTitle' autocomplete='off'>" +
      "<div class='st-who' id='calNeAll'><span class='db-check' role='checkbox' tabindex='0'><i class='db-box'></i>All day</span></div>" +
      // Times as a grid of 15-minute chips, 8:30 AM – 9:30 PM (user, 2026-11-05): press one and drag,
      // or click the start then the end. Rows are hours, so a drag down picks whole hours.
      "<div id='calNeTimes'><div class='field-label'>Time <span id='calNeRange'></span></div><div class='cal-ne-slots' id='calNeSlots'>" + _calNeSlotsHtml() + "</div>" +
      "</div>" +
      "<div class='cal-ne-msg' id='calNeMsg'></div>" +
      "<div class='cal-ne-btns'><button class='link-btn' onclick='_calNeSave()'>Save</button></div>" +
    "</div>");
  w.querySelector('.st-win').classList.add('cal-ne-win');
  var all = w.querySelector('#calNeAll .db-check');
  all.onclick = function() {
    all.classList.toggle('on');
    document.getElementById('calNeTimes').style.display = all.classList.contains('on') ? 'none' : '';
  };
  _calNeA = 12 * 60; _calNeB = 12 * 60 + 45; _calNeWireSlots();
  setTimeout(function() { var t = document.getElementById('calNeTitle'); if (t) t.focus(); }, 0);
}
var _calNeA = 12 * 60, _calNeB = 12 * 60 + 45;   // first and last chip picked (minutes)
function _calNeHm(m) { return Math.floor(m / 60) + ':' + ('0' + (m % 60)).slice(-2); }
function _calNeSlotsHtml() {
  var h = '';
  for (var m = 8 * 60 + 30; m < 21 * 60 + 30; m += 15) h += "<button type='button' class='cal-ne-slot' data-m='" + m + "'>" + _calFmt(m).replace(/ (AM|PM)$/, (m % 60 === 30 ? ' $1' : '')) + "</button>";
  return h;
}
function _calNePaint() {
  document.querySelectorAll('#calNeSlots .cal-ne-slot').forEach(function(b) { var m = +b.dataset.m; b.classList.toggle('on', m >= _calNeA && m <= _calNeB); });
  var r = document.getElementById('calNeRange'); if (r) r.textContent = '· ' + _calFmt(_calNeA) + ' – ' + _calFmt(_calNeB + 15);
}
function _calNeWireSlots() {
  var box = document.getElementById('calNeSlots'); if (!box) return;
  var drag = null;
  box.onpointerdown = function(e) {
    var b = e.target.closest('.cal-ne-slot'); if (!b) return;
    e.preventDefault();
    var m = +b.dataset.m;
    if (_calNeA === _calNeB && m > _calNeA) { _calNeB = m; drag = null; }   // second click = the end
    else { _calNeA = _calNeB = m; drag = m; }
    _calNePaint();
  };
  box.onpointerover = function(e) {
    if (drag == null || !e.buttons) return;
    var b = e.target.closest('.cal-ne-slot'); if (!b) return;
    var m = +b.dataset.m;
    _calNeA = Math.min(drag, m); _calNeB = Math.max(drag, m); _calNePaint();
  };
  document.addEventListener('pointerup', function() { drag = null; }, { once: true });
  box.onpointerup = function() { drag = null; };
  _calNePaint();
}
function _calNeSave() {
  var w = document.getElementById('calNeWin'); if (!w) return;
  var url = (document.getElementById('scriptUrl').value || '').trim();
  var msg = document.getElementById('calNeMsg');
  var title = document.getElementById('calNeTitle').value.trim();
  var s = { date: rpmDtpGet('calNeD').date, time: _calNeHm(_calNeA) }, e = { time: _calNeHm(_calNeB + 15) };
  var allDay = w.querySelector('#calNeAll .db-check').classList.contains('on');
  if (!title) { msg.textContent = 'Add a title.'; return; }
  if (!allDay && (_dtpMins(e.time) || 0) <= (_dtpMins(s.time) || 0)) { msg.textContent = 'End must be after start.'; return; }
  if (!url) { msg.textContent = 'No data connected.'; return; }
  msg.textContent = '';
  var box = w.querySelector('.st-win');
  rpmBusy(box, null, true, 'Saving');
  var q = '?action=createOtherEvent&cal=' + _calNeCal + '&title=' + encodeURIComponent(title) + '&date=' + s.date +
          (allDay ? '&allDay=1' : '&start=' + s.time + '&end=' + e.time);
  fetch(url + q).then(function(r) { return r.json(); }).then(function(d) {
    rpmBusy(box, null, false);
    if (!d.success) { msg.textContent = d.message || 'Could not save.'; return; }
    w.remove();
    var m = _calShowMap(); if (!m[_calNeCal]) _calToggleCal(_calNeCal); else _calLoadOther(_calMonday(_calWeekOffset), _calLoadToken);
  }).catch(function() { rpmBusy(box, null, false); msg.textContent = 'Connection failed.'; });
}

function _calLoad(statusMsg) {
  var mon   = _calMonday(_calWeekOffset);
  var url   = (document.getElementById('scriptUrl').value || '').trim();
  var token = ++_calLoadToken;
  clearTimeout(_calShiftTimer);
  _calRenderShell(mon);
  var waiting = document.getElementById('calBody');
  if (waiting) waiting.classList.remove('cal-wait');

  if (!url) {
    _calSample = true;
    _calEvents = _calSampleEvents(mon);
    _calRenderEvents();
    _calMeters(_calEvents.length);
    _calSetStatus('Sample lessons · no data connected');
    return;
  }

  _calSample = false;
  var calBody = document.getElementById('calBody');
  _calSetStatus('');
  rpmBusy(calBody, null, true, 'Loading');   // dim the week + centred LOADING (user, 2026-10-28)
  fetch(url + '?action=getCalendarWeek&weekStart=' + _calYmd(mon))
    .then(function(r) { return r.json(); })
    .then(function(data) {
      if (token !== _calLoadToken) return;
      rpmBusy(calBody, null, false);
      if (!data.success) { _calSetStatus(data.message ? 'Error: ' + data.message : 'Calendar backend not deployed yet'); return; }
      _calEvents = data.events || [];
      _calRenderEvents();
      _calSetStatus(statusMsg || '');
      _calMeters(_calEvents.length);
      _calLoadOther(mon, token);
    })
    .catch(function() { if (token === _calLoadToken) { rpmBusy(calBody, null, false); _calSetStatus('Connection failed'); } });
}



// The week display (user, 2026-11-03): CURRENT / NEXT / LAST WEEK over the dates; further away, the dates.
function _calWeekLabel(mon, sun) {
  var dates = (CAL_MONTHS[mon.getMonth()] + ' ' + mon.getDate() + ' – ' + CAL_MONTHS[sun.getMonth()] + ' ' + sun.getDate()).toUpperCase();
  var name = { '0': 'Current week', '1': 'Next week', '-1': 'Last week' }[String(_calWeekOffset)];
  // Week A / B on the screen (user, 2026-11-12): fixed, Week A = fortnight of Sep 14 2026, as RPM_FixedCal.gs
  var wks = Math.round((new Date(mon.getFullYear(), mon.getMonth(), mon.getDate()) - new Date(2026, 8, 14)) / 6048e5);
  var ab = ' · ' + (((wks % 2) + 2) % 2 ? 'B' : 'A');
  return name ? name.toUpperCase() + ab + "<small>" + dates + "</small>" : dates + ab;
}

// How full a week is: its lessons out of CAL_FULL.
function _calFull(n) { return n == null ? null : n / CAL_FULL; }

// The VU meter: the needle sits at 0 when the week is full, into the red past it.
function _calVuSvg(frac) {
  var cx = 40, cy = 74, R = 46;
  function pt(a, r) { var t = a * Math.PI / 180; return [cx + r * Math.sin(t), cy - r * Math.cos(t)]; }
  function arc(a1, a2) { var p1 = pt(a1, R), p2 = pt(a2, R); return 'M' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1) + ' A' + R + ' ' + R + ' 0 0 1 ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1); }
  var marks = [['20', -36], ['10', -25], ['7', -17], ['5', -10], ['3', -3], ['2', 2], ['1', 7], ['0', 13], ['1', 20], ['2', 27], ['3', 34]];
  var out = '';
  marks.forEach(function(m, i) {
    var col = i >= 8 ? '#b8322a' : '#2a2418', p1 = pt(m[1], R), p2 = pt(m[1], R + 3.5), t = pt(m[1], R + 8.5);
    out += "<line x1='" + p1[0].toFixed(1) + "' y1='" + p1[1].toFixed(1) + "' x2='" + p2[0].toFixed(1) + "' y2='" + p2[1].toFixed(1) + "' stroke='" + col + "' stroke-width='.8'/>" +
      "<text x='" + t[0].toFixed(1) + "' y='" + (t[1] + 2).toFixed(1) + "' font-size='5.5' text-anchor='middle' fill='" + col + "'>" + m[0] + "</text>";
  });
  // 0 → −36°, full → 13° (the 0 mark), 1.25 → 34° (+3)
  var a = frac == null ? -40 : frac <= 1 ? -36 + 49 * frac : Math.min(34, 13 + (frac - 1) * 84);
  var n = pt(a, R + 4);
  return "<svg class='cr-vu' viewBox='0 0 84 56' width='66' height='44'><defs>" +
    "<radialGradient id='crGlow' cx='50%' cy='100%' r='90%'><stop offset='0' stop-color='oklch(.86 .06 88)'/><stop offset='.6' stop-color='oklch(.74 .06 82)'/><stop offset='1' stop-color='oklch(.55 .05 75)'/></radialGradient>" +
    "<linearGradient id='crShade' x1='0' y1='0' x2='0' y2='1'><stop offset='.62' stop-color='#000' stop-opacity='0'/><stop offset='1' stop-color='#000' stop-opacity='.6'/></linearGradient>" +
    "<radialGradient id='crVig' cx='50%' cy='70%' r='75%'><stop offset='.55' stop-color='#000' stop-opacity='0'/><stop offset='1' stop-color='#000' stop-opacity='.5'/></radialGradient>" +
    "<clipPath id='crFace'><rect x='2' y='4' width='76' height='48' rx='2'/></clipPath></defs>" +   // the needle stays inside the face (user, 2026-11-10: it ran over the black frame at the bottom)
    "<rect x='.5' y='.5' width='83' height='55' rx='4' fill='#0c0c0c' stroke='#333'/><g transform='translate(2,0)'>" +
    "<rect x='2' y='4' width='76' height='48' rx='2' fill='url(#crGlow)'/>" +
    "<path d='" + arc(-36, 13) + "' fill='none' stroke='#2a2418' stroke-width='.8'/><path d='" + arc(13, 34) + "' fill='none' stroke='#b8322a' stroke-width='2.2'/>" + out +
    "<text x='7' y='12' font-size='6.5' font-weight='700' fill='#2a2418'>VU</text><circle cx='71' cy='10' r='2' fill='#2a2a2a' stroke='#555' stroke-width='.5'/>" +
    "<g clip-path='url(#crFace)'><line class='cr-needle' x1='" + cx + "' y1='" + cy + "' x2='" + n[0].toFixed(1) + "' y2='" + n[1].toFixed(1) + "' stroke='#111' stroke-width='.9'/></g>" +   // .cr-needle: core/rackscreen.js wiggles it while busy
    "<rect x='2' y='4' width='76' height='48' rx='2' fill='url(#crVig)'/><rect x='2' y='4' width='76' height='48' rx='2' fill='url(#crShade)'/></g>" +
    "<title>" + (frac == null ? 'This week' : Math.round(frac * CAL_FULL) + ' of ' + CAL_FULL + ' lessons') + "</title></svg>";
}

// Count + meters: the VU = the shown week; W / B = this week's weekly vs biweekly lessons,
// each as its share of the two together (user, 2026-11-04; were L = this week, R = next week).
function _calMeters(n) {
  var c = document.getElementById('calCount'); if (c && n != null) c.textContent = n;
  var w = 0, b = 0;
  (_calEvents || []).forEach(function(e) { if (e.calType === 'weekly') w++; else if (e.calType === 'biweekly') b++; });
  var tot = w + b;
  [['calMeterL', w], ['calMeterR', b]].forEach(function(m) {
    var el = document.getElementById(m[0]);
    if (el) { el.dataset.v = tot ? Math.round(m[1] / tot * 100) : 0; el.style.setProperty('--v', el.dataset.v + '%'); }
  });
  var lr = document.querySelector('.cr-lr'); if (lr) lr.setAttribute('data-tip', 'W = weekly ' + w + ', B = biweekly ' + b + ' this week.');
}

// W / B FLUTTER WHILE THE PORTAL WORKS (user, 2026-11-13): same busy test as the VU needle (_vuBusyNow: audits still running or any
// visible rolling ring). Each bar jumps a block or two around its real value, like signal on a level meter, and settles back when done.
var _calWbBusy = false;
setInterval(function () {
  if (document.hidden) return;
  var busy = typeof _vuBusyNow === 'function' && _vuBusyNow();
  if (!busy && !_calWbBusy) return;
  _calWbBusy = busy;
  ['calMeterL', 'calMeterR'].forEach(function (id) {
    var el = document.getElementById(id); if (!el || el.dataset.v == null) return;
    var v = +el.dataset.v;
    if (busy) v = Math.max(4, Math.min(100, v + Math.round((Math.random() * 2 - 1) * 18)));
    el.style.setProperty('--v', v + '%');
  });
}, 140);

// ── Rendering ───────────────────────────────────────────────────────────────

function _calRenderShell(mon) {
  var body = document.getElementById('calBody');
  if (!body) return;
  var sun   = _calAddDays(mon, 6);
  var today = _calYmd(new Date());
  var totalPx = (CAL_DAY_END - CAL_DAY_START) / 60 * CAL_HOUR_PX;

  // The bar as a rack unit (user, 2026-11-03; the mock is _rack-samples.html "Base"): two real
  // controls, the week (‹ ›, the display = back to this week) and STUDENTS ▾; GOOGLE / ANALYZE
  // switches; the VU needle and the L / R bars show how full the week is (CAL_FULL lessons = full).
  // Under the week grid (user, 2026-11-04; was above it).
  // ONE LONG RACK (user, 2026-11-18: "a long rack that sits on top of calendar"): the two racks that stacked
  // under the Home rack are now one row, the calendar's width, sitting right on the week grid (no feet).
  // The old two-rack markup is in git (before 2026-11-18) if this is undone.
  var html =
    "<div class='cal-bar cr cal-long'>" +
      "<span class='cr-bolt' style='left:8.5px;top:8.5px'></span><span class='cr-bolt' style='right:8.5px;top:8.5px'></span>" +   // top corner screws, on the rails now the grid is the racks' width; 8.5 in, not 6: the grid's own edge sits 2.5px further out (2026-12-24)
      // three parts with a slot over each rail between them, where its two screws sit (user, 2026-11-18)
      "<div class='cr-row cal-cals cal-3'>" +
        // THREE LEVELS at the Home rack's width (user, 2026-12-08): screens / tool buttons / ON switches
        "<span class='cl-seg cal-top'>" +
        "<span class='cl-week'>" +
        // up / down stacked on the right of the display, one side only (user, 2026-11-20: saves space; was ‹ display ›)
        "<div class='cr-lcd" + (_calWeekOffset ? " back" : "") + "'" + (_calWeekOffset ? " onclick='_calShift(0)' data-tip='Instant.\nBack to this week.'" : "") + ">" + _calWeekLabel(mon, sun) + "</div>" +
        "<span class='cal-updn'>" +
        // up = future, down = past (user, 2026-11-20; were the other way round)
        "<button class='cr-btn' onclick='_calShift(1)' aria-label='Next week'><svg viewBox='0 0 8 5' aria-hidden='true'><path d='M1 4 4 1 7 4'/></svg></button>" +
        "<button class='cr-btn' onclick='_calShift(-1)' aria-label='Previous week'><svg viewBox='0 0 8 5' aria-hidden='true'><path d='M1 1 4 4 7 1'/></svg></button>" +
        "</span>" +
        "</span>" +
        // LESSONS counter before the W / B meter (user, 2026-11-18: swapped)
        // LESSONS as tall as the week display, the student search on its second line (user, 2026-11-20; the search was its own box)
        // LESSONS + the search as two small one-line screens, the search first (user, 2026-12-08; was one two-line box)
        "<span class='cr-count cal-lsn'>" +
        "<span class='cr-dd' id='calPick'>" +
          // a search box on the rack, like Home's; STUDENT on it, the magnifier where LESSONS has its count (user, 2026-12-08)
          "<span class='cal-search'><svg viewBox='0 0 16 16' aria-hidden='true'><circle cx='7' cy='7' r='4.5'/><path d='M10.4 10.4 14 14'/></svg>" +
          "<input class='rpm-field' id='calPickIn' placeholder='Student' aria-label='Find a student' autocomplete='off' onfocus='_calPickOpen()' onclick='_calPickOpen()' oninput='_calPickOpen();_calPickHi=0;_calPickRender()' onkeydown='_calPickKey(event)'></span>" +
          "<span class='cr-ddpanel'>" +
          "<span class='cash-dd-list' id='calPickList' hidden></span></span>" +
        "</span>" +
        "<span class='cal-lsn-top'><small>Lessons</small><b id='calCount'>–</b></span>" +
        "</span>" +
        "<span class='cr-lr' data-tip='W = weekly, B = biweekly this week.'><b>W</b><i id='calMeterL'></i><b>B</b><i id='calMeterR'></i></span>" +
        "</span>" +
        // the six tools as square buttons in one line (user, 2026-12-08; were a 6-way knob)
        "<span class='cl-seg cal-tools'>" + _calToolsHtml() + "</span>" +
        // both ON-toggle groups together on the right, one divider between them (user, 2026-11-20: the screws moved up, so the gap is free)
        "<span class='cl-seg cal-obs'>" +
        "<span class='cr-ob-grp'>" +
        // three in a column (user, 2026-11-20): Birth. / Doct. / Pers., then Holid. / Gigs
        "<span class='cr-ob-colm'>" +
        "<span class='cr-ob-cell'><span class='cr-cap'>Birthdays</span><span class='cr-ob-row'><button class='cr-ob" + (_calShown('birthdays') ? " lit" : "") + "' data-cal='birthdays' data-tip='Instant.\nShows or hides the Birthdays calendar.' oncontextmenu='_calCalMenu(event,this.dataset.cal)' onclick='_calToggleCal(\"birthdays\")'>ON</button><i class='cr-led'></i></span></span>" +
        "<span class='cr-ob-cell'><span class='cr-cap'>Doctors</span><span class='cr-ob-row'><button class='cr-ob" + (_calShown('doctors') ? " lit" : "") + "' data-cal='doctors' data-tip='Instant.\nShows or hides the Doctors calendar.\nRight-click: New event.' oncontextmenu='_calCalMenu(event,this.dataset.cal)' onclick='_calToggleCal(\"doctors\")'>ON</button><i class='cr-led'></i></span></span>" +
        "<span class='cr-ob-cell'><span class='cr-cap'>Personal</span><span class='cr-ob-row'><button class='cr-ob" + (_calShown('personal') ? " lit" : "") + "' data-cal='personal' data-tip='Instant.\nShows or hides the Personal calendar.\nRight-click: New event.' oncontextmenu='_calCalMenu(event,this.dataset.cal)' onclick='_calToggleCal(\"personal\")'>ON</button><i class='cr-led'></i></span></span>" +
        "</span>" +
        // Holid. + Gigs together (user, 2026-11-20)
        "<span class='cr-ob-colm'>" +
        "<span class='cr-ob-cell'><span class='cr-cap'>Holidays</span><span class='cr-ob-row'><button class='cr-ob" + (_calShown('rpmhol') ? " lit" : "") + "' data-cal='rpmhol' data-tip='Instant.\nShows or hides RPM holidays (the Holidays tab list).' oncontextmenu='_calCalMenu(event,this.dataset.cal)' onclick='_calToggleCal(\"rpmhol\")'>ON</button><i class='cr-led'></i></span></span>" +
        "<span class='cr-ob-cell'><span class='cr-cap'>Gigs</span><span class='cr-ob-row'><button class='cr-ob" + (_calShown('gigs') ? " lit" : "") + "' data-cal='gigs' data-tip='Instant.\nShows or hides the Gigs calendar.\nRight-click: New event.' oncontextmenu='_calCalMenu(event,this.dataset.cal)' onclick='_calToggleCal(\"gigs\")'>ON</button><i class='cr-led'></i></span></span>" +
        "</span>" +
        "</span>" +
        "<i class='cal-obs-div'></i>" +
        // the lesson calendars in the same cream ON + red LED look as Birth. / Doct. (user, 2026-11-18; were red push buttons)
        "<span class='cr-ob-grp cal-ob-lessons'>" +
        // the three lesson calendars in one column (user, 2026-11-20)
        "<span class='cr-ob-colm'>" +
        "<span class='cr-ob-cell'><span class='cr-cap'>Weekly</span><span class='cr-ob-row'><button class='cr-ob" + (_calShown('weekly') ? " lit" : "") + "' data-cal='weekly' data-tip='Instant.\nShows or hides the Weekly calendar.' oncontextmenu='_calCalMenu(event,this.dataset.cal)' onclick='_calToggleCal(\"weekly\")'>ON</button><i class='cr-led'></i></span></span>" +
        "<span class='cr-ob-cell'><span class='cr-cap'>Biweekly</span><span class='cr-ob-row'><button class='cr-ob" + (_calShown('biweekly') ? " lit" : "") + "' data-cal='biweekly' data-tip='Instant.\nShows or hides the Biweekly calendar.' oncontextmenu='_calCalMenu(event,this.dataset.cal)' onclick='_calToggleCal(\"biweekly\")'>ON</button><i class='cr-led'></i></span></span>" +
        "<span class='cr-ob-cell'><span class='cr-cap'>Trial</span><span class='cr-ob-row'><button class='cr-ob" + (_calShown('trial') ? " lit" : "") + "' data-cal='trial' data-tip='Instant.\nShows or hides the Trial calendar.' oncontextmenu='_calCalMenu(event,this.dataset.cal)' onclick='_calToggleCal(\"trial\")'>ON</button><i class='cr-led'></i></span></span>" +
        "</span>" +
        "</span>" +
        "</span>" +
      "</div>" +
    "</div>" +
    "<div class='cal-status' id='calStatus'></div>" +
    "<div class='cal-wrap'><div class='cal-inner'>" +
      // corner screws + the top two over the rails removed (user, 2026-11-18); only the bottom two over the rails stay
      "<span class='cr-bolt' style='left:8.5px;bottom:8.5px'></span><span class='cr-bolt' style='right:8.5px;bottom:8.5px'></span>" +   // and two at the bottom, matching (user, 2026-11-18)
      // the days row: no screws (user, 2026-11-03)
      "<div class='cal-head'><div></div>";

  for (var d = 0; d < 7; d++) {
    var day = _calAddDays(mon, d);
    // the rack's two screws: top of the days row, on the Mon | Tue and Sat | Sun lines (user, 2026-11-20)
    html += "<div class='" + (_calYmd(day) === today ? 'today' : '') + "'>" + CAL_DAYS[d].toUpperCase() + "<b>" + day.getDate() + "</b>" + "</div>";   // no screws in the days row: the two over the old narrower rails are gone (2026-12-24)
  }
  html += "</div><div class='cal-body' id='calGridBody' style='height:" + totalPx + "px'><div class='cal-gutter'>";

  // Hour labels on the half hours (10:30 AM … 9:30 PM), like the lessons; the grid starts at 10:30, on the header line
  for (var m = CAL_DAY_START; m <= CAL_DAY_END; m += 30) {
    var top = (m - CAL_DAY_START) / 60 * CAL_HOUR_PX;
    if (m % 60 === 30) html += "<div class='cal-hr' style='top:" + top + "px'>" + _calHourLabel(m) + "</div>";
  }
  html += "</div>";
  for (var c = 0; c < 7; c++) {
    html += "<div class='cal-col" + (_calYmd(_calAddDays(mon, c)) === today ? ' today' : '') + "' data-day='" + c + "'></div>";
  }
  for (var l = CAL_DAY_START + 30; l < CAL_DAY_END; l += 30) {
    html += "<div class='cal-line" + (l % 60 === 30 ? '' : ' half') + "' style='top:" + ((l - CAL_DAY_START) / 60 * CAL_HOUR_PX) + "px'></div>";
  }
  html += "</div></div></div>";   // no bottom panel, no right column (user, 2026-11-03)
  body.innerHTML = html;
}

function _calRenderEvents() {
  var cols = document.querySelectorAll('#calGridBody .cal-col');
  if (!cols.length) return;
  for (var i = 0; i < cols.length; i++) cols[i].innerHTML = '';

  var mon = _calMonday(_calWeekOffset);
  var now = new Date();
  _calLayoutLanes();

  _calEvents.forEach(function(ev) {
    var col = cols[ev.dayIdx];
    if (!col || !_calShown(ev.calType)) return;   // its rack button is off
    var s = Math.max(ev.startMin, CAL_DAY_START);
    var e = Math.min(ev.endMin, CAL_DAY_END);
    if (e <= s) return; // entirely outside 10:30–9:30

    var color = CAL_COLORS[ev.calType] || '#777';
    var el = document.createElement('div');
    var endDate = _calAddDays(mon, ev.dayIdx); endDate.setHours(0, ev.endMin, 0, 0);
    ev.past = endDate < now;
    el.className = 'cal-ev' + (ev.past ? ' past' : '');
    el.style.top    = ((s - CAL_DAY_START) / 60 * CAL_HOUR_PX) + 'px';
    el.style.height = Math.max(((e - s) / 60 * CAL_HOUR_PX) - 2, 16) + 'px';
    if (ev._lanes > 1) {   // shares its time with another lesson: side by side, like Google Calendar
      el.style.left  = 'calc((100% - 3px) * ' + ev._lane + ' / ' + ev._lanes + ' + 3px)';
      el.style.width = 'calc((100% - 3px) / ' + ev._lanes + ' - 3px)';
      el.style.right = 'auto';
    }
    // Solid, not see-through, one even fill, no left bar (user, 2026-11-02): a dark mix of the colour.
    el.style.backgroundColor = 'color-mix(in oklab, ' + color + ' 24%, #1a1a1a)';   // colour only: the shading comes from .cal-ev
    el.title = ev.title + ' · ' + _calFmt(ev.startMin) + (ev.past ? ' · past, locked' : ' · click: skip / reschedule · drag: move');
    el.innerHTML = "<div class='n'>" + _calEsc(String(ev.title || '').trim().split(/\s+/)[0]) + "</div><div class='t'>" + _calFmt(ev.startMin) + "</div>";   // first name only: no two current students share one (user, 2026-12-08); the full name stays in the tooltip
    el._ev = ev;
    if (!ev.past) el.addEventListener('pointerdown', _calDragStart);
    col.appendChild(el);
  });

  // The other calendars: all-day ones as slim strips at the top of the day, timed ones as read-only cards
  var stack = {};
  _calRpmHol(mon).concat(_calOther).forEach(function(ev) {
    var col = cols[ev.dayIdx];
    if (!col || !_calShown(ev.calType)) return;
    var color = CAL_OTHER_COLORS[ev.calType] || '#777';
    var el = document.createElement('div');
    el.style.backgroundColor = 'color-mix(in oklab, ' + color + ' 30%, #1a1a1a)';
    el.title = ev.title + (ev.allDay ? ' · all day' : ' · ' + _calFmt(ev.startMin));
    if (ev.allDay) {
      var n = stack[ev.dayIdx] = (stack[ev.dayIdx] || 0) + 1;
      el.className = 'cal-ev cal-ext cal-allday';
      el.style.top = (2 + (n - 1) * 18) + 'px';
      el.innerHTML = "<div class='n'>" + _calEsc(ev.title) + "</div>";
    } else {
      var s = Math.max(ev.startMin, CAL_DAY_START), e = Math.min(ev.endMin, CAL_DAY_END);
      if (e <= s) return;
      el.className = 'cal-ev cal-ext';
      el.style.top    = ((s - CAL_DAY_START) / 60 * CAL_HOUR_PX) + 'px';
      el.style.height = Math.max(((e - s) / 60 * CAL_HOUR_PX) - 2, 16) + 'px';
      el.innerHTML = "<div class='n'>" + _calEsc(ev.title) + "</div><div class='t'>" + _calFmt(ev.startMin) + "</div>";
    }
    col.appendChild(el);
  });

  // Red "now" line on today's column
  if (_calWeekOffset === 0) {
    var nm = now.getHours() * 60 + now.getMinutes();
    var tc = cols[(now.getDay() + 6) % 7];
    if (tc && nm >= CAL_DAY_START && nm <= CAL_DAY_END) {
      var line = document.createElement('div');
      line.className = 'cal-now';
      line.style.top = ((nm - CAL_DAY_START) / 60 * CAL_HOUR_PX) + 'px';
      tc.appendChild(line);
    }
  }
}

// ── Drag to move ────────────────────────────────────────────────────────────

var _calDrag = null;

// Lessons on the same day whose times overlap (2026-10-15): each gets a lane (ev._lane) and the group shares
// the column width (ev._lanes). A group is every lesson chained by overlaps; a lane is reused once its lesson ends.
function _calLayoutLanes() {
  var byDay = {};
  _calEvents.forEach(function(ev) { (byDay[ev.dayIdx] = byDay[ev.dayIdx] || []).push(ev); });
  Object.keys(byDay).forEach(function(k) {
    var list = byDay[k].sort(function(a, b) { return a.startMin - b.startMin || b.endMin - a.endMin; });
    var group = [], laneEnds = [], groupEnd = -1;
    function close() { group.forEach(function(g) { g._lanes = laneEnds.length; }); group = []; laneEnds = []; }
    list.forEach(function(ev) {
      if (ev.startMin >= groupEnd) close();
      var lane = 0;
      while (lane < laneEnds.length && laneEnds[lane] > ev.startMin) lane++;
      laneEnds[lane] = ev.endMin;
      ev._lane = lane;
      group.push(ev);
      groupEnd = Math.max(groupEnd, ev.endMin);
    });
    close();
  });
}

function _calDragStart(e) {
  if (e.button !== 0) return;
  var el = e.currentTarget;
  _calDrag = { el: el, ev: el._ev, x: e.clientX, y: e.clientY, moved: false,
               dayIdx: el._ev.dayIdx, startMin: el._ev.startMin };
  el.setPointerCapture(e.pointerId);
  el.addEventListener('pointermove', _calDragMove);
  el.addEventListener('pointerup', _calDragEnd);
  el.addEventListener('pointercancel', _calDragEnd);
}

// Smooth drag (user, 2026-11-02: it was slow and glitchy): the columns are measured once when
// the drag starts, the card stays in its own column and slides with a transform (moving it into
// another column dropped the pointer capture), and it updates once per frame.
function _calDragMove(e) {
  var d = _calDrag;
  if (!d) return;
  if (!d.moved && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 5) return;
  if (!d.moved) {
    d.moved = true;
    d.el.classList.add('dragging');
    d.el.style.left = '3px'; d.el.style.right = '3px'; d.el.style.width = '';   // full width while it moves
    d.rects = [].map.call(document.querySelectorAll('#calGridBody .cal-col'), function(c) { return c.getBoundingClientRect(); });
    d.top0 = parseFloat(d.el.style.top) || 0;
    d.t = d.el.querySelector('.t');
  }
  d.cx = e.clientX; d.cy = e.clientY;
  if (!d.raf) d.raf = requestAnimationFrame(function() { d.raf = 0; _calDragPaint(d); });
}

function _calDragPaint(d) {
  if (_calDrag !== d) return;
  var rs = d.rects, dayIdx = d.ev.dayIdx;
  for (var i = 0; i < rs.length; i++) {
    if (d.cx >= rs[i].left && d.cx < rs[i].right) { dayIdx = i; break; }
    if (i === 0 && d.cx < rs[i].left) { dayIdx = 0; break; }
    if (i === rs.length - 1 && d.cx >= rs[i].right) dayIdx = i;
  }
  var dur   = d.ev.endMin - d.ev.startMin;
  var raw = d.ev.startMin + (d.cy - d.y) / CAL_HOUR_PX * 60, start;
  if (d.ev.recurring) {
    // Regular lessons land only on half past, an hour at a time; trials keep 15-minute steps (user, 2026-11-04)
    start = Math.round((raw - 30) / 60) * 60 + 30;
    start = Math.min(Math.max(start, Math.ceil((CAL_DAY_START - 30) / 60) * 60 + 30), Math.floor((CAL_DAY_END - dur - 30) / 60) * 60 + 30);
  } else {
    start = d.ev.startMin + Math.round((raw - d.ev.startMin) / CAL_SNAP) * CAL_SNAP;
    start = Math.min(Math.max(start, CAL_DAY_START), CAL_DAY_END - dur);
  }
  var dx = rs[dayIdx].left - rs[d.ev.dayIdx].left;
  var dy = ((start - CAL_DAY_START) / 60 * CAL_HOUR_PX) - d.top0;
  d.el.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
  if (start !== d.startMin) d.t.textContent = _calFmt(start);
  d.dayIdx = dayIdx; d.startMin = start;
}

function _calDragEnd() {
  var d = _calDrag;
  _calDrag = null;
  if (!d) return;
  if (d.raf) cancelAnimationFrame(d.raf);
  d.el.removeEventListener('pointermove', _calDragMove);
  d.el.removeEventListener('pointerup', _calDragEnd);
  d.el.removeEventListener('pointercancel', _calDragEnd);
  d.el.classList.remove('dragging');
  if (!d.moved) { _calRenderEvents(); _calOpenActions(d.ev); return; }
  if (d.dayIdx === d.ev.dayIdx && d.startMin === d.ev.startMin) { _calRenderEvents(); return; }

  var mon      = _calMonday(_calWeekOffset);
  var target   = _calAddDays(mon, d.dayIdx); target.setHours(0, d.startMin, 0, 0);
  if (target < new Date()) { _calRenderEvents(); _calSetStatus("Can't move a lesson into the past"); return; }

  var newEnd   = d.startMin + (d.ev.endMin - d.ev.startMin);
  var overlaps = _calEvents.filter(function(o) {
    return o !== d.ev && o.dayIdx === d.dayIdx && o.startMin < newEnd && o.endMin > d.startMin;
  }).map(function(o) { return o.title; });

  // The same Reschedule / Skip box a click opens (2026-10-05), so a drag is
  // logged with who asked and why. Reschedule starts at the dropped day/time.
  _calRenderEvents();
  _calOpenActions(d.ev, { ymd: _calYmd(_calAddDays(mon, d.dayIdx)), time: _calFmt(d.startMin),
    label: _calDayLabel(_calAddDays(mon, d.dayIdx)) + ' · ' + _calFmt(d.startMin), overlaps: overlaps });
}

// ── Controls ────────────────────────────────────────────────────────────────

// Click or drag on a lesson → Home's Reschedule / Skip chooser and popups
// (tabs/student.js): same backend, same Skip Logs and Reschedule Logs. A drag
// passes `to` (dropped day, time, overlaps) so Reschedule starts there.
// Results refresh this grid.
function _calOpenActions(ev, to) {
  if (_calSample) { _calSetStatus('Sample only · Skip / Reschedule need real data'); return; }
  var p = ev.date.split('-');
  var lesson = { date: ev.date, dateLabel: _calDayLabel(new Date(+p[0], +p[1] - 1, +p[2])), time: _calFmt(ev.startMin),
                 id: ev.id, stamp: ev.startMs };   // id + stamp → backend acts on this exact event
  // A click (no drag) opens the Change appointment window (user, 2026-10-27), the
  // Log window's 8 weeks with this lesson picked: ✕ skips it, a green day's ✓ moves it.
  // A drag, or a lesson outside those 8 weeks, keeps the Skip / Reschedule chooser.
  var today = _stToday(), last = _stMondayOf(today); last = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 56);
  var d0 = new Date(+p[0], +p[1] - 1, +p[2]);
  if (!to && d0 >= today && d0 < last && typeof _imReschedule === 'function') {
    _imReschedule(ev.title, { pre: ev.date, time: lesson.time, onDone: function() { _calLoad(); } });
    return;
  }
  // A drag goes straight to Reschedule (user, 2026-11-21; was the Skip / Reschedule chooser):
  // the lesson picked, the dropped day and time already decided, so only Who asked → Confirm move.
  var tp = to && to.ymd.split('-'), d1 = tp && new Date(+tp[0], +tp[1] - 1, +tp[2]);
  if (to && d0 >= today && d0 < last && d1 >= today && d1 < last && typeof _imReschedule === 'function') {
    _imReschedule(ev.title, { mode: 'move', pre: ev.date, time: lesson.time, drop: to, onDone: function() { _calLoad(); } });
    return;
  }
  _stOpenLessonActions(ev.title, lesson, {
    fromCalendar: true,
    to: to,
    // No success line (2026-10-05): the window closes and the grid redraws
    // with the lesson in its new spot; a failure shows in the window itself.
    onDone: function() { _calLoad(); },
    onFail: function() {}
  });
}

// Up / down only move the display at once; the week loads once the clicks stop (user, 2026-11-20:
// 3 weeks away was 3 full loads). Back to this week (the display) loads straight away.
// The arrows stay live while a week loads, and a click drops that load (user, 2026-12-14: they went dead
// until the week was in; the wait was 450). .cal-wait: the old week's lessons can't be clicked meanwhile.
var CAL_SHIFT_WAIT = 800;
var _calShiftTimer = null;
function _calShift(dir) {
  _calWeekOffset = dir === 0 ? 0 : _calWeekOffset + dir;
  clearTimeout(_calShiftTimer);
  if (dir === 0) { _calLoad(); return; }
  _calLoadToken++;   // the week being loaded is no longer wanted
  var body = document.getElementById('calBody');
  if (body) body.classList.add('cal-wait');
  var lcd = document.querySelector('#calBody .cl-week .cr-lcd');
  if (lcd) {
    var mon = _calMonday(_calWeekOffset), sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    lcd.innerHTML = _calWeekLabel(mon, sun);
  }
  _calShiftTimer = setTimeout(function () { _calLoad(); }, CAL_SHIFT_WAIT);
}

function _calGoogleOpen() {
  var g = document.getElementById('calGoogle');
  return g && g.style.display !== 'none';
}

// The six tools (user, 2026-12-08; were the 6-way knob): G. Cal. / Analyze / Fixed S. / Slot ch. / S. Notes / Skips.
function _calToolsHtml() {
  var b = function(i, txt, tip) {
    return "<span class='cal-tool'><span class='hr-cap'>" + txt + "</span><button class='hr-pb' onclick='_calSw(" + i + ")' data-tip='" + tip + "'></button></span>";
  };
  return b(0, 'G. Cal.', 'Opens a new tab.\nGoogle Calendar, this week.') +
    b(1, 'Analyze', 'Opens a window.\nNext week&#39;s warnings, suggestions only.') +
    b(2, 'Fixed S.', 'Instant.\nThe Fixed schedule view.') +
    b(4, 'Slot ch.', 'Instant.\nGoes to Slot change.') +
    b(3, 'S. Notes', 'Instant.\nGoes to Student Notes.') +
    b(5, 'Skips', 'Instant.\nGoes to Skips: skips and reschedules, × deletes a mistake.');
}
function _calSw(i) {
  if (i === 0) window.open("https://calendar.google.com/calendar/r/week", "_blank", "noopener");
  else if (i === 1) _calAnalyze();
  else if (i === 2) _calSetView('fixed');
  else if (i === 4) switchTab('slotchange');
  else if (i === 5) switchTab('skips');
  else switchTab('studentnotes');
}

function _calToggleGoogle() {
  var g  = document.getElementById('calGoogle');
  var ce = document.getElementById('calEmbed');
  var open = !_calGoogleOpen();
  g.style.display = open ? 'block' : 'none';
  if (open && !ce.src) ce.src = ce.getAttribute('data-src');
  var b = document.getElementById('calGoogleBtn');
  if (b) b.classList.toggle('lit', open);   // the GOOGLE button lit while the view is open
}

function _calSetStatus(msg, busy) {
  var s = document.getElementById('calStatus');
  if (!s) return;
  if (busy) s.innerHTML = "<span class='rpm-loading is-inline'>" + msg + "</span>";   // spinning ring while it loads (user, 2026-10-21)
  else s.textContent = msg || '';
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function _calMonday(offset) {
  var n = new Date();
  var d = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + offset * 7);
  return d;
}
function _calAddDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
function _calPad(n) { return (n < 10 ? '0' : '') + n; }
function _calYmd(d) { return d.getFullYear() + '-' + _calPad(d.getMonth() + 1) + '-' + _calPad(d.getDate()); }
function _calDayLabel(d) { return CAL_DAYS[(d.getDay() + 6) % 7] + ' ' + CAL_MONTHS[d.getMonth()] + ' ' + d.getDate(); }
function _calFmt(min) {
  var h = Math.floor(min / 60), m = min % 60;
  return ((h % 12) || 12) + ':' + _calPad(m) + ' ' + (h < 12 ? 'AM' : 'PM');
}
function _calHourLabel(min) { var h = Math.floor(min / 60), m = min % 60; return ((h % 12) || 12) + (m ? ':' + (m < 10 ? '0' : '') + m : '') + (h < 12 ? ' AM' : ' PM'); }
function _calEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

// Localhost preview only (no script URL): a believable week to design against.
function _calSampleEvents(mon) {
  var list = [
    [0, 13 * 60 + 15, 'Gene Chou', 'weekly'],
    [0, 16 * 60 + 30, 'Jean Gabriel', 'biweekly'],
    [0, 17 * 60 + 30, 'Weekly Student', 'weekly'],
    [1, 18 * 60 + 30, 'Yaxu', 'biweekly'],
    [1, 19 * 60 + 30, 'Weekly Student', 'weekly'],
    [2, 17 * 60 + 30, 'Jordan', 'biweekly'],
    [2, 19 * 60 + 30, 'Charlotte', 'biweekly'],
    [3, 15 * 60,      'Trial Student', 'trial'],
    [3, 18 * 60 + 30, 'Weekly Student', 'weekly'],
    [4, 17 * 60 + 30, 'Weekly Student', 'weekly'],
    [6, 10 * 60 + 30, 'Flora', 'biweekly'],
    [6, 13 * 60 + 30, 'Cathy', 'weekly']
  ];
  return list.map(function(x, i) {
    var d = _calAddDays(mon, x[0]); d.setHours(0, x[1], 0, 0);
    return { id: 'sample' + i, calType: x[3], title: x[2], date: _calYmd(d), dayIdx: x[0],
             startMin: x[1], endMin: x[1] + 60, startMs: d.getTime(), recurring: x[3] !== 'trial' };
  });
}

function _calInjectStyle() {
  if (document.getElementById('calStyle')) return;
  var st = document.createElement('style');
  st.id = 'calStyle';
  st.textContent =
    // The portal column is narrow; the grid breaks out wider on desktop so all 7 days fit.
    "#calBody,#calGoogle{width:min(calc(var(--rpm-col) - 8px),calc(100vw - 40px));position:relative;left:50%;transform:translateX(-50%)}" +   // the Home rack's width (user, 2026-12-08; was up to 1200)
    // ── The rack (user, 2026-11-03): the amp head's frame, handles, screws, two 64px rows ──
    // a rack unit, not an amp: one thin border; its edges line up with the cab's outer ring (user, 2026-11-03)
    ".cal-bar.cr{position:relative;box-sizing:border-box;margin:-5px 0 12px;border:1px solid #2c2c2c;border-radius:6px;background-color:var(--box)}" +   // 12px under the amp's feet, the same as above the week (user, 2026-11-04)
    "" +
    ".cr-row{display:flex;align-items:center;gap:10px;height:64px;padding:0 40px}.cr-row+.cr-row{border-top:1px solid #2c2c2c}" +
    ".cr-sp{flex:1}.cr-pair{display:inline-flex;gap:10px}" +
    ".cr-bolt{position:absolute;width:15px;height:15px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#6a6a6a,#2b2b2b 55%,#111 80%);box-shadow:0 1px 2px #000,inset 0 0 0 1px #0a0a0a}" +
    ".cr-bolt:before,.cr-bolt:after{content:'';position:absolute;left:3px;right:3px;top:6.5px;height:2px;background:#111;border-radius:1px}.cr-bolt:after{transform:rotate(90deg)}" +
    ".cr-knob{position:relative;flex:none;width:44px;height:44px;display:flex;align-items:center;justify-content:center}" +
    ".cr-ticks{position:absolute;inset:0;background:repeating-conic-gradient(from -136deg,#555 0 2deg,transparent 2deg 27deg);" +
      "-webkit-mask:radial-gradient(circle,transparent 17px,#000 18px,#000 21px,transparent 22px),conic-gradient(from -137deg,#000 0 274deg,transparent 274deg);-webkit-mask-composite:source-in;" +
      "mask:radial-gradient(circle,transparent 17px,#000 18px,#000 21px,transparent 22px),conic-gradient(from -137deg,#000 0 274deg,transparent 274deg);mask-composite:intersect}" +
    ".cr-kn{position:relative;width:30px;height:30px;border-radius:50%;background:radial-gradient(circle at 40% 30%,#4a4a4a,#1c1c1c 60%,#0e0e0e);box-shadow:0 2px 4px #000,inset 0 1px 0 rgba(255,255,255,.1)}" +
    ".cr-kn:after{content:'';position:absolute;left:14px;top:3px;width:2px;height:9px;border-radius:1px;background:#ddd}" +
    ".cr-btn{flex:none;width:28px;height:28px;display:flex;align-items:center;justify-content:center;border:1px solid #2c2c2c;border-radius:4px;background:#151515;color:var(--t-faint);font:12px 'DM Mono',monospace;cursor:pointer;box-shadow:inset 0 1px 0 rgba(255,255,255,.04),0 1px 0 #000}" +   // the arrows in the now line's grey (user, 2026-11-03) +
    ".cr-btn:hover{border-color:#555}" +
    ".cr-lcd{flex:none;height:44px;min-width:190px;padding:0 12px;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.25;border-radius:3px;background:#0a0c0a;border:1px solid #222;" +
      "box-shadow:inset 0 2px 6px rgba(0,0,0,.8);font:12px 'DM Mono',monospace;letter-spacing:2px;color:oklch(.72 .08 145);text-shadow:0 0 5px oklch(.63 .19 145 / .35)}" +
    ".cr-lcd small{font-size:10px;letter-spacing:1.5px;opacity:.75}.cr-lcd.back{cursor:pointer}.cr-lcd.back:hover{color:oklch(.80 .09 145)}" +
    ".cr-col{display:flex;flex-direction:column;align-items:center;gap:4px}" +
    ".cr-cap{font:8px 'DM Mono',monospace;letter-spacing:1.2px;text-transform:uppercase;color:#6e6e6e;white-space:nowrap}" +
    ".cr-pb{width:22px;height:22px;padding:0;border-radius:3px;background:linear-gradient(#3a3a3a,#232323);box-shadow:0 1px 0 #000,inset 0 1px 0 rgba(255,255,255,.12);border:1px solid #111;cursor:pointer}" +
    ".cr-pb.lit{background:linear-gradient(oklch(.65 .16 29),oklch(.54 .17 29));box-shadow:0 0 6px oklch(.63 .19 29 / .4),inset 0 1px 0 rgba(255,255,255,.35)}" +

    ".cr-vu{display:block;flex:none;font-family:'DM Mono',monospace;filter:brightness(.88) drop-shadow(0 1px 1px #000)}" +
    ".cr-vents{display:flex;gap:4px}.cr-vents i{width:3px;height:18px;border-radius:2px;background:#0a0a0a;box-shadow:inset 0 1px 1px #000,0 1px 0 #1f1f1f}" +
    ".cr-count{min-width:40px;height:26px;padding:0 10px;display:flex;align-items:center;justify-content:center;border-radius:2px;background:#1b1006;border:1px solid #000;box-shadow:inset 0 2px 5px rgba(0,0,0,.9);" +
      "font:500 10px 'DM Mono',monospace;letter-spacing:1.5px;color:oklch(.72 .14 70);text-shadow:0 0 5px oklch(.63 .19 60 / .4)}" +
    ".cr-dd{position:relative}.cr-ddlab{cursor:pointer;user-select:none}.cr-ddlab:hover,.cr-dd.open .cr-ddlab{color:var(--t-text)}" +
    ".cr-ddpanel{display:none;position:absolute;bottom:calc(100% + 10px);left:-10px;z-index:20;width:210px;padding:6px;border-radius:8px;background:#121212;border:1px solid #333;box-shadow:0 8px 20px rgba(0,0,0,.6)}" +
    ".cr-dd.open .cr-ddpanel{display:block}.cr-ddpanel .rpm-field{width:100%;font-size:12px;margin-bottom:4px}" +
    ".cal-search{position:relative;display:block;width:160px}.cal-search svg{position:absolute;left:10px;top:calc(50% - 6.5px);width:13px;height:13px;fill:none;stroke:var(--muted);stroke-width:1.6;stroke-linecap:round;pointer-events:none}" +
    ".cal-search .rpm-field{width:100%;box-sizing:border-box;padding:6px 10px 6px 30px;border-radius:6px;border-color:rgba(255,255,255,0.22);color:var(--t-bright);font-size:12px}.cal-search .rpm-field:focus{outline:none;border-color:var(--muted)}" +
    ".cr-ddpanel .cash-dd-list{position:static;display:block;max-height:280px;border:none;box-shadow:none;padding:0;background:transparent}" +
    ".cr-lr{height:26px;width:80px;padding:0 6px;display:grid;grid-template-columns:7px 1fr;align-content:center;gap:3px 4px;align-items:center;border-radius:3px;background:#0a0c0a;border:1px solid #222;box-shadow:inset 0 2px 6px rgba(0,0,0,.8)}" +
    ".cr-lr b{font:500 7px 'DM Mono',monospace;color:oklch(.72 .08 145 / .75);text-shadow:0 0 6px oklch(.63 .19 145 / .4)}" +
    ".cr-lr i{--v:0%;display:block;height:5px;border-radius:1px;background:repeating-linear-gradient(90deg,transparent 0 5px,#0a0c0a 5px 6px),linear-gradient(90deg,oklch(.72 .08 145) 0 var(--v),oklch(.28 .04 145) var(--v));box-shadow:0 0 5px oklch(.63 .19 145 / .25);transition:--v .4s}" +
    ".cr-legend{display:flex;flex-direction:column;gap:3px}.cr-legend span{display:inline-flex;align-items:center;gap:5px;font:8px 'DM Mono',monospace;letter-spacing:1.2px;text-transform:uppercase;color:#6e6e6e}" +
    ".cr-legend i{width:6px;height:6px;border-radius:50%;opacity:.85}" +
    ".cr-legend .wk i{background:" + CAL_COLORS.weekly + ";box-shadow:0 0 4px " + CAL_COLORS.weekly + "}.cr-legend .bi i{background:" + CAL_COLORS.biweekly + ";box-shadow:0 0 4px " + CAL_COLORS.biweekly + "}.cr-legend .tr i{background:" + CAL_COLORS.trial + ";box-shadow:0 0 4px " + CAL_COLORS.trial + "}" +
    ".cal-status{min-height:0;margin:0 auto 10px;text-align:center;font-size:11px;color:var(--t-faint)}.cal-status:empty{display:none}" +
    ".cal-btn{padding:6px 10px;white-space:nowrap;font-size:12px;background:transparent;color:var(--text);border:1px solid var(--border);border-radius:4px;cursor:pointer;font-family:inherit}" +
    ".cal-btn:hover:where(:not(:disabled)){border-color:#555}" +
    ".cal-sv-acts{position:absolute;top:24px;right:0;display:flex;flex-direction:column;align-items:stretch;gap:10px}" +   // both buttons the wider one's width (user, 2026-11-09; were each their own width)
    ".st-win.cal-sv-win{width:min(702px,96vw);background-image:linear-gradient(to right,transparent calc(100% - 250px),color-mix(in srgb,#ffffff 11%,transparent) calc(100% - 250px),color-mix(in srgb,#ffffff 11%,transparent) calc(100% - 249px),rgba(0,0,0,.22) calc(100% - 249px));background-attachment:local}" +
    ".st-win.cal-sv-win>.settings-title{margin-right:242px}" +
    ".cal-sv-cols{position:relative;display:grid;grid-template-columns:minmax(0,1fr) 210px;gap:32px;align-items:start}" +
    ".cal-sv-t{font-family:'DM Mono',monospace;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#7c7c7c;margin:0 0 12px}" +
    // Next week window (user, 2026-11-18): a heading per rule, a row per warning, Known on the right
    ".cal-az-win{width:min(640px,calc(100vw - 40px))}#calAzBody .cal-sv-t{margin:18px 0 8px}#calAzBody .cal-sv-t:first-child{margin-top:0}" +
    ".cal-az-row{display:grid;grid-template-columns:110px 1fr auto;gap:12px;align-items:baseline;padding:7px 0;border-top:1px solid #222;color:var(--t-normal);font-size:13px}.cal-az-row:first-child{border-top:none}" +
    ".cal-az-row b{font-weight:500;color:var(--muted);font-family:'DM Mono',monospace;font-size:12px;letter-spacing:0.5px}.cal-az-row i{font-style:normal;color:var(--muted)}" +
    ".cal-az-row.known{opacity:.45}.cal-az-note{margin-top:14px;color:var(--muted);font-size:12px}.cal-az-foot{margin-top:16px;text-align:right}" +
    ".cal-sv-main .cal-sv-t{margin-top:8px;margin-bottom:16px}.cal-sv-side{position:absolute;top:-106px;bottom:-24px;right:0;width:210px;display:flex;flex-direction:column;justify-content:center}" +   // no lines (user, 2026-11-02); List view centred in the whole window's height, as the Log window's Shortcuts
    ".cal-sv-dates{display:flex;flex-direction:column;gap:6px;font-size:12px}" +
    // List rows: just the days, no borders (user, 2026-11-02).
    ".cal-sv-strips{margin-top:0}.cal-sv-dates>div:not(.empty-state){display:flex;align-items:baseline;gap:12px;padding:5px 2px;color:var(--t-normal)}" +
    ".cal-sv-dates i{font-style:normal;color:var(--t-faint)}.cal-sv-dates>div>i{width:20px;text-align:right}.cal-sv-dates b{display:inline-block;min-width:11ch;font-weight:normal}" +
    ".cal-sv-strips button,.cal-sv-strips button[data-past='0'][data-has='0']{cursor:default}" +
    ".cal-btn-go{background:transparent;border-color:color-mix(in srgb, var(--muted) 80%, transparent);color:var(--btn-main)}" +
    // A speaker cab under the amp head (user, 2026-11-02): the head's frame, a dark rounded inner line
    // inside a 4px body ring with its own rounded edge (styles.css .header::before).
    ".cal-ctx-note{padding:4px 12px 8px;font-size:10px;color:var(--muted)}.cm-ctx .cm-new-opt:disabled{opacity:.35;cursor:default}" +
    ".cal-ne-win{max-width:520px}.cal-ne-slots{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;user-select:none;touch-action:none}.cal-ne-slot{height:26px;border:1px solid #2c2c2c;border-radius:4px;background:#151515;color:var(--t-faint);font:11px 'DM Mono',monospace;cursor:pointer;padding:0}.cal-ne-slot:hover:where(:not(:disabled)){border-color:#555;color:var(--t-text)}.cal-ne-slot.on{background:color-mix(in oklab,oklch(.72 .08 145) 28%,#151515);border-color:oklch(.72 .08 145 / .6);color:var(--t-text)}#calNeRange{letter-spacing:1px;text-transform:none;color:var(--t-normal);margin-left:6px}.cal-ne .field-label{font-family:'DM Mono',monospace;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:var(--t-faint)}.cal-ne #calNeTimes{align-items:flex-start}.cal-ne .field-label{margin:28px 0 10px}.cal-ne .st-who{display:flex;gap:18px;margin:14px 0 0}.cal-ne #calNeTimes{margin-top:0}" +
    ".cal-ne-msg{min-height:16px;margin-top:10px;font-size:11px;color:var(--accent)}.cal-ne-btns{display:flex;justify-content:flex-end;margin-top:24px}" +
    ".cal-ext{cursor:default;z-index:1}.cal-ev.cal-allday{height:16px;padding:0 6px;font-size:9px;line-height:14px;z-index:3}.cal-ev.cal-allday .n{line-height:14px}" +   // other calendars: read only; all-day strips over the top of the day
    ".cal-bar2.cr{margin-top:0}.cal-cals{gap:18px}.cal-cal-btns{gap:12px}" +
    // Both racks the Home rack's size, like the amp over the cab (user, 2026-11-09): its width (column − 8px) and height (56px row + 8.5px top/bottom).
    // To fit: the top rack drops its fake knob + grille, LCD 190 → 170. Delete these lines to undo.
    "html body #calBody>.cal-bar.cr{width:min(calc(var(--rpm-col) - 8px),calc(100% - 8px));margin-left:auto;margin-right:auto}" +
    // and the Home rack's border + face: the amp's 4px double ring (was the plates' 2px), its box shade
    "html body #tab-calendar #calBody>.cal-bar.cr{box-shadow:0 0 0 4px #1e1e1e,0 0 0 5px #2c2c2c;background-color:var(--rpm-box-bg,var(--box));margin-bottom:12px}" +
    "html body #tab-calendar #calBody>.cal-bar.cr:first-child{margin-top:0}" +   // the gap above comes from the Home rack (styles.css, 48px between the rings on every tab; user, 2026-11-09)
    "html body #tab-calendar #calBody>.cal-bar2.cr{margin-bottom:53px}" +   // lower rack → week grid: 48px between the outer rings (user, 2026-11-09)
    "#calBody .cal-bar>.cr-row{height:56px;padding:8.5px 24px;box-sizing:content-box;gap:8px}" +
    "#calBody .cal-bar:not(.cal-bar2)>.cr-row>:is(.cr-vents,.cr-knob){display:none}" +
    "#calBody .cal-bar:not(.cal-bar2)>.cr-row{padding-left:0;padding-right:0}" +   // the spacers make the edge gaps, equal to the gaps between
    "#calBody .cal-bar:not(.cal-bar2) .cr-lcd{min-width:170px}#calBody .cal-bar .cr-lr{flex:none}#calBody .cal-bar2 .cal-cals{gap:12px}" +
    // ONE LONG RACK on the week grid (user, 2026-11-18): the calendar's full width, its ring on top + sides only, a double seam
    // onto the grid (the stacked racks' seam), the grid's top ring off so the two read as one case. One screw each side. Delete to undo.
    "html body #tab-calendar #calBody>.cal-bar.cr.cal-long{width:100%;margin:0 0 -3px!important;border:1px solid #2c2c2c;border-bottom:3px double #2c2c2c;border-radius:6px 6px 0 0;box-shadow:none!important}" +
    "html body #tab-calendar #calBody>.cal-bar.cr.cal-long::after{display:none}" +
    // the ring (the grid's plate ring) drawn round top + sides only, in ::before, so nothing clips the student list below the rack
    "html body #tab-calendar #calBody>.cal-bar.cr.cal-long::before{display:block;content:'';position:absolute;inset:-4px -4px -6px -4px;border-radius:9px 9px 0 0;pointer-events:none;box-shadow:inset 0 0 0 1px #2c2c2c,inset 0 0 0 3px #1e1e1e;clip-path:inset(0 0 3px 0)}" +
    "html body #tab-calendar #calBody>.cal-bar.cr.cal-long>.cr-bolt{display:block;margin:0}html body #tab-calendar .cal-inner>.cr-bolt{margin:0}" +
    "#calBody .cal-bar.cal-long>.cr-row{padding:8.5px 24px;gap:0}#calBody .cal-long>.cr-row>*{flex:none}#calBody .cal-long>.cr-row>.cr-sp{flex:1 1 0;min-width:8px}" +   // only the spacers make the gaps, all equal
    "body.rk-lessons #tab-calendar{--rpm-box-ring:0 0 0 2px #1e1e1e,0 0 0 3px #2c2c2c}" +   // the rack tabs' thick ring off here: the long rack + grid keep their plate ring (user, 2026-11-18)
    // the row in three parts round the rail slots: the middle part sits exactly between the rails (their hole columns ±365.5px from the middle)
    "#calBody .cal-bar.cal-long>.cr-row.cal-3{display:grid;grid-template-columns:auto minmax(0,1fr) auto;column-gap:24px;padding-left:18px!important;padding-right:18px!important;padding-left:2px;padding-right:2px}" +
    "#calBody .cal-3>.cl-seg{display:flex;align-items:center;justify-content:space-evenly;min-width:0}#calBody .cal-3 .cl-knobs,#calBody .cal-3 .cl-week{display:flex;align-items:center}" +
    "#calBody .cal-ob-lessons .cr-ob-cell .cr-cap{width:58px}" +   // room for BIWEEKLY
    "#calBody .cal-long .hr-col+.hr-col{margin-left:10px}#calBody .cal-long .cr-lcd{margin:0 8px}#calBody .cal-long .cal-search{width:90px}#calBody .cal-long .cal-search .rpm-field{height:26px}" +   // the search = the LESSONS counter's size, 90 × 26 (user, 2026-11-18; was 110 × 36)
    "html body #tab-calendar #calBody>.cal-bar.cr.cal-long,html body #tab-calendar #calBody .cal-inner{border-color:#5e4d2a}" +   // inner edges in the plates' gold piping, outer dark ring kept (user, 2026-11-18)
    "html body #tab-calendar #calBody>.cal-bar.cr.cal-long{border-bottom:1.5px solid #5e4d2a;height:85px}html body #tab-calendar #calBody .cal-bar.cal-long>.cr-row.cal-3{height:82.5px;padding-top:0;padding-bottom:0;box-sizing:border-box;align-items:center}" +   // taller rack (user, 2026-11-18; was 75.5px); no top/bottom padding so everything sits dead centre (user, 2026-11-20: it sat 8.5px low)
    "html body #tab-calendar #calBody>.cal-bar.cr.cal-long{box-shadow:0 1px 0 #2c2c2c!important}" +   // the seam like the amp's: gold 1.5px on top, grey 1px under it (user, 2026-11-19)
    "html body #tab-calendar #calBody>.cal-bar.cr.cal-long::before{bottom:-4px}" +   // the seam onto the grid: ONE amber line, not the double (user, 2026-11-18)
    "html body #tab-calendar #calBody>.cal-long~.cal-wrap>.cal-inner{border-top:1px solid #5e4d2a}" +   // the line under the rack back, now amber (user, 2026-11-18; was grey #2c2c2c)   // inner edges in the plates' gold piping, outer dark ring kept (user, 2026-11-18)
    "#calBody>.cal-long~.cal-wrap>.cal-inner{border-top-width:0;border-top-left-radius:0;border-top-right-radius:0;clip-path:inset(0 -3px -3px -3px)}" +
    // push buttons the Home rack's size: 16px, 2.5px corners (user, 2026-11-09; were 22)
    "#calBody .cal-bar .cr-pb{width:16px;height:16px;border-radius:2.5px}" +
    // Cream ON buttons + red LED for Birthdays / Doctors / Personal / Holidays (user, 2026-11-11). Delete these lines + the markup to undo.
    "#calBody .cr-ob-grp{display:flex;gap:16px}#calBody .cr-ob-colm{display:flex;flex-direction:column;gap:8px}" +
    "#calBody .cr-ob-cell{display:flex;align-items:center;gap:6px}#calBody .cr-ob-cell .cr-cap{width:38px;text-align:right;line-height:9px}" +   // short caption on the left (user, 2026-11-11)
    "#calBody .cr-ob-row{display:flex;align-items:center;gap:6px}" +
    "#calBody .cr-ob{width:17px;height:10px;padding:0;border:1px solid #0a0a0a;border-radius:1.5px;cursor:pointer;font:700 5px/8px 'DM Mono',monospace;letter-spacing:.2px;color:#111;" +   // the VU meter's face: its glow, shade and #111 ink (user, 2026-11-12: "like vu meter"; 17×10, was 20×11)
      "background:linear-gradient(to bottom,transparent 55%,rgba(0,0,0,.35)),linear-gradient(oklch(.58 .035 82),oklch(.48 .03 78));color:#2a2722;box-shadow:0 1px 0 #000,inset 0 0 2px rgba(0,0,0,.5)}" +   // off: the VU face with its lamp out (user, 2026-11-12: "this is like their on look, how about off")
    "#calBody .cr-ob.lit{color:#111;background:linear-gradient(to bottom,transparent 55%,rgba(0,0,0,.3)),radial-gradient(90% 140% at 50% 100%,oklch(.86 .06 88),oklch(.74 .06 82) 60%,oklch(.55 .05 75));box-shadow:0 1px 0 #000,inset 0 0 2px rgba(0,0,0,.4),0 0 5px oklch(.8 .08 85 / .35)}" +   // on: lit like the VU meter, a soft glow
    "#calBody .cr-led{display:block;width:5px;height:5px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#5a2420,#2a0d0b);box-shadow:inset 0 1px 1px rgba(0,0,0,.7),0 0 0 1px #0a0a0a}" +
    "#calBody .cr-ob.lit+.cr-led{background:radial-gradient(circle at 35% 35%,oklch(.78 .14 29),oklch(.6 .2 29));box-shadow:0 0 0 1px #0a0a0a,0 0 5px oklch(.63 .2 29 / .7)}" +
    // toggle names in full, in the Home rack's STUDENT / OTHERS lettering (user, 2026-11-20; were Birth. / Doct. / …)
    "html body #calBody .cal-obs .cr-ob-colm{align-items:flex-end}html body #calBody .cal-obs .cr-ob-cell .cr-cap{width:auto;text-align:right}" +   // names end flush at their ON buttons (the fixed 38 / 58px boxes were too narrow for full names)
    "html body #calBody .cal-obs .cr-cap{font:500 6.5px 'DM Mono',monospace;letter-spacing:.8px;color:#6e6e6e;text-shadow:0 -1px 0 rgba(0,0,0,.85),0 1px 0 rgba(255,255,255,.09)}" +
    "html body #calBody .cal-long .cal-lsn{height:36px;width:150px;box-sizing:border-box;padding:0 10px;flex-direction:column;align-items:stretch;justify-content:center;gap:3px}" +
    "html body #calBody .cal-lsn-top small,html body #calBody .cal-lsn-top b{font:400 10px 'DM Mono',monospace;letter-spacing:2px;opacity:1}" +   // same sizes as the week display: line 1 = 10px, line 2 = 8.5px (user, 2026-11-20)
    "#calBody .cal-lsn-top{display:flex;align-items:center;justify-content:space-between;line-height:12px}#calBody .cal-lsn .cr-dd{display:block}" +
    "html body #calBody .cal-long .cal-lsn .cal-search{width:auto;border-top:1px solid rgba(0,0,0,.55);box-shadow:0 1px 0 rgba(255,255,255,.03) inset}" +
    "html body #calBody .cal-long .cal-lsn .cal-search .rpm-field{height:14px;padding:0 0 0 15px;border:0;border-radius:0;background:transparent;box-shadow:none;font:400 8.5px 'DM Mono',monospace;letter-spacing:1.5px;color:oklch(.72 .09 70);text-shadow:none}" +
    "html body #calBody .cal-lsn .cal-search svg{left:0;top:calc(50% - 4.5px);width:9px;height:9px;stroke:oklch(.58 .09 70 / .55)}html body #calBody .cal-lsn .cal-search:focus-within svg{stroke:oklch(.72 .09 70)}" +
    "html body #calBody .cal-long .cr-lr{width:72px}" +   // the W / B meter a touch shorter (user, 2026-11-20; was 80)
    // ONE amber line between the rack and the grid (user, 2026-11-20): the rack's 1.5px bottom line only; the grid frame's top line + rings and the rack's grey under-line go
    "html body #tab-calendar #calBody>.cal-bar.cr.cal-long{box-shadow:none!important}html body #tab-calendar #calBody .cal-inner{border-top:0!important;clip-path:inset(0 -4px -4px -4px)}" +
    "#calBody .cal-3>.cl-seg:first-child{gap:16px}#calBody .cal-3>.cal-obs{gap:20px}#calBody .cal-obs-div{flex:none;width:1px;height:46px;background:#050505;box-shadow:1px 0 0 rgba(255,255,255,.06)}" +
    "#calBody .cal-updn{display:flex;flex-direction:column;gap:2px;margin-left:6px}html body #calBody .cal-bar .cal-updn .cr-btn{width:23px;height:17px;border-radius:3px;border-color:#070707;background:linear-gradient(#202020,#141414);box-shadow:inset 0 1px 0 rgba(255,255,255,.09),0 1px 2px rgba(0,0,0,.85)}html body #calBody .cal-bar .cal-updn .cr-btn{color:oklch(.55 .05 145)}html body #calBody .cal-bar .cal-updn .cr-btn:hover{color:oklch(.72 .08 145)}html body #calBody .cal-bar .cal-updn .cr-btn:active{background:#121212;box-shadow:inset 0 1px 2px #000}#calBody .cal-updn .cr-btn{padding:0}#calBody .cal-updn svg{display:block;width:8px;height:5px;fill:none;stroke:currentColor;stroke-width:1.3;stroke-linecap:round;stroke-linejoin:round}" +
    // the week display + W / B meter + student search engraved into the panel like LESSONS (user, 2026-11-20): black edge, deep inner shadow, dark line above, light line below; green glass kept
    "html body #calBody .cal-long .cr-lcd,html body #calBody .cal-long .cr-lr,html body #calBody .cal-long .cal-search .rpm-field{border:1px solid #000;box-shadow:inset 0 4px 8px #000,inset 0 -1px 0 rgba(255,255,255,.04),0 -1px 0 rgba(0,0,0,.8),0 1px 0 rgba(255,255,255,.11)}" +
    "#calBody .cal-head>div{position:relative}" +
    // the selector knob (user, 2026-11-20): the Fixed schedule knob's look, labels in the STUDENT / OTHERS lettering, a red light on the one it points at
    // knob at 80%, no box behind it; lines, names + pointer in the rack's caption grey (BIRTHDAYS etc.) (user, 2026-11-20: slate box tried, didn't fit the rack)
    "#calBody .cal-3 .cl-knobs{zoom:.8;padding:6px 10px}" +
    "#calBody .cal-knob{position:relative;display:block;width:160px;height:72px;flex:none}" +
    "#calBody .cal-klines{position:absolute;inset:0;width:100%;height:100%;fill:none;stroke:#6e6e6e;stroke-width:1;pointer-events:none}" +
    "#calBody .cal-kl{position:absolute;font:500 6.5px/9px 'DM Mono',monospace;letter-spacing:.8px;text-transform:uppercase;color:#6e6e6e;text-shadow:0 -1px 0 rgba(0,0,0,.85),0 1px 0 rgba(255,255,255,.09);cursor:pointer;white-space:nowrap}#calBody .cal-kl:hover{color:#9a9a9a}" +
    "#calBody .cal-kl-a{left:0;top:54px}#calBody .cal-kl-b{right:0;top:54px}#calBody .cal-kl-t1{left:0;top:0}#calBody .cal-kl-t2{right:0;top:0}#calBody .cal-kl-top{left:50%;top:0;transform:translateX(-50%)}#calBody .cal-kl-bot{left:50%;top:63px;transform:translateX(-50%)}" +
    "#calBody .cal-kbtn{position:absolute;left:61px;top:18px;width:38px;height:38px;padding:0;border:0;background:none;cursor:pointer;filter:drop-shadow(0 2px 3px rgba(0,0,0,.7))}#calBody .cal-kbtn svg{display:block;width:100%;height:100%;overflow:visible}#calBody .cal-kptr{stroke:#6e6e6e}" +
    "#calGoogleBtn.lit .hr-kn::after{transform:rotate(90deg)}#calGoogleBtn.lit+.hr-cap{color:#9a9a9a}" +   // GOOGLE open = knob turned up, like an open TO-DO
    "#tab-calendar>.tab-refresh{top:22.5px;right:-44px}" +   // ↻ just outside the top rack's right side, not on its legend

    ".cr-jack{position:relative;display:block;width:30px;height:26px;margin:2px 0;filter:drop-shadow(0 2px 2px #000)}" +   // the modular synth's jack: a hexagon nut round a chrome ring and a black socket (user, 2026-11-04)
    ".cr-jack:before{content:'';position:absolute;inset:0;clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%);background:linear-gradient(160deg,#8a8a8a,#4a4a4a 45%,#2a2a2a 80%,#1e1e1e)}" +
    ".cr-jack:after{content:'';position:absolute;left:5px;top:3px;width:20px;height:20px;border-radius:50%;background:radial-gradient(circle,#000 0 6px,#111 6.5px,#9a9a9a 8px,#e0e0e0 9px,#7a7a7a 10px);box-shadow:inset 0 1px 2px rgba(0,0,0,.6)}" +
    "#calBody.rpm-busy .cal-updn,#calBody.rpm-busy .cl-week .cr-lcd{pointer-events:auto}#calBody.cal-wait>.cal-wrap{pointer-events:none}" +   // week arrows live while loading (user, 2026-12-14)
    "#calBody.rpm-busy>.cal-wrap{opacity:1}#calBody.rpm-busy>.cal-bar{opacity:1}" +   // loading: the empty week grid shows at once, LOADING sits on it, lessons fill in (user, 2026-11-18)
    "#calBody.cal-off-week>.cal-wrap,#calBody.cal-off-week>.cal-status{display:none}" +   // FIXED / NOTES: the week grid steps aside (user, 2026-11-09)   // loading: the rack stays, the week fades out   // loading: just LOADING, no ghost of the week under it (user, 2026-11-02)
    ".cal-wrap{margin:0;overflow-x:auto}.cal-inner{border:1px solid #2c2c2c;border-radius:6px;background-color:var(--box);position:relative}" +   // Google's lines (user, 2026-11-04): header + hour lines fade out on the right, day lines only a short tick in the header, nothing past the frame
    ".cal-head{overflow:visible}.cal-head::after{content:'';position:absolute;left:60px;right:0;bottom:0;height:1px;background:linear-gradient(to right,#2c2c2c calc(100% - 80px),transparent);pointer-events:none}" +
    ".cal-head::before{content:'';position:absolute;left:72px;height:22px;bottom:0;border-left:1px solid #2c2c2c;pointer-events:none;z-index:1}" +   // the hours' line: a short tick above the header line; the body's own line carries it down
    "" +   // the rack's thin border, not the amp's double ring (user, 2026-11-03)
    // Two backgrounds (user, 2026-11-02): the days row and the hours column lighter (#1c1c1c), the
    // lessons inside a plain darker #101010 (no grain, which lifted it to the frame's shade); a #2c2c2c line between.
    ".cal-inner{min-width:700px}" +
    // A neutral grain (grey specks, no cream) whose lift (~8 steps, measured) is taken off the base, so
    // the average stays #1c1c1c / #101010: texture without changing the colour (user, 2026-11-02).
    ".cal-head{position:relative;background:transparent}.cal-head-ear{position:relative}" +   // days row + hours on the rack's own surface (the box shade + its grain, from .cal-wrap) (user, 2026-11-03)
    ".cal-body{background:linear-gradient(to right,transparent 72px,#2c2c2c 72px,#2c2c2c 73px,transparent 73px) padding-box}" +   // the inside plain #101010; the frame lines 1px like the rack's (user, 2026-11-03)
    ".cal-head,.cal-body{display:grid;grid-template-columns:72px repeat(7,1fr)}" +   // a roomier hours column for 10:30 AM (user, 2026-11-04; was 60, 44px)
    "" +
    ".cal-head>div{padding:12px 4px;white-space:nowrap;text-align:center;font-size:10px;color:var(--muted);letter-spacing:1px}" +
    // One colour inside the frame; the day lines run up past the header and down past the grid, the hour lines a bit into the hours column, like Google's (user, 2026-11-04)
    ".cal-head>div{position:relative}.cal-head>div:nth-child(n+3)::before{content:'';position:absolute;left:0;bottom:0;height:22px;border-left:1px solid var(--border)}" +
    "" +
    ".cal-head b{display:block;height:22px;line-height:22px;font-size:inherit;color:inherit;font-weight:inherit;letter-spacing:inherit;margin:3px 0 0}" +   // the date under the day name, like Google's (user, 2026-11-04; was on the same line)
    ".cal-body{position:relative;margin:0;box-sizing:content-box;border-bottom:62px solid transparent}" +   // the space under the 9:30 PM line = the header's height above the 10 AM line (user, 2026-11-04)
    "" +
    // The bottom like the header (user, 2026-11-04): a line that fades in on the left and out on the right, the day lines run 22px past it and stop
    ".cal-body::after{content:'';position:absolute;left:60px;right:0;top:100%;height:1px;background:linear-gradient(to right,#2c2c2c calc(100% - 80px),transparent);pointer-events:none}" +
    ".cal-body::before{content:'';position:absolute;left:72px;top:100%;height:22px;border-left:1px solid #2c2c2c;pointer-events:none}" +
    ".cal-col+.cal-col::after{content:'';position:absolute;left:-1px;top:100%;height:22px;border-left:1px solid var(--border);pointer-events:none}" +
    ".cal-gutter{position:relative}" +
    ".cal-hr{position:absolute;right:16px;font-size:9px;color:var(--muted);transform:translateY(-50%);white-space:nowrap}" +
    ".cal-col{position:relative;border-left:1px solid var(--border)}" +
    // today: only the green name + round date badge, no column wash (user, 2026-11-04)
    ".cal-head>div.today{color:oklch(.72 .08 145)}" +
    ".cal-head>div.today b{width:22px;height:22px;line-height:22px;margin:3px auto 0;border-radius:50%;background:oklch(.72 .08 145);color:#0a0c0a;letter-spacing:0;font-weight:500}" +
    ".cal-line{position:absolute;left:60px;right:24px;height:1px;background:var(--border);pointer-events:none}" +   // the hour lines stop short of the frame, no fade; only the header line fades (user, 2026-11-04)
    "" +
    ".cal-line.half{height:0;background:none;border-top:1px dashed rgba(255,255,255,0.045);right:24px}" +
    // Lesson cards made like the GOOGLE / ANALYZE buttons: a top-lit gradient over the colour, a thin dark edge, a light top line, a black under-shadow (user, 2026-11-04); about half as strong (user, 2026-11-04)
    ".cal-ev{position:absolute;left:3px;right:3px;z-index:2;border-radius:4px;padding:3px 8px;box-sizing:border-box;border:1px solid rgba(0,0,0,.45);background-image:linear-gradient(rgba(255,255,255,.04),rgba(0,0,0,.12));box-shadow:0 1px 0 rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.07);font-size:11px;line-height:1.25;overflow:hidden;cursor:grab;user-select:none;touch-action:none;color:var(--t-text)}" +
    ".cal-ev .n{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".cal-ev .t{font-size:9px;color:var(--t-normal);margin-top:1px}" +
    ".cal-ev.past{cursor:default}" +   // past lessons look the same as the rest, just locked (user, 2026-11-04; were dimmed)
    ".cal-ev.dragging{cursor:grabbing;z-index:6;will-change:transform;box-shadow:0 6px 18px rgba(0,0,0,.6);outline:1px solid rgba(255,255,255,.25)}" +
    ".cal-now{position:absolute;left:0;right:0;z-index:4;height:4px;margin-top:-2px;border-radius:2px;background:linear-gradient(#3a3a3a,#232323);box-shadow:0 1px 0 #000,inset 0 1px 0 rgba(255,255,255,.12);pointer-events:none}" +
    ".cal-now:before{content:'';position:absolute;left:-5px;top:-3px;width:10px;height:10px;border-radius:50%;background:linear-gradient(#3a3a3a,#232323);box-shadow:0 1px 0 #000,inset 0 1px 0 rgba(255,255,255,.12)}" +   // the now line made like the GOOGLE button: its grey gradient, top highlight, dark under-shadow (user, 2026-11-04; was a flat --t-faint)
    ".cal-modal{position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px}" +
    ".cal-modal-box{background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:18px 20px;width:100%;max-width:360px}" +
    ".cal-modal-title{font-size:14px;margin-bottom:12px}" +
    ".cal-modal-row{font-size:12px;margin:5px 0;display:flex;gap:10px}" +
    ".cal-modal-row span{color:var(--muted);width:40px}" +
    ".cal-modal-note{font-size:11px;color:var(--muted);margin-top:10px}" +
    ".cal-modal-warn{font-size:11px;color:color-mix(in srgb, var(--accent2) 70%, transparent);margin-top:8px}" +
    ".cal-modal-btns{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}" +
    // ── THE 752 RACK (user, 2026-12-08): the Calendar at the Home rack's width, its bar in three levels ──
    // 1 screens: week + ˄˅ · STUDENT search · LESSONS · W/B meter, spread edge to edge, lined up with Home's screen and VU (40px in)
    // 2 the six tools in a line · 3 the ON switches; each under an engraved line like Home's, ends lined up with Home's switches (34px in)
    "html body #tab-calendar #calBody >.cal-bar.cr.cal-long{height:auto!important}" +
    "html body #tab-calendar #calBody .cal-bar.cal-long>.cr-row.cal-3{display:block!important;height:auto!important;padding:0!important}" +
    "html body #tab-calendar #calBody .cal-3>.cal-top{display:flex!important;align-items:center;justify-content:space-between;height:82.5px;padding:0 40px!important;margin:0!important;gap:0!important}" +
    "html body #tab-calendar #calBody .cal-top .cl-week{display:flex;align-items:center;gap:14px}html body #tab-calendar #calBody .cal-top .cl-week>*{margin:0!important}" +
    "html body #tab-calendar #calBody .cal-3>.cal-tools,html body #tab-calendar #calBody .cal-3>.cal-obs{position:relative;display:flex!important;align-items:center;justify-content:space-between;height:40px;padding:0 34px!important;margin:0!important;border:0!important}" +
    "html body #tab-calendar #calBody .cal-3>.cal-tools::before,html body #tab-calendar #calBody .cal-3>.cal-obs::before{content:'';position:absolute;left:40px;right:40px;top:0;height:1px;background:#262626;box-shadow:0 -1px 0 #000}" +
    "html body #tab-calendar #calBody .cal-tool{display:flex;align-items:center;gap:8px}html body #tab-calendar #calBody .cal-tool .hr-cap{margin:0;line-height:1}" +
    "html body #tab-calendar #calBody .cal-obs .cr-ob-grp{display:flex!important;gap:18px;align-items:center}html body #tab-calendar #calBody .cal-obs .cr-ob-colm{display:contents!important}html body #tab-calendar #calBody .cal-obs .cr-ob-cell{margin:0!important}html body #tab-calendar #calBody .cal-obs .cal-obs-div{align-self:stretch;height:auto!important;margin:9px 0!important}" +
    // LESSONS + STUDENT: two one-line amber screens, the same look (user, 2026-12-08)
    "html body #tab-calendar #calBody .cal-long .cal-lsn{background:none!important;border:0!important;box-shadow:none!important;padding:0!important;width:auto!important;height:auto!important;flex-direction:row!important;align-items:center!important;gap:10px!important}" +
    "html body #tab-calendar #calBody .cal-long .cal-lsn .cal-lsn-top{background:rgb(27,16,6);border:1px solid #000;border-radius:3px;box-shadow:inset 0 4px 8px #000,inset 0 -1px 0 rgba(255,255,255,.04),0 -1px 0 rgba(0,0,0,.8),0 1px 0 rgba(255,255,255,.11);height:26px;box-sizing:border-box;padding:0 10px;display:flex;align-items:center;width:116px;justify-content:space-between;gap:12px}" +
    "html body #tab-calendar #calBody .cal-long .cal-lsn .cr-dd{background:rgb(27,16,6);border:1px solid #000;border-radius:3px;box-shadow:inset 0 4px 8px #000,inset 0 -1px 0 rgba(255,255,255,.04),0 -1px 0 rgba(0,0,0,.8),0 1px 0 rgba(255,255,255,.11);height:26px;box-sizing:border-box;padding:0 10px;display:flex;align-items:center;width:116px}" +
    "html body #tab-calendar #calBody .cal-long .cal-lsn .cal-search{position:relative;width:100%!important;display:flex;align-items:center;border-top:0!important;box-shadow:none!important}" +
    "html body #tab-calendar #calBody .cal-long .cal-lsn .cal-search svg{position:absolute!important;left:auto!important;right:0!important;top:50%!important;transform:translateY(-50%)!important}" +
    "html body #tab-calendar #calBody .cal-long .cal-lsn #calPickIn{font-size:8.5px!important;letter-spacing:1.5px!important;padding:0 18px 0 0!important}" +
    "html body #tab-calendar #calBody .cal-long .cal-lsn #calPickIn::placeholder{color:oklch(.58 .09 70);opacity:1;font-style:normal;text-transform:uppercase;letter-spacing:1.5px}" +
    // both screens one width, their text the week screen's date-line size (user, 2026-12-08)
    "html body #tab-calendar #calBody .cal-long .cal-lsn .cal-lsn-top small,html body #tab-calendar #calBody .cal-long .cal-lsn #calCount{font-size:8.5px!important;letter-spacing:1.5px!important}";
  document.head.appendChild(st);
}
