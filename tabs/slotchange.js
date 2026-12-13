// ─── TABS / SLOTCHANGE.JS ───────────────────────────────────────────────────
// Slot change (2026-10-28): a student's regular slot changes for good, weekly
// to another spot or weekly <> biweekly. One card per student (the Dropbox
// tab's look, 2026-10-29); Change opens the Slot change window, the Change
// appointment window's look (2026-10-29):
//   1 Their next 8 weeks: click the lesson to change (its week and after dim),
//     click the new day, any week from tomorrow on (green, W and B corners),
//     tap W or B: the new lessons go on the weeks
//   2 Set the time under the weeks, Confirm: the Warning! box, then the
//     change (applySlotChange: mute till the midnight relabel, new series, old
//     one ended from the picked lesson's week on); the weeks reload after
//   3 Email: "IMPORTANT: Your Regular Lesson Spot Has Changed" goes on its own with the change
//     (2026-10-30, the Secretary's format; keeps a Counter "Slot Changes" row)
//   Single lesson (2026-12-13), the Schedule window's button: the same window,
//     one lesson only: click a day, set the time, Confirm (bookSingleLesson).
//     The regular slot stays.
// One lesson a week: no start day in a week they already had their lesson.
// Backend RPM_SlotChange.gs: getSlotChange, applySlotChange, checkSlotChange;
// getStudentLessons for the weeks.

var SLC_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
var SLC_ANCHOR_A = new Date(2026, 8, 14);   // a Week A Monday, as RPM_FixedCal.gs

var _slc = { data: null, name: '', type: 'weekly', time: '', lessons: null, cutDay: '', pickDay: '', date: '', one: false, warn: null, muted: false, applied: null, check: null };

function initSlotChangeTab() {
  _slcInjectStyle();
  _rpmTpStyle();   // the clock, its list and the steps' look (student.js)
  var body = document.getElementById('slcBody');
  if (!body) return;
  if (!_slc.data) body.innerHTML = '<div class="empty-state rpm-loading">Reading 8 weeks of lessons</div>';
  var url = getScriptUrl();
  if (!url) return;
  fetch(url + '?action=getSlotChange')
    .then(function(r) { return r.json(); })
    .then(function(d) {
      if (!d.success) { body.innerHTML = '<div class="empty-state">Error: ' + inqEsc(d.message || 'backend not deployed yet') + '</div>'; return; }
      _slc.data = d;
      if (_slc.name) _slc.muted = _slc.muted || d.muted.indexOf(_slc.name) !== -1;
      _slcRender();
    })
    .catch(function() { body.innerHTML = '<div class="empty-state">Connection failed</div>'; });
}

function _slcStudent() {
  var d = _slc.data;
  return d ? d.students.filter(function(s) { return s.name === _slc.name; })[0] : null;
}
function _slcTimeLbl(min) {
  var h = Math.floor(min / 60), m = min % 60;
  return ((h % 12) || 12) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' AM' : ' PM');
}
function _slcSlotLbl(s) {
  return (s.type === 'biweekly' ? 'Biweekly' : 'Weekly') + ' · ' + SLC_DAYS[s.dayIdx] + ' ' + _slcTimeLbl(s.startMin) +
         (s.type === 'biweekly' && s.week ? ' · Week ' + s.week : '');
}
// On a card, under the name, one line: BIWEEKLY · Sun 11:30 AM · Week A (user, 2026-10-29).
function _slcSlotLines(s) {
  return '<span class="db-card-s">' + (s.type === 'biweekly' ? 'BIWEEKLY' : 'WEEKLY') + ' · ' + SLC_DAYS[s.dayIdx] + ' ' + _slcTimeLbl(s.startMin) +
         (s.type === 'biweekly' && s.week ? ' · Week ' + s.week : '') + '</span>';
}
function _slcWeekOf(d) {
  var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - (x.getDay() + 6) % 7);
  var w = Math.round((x - SLC_ANCHOR_A) / (7 * 86400000));
  return ((w % 2) + 2) % 2 === 0 ? 'A' : 'B';
}
// The new slot as { type, dayIdx, startMin, week } or null.
function _slcNew() {
  var d = rpmDtpParse(_slc.date), m = String(_slc.time || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!d || !m) return null;
  return { type: _slc.type, dayIdx: (d.getDay() + 6) % 7, startMin: +m[1] * 60 + +m[2], week: _slc.type === 'biweekly' ? _slcWeekOf(d) : '' };
}
// The slot it changes from: the student's slot that isn't the new one.
function _slcOld() {
  var s = _slcStudent(), n = _slcNew();
  if (!s || !s.slots.length) return null;
  var diff = s.slots.filter(function(x) { return !n || x.type !== n.type || x.dayIdx !== n.dayIdx || x.startMin !== n.startMin; });
  return diff[0] || s.slots[0];
}

// Anything changed above a step clears what came after it.
function _slcReset(from) {
  if (from <= 2) _slc.check = null;
}

