// ─── TABS / TEXTTEMPLATES.JS ─────────────────────────────────────────────────
// Text templates, in the Comms tab (user, 2026-11-05; briefly its own tab).
// Comms ▸ Templates ▾ (left of Others) opens Zoom lesson / No show (tabs/today.js)
// or Optional schedule (here). Pick the student in the window; Use opens their
// conversation with the text in the box; Send goes from there. (No Copy: no more iMessage.)

var TT_ITEMS = [['Zoom lesson', '_tdZmOpen'], ['No show', '_tdNsOpen'], ['Optional schedule', '_ttOsOpen']];
var _ttWrap = null;   // the Templates button's wrap that opened the menu (Comms rack or Today rack, 2026-11-08)
function _ttMenu(e) {
  if (e) e.stopPropagation();
  var w = e && e.target && e.target.closest ? e.target.closest('.tt-menu') : null;
  _ttWrap = w || document.getElementById('cmTplWrap');
  var list = _ttWrap ? _ttWrap.querySelector('.cash-dd-list') : null; if (!list) return;
  if (!list.hidden) { _ttMenuClose(); return; }
  list.innerHTML = TT_ITEMS.map(function (x) {
    return "<button type='button' class='cash-dd-opt' onclick='_ttMenuClose();" + x[1] + "()'>" + x[0] + "</button>";
  }).join('');
  list.hidden = false;
  setTimeout(function () { document.addEventListener('mousedown', _ttMenuOut); }, 0);
}
function _ttMenuOut(e) { if (!_ttWrap || !_ttWrap.contains(e.target)) _ttMenuClose(); }
function _ttMenuClose() {
  document.removeEventListener('mousedown', _ttMenuOut);
  document.querySelectorAll('.tt-menu .cash-dd-list').forEach(function (l) { l.hidden = true; });
}

// Each window has a student picker (user, 2026-11-05): today's students as chips,
// Other student ▾ = every student on the Comms line (commsStudents). Before a pick
// the text says "Hi Student!" and To: Student. Use opens that student's
// conversation and puts the text in its text box.
var _ttPk = {};   // window key -> { cb, name, hi }
function _ttFirst(name) { return name ? name.split(/\s+/)[0] : 'Student'; }
function _ttPickHtml(key, cb) {
  _ttPk[key] = { cb: cb, name: '', hi: 0 };
  var chips = (todayStudents || []).map(function (s, i) {
    return '<button class="link-btn" data-pk="' + i + '" onclick="_ttPickToday(\'' + key + '\',' + i + ')">' + inqEsc(s.name) + '</button>';
  }).join('');
  return '<div id="ttPk_' + key + '">' +
    // TO as a small title, the picked name under it (user, 2026-11-21; was "To: Student").
    '<label class="field-label">To</label><div class="tt-to-v" id="ttTo_' + key + '"></div>' +
    '<div class="tt-pick">' + chips +
      '<span class="tt-other"><button class="link-btn" data-pk="other" onclick="_ttOtherOpen(\'' + key + '\')"><span>Other student</span><span class="gt-caret">▾</span></button>' +
      // the Calendar's search box, magnifier, no placeholder (user, 2026-12-07: "bring them to match")
      '<span class="tt-other-panel" hidden><span class="cal-search"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="M10.4 10.4 14 14"/></svg><input class="rpm-field" aria-label="Find a student" autocomplete="off" oninput="_ttPk[\'' + key + '\'].hi=0;_ttOtherRender(\'' + key + '\')" onkeydown="_ttOtherKey(event,\'' + key + '\')"></span>' +
      '<span class="cash-dd-list"></span></span></span>' +
    '</div></div>';
}
function _ttPicked(key, name, which) {
  var box = document.getElementById('ttPk_' + key); if (!box) return;
  box.querySelectorAll('[data-pk]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-pk') == which); });
  var ob = box.querySelector('[data-pk="other"]'); if (ob) ob.firstChild.textContent = which === 'other' ? name : 'Other student';   // the caret span stays
  var to = document.getElementById('ttTo_' + key); if (to) { to.textContent = name; to.classList.add('on'); }
  var t = (todayStudents || []).filter(function (s) { return s.name === name; })[0];
  _ttPk[key].name = name;
  _ttPk[key].cb(name, t ? _tdTime(t.eventDate) : '');
}
function _ttPickToday(key, i) {
  var s = (todayStudents || [])[i]; if (!s) return;
  _ttOtherClose(key);
  _ttPicked(key, s.name, i);
}
function _ttOtherNames() {
  var src = (typeof commsStudents !== 'undefined' && commsStudents.length) ? commsStudents.map(function (s) { return s.name; }) : (_imRoster || []);
  return src.slice().sort(function (a, b) { return a.localeCompare(b); });
}
function _ttOtherOpen(key) {
  var box = document.getElementById('ttPk_' + key); if (!box) return;
  var pan = box.querySelector('.tt-other-panel');
  if (!pan.hidden) { _ttOtherClose(key); return; }
  pan.hidden = false;
  var inp = pan.querySelector('input'); inp.value = ''; inp.focus();
  _ttPk[key].hi = 0;
  _ttOtherRender(key);
  _ttPk[key].out = function (e) { if (!box.querySelector('.tt-other').contains(e.target)) _ttOtherClose(key); };
  setTimeout(function () { document.addEventListener('mousedown', _ttPk[key].out); }, 0);
}
function _ttOtherClose(key) {
  var box = document.getElementById('ttPk_' + key); if (!box) return;
  box.querySelector('.tt-other-panel').hidden = true;
  if (_ttPk[key] && _ttPk[key].out) document.removeEventListener('mousedown', _ttPk[key].out);
}
function _ttOtherMatches(key) {
  var box = document.getElementById('ttPk_' + key);
  var q = (box ? box.querySelector('.tt-other-panel input').value : '').trim().toLowerCase();
  return _ttOtherNames().filter(function (n) { return !q || n.toLowerCase().indexOf(q) === 0; });
}
function _ttOtherRender(key) {
  var box = document.getElementById('ttPk_' + key); if (!box) return;
  var list = box.querySelector('.tt-other-panel .cash-dd-list'), st = _ttPk[key], m = _ttOtherMatches(key);
  if (st.hi >= m.length) st.hi = 0;
  list.innerHTML = m.map(function (n, i) {
    return "<button type='button' class='cash-dd-opt" + (i === st.hi ? ' hi' : '') + "' onmouseenter='_ttPk[\"" + key + "\"].hi=" + i + ";_ttOtherRender(\"" + key + "\")' onclick='_ttOtherPick(\"" + key + "\"," + _auEsc(JSON.stringify(n)) + ")'>" + inqEsc(n) + "</button>";
  }).join('') || "<div class='cash-dd-opt rpm-none'>No match</div>";
  var hi = list.querySelector('.hi'); if (hi) hi.scrollIntoView({ block: 'nearest' });
}
function _ttOtherKey(e, key) {
  var m = _ttOtherMatches(key), st = _ttPk[key];
  if (e.key === 'Escape') { _ttOtherClose(key); return; }
  if (!m.length) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); st.hi = Math.min(st.hi + 1, m.length - 1); _ttOtherRender(key); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); st.hi = Math.max(st.hi - 1, 0); _ttOtherRender(key); }
  else if (e.key === 'Enter') { e.preventDefault(); _ttOtherPick(key, m[Math.min(st.hi, m.length - 1)]); }
}
function _ttOtherPick(key, name) { _ttOtherClose(key); _ttPicked(key, name, 'other'); }