// Change on a card opens the Slot change window (user, 2026-10-29): the
// Change appointment window's look, their next 8 weeks. Click the lesson to
// change (its week and everything after it dim), click the new day in that
// week (green, a W and a B corner), tap W or B: the new lessons go on the
// weeks and the next window (Reschedule's look) takes the time and confirms.
// one: the Single lesson window.
function _slcPick(i, one) {
  var s = _slc.data.students[i];
  if (!s) return;
  _slc.name = s.name;
  _slc.muted = _slc.data.muted.indexOf(s.name) !== -1;
  var cur = s.slots[0];
  _slc.one = !!one;
  _slc.type = one ? 'single' : cur.type;
  _slc.time = _slcPad(Math.floor(cur.startMin / 60)) + ':' + _slcPad(cur.startMin % 60);
  _slc.cutDay = ''; _slc.pickDay = ''; _slc.date = ''; _slc.warn = null; _slc.applied = null; _slc.lessons = null;
  _slcReset(1);
  var w = _stWin('slcModal', inqEsc(s.name), one ? 'Single lesson' : 'Slot change', CALENDAR_ICON, '<div id="slcWin"></div>');
  w.querySelector('.st-win').classList.add('im-rs-win');
  // Undo on the icon's line, right side (user, 2026-10-29: higher).
  var ic = w.querySelector('.win-icon');
  if (ic) { ic.parentNode.classList.add('slc-iconrow'); ic.parentNode.insertAdjacentHTML('beforeend', "<span id='slcUndoSlot'></span>"); }
  // Closed after a change: the cards read the calendar again for the new slot.
  var shut = function() { w.remove(); _slc.name = ''; if (_slc.applied) {
    _slc.applied = null; initSlotChangeTab();
    var ct = document.getElementById('tab-calendar');
    if (ct && ct.offsetParent && typeof _calLoad === 'function') _calLoad();   // opened from the Calendar: it shows the change too
  } };
  w.onclick = function(e) { if (e.target === w) shut(); };
  w.querySelector('[data-close]').onclick = shut;
  _slcRender();
  _slcLoadLessons();
}
function _slcPad(n) { return (n < 10 ? '0' : '') + n; }

// Their lessons for the 8 weeks (getStudentLessons, the Change appointment
// window's read), by date.
function _slcLoadLessons() {
  var name = _slc.name;
  _slc.lessons = null;
  _slcRender();
  _slcCall('?action=getStudentLessons&name=' + encodeURIComponent(name))
    .then(function(d) {
      if (_slc.name !== name) return;   // closed or another student meanwhile
      if (!d.success) { _slc.lessons = { error: d.message || 'Failed' }; _slcRender(); return; }
      var by = {};
      (d.lessons || []).forEach(function(l) { by[l.date] = l; });
      _slc.lessons = { byDate: by, weeks: d.weeks || 8 };
      _slcRender();
    })
    .catch(function() { if (_slc.name === name) { _slc.lessons = { error: 'No answer from Google.' }; _slcRender(); } });
}

function _slcToday() { return rpmDtpYmd(new Date()); }
function _slcAddDays(ymd, n) { var d = rpmDtpParse(ymd); d.setDate(d.getDate() + n); return rpmDtpYmd(d); }

// 1. A lesson to change: a future one (tomorrow on). The same one again is
// the new day too (same day, new time); a third time lets go.
function _slcCutClick(ymd) {
  if (_slc.applied) return;
  if (_slc.cutDay !== ymd) { _slc.cutDay = ymd; _slc.pickDay = ''; }
  else if (_slc.pickDay !== ymd) _slc.pickDay = ymd;
  else { _slc.cutDay = ''; _slc.pickDay = ''; }
  _slc.date = '';
  _slcReset(2);
  _slcRender();
}
// 2. The new day: any day from tomorrow on, W or B. Later weeks: a vacation
// first, the new slot when they're back (user, 2026-10-31). Earlier weeks too:
// a biweekly student going weekly before their next lesson (user, 2026-12-13,
// Huda). Not in a week they already had their lesson (one lesson a week).
function _slcNewDayKind(ymd) {
  var tday = _slcToday();
  if (ymd <= tday) return '';
  var mon = _slcMonday(ymd), by = (_slc.lessons && _slc.lessons.byDate) || {};
  if (_slc.one) return by[ymd] ? '' : '1';   // Single lesson: any day without one
  if (!_slc.cutDay) return '';
  return Object.keys(by).some(function(k) { return k >= mon && k <= tday; }) ? '' : 'WB';
}
// The Monday the old lessons go from: the picked lesson's week, or the new
// day's when that is earlier (the backend's _slcCut_ does the same).
function _slcCutMon() {
  var a = _slc.cutDay, b = _slc.date || _slc.pickDay;
  var d = a && b ? (a < b ? a : b) : a || b;
  return d ? _slcMonday(d) : '';
}
function _slcDayClick(ymd) {
  if (_slc.applied || !_slcNewDayKind(ymd)) return;
  _slc.pickDay = _slc.pickDay === ymd ? '' : ymd;
  _slc.date = _slc.one ? _slc.pickDay : '';   // one lesson: nothing more to tap
  _slcRender();
  if (_slc.one) _slcLoadWarn();
}
// Undo: W / B, then the new day, then the lesson, one at a time.
function _slcUndo() {
  if (_slc.applied) return;
  if (_slc.one) _slc.date = _slc.pickDay = '';
  else if (_slc.date) _slc.date = '';
  else if (_slc.pickDay) _slc.pickDay = '';
  else _slc.cutDay = '';
  _slcReset(2);
  _slcRender();
}

// 3. W or B: the new lessons go on the weeks as real red lessons, and
// Confirm at the bottom opens the next window (user, 2026-10-29: see it first).
function _slcRepeat(type) {
  _slc.type = type;
  _slc.date = _slc.pickDay;
  _slcReset(2);
  _slcRender();
  _slcLoadWarn();
}
// One lesson goes on the student's own calendar.
function _slcOneType() { var s = _slcStudent(); return s && s.slots.length ? s.slots[0].type : 'weekly'; }

// Who the new days run into and your trips (getSlotStarts), read as soon as
// W or B is tapped (Single lesson: a day or time picked) so Confirm's box has them (user, 2026-12-13).
function _slcLoadWarn() {
  var n = _slcNew();
  if (!n) return;
  var w = _slc.warn = { key: _slcParams() };
  w.ready = _slcCall('?action=getSlotStarts&name=' + encodeURIComponent(_slc.name) + '&type=' + (_slc.one ? _slcOneType() : _slc.type) +
                     '&day=' + n.dayIdx + '&time=' + encodeURIComponent(_slc.time) + '&date=' + encodeURIComponent(_slc.date) + (_slc.one ? '&single=1' : ''))
    .then(function(d) { if (!d.success || !d.starts || !d.starts[0]) throw new Error(d.message || 'no answer'); w.start = d.starts[0]; w.trips = d.tripsRead === true; })
    .catch(function() { w.failed = true; });
}
// The box's warning lines, each ending in a blank line; '' when all is clear.
function _slcWarnLines(w) {
  if (w.failed) return '→ Taken times and your trips could not be checked.\n\n';
  var out = (w.start.away || []).map(function(t) { return "→ You're away " + t.from + ' to ' + t.to + ': ' + t.days.join(', ') + '.'; });
  if (!w.trips) out.push('→ Your trips could not be checked.');
  if (w.start.warn.length) out.push('→ Time taken: ' + w.start.warn.join('; ') + '.');
  if (_slc.one) {
    var mon = _slcMonday(_slc.date), end = _slcAddDays(mon, 6), by = (_slc.lessons && _slc.lessons.byDate) || {};
    var same = Object.keys(by).filter(function(k) { return k >= mon && k <= end; }).sort();
    if (same.length) out.push('→ ' + _slc.name.split(' ')[0] + ' has another lesson that week: ' + same.map(_slcDateLbl).join('; ') + '.');
  }
  return out.map(function(x) { return x + '\n\n'; }).join('');
}

// The time, under the weeks (user, 2026-10-29): the shared half-hour dropdown;
// a pick moves the red lessons on the weeks to it.
// The clock's list of half hours, right by the day (Change appointment's, student.js
// _rpmTpOpts / .st-tpop); a pick sets the time and the weeks follow.
function _slcClockOpen(cell) {
  _slcClockClose();
  var panel = cell.closest('.st-win');
  if (!panel) return;
  var pop = document.createElement('div');
  pop.className = 'st-tpop';
  pop.innerHTML = _rpmTpOpts(_dtpMins(_slc.time));
  panel.appendChild(pop);
  var pr = panel.getBoundingClientRect(), cr = cell.getBoundingClientRect();
  var left = cr.right - pr.left + 8;
  if (left + pop.offsetWidth > panel.clientWidth - 8) left = cr.left - pr.left - pop.offsetWidth - 8;
  pop.style.left = Math.max(8, left) + 'px';
  pop.style.top = Math.max(8, cr.top - pr.top + panel.scrollTop + cr.height / 2 - pop.offsetHeight / 2) + 'px';
  var on = pop.querySelector('.rpm-tp-opt.on');
  if (on) pop.scrollTop = on.offsetTop - pop.clientHeight / 2 + on.offsetHeight / 2;
  pop.onclick = function(e) {
    e.stopPropagation();
    var o = e.target.closest('.rpm-tp-opt');
    if (!o) return;
    _slcClockClose();
    _slcTpPick(o.dataset.v);
  };
  setTimeout(function() { document.addEventListener('click', _slcClockClose); }, 0);
}
function _slcClockClose(e) {
  if (e && e.target.closest && e.target.closest('.st-tpop')) return;
  document.querySelectorAll('#slcModal .st-tpop').forEach(function(p) { p.remove(); });
  document.removeEventListener('click', _slcClockClose);
}

function _slcTpPick(v) {
  if (v === _slc.time) return;
  _slc.time = v;
  _slcRender();
  if (_slc.one) _slcLoadWarn();
}