// Text, not Use (user, 2026-11-20): opens a Text window over the templates. Pick the
// student there (the name, and the time for Zoom, fill in), edit, Send / ⌘Enter. It goes
// from the portal like a Comms reply (sendCommsReply), so it shows in their thread.
// The template windows no longer have their own picker (hidden in CSS); their bubbles
// say "Hi Student!" until a pick in the Text window fills them too.
// One window (user, 2026-11-21): the template window has the picker (TO) and Send itself;
// the second Text window is gone from here. Send texts the bubble as it is now.
function _ttUseBtn(id, key) {
  return '<button class="link-btn bright" onclick="_ttSendBubble(\'' + id + '\',\'' + key + '\',this)" data-tip="Instant.\nTexts them this, from the portal.\nShows in their Comms thread." data-tip-left>' + SEND_ICON + '<span>Send</span></button>';
}
function _ttSendBubble(id, key, btn) {
  var el = document.getElementById(id);
  if (!el || !btn || btn.disabled) return;
  var name = _ttPk[key] && _ttPk[key].name;
  if (!name) { rpmAlert({ title: 'Pick a student', message: 'Pick who the text is for first.' }); return; }
  var s = (typeof commsStudents !== 'undefined' ? commsStudents : []).filter(function (x) { return x.name === name; })[0];
  if (!s || !s.number) { rpmAlert({ title: 'No phone number', message: name + ' has no number on the Comms line.' }); return; }
  var plain = typeof _trSmsPlain === 'function' ? _trSmsPlain : function (x) { return x; };
  var body = plain(el.innerText.replace(/\n+$/, '')).trim();
  if (!body) { rpmAlert({ title: 'Nothing to send', message: 'The message is empty.' }); return; }
  var win = btn.closest('.im-notes-back'), panel = btn.closest('.st-win') || btn.closest('.log-panel');
  rpmBusy(panel, btn, true, 'Sending');
  fetch(getScriptUrl() + '?action=sendCommsReply&to=' + encodeURIComponent(s.number) + '&body=' + encodeURIComponent(body))
    .then(function (x) { return x.json(); })
    .then(function (res) {
      if (!res || !res.success) throw new Error(res && res.message || 'Not sent');
      if (win) win.remove();
      try { _ttShowInComms(s, body); } catch (e) {}   // it went: a drawing hiccup must never say "Not sent"
    })
    .catch(function (e) {
      rpmBusy(panel, btn, false);
      rpmAlert({ title: 'Not sent', message: String(e && e.message || e) });
    });
}
// The sent template shows in their Comms thread at once (user, 2026-12-13: "should be
// automatic"; it used to wait for the next 30-second check). Then a fresh read of the
// inbox swaps it for the real row, with its delivery status.
function _ttShowInComms(s, body) {
  if (typeof commsMessages === 'undefined') return;
  var key = commsKey(s.number);
  commsMessages.forEach(function (m) { if (commsKey(m.fromNumber) === key) m.responded = true; });   // the server marks them answered too
  commsMessages.push({ row: 0, timestamp: new Date().toISOString(), source: 'out', fromNumber: s.number,
    audioUrl: '', fromName: s.name, student: s.name, body: body, responded: true, status: 'sent' });
  renderCommsInbox();
  if (commsPaneDetail && !commsOnDraft && commsKey(commsPaneDetail.fromNumber) === key) commsPaintPane(true);
  loadCommsInbox();
}
// Cmd/Ctrl+Enter in a template bubble sends it, like the Text window did.
document.addEventListener('keydown', function (e) {
  if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey)) return;
  var b = e.target && e.target.closest && e.target.closest('#tdZmWin .rv-bub, #tdNsWin .rv-bub, #ttOsWin .rv-bub');
  if (!b) return;
  var tpl = b.closest('.en-tpl'), send = (tpl && tpl.querySelector('.en-tpl-btns .link-btn.bright')) || b.closest('.im-notes-back').querySelector('.en-tpl-btns .link-btn.bright');
  if (send) { e.preventDefault(); send.click(); }
});
var TT_TITLES = { ns: 'No show', zm: 'Zoom lesson', os: 'Optional schedule' };
function _ttTextOpen(id, key) {
  var el = document.getElementById(id);
  if (!el) return;
  var plain = typeof _trSmsPlain === 'function' ? _trSmsPlain : function (x) { return x; };
  var w = _stWin('ttTextWin', TT_TITLES[key] || 'Text', 'Text', '',
    _ttPickHtml('tx', function (name, time) {
      // The template window's own pick: its bubbles (and Zoom's time) fill in, then the box takes the new text.
      var o = _ttPk[key];
      if (o) { o.name = name; if (o.cb) o.cb(name, time); }
      var src = document.getElementById(id), ta = document.getElementById('ttTextBody');
      if (src && ta) ta.value = plain(src.innerText.replace(/\n+$/, ''));
    }) +
    '<label class="field-label tt-msg-l" for="ttTextBody">Message</label>' +
    '<textarea id="ttTextBody" class="rpm-field en-tpl-ta">' + inqEsc(plain(el.innerText.replace(/\n+$/, ''))) + '</textarea>' +
    '<div class="inq-acts en-rv-acts rv-tpl-foot">' +
      '<button class="link-btn bright" id="ttTextSend" onclick="_ttTextSend()" data-tip="Instant.\nTexts them this, from the portal.\nShows in their Comms thread." data-tip-left>' + SEND_ICON + '<span>Send</span></button></div>');
  w.style.zIndex = 10001;
  document.getElementById('ttTextBody').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); _ttTextSend(); }
  });
}
function _ttTextSend() {
  var w = document.getElementById('ttTextWin'), btn = document.getElementById('ttTextSend');
  if (!w || !btn || btn.disabled) return;
  var name = _ttPk.tx && _ttPk.tx.name;
  if (!name) { rpmAlert({ title: 'Pick a student', message: 'Pick who the text is for first.' }); return; }
  var s = (typeof commsStudents !== 'undefined' ? commsStudents : []).filter(function (x) { return x.name === name; })[0];
  if (!s || !s.number) { rpmAlert({ title: 'No phone number', message: name + ' has no number on the Comms line.' }); return; }
  var plain = typeof _trSmsPlain === 'function' ? _trSmsPlain : function (x) { return x; };
  var body = plain(document.getElementById('ttTextBody').value).trim();
  if (!body) { rpmAlert({ title: 'Nothing to send', message: 'The message is empty.' }); return; }
  var panel = w.querySelector('.log-panel');
  rpmBusy(panel, btn, true, 'Sending');
  fetch(getScriptUrl() + '?action=sendCommsReply&to=' + encodeURIComponent(s.number) + '&body=' + encodeURIComponent(body))
    .then(function (x) { return x.json(); })
    .then(function (res) {
      if (!res || !res.success) throw new Error(res && res.message || 'Not sent');
      w.remove();
    })
    .catch(function (e) {
      rpmBusy(panel, btn, false);
      rpmAlert({ title: 'Not sent', message: String(e && e.message || e) });
    });
}