// Confirm: straight to the Warning! box (Terminate's and the Travel Plan's,
// user 2026-10-29: no window in between), then the change for real: mute,
// new series, old one ended, the check. The weeks reload from Google
// Calendar when something failed (✓ / ✗ window); all done closes by itself.
function _slcConfirmAsk() {
  var w = _slc.warn, btn = document.getElementById('slcConfirmBtn');
  if (!_slcNew() || !w) return;
  if (btn) { btn.disabled = true; btn.textContent = 'Checking…'; }
  w.ready.then(function() {
    if (btn) { btn.disabled = false; btn.textContent = 'Confirm'; }
    if (_slc.warn !== w || w.key !== _slcParams() || !document.getElementById('slcModal')) return;   // changed or closed meanwhile
    if (_slc.one) _slcAskOne(_slcWarnLines(w)); else _slcAskSlot(_slcWarnLines(w));
  });
}
// One lesson: the same box, then bookSingleLesson.
function _slcAskOne(warn) {
  var n = _slcNew(), first = _slc.name.split(' ')[0];
  rpmConfirm({
    title: warn ? 'Warning!' : 'Single lesson',
    subtitle: 'Upon activation',
    message: warn + '→ One lesson for ' + first + ': ' + _slcDateLbl(_slc.date) + ' at ' + _slcTimeLbl(n.startMin) + '.\n\n' +
      '→ The regular slot stays as it is.\n\n' +
      '→ ' + first + ' gets the "Your Lesson Is Booked" email.',
    confirmLabel: 'Book lesson',
    icon: warn ? WARN_ICON : CALENDAR_ICON,
    danger: !!warn,
    className: 'tv-golive-dlg'
  }).then(function(ok) { if (ok) _slcConfirm(); });
}
function _slcAskSlot(warn) {
  var n = _slcNew();
  var first = _slc.name.split(' ')[0], lastOld = _slcLastOld();
  rpmConfirm({
    title: 'Warning!',
    subtitle: 'Upon activation',
    message: warn + '→ ' + first + ' is muted for the rest of today: no Secretary activity until the midnight relabel.\n\n' +
      '→ New ' + (_slc.type === 'biweekly' ? 'biweekly' : 'weekly') + ' series from ' + _slcDateLbl(_slc.date) + ' at ' + _slcTimeLbl(n.startMin) + '.\n\n' +
      '→ The old series ends' + (lastOld ? ': ' + first + "'s last lesson on it is " + _slcDateLbl(lastOld) : '') + '.\n\n' +
      '→ ' + first + ' gets the "IMPORTANT: Your Regular Lesson Spot Has Changed" email.\n\n' +
      '→ This cannot be undone.',
    confirmLabel: 'Change slot',
    icon: WARN_ICON,
    danger: true,
    className: 'tv-golive-dlg'
  }).then(function(ok) { if (ok) _slcConfirm(); });
}

function _slcConfirm() {
  var panel = document.querySelector('#slcModal .st-win'), btn = document.getElementById('slcConfirmBtn');
  var one = _slc.one, ing = one ? 'Booking' : 'Changing';
  if (btn) { btn.disabled = true; btn.textContent = ing + '…'; }
  rpmBusy(panel, btn, true, ing);
  var old = _slcOld();   // for the Slot Changes row
  _slcCall(one ? '?action=bookSingleLesson&name=' + encodeURIComponent(_slc.name) + '&type=' + _slcOneType() + '&date=' + encodeURIComponent(_slc.date) + '&time=' + encodeURIComponent(_slc.time) :
           '?action=applySlotChange' + _slcParams() +
           (old ? '&oldType=' + old.type + '&oldDay=' + old.dayIdx + '&oldTime=' + old.startMin : ''))
    .then(function(d) {
      rpmBusy(panel, btn, false);
      if (!d.success) { if (btn) { btn.disabled = false; btn.textContent = 'Confirm'; } rpmFail('slcConfirmMsg', d.message || 'Failed', 'left'); return; }
      _slc.applied = d;
      _slc.check = d.check || null;
      if (!one) {
        _slc.muted = true;
        if (_slc.data.muted.indexOf(_slc.name) === -1) _slc.data.muted.push(_slc.name);
      }
      _slcReset(4);
      if (d.ok && !d.checkError) { _slcDoneClose(panel, one ? 'Booked' : 'Slot changed'); return; }
      _slcLoadLessons();   // the weeks as Google Calendar has them now: the check you can see
      _slcOpenDone();
    })
    .catch(function() { rpmBusy(panel, btn, false); if (btn) { btn.disabled = false; btn.textContent = 'Confirm'; } rpmFail('slcConfirmMsg', 'Connection failed', 'left'); });
}

// Everything worked: "Booked ✓" / "Slot changed ✓" for a moment, then the
// window closes by itself, like Skip and Reschedule (user, 2026-12-13;
// import.js _imRsDone). Anything ✗ stays open with the window below instead.
function _slcDoneClose(panel, what) {
  var w = panel && panel.closest('#slcModal');
  if (!w) return;
  panel.classList.add('im-done');
  var msg = document.createElement('div');
  msg.className = 'im-done-msg';
  msg.textContent = what + ' ✓';
  msg.style.top = panel.scrollTop + 'px'; msg.style.bottom = -panel.scrollTop + 'px';   // in view when scrolled down to Confirm
  panel.appendChild(msg);
  setTimeout(function() { if (w.parentNode) w.querySelector('[data-close]').onclick(); }, 1200);
}

// Something didn't work: a window with what was done (✓ / ✗).
function _slcOpenDone() {
  _stWin('stTimeModal', inqEsc(_slc.name), _slc.one ? 'Single lesson' : 'Slot change', CALENDAR_ICON, "<div id='slcCBody'></div>");
  _slcPaintDone();
}

// The Dropbox tab's look (user, 2026-10-29): a title, a header row, then one
// card per student. Left: name over their slot now. Right: Change, which
// opens the Slot change window.
function _slcRender() {
  var body = document.getElementById('slcBody');
  if (!body || !_slc.data) return;
  var d = _slc.data;
  body.innerHTML = '<div class="db-section">' + _slcTitle('Students') +
    '<div class="td-wk-icon slc-title-icon">' + CALENDAR_ICON.replace('class="calendar-icon"', 'class="win-icon"') + '</div>' +   // the title icon = its window's calendar (user, 2026-11-16)
    // No "24 students" header row (user, 2026-10-31).
    d.students.map(function(x, i) { return _slcStudentCard(x, i); }).join('') + '</div>' + _slcRecentHtml();
  var win = document.getElementById('slcWin');
  if (win && _slc.name) {
    win.innerHTML = _slcWinHtml();
    // Undo, on the icon's line: one click back at a time (user, 2026-10-29).
    var us = document.getElementById('slcUndoSlot');
    if (us) us.innerHTML = _slc.applied ? '' : "<button class='link-btn' onclick='_slcUndo()'" + (_slc.cutDay || _slc.pickDay ? '' : ' disabled') + " data-tip='Instant.\nTakes back the last click on the weeks.' data-tip-left>Undo</button>";
    _slcDrawWeeks(document.getElementById('slcWeeks'));
  }
  if (_slc.applied && document.getElementById('slcCBody')) _slcPaintDone();
}

function _slcTitle(part) {
  return '<div class="settings-title"><span>Slot change<span class="win-sub"> · ' + part + '</span></span></div>';
}

function _slcStudentCard(x, i) {
  var muted = _slc.data.muted.indexOf(x.name) !== -1;
  return '<div class="db-card db-card-still slc-scard">' +
    '<div class="db-card-l"><span class="db-card-n">' + inqEsc(x.name) + '</span>' +
      x.slots.map(_slcSlotLines).join('') + '</div>' +
    '<div class="db-card-r">' + (muted ? '<span class="db-card-a">Muted</span>' : '') +   // no next-lesson date (user, 2026-10-29)
      '<span class="db-card-btns"><button class="link-btn opens-window" onclick="_slcPick(' + i + ')">Change</button></span></div>' +
  '</div>';
}

// The 8 weeks: Home's strips (student.js _stBuildWeekStrip), our clicks.
// Picked lesson's week on: its lessons dim. The new day: green, W / B corners.
// W or B: the new lessons on the weeks as red lessons at the new time, the
// way the calendar will have them. After the change: the calendar as it is now.
function _slcDrawWeeks(box) {
  if (!box) return;
  var L = _slc.lessons;
  // Still reading: the 8 weeks drawn empty at once with LOADING over them, so
  // the window opens at its size instead of a small Loading box that jumps;
  // solid, not dimmed (user, 2026-10-29).
  if (!L) L = { byDate: {}, weeks: 8, loading: true };
  if (L.error) { box.innerHTML = '<div class="empty-state">Error: ' + inqEsc(L.error) + '</div>'; return; }
  var today = _stToday(), monday = _stMondayOf(today);
  var strips = document.createElement('div');
  strips.className = 'im-rs-strips';
  for (var k = 0; k < L.weeks; k++)
    strips.appendChild(_stBuildWeekStrip(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + k * 7), L.byDate, today, _slc.name));
  box.innerHTML = '';
  box.appendChild(strips);
  if (L.loading) { box.insertAdjacentHTML('beforeend', '<div class="rpm-load-center"><span class="rpm-loading">Loading</span></div>'); return; }

  var n = _slcNew(), newTime = n ? _slcTimeLbl(n.startMin) : '', step = _slc.type === 'biweekly' ? 14 : 7;
  var cut = _slc.cutDay ? _slcCutMon() : '', tday = _slcToday(), isNew = {};
  if (n) for (var x = _slc.date, j = 0; j < 30; j++, x = _slcAddDays(x, step)) { isNew[x] = true; if (_slc.one) break; }
  strips.querySelectorAll('button[data-ymd]').forEach(function(c) {
    var ymd = c.dataset.ymd, has = c.dataset.has === '1', kind = _slcNewDayKind(ymd);
    c.onclick = null;
    c.style.cursor = 'default';
    if (_slc.applied) return;
    // An old lesson in the new-day weeks is the new day too (user, 2026-10-31:
    // Fri 6 → Fri 13 biweekly; the 13th's old lesson goes with the cut).
    // One in a week before the picked lesson's is picked instead of it.
    var before = has && _slc.cutDay && ymd < _slcMonday(_slc.cutDay);
    if (has && !_slc.one && ymd > tday && (before || !(kind && _slc.cutDay && ymd !== _slc.cutDay))) { c.onclick = function() { _slcCutClick(ymd); }; c.style.cursor = 'pointer'; }
    if (kind && !before && (!has || ymd !== _slc.cutDay)) { c.onclick = function() { _slcDayClick(ymd); }; c.style.cursor = 'pointer'; }
    if (cut && has && ymd >= cut && ymd > tday) c.classList.add('slc-gone');
    if (ymd === _slc.cutDay && !isNew[ymd]) c.classList.add('slc-cut');   // on the new series too: just the new red lesson (user, 2026-10-31)
    // The old lessons just fade (user, 2026-10-29): no ✕, no line. They aren't
    // cancelled for the student, each one is replaced by a new one.
    // Once W or B has placed the series, the old lessons it replaces are plain
    // days: no dim red left (user, 2026-10-31). The picked one keeps its grey.
    if (n && !isNew[ymd] && ymd !== _slc.cutDay && c.classList.contains('slc-gone')) {
      c.classList.remove('slc-gone');
      c.style.background = 'transparent'; c.style.border = '1px solid transparent'; c.style.color = 'rgba(180,180,180,0.4)';
      var dn = c.children[1]; if (dn) { dn.style.fontSize = '13px'; dn.style.fontWeight = ''; }
      var dt = c.children[2]; if (dt) dt.innerHTML = '&nbsp;';
    }
    if (isNew[ymd]) {   // drawn as a real lesson cell (student.js's look)
      c.classList.remove('slc-gone');
      c.classList.add('slc-new');
      c.style.background = 'color-mix(in srgb, var(--accent) 18%, transparent)'; c.style.color = 'var(--accent)'; c.style.border = '1px solid color-mix(in srgb, var(--accent) 50%, transparent)';
      var t = c.children[2]; if (t) { t.textContent = newTime; t.style.color = 'var(--accent)'; t.style.opacity = '0.85'; }
      var num = c.children[1]; if (num) { num.style.fontSize = '15px'; num.style.fontWeight = '700'; num.style.color = ''; }
    }
    // The clock (bottom left) on the new day: the time is picked right there
    // (user, 2026-10-29). Once W or B has placed the series it goes, like
    // Change appointment's after the ✓; Undo brings it back.
    // Single lesson keeps it: the day is placed at once, the time still to pick.
    if (ymd === _slc.pickDay && (!n || _slc.one)) {
      if (!n) { var tt = c.children[2]; if (tt) tt.textContent = _slcTimeLbl(_dtpMins(_slc.time)); }
      var ck = document.createElement('span');
      ck.className = 'st-pick-clock slc-time-tab';   // a "time" tab on the top edge, not the clock icon (user, 2026-10-31)
      ck.textContent = 'time';
      ck.dataset.tip = 'Pick the time';
      ck.onclick = function(e) { e.stopPropagation(); _slcClockOpen(c); };
      c.appendChild(ck);
    }
    if (ymd === _slc.pickDay && !n) {
      c.classList.add('st-pick-to');
      kind.split('').forEach(function(k) {
        var b = document.createElement('span');
        b.className = 'slc-wb slc-wb-' + k;
        b.textContent = k;
        b.dataset.tip = k === 'W' ? 'Weekly from this day' : 'Biweekly from this day';
        b.onclick = function(e) { e.stopPropagation(); _slcRepeat(k === 'W' ? 'weekly' : 'biweekly'); };
        c.appendChild(b);
      });
    }
  });
  // One arrow, the first week only: the lesson picked to the first new lesson (user, 2026-10-29).
  if (n && _slc.cutDay && _slc.date !== _slc.cutDay) {   // no arrow on a same-day change
    var fromC = strips.querySelector('button[data-ymd="' + _slc.cutDay + '"]'), toC = strips.querySelector('button[data-ymd="' + _slc.date + '"]');
    if (fromC && toC) _stArrowBetween(strips, fromC, toC);
  }
}