var _ttOs = { name: '', time: '' };
function _ttOsOpen() {
  _ttOs = { name: '', time: '' }; _ttOsVals = [];
  _stWin('ttOsWin', 'Optional schedule', 'Text templates', COMMS_TEXT_ICON,
    _ttPickHtml('os', function (n, t) { _ttOs.name = n; _ttOs.time = t; _ttOsShow(); }) +
    '<div id="ttOsOut"></div>' +
    '<div class="tt-bottom"><div class="td-all-lbl">Openings</div><div id="ttOsOpen" class="tt-open"></div></div>' +   // openings at the bottom (user, 2026-11-05)
    '<div class="en-tpl-foot tt-os-foot"><span class="en-tpl-btns">' + _ttUseBtn('ttOsText', 'os') + '</span></div>');   // Send under the openings, bottom right (user, 2026-11-21)
  _ttOsOpenPaint();
  _ttOsShow();
}
// Openings (user, 2026-11-05): none = "I have some openings"; each is a day dropdown
// (tomorrow through Sunday) and a time dropdown (half hours, 9 am – 9 pm). Up to 3.
var _ttOsVals = [];
var TT_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
function _ttOsDayOpts(sel) {   // tomorrow through Sunday (user, 2026-11-05); on a Sunday, the next week through Sunday
  var o = '', d0 = new Date().getDay(), last = d0 === 0 ? 7 : 7 - d0;
  for (var k = 1; k <= last; k++) {
    var d = new Date(); d.setDate(d.getDate() + k);
    o += '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + TT_DAYS[d.getDay()] + '</option>';
  }
  return o;
}
function _ttOsTimeOpts(sel) {
  var o = '';
  for (var m = 9 * 60; m <= 21 * 60; m += 30) {
    var h = Math.floor(m / 60), t = ((h % 12) || 12) + ':' + (m % 60 ? '30' : '00') + (h < 12 ? ' am' : ' pm');
    o += '<option value="' + t + '"' + (t === sel ? ' selected' : '') + '>' + t + '</option>';
  }
  return o;
}
function _ttOsOpenPaint() {
  var box = document.getElementById('ttOsOpen'); if (!box) return;
  box.innerHTML = _ttOsVals.map(function (v, i) {
    return '<span class="tt-open-row">' +
      '<select class="settings-input" onchange="_ttOsVals[' + i + '].day=+this.value;_ttOsShow()">' + _ttOsDayOpts(v.day) + '</select>' +
      '<select class="settings-input" onchange="_ttOsVals[' + i + '].time=this.value;_ttOsShow()">' + _ttOsTimeOpts(v.time) + '</select>' +
      '<button class="link-btn tt-x" onclick="_ttOsDrop(' + i + ')" data-tip="Instant.\nTakes this opening out." aria-label="Remove">✕</button></span>';
  }).join('') + (_ttOsVals.length < 3 ? '<button class="link-btn" onclick="_ttOsAdd()">+ Opening</button>' : '');
}
function _ttOsOpenings() { return _ttOsVals; }
function _ttOsAdd() {
  var last = _ttOsVals[_ttOsVals.length - 1];
  _ttOsVals.push(last ? { day: Math.min(last.day + 1, new Date().getDay() === 0 ? 7 : 7 - new Date().getDay()), time: last.time } : { day: 1, time: '7:30 pm' });
  _ttOsOpenPaint(); _ttOsShow();
}
function _ttOsDrop(i) { _ttOsVals.splice(i, 1); _ttOsOpenPaint(); _ttOsShow(); }
function _ttOsWhen(v) {   // "Tomorrow at 7:30 PM", "Saturday at 7:30 PM"
  var d = new Date(); d.setDate(d.getDate() + v.day);
  return (v.day === 1 ? 'Tomorrow' : TT_DAYS[d.getDay()]) + ' at ' + v.time.replace(/ (am|pm)$/, function (m, x) { return ' ' + x.toUpperCase(); });
}
// The user's own text, word for word (2026-11-05): openings as a numbered list.
function _ttOsText() {
  var first = _ttFirst(_ttOs.name);
  var h = parseInt(_ttOs.time, 10), pm = /pm/i.test(_ttOs.time);
  var when = !_ttOs.time ? '' : pm && h >= 5 && h < 12 ? 'tonight' : 'today';   // not a today student: no time (2026-11-05)
  var w = _ttOsOpenings().map(_ttOsWhen);
  var spots = !w.length ? 'I have a few open spots.' :
    w.length === 1 ? 'I have an open spot:\n\n' + w[0] :
    'I have a few open spots:\n\n' + w.map(function (x, i) { return (i + 1) + '. ' + x; }).join('\n');
  return 'Hi ' + first + '!\n\n' +   // blank lines between the parts (user, 2026-11-05)
    (when ? "We're on for our lesson " + when + ' at ' + _ttOs.time + '.\n\n' : "We're on for our next lesson as planned.\n\n") +
    "That said, in case you'd like to switch, " + spots + '\n\n' +
    'Feel free to keep ' + (when || 'it') + ' or switch to ' + (w.length > 1 ? 'one of the other spots' : w.length ? 'that spot' : 'another spot') + ', but please let me know either way.\n\n' +
    'Thanks!';
}
function _ttOsShow() {
  var out = document.getElementById('ttOsOut'); if (!out) return;
  out.innerHTML = '<div class="en-tpl">' +
    '<div class="ts-thread tv-rv-thread rv-thread"><div id="ttOsText" class="ts-bub tv-rv-bub rv-bub" contenteditable="plaintext-only" spellcheck="false" style="white-space:pre-wrap">' + inqEsc(_ttOsText()) + '</div></div>' +
    '</div>';
}