// The window: the 8 weeks and the steps under them (user, 2026-10-29: the
// change and Email are in the next window).
function _slcWinHtml() {
  var n = _slcNew();
  // Change appointment's order (user, 2026-10-29): the steps first, then the weeks;
  // the time is the clock on the new day, no Time row.
  return (_slc.applied ? '' : "<div class='im-rs-hint im-rs-hint-top'>" + (_slc.one ?
      "<div class='im-rs-sec'><div class='im-rs-cap'>To book a single lesson</div><ol>" +
      "<li>Click a day without a lesson</li><li>Click <span class='slc-time-chip'>time</span></li></ol></div>" :
      "<div class='im-rs-sec'><div class='im-rs-cap'>To change the slot</div><ol>" +
      "<li>Click the lesson (red) to change</li><li>Click the new day</li><li>Click <span class='slc-time-chip'>time</span></li><li>Tap <span class='slc-wb-chip'>W</span> (weekly) or <span class='slc-wb-chip'>B</span> (biweekly)</li></ol></div>") + "</div>") +
    "<label class='field-label slc-weeks-l'>Next 8 weeks</label><div id='slcWeeks'></div>" +
    // What W / B set, in Change appointment's Moving to look (user, 2026-10-29): blank until then.
    (_slc.applied ? '' : "<div class='im-rs-moved-h'>" + (_slc.one ? 'Booking' : 'Switching to') + "</div><div class='im-rs-moved' id='slcSwitch'>" +
      (n ? "<span>" + (_slc.one ? 'Single lesson' : _slc.type === 'biweekly' ? 'Biweekly' : 'Weekly') + ' · ' + SLC_DAYS[n.dayIdx] + ' ' + _slcTimeLbl(n.startMin) +
           (n.week ? " · <b class='slc-wk'>Week " + n.week + '</b>' : '') + "</span>" : '<span>–</span>') + "</div>" +   // "–" until W or B (user, 2026-10-31)
      // The start in its own box (user, 2026-10-31).
      "<div class='im-rs-moved-h'>" + (_slc.one ? 'On' : 'Starting from') + "</div><div class='im-rs-moved' id='slcStart'>" +
      (n ? '<span>' + _slcDateLbl(_slc.date) + '</span>' : '<span>–</span>') + "</div>") +
    (_slc.applied ? '' :
      // Confirm always at the end, dimmed until W or B is tapped (user, 2026-10-29).
      "<div class='ll-acts st-foot'><span class='ll-state' id='slcConfirmMsg' style='flex:1'></span>" +
        "<button class='link-btn bright opens-window' id='slcConfirmBtn' onclick='_slcConfirmAsk()'" + (n ? '' : ' disabled') +
        " data-tip='Asks first.\nThen the " + (_slc.one ? 'lesson goes' : 'lessons change') + " in Google Calendar.' data-tip-left>Confirm</button></div>");
}

// The window after the change: what it did (✓ / ✗, the Email line too, and
// any check that failed).
var SLC_DONE_LBL = { 'Lesson': 'Lesson booked', 'Muted': 'Secretary muted', 'New series': 'Created new series', 'Old series': 'Deleted old series', 'Email': 'Email sent' };
function _slcPaintDone() {
  var box = document.getElementById('slcCBody'), ap = _slc.applied, ck = _slc.check;
  if (!box || !ap) return;
  var bad = ck ? ck.checks.filter(function(c) { return !c.ok; }) : [];
  box.innerHTML = "<label class='field-label'>Confirmed</label>" +
    // Done steps in a few words; a failed one keeps the backend's reason (user, 2026-10-31).
    (ap.steps || []).map(function(x) {
      var t = x.ok ? (SLC_DONE_LBL[x.label] || x.label) : x.label + ': ' + x.text;
      return '<div class="slc-ck ' + (x.ok ? 'ok' : 'no') + '"><span>' + (x.ok ? '✓' : '✗') + '</span>' + inqEsc(t) + '</div>';
    }).join('') +
    bad.map(function(c) { return '<div class="slc-ck no"><span>✗</span>' + inqEsc(c.text) + '</div>'; }).join('') +
    (ap.checkError ? '<div class="slc-err">' + inqEsc(ap.checkError) + '</div>' : '');
}

// Their last lesson on the old slot: the last one on the weeks before the
// week the old lessons go from, else worked out from the slot (the right Week A/B
// for biweekly). The result after the change reads it from the calendar.
function _slcLastOld() {
  var mon = _slcCutMon();
  if (!mon) return '';
  var by = (_slc.lessons && _slc.lessons.byDate) || {};
  var seen = Object.keys(by).filter(function(k) { return k < mon; }).sort();
  if (seen.length) return seen[seen.length - 1];
  var o = _slcOld();
  if (!o) return '';
  var d = rpmDtpParse(mon);
  for (var i = 0; i < 14; i++) {
    d.setDate(d.getDate() - 1);
    if ((d.getDay() + 6) % 7 === o.dayIdx && (o.type !== 'biweekly' || _slcWeekOf(d) === o.week)) return rpmDtpYmd(d);
  }
  return '';
}

// The Monday of a day's week, as yyyy-MM-dd.
function _slcMonday(ymd) {
  var d = rpmDtpParse(ymd);
  d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return rpmDtpYmd(d);
}

function _slcFields(pairs) {
  return '<div class="inq-fields">' + pairs.map(function(x) {
    return '<span class="inq-flabel">' + x[0] + '</span><span class="inq-fval">' + x[1] + '</span>';
  }).join('') + '</div>';
}
function _slcDateLbl(ymd) {
  var d = rpmDtpParse(ymd);
  return d ? ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()] + ', ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()] + ' ' + d.getDate() : '';
}
// Recent changes: the same cards, nothing to press. Left: name over old → new;
// right: when the new slot starts.
function _slcRecentHtml() {
  var r = (_slc.data && _slc.data.recent) || [];
  if (!r.length) return '';
  return '<div class="db-section">' + _slcTitle('Recent') +
    '<div class="db-cards-head"><label class="field-label">' + r.length + ' changes</label><label class="field-label">Starting</label></div>' +
    r.map(function(x) {
      return '<div class="db-card db-card-still slc-scard"><div class="db-card-l"><span class="db-card-n">' + inqEsc(x.name) + '</span>' +
        '<span class="db-card-s">' + inqEsc((x.oldSlot ? x.oldSlot + ' → ' : '') + x.newSlot + ' · ' + x.cal) + '</span></div>' +
        '<div class="db-card-r"><span class="db-card-a">' + inqEsc(String(x.starting || '').replace(/, \d{4}$/, '')) + '</span></div></div>';
    }).join('') + '</div>';
}

function _slcCall(q) {
  var url = getScriptUrl();
  if (!url) return Promise.reject(new Error('No script URL'));
  return fetch(url + q).then(function(r) { return r.json(); });
}
function _slcParams() {
  return '&name=' + encodeURIComponent(_slc.name) + '&type=' + _slc.type + '&date=' + encodeURIComponent(_slc.date) + '&time=' + encodeURIComponent(_slc.time) +
         '&from=' + encodeURIComponent(_slc.cutDay || '');
}
function _slcBusy(btn, on) { rpmBusy(btn.closest('.st-win'), btn, on); }

function _slcInjectStyle() {
  if (document.getElementById('slcStyle')) return;
  var st = document.createElement('style');
  st.id = 'slcStyle';
  st.textContent =
    ".slc-scard{border-left-color:var(--warn)}" +
    ".slc-scard.db-card-still:hover:where(:not(:disabled)){border-left-color:var(--warn)}" +
    ".slc-scard .db-card-l{gap:4px}" +
    ".slc-scard .db-card-n+.db-card-s{margin-top:6px}" +   // room between the name and WEEKLY (user, 2026-10-29)
    ".slc-scard .db-card-r .link-btn{height:22px;box-sizing:border-box;text-transform:none;letter-spacing:0;font-size:10px;padding:0 9px}" +
    // The window: Change appointment's (#imRsWin) look; Skip's labels (user, 2026-10-29).
    "#slcModal .field-label{font-family:'DM Mono',monospace;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:var(--t-faint)}" +
    "#slcModal .field-label.st-gap{margin-top:34px}" +
    "#slcModal .slc-rule{margin:34px 0 0}" +
    // The weeks: a start day can be clicked; new lessons green, removed ones crossed out.
    "#slcWeeks button.slc-can{cursor:pointer}" +
    "#slcModal .st-foot{margin-top:28px}" +
    "#slcWeeks .rpm-load-center{background:var(--surface);border:1px solid var(--border);border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.5)}" +   // solid, over the empty weeks
    "#slcModal .st-foot .link-btn:disabled,#slcUndoSlot .link-btn:disabled{opacity:.35;cursor:default}" +   // Confirm until W or B, Undo until a click
    ".slc-iconrow{display:flex;align-items:center;justify-content:space-between}" +
    "#slcModal .slc-weeks-l{margin-top:28px}" +
      "background:var(--surface);color:var(--text);font-family:'DM Mono',monospace;font-size:12px;letter-spacing:.8px;text-transform:uppercase;cursor:pointer}" +
      "background:var(--surface);border:1px solid var(--muted);border-radius:var(--radius-card);box-shadow:0 8px 28px rgba(0,0,0,.6)}" +
      "font-family:'DM Mono',monospace;font-size:12px;letter-spacing:.8px;text-transform:uppercase;cursor:pointer;white-space:nowrap}" +
    "#slcUndoSlot .link-btn{height:22px;box-sizing:border-box;text-transform:none;letter-spacing:0;font-size:10px;padding:0 9px}" +
    "#slcWeeks .slc-gone{opacity:.45;background:transparent !important}" +
    "#slcWeeks .slc-gone div{text-decoration:none}" +   // faded only
    // The lesson picked to change: border and text one dim grey (user, 2026-10-29), Change appointment's picked lesson.
    "#slcWeeks .slc-cut{opacity:1;background:rgba(255,255,255,0.04) !important;border-color:rgba(255,255,255,0.3) !important}" +
    "#slcWeeks .slc-cut div{color:rgba(255,255,255,0.3) !important}" +
    ".slc-wb{position:absolute;bottom:-7px;width:16px;height:16px;border-radius:50%;background:#1a1a1a;border:1px solid var(--accent2);color:color-mix(in srgb, var(--accent2) 70%, transparent);" +
      "font-family:'DM Mono',monospace;font-size:9px;line-height:14px;text-align:center;cursor:pointer;box-sizing:border-box}" +
    ".slc-wb:hover{background:var(--accent2);color:#111}" +
    ".slc-wb-W{left:-7px}.slc-wb-B{right:-7px}" +
    // Time first: clock top left, W / B along the bottom (user, 2026-10-31).
    "#slcWeeks .st-pick-clock{top:-7px;bottom:auto}" +
    "#slcWeeks .slc-time-tab{top:-8px;left:6px;width:auto;height:15px;padding:0 6px;border-radius:4px;border:1px solid #8a8a8a;background:#8a8a8a;color:#1a1a1a;" +   // grey, inverted (user, 2026-10-31)
      "font-family:'DM Mono',monospace;font-size:9px;font-weight:500;letter-spacing:.04em;line-height:13px;box-sizing:border-box}" +
    // The same look in the steps, so it reads as the button to click (user, 2026-10-31).
    "#slcModal .im-rs-hint li{margin:5px 0}" +
    "#slcModal .st-tpop{border-color:#8a8a8a}" +
    "#slcModal .st-foot{margin-top:28px}" +   // room above Confirm (user, 2026-10-31)
    "#slcSwitch,#slcSwitch span,#slcStart,#slcStart span{color:rgba(215,215,215,0.75) !important}" +
    "#slcSwitch .slc-wk{font-weight:inherit;color:#7a7a7a}" +   // Week A darker, the steps' grey (user, 2026-10-31)
    "#slcSwitch,#slcStart{border:none;background:none;padding:0 0 0 14px;min-height:0;align-items:flex-start}" +   // plain text, left, no box (user, 2026-10-31)   // Sat 31's grey, not white (user, 2026-10-31)   // the time list's border grey, like the time tab (user, 2026-10-31)   // room for the icons in the steps (user, 2026-10-31)
    ".slc-wb-chip{display:inline-block;width:16px;height:16px;border-radius:50%;border:1px solid var(--accent2);color:color-mix(in srgb, var(--accent2) 70%, transparent);box-sizing:border-box;" +
      "font-family:'DM Mono',monospace;font-size:9px;line-height:14px;text-align:center;vertical-align:1px;opacity:.5}" +   // dim in the steps (user, 2026-10-31)
    ".slc-time-chip{display:inline-block;padding:0 6px;border-radius:4px;border:1px solid #8a8a8a;background:#8a8a8a;color:#1a1a1a;" +
      "font-family:'DM Mono',monospace;font-size:9px;font-weight:500;letter-spacing:.04em;line-height:13px;vertical-align:1px}" +
    "#slcWeeks .slc-time-tab:hover{background:#bbb;border-color:#bbb;color:#111}" +
    ".slc-repeats{font-family:'DM Mono',monospace;font-size:11px;color:var(--t-normal);margin-top:14px}" +
    ".slc-warnbox{min-height:20px;margin-top:14px;font-size:11px}" +   // room kept, so the window doesn't grow
    ".slc-done{margin-top:20px}" +
    ".slc-off{opacity:.45}" +
    ".slc-off button,.slc-off a,.slc-off .dtp{pointer-events:none}" +
    ".slc-acts{display:flex;align-items:center;gap:8px;margin-top:12px}" +
    ".slc-ck{display:flex;gap:10px;font-family:'DM Mono',monospace;font-size:12px;line-height:1.5;padding:4px 0;color:rgba(215,215,215,0.75)}" +   // Sat 31's grey, not white (user, 2026-10-31)
    ".slc-ck span{flex:none;width:12px}" +
    ".slc-ck.ok span{color:var(--green)}" +
    ".slc-ck.no{color:var(--accent)}" +
    ".slc-alert{margin-top:14px;line-height:1.6}" +
    ".slc-err{font-family:'DM Mono',monospace;font-size:11px;color:var(--accent)}";
  document.head.appendChild(st);
}
