// ─── TABS / CTRL.JS ─────────────────────────────────────────────────────────
// AUDIT 1: Counter dates that don't exist in Students Import.
// Read-only — reports discrepancies + format warnings, no fix actions.

// ─── LESSONS AUDIT PAGE (2026-10-14) ─────────────────────────────────────────
// Lives in the Audit tab (2026-10-30; was in Students): Audit lessons swaps the
// tab to it (and runs the audit), Back returns to the two buttons. Like Payments Audit.
function openLessonAudit() {
  if (!document.getElementById("tab-audit").classList.contains("active")) switchTab("audit");
  document.getElementById("auMenuView").style.display = "none";
  document.getElementById("imAuditView").style.display = "";
  document.getElementById("tab-audit").classList.add("au-plates");   // one plate like Audit · Payments (2026-11-25)
  var back = document.getElementById("btnLessonAuditBack");
  if (back && !back.querySelector("svg")) back.insertAdjacentHTML("afterbegin", ARROW_ICON);
  window.scrollTo(0, 0);
  initAuditTab(true);   // the saved results first, then the fresh ones (2026-11-08)
}
function closeLessonAudit() {
  document.getElementById("imAuditView").style.display = "none";
  document.getElementById("tab-audit").classList.remove("au-plates");
  document.getElementById("auMenuView").style.display = "";
}

// useCache (opening the page): draw the last saved results at once, then redraw when the fresh
// ones land. Every other caller (after a fix, Refresh) waits for fresh ones, as before.
function initAuditTab(useCache) {
  var url = getScriptUrl();
  if (!url) {
    document.getElementById("auditLessonSection").innerHTML = '<div class="empty-state">No script URL set</div>';
    document.getElementById("auditUnpaidSection").innerHTML = '<div class="empty-state">No script URL set</div>';
    return;
  }
  _runSyncAudits(url, useCache);
  _runCkAudit(url, !!(useCache && _ckFromCache()), true);
  // Unpaid Students moved to the Payments tab (2026-09-28); it loads there.
}

// Audits 1 (lesson dates) + 2 (block sync) fetch in parallel and render as ONE
// merged card list — one card per student, so the same problem never shows up
// twice. Both backend audits stay untouched; only the presentation merges.
// ─── SAVED AUDIT RESULTS (user, 2026-11-08) ──────────────────────────────────
// The audits are slow (Google reads the sheets: Lessons ~3 calls, Payments ~20s), so their
// last results are kept, in memory and in this browser (rpmAuCache). The Audit pages draw
// them at once and redraw when the fresh ones land. The portal runs both once in the
// background ~10s after it opens (core/rackscreen.js), so the pages are ready and the rack
// screen can show what the audits found. A run already going is shared, never doubled.
var _auCache = (function () { try { return JSON.parse(localStorage.getItem('rpmAuCache') || 'null') || {}; } catch (e) { return {}; } })();
var _auWait = {};
function _auSaveCache() { try { localStorage.setItem('rpmAuCache', JSON.stringify(_auCache)); } catch (e) {} }
function _auRun(key, fetchFn, cb) {
  if (_auWait[key]) { if (cb) _auWait[key].push(cb); return; }
  _auWait[key] = cb ? [cb] : [];
  fetchFn(function (err, res) {
    if (!err) { _auCache[key] = res; _auCache[key].at = Date.now(); _auSaveCache(); }
    var list = _auWait[key]; _auWait[key] = null;
    list.forEach(function (f) { try { f(err, res); } catch (e) { console.error(e); } });   // one crashing page never skips the rack screen's turn (2026-11-13)
  });
}
// Lessons audit: the three backend audits, merged later by renderMergedAuditCards.
function _auFetchSync(url, cb) {
  _auRun('sync', function (done) {
    var r = { dates: null, sync: null, cal: null }, over = false;
    function fin(err) {
      if (over) return;
      if (err) { over = true; done(err); return; }
      if (r.dates === null || r.sync === null || r.cal === null) return;
      over = true; done(null, r);
    }
    fetch(url + "?action=auditLessonDates").then(function(x) { return x.json(); })
      .then(function(d) { if (!d.success) { fin(d.message || "unknown"); return; } r.dates = d.audit || []; fin(); })
      .catch(function() { fin("No answer from Google."); });
    // Calendar vs Counter (the logging gate). If it can't load, cards still show, just ungated (cal = false).
    fetch(url + "?action=auditCalendarSync").then(function(x) { return x.json(); })
      .then(function(d) { r.cal = (d && d.success) ? (d.audit || []) : false; fin(); })
      .catch(function() { r.cal = false; fin(); });
    fetch(url + "?action=auditBlockSync").then(function(x) { return x.json(); })
      .then(function(d) { if (!d.success) { fin(d.message || "unknown"); return; } r.sync = d.audit || []; fin(); })
      .catch(function() { fin("No answer from Google."); });
  }, cb);
}
// Payments audit: who owes.
function _auFetchUnpaid(url, cb) {
  _auRun('unpaid', function (done) {
    fetch(url + "?action=auditUnpaid").then(function(x) { return x.json(); })
      .then(function(d) { if (!d.success) { done(d.message || "unknown"); return; } done(null, { list: d.audit || [] }); })
      .catch(function() { done("No answer from Google."); });
  }, cb);
}

// Audits 1 (lesson dates) + 2 (block sync) fetch in parallel and render as ONE
// merged card list — one card per student, so the same problem never shows up
// twice. Both backend audits stay untouched; only the presentation merges.
function _runSyncAudits(url, useCache) {
  var section = document.getElementById("auditLessonSection");
  var c = useCache && _auCache.sync;
  if (c && c.dates) renderMergedAuditCards(c.dates, c.sync, c.cal);
  else section.innerHTML = '<div class="empty-state rpm-loading">Loading</div>';
  _auFetchSync(url, function (err, r) {
    if (err) { if (!c) _auditSectionFail(section, err); return; }   // a failed refresh keeps the saved cards
    renderMergedAuditCards(r.dates, r.sync, r.cal);
  });
}

function _runAudit3(url, useCache) {
  var section = document.getElementById("auditUnpaidSection");
  var c = useCache && _auCache.unpaid;
  if (c && c.list) renderUnpaidCards(c.list.slice());
  else section.innerHTML = '<div class="empty-state rpm-loading">Loading</div>';
  _auFetchUnpaid(url, function (err, r) {
    if (err) { if (!c) _auditSectionFail(section, err); return; }
    renderUnpaidCards(r.list.slice());
  });
}

// ─── LESSON CHECKLIST (2026-10-08, replaces Missing HW) ─────────────────────
// Lessons from the Lesson Checklist start (Oct 9) still missing a step, five
// since 2026-10-15: Log, HW (the HW text), Materials, Schedule, Email (its own window, 2026-10-16)
// (getChecklistAudit, read by import.js _ckLoad; the tags are its words). One card per
// student: each lesson's date and what's left. Open runs the Log lesson
// window through them, oldest first; each window shows what's already done.
// cached: draw from what _ckLoad last read (after a window closes).
// fresh (with cached): draw the saved checklist, then read it again and redraw (opening the Audit page, 2026-11-08).
function _runCkAudit(url, cached, fresh) {
  var section = document.getElementById("auditCkSection");
  if (!section) return;
  function draw(err) {
    if (err) { _auditSectionFail(section, err); return; }
    var list = _ck.audit || [];
    section.innerHTML = list.length ? list.map(_auCkCard).join("") : '<div class="empty-state">Nothing to fix...</div>';
  }
  if (cached) { draw(null); if (!fresh) return; }
  else section.innerHTML = '<div class="empty-state rpm-loading">Loading</div>';
  // A read already going (the background run, the Lessons tab): wait for it instead of a second one.
  if (_ck.busy) { var t = setInterval(function () { if (_ck.busy) return; clearInterval(t); draw(null); }, 1000); return; }
  _ckLoad(draw);
}

function _auCkCard(a) {
  var n = a.lessons.length, nm = _auEsc(a.name);
  // Active Trips' card (design pass, 2026-11-25): name | N LESSONS OPEN tag, the lessons, then Open bottom left.
  return '<div class="en-card ts-row pa-row">' +
      '<div class="ts-c-top"><span class="ts-row-name">' + nm + '</span>' +
        '<span class="ts-tag au-sub due">' + n + (n === 1 ? ' lesson open' : ' lessons open') + '</span></div>' +
      '<div class="au-ck-list">' + a.lessons.map(function(l) {
        return '<div class="au-ck-line"><span class="au-ck-d">' + _ckDay(l.date) + '</span>' +
          '<span class="au-ck-m">' + l.missing.map(function(m) { return '<span class="au-ck-tag">' + m + '</span>'; }).join("") + '</span></div>';
      }).join("") + '</div>' +
      '<div class="au-acts"><button class="link-btn opens-window" onclick="_auCkOpen(' + _auEsc(JSON.stringify(a.name)) + ')" ' +
          'data-tip="Opens a window.\n' + _ckDay(a.lessons[0].date) + (n > 1 ? ' first, then the next.' : '.') + '" data-tip-wrap>Open</button>' +
        '<span class="au-state"></span>' +
      '</div>' +
    '</div>';
}

function _auCkOpen(name) {
  var i = _imTodayIdx(name), today = _tdYmd();
  var q = (_ck.byName[_imKey(name)] || []).map(function(it) {
    var cal = it.date === today && i >= 0;   // today's: the calendar lesson (its time)
    return { date: it.date, item: it, idx: cal ? i : undefined,
             student: cal ? todayStudents[i] : { name: name, eventDate: it.date.replace(/-/g, "/"), calType: "regular" } };
  });
  _imRunQueue(q, function() { window._auditFixActive = true; });   // a log reloads the Audit lists
}

// A section that could not load: the Trial tab's red badge, reason in its tooltip.
// Empty Audit section (2026-10-13): the all-clear icon + words, in the Today
// tab's "No lessons today!" look, in place of "None".
function _auAllGood() {
  return '<div class="empty-state">Nothing to fix...</div>';   // 2026-11-15: same as Lesson Checklist (was icon + "All is good!")
}

function _auditSectionFail(section, why) {
  section.innerHTML = '<div class="empty-state" id="' + section.id + 'Fail"></div>';
  rpmFail(section.id + "Fail", why, "center");
}

// ─── UNPAID STUDENTS: Inquiries-style cards (2026-09-27) ─────────────────────
// Who shows up is the shared backend rule (RPM_PayState.js): the NEXT lesson
// has to be paid for. One card per student:
//   name
//   caps line   UNPAID / OWES N BLOCKS                          (amber)
//               OVERDUE                                         (red)
//               DUE AT THIS LESSON                              (amber)
//   grey line   FINISHED · LESSON n  /  LESSON 4 · TODAY   (no dates, 2026-09-29)
//   buttons     Details ▸, bottom right
function _auDate(d) { return (d || "").toString().replace(/\s*\/\s*/, " ").trim(); }
function _auEsc(v) {
  return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Two lines (2026-09-29): the status alone in colour, then the lesson in grey.
function _auStatusLine(s) {
  var owes = s.owes || 0, n = s.lessonNum;
  if (s.status === "Overdue") {
    return { cls: "over", text: "Overdue" + (owes >= 2 ? " · Owes " + owes + " blocks" : ""), detail: "Finished · Lesson " + n };
  }
  return { cls: "due", text: (owes >= 2 ? "Owes " + owes + " blocks" : "Unpaid"), detail: "Finished · Lesson " + n };
}

function renderUnpaidCards(audit) {
  var section = document.getElementById("auditUnpaidSection");
  if (!audit.length) { section.innerHTML = '<div class="empty-state">None</div>'; return; }
  // Red (Overdue) A–Z on top, a space, then amber (Unpaid) A–Z (2026-10-14).
  // Sorted in place so Details (by index) still opens the right student.
  function az(a, b) { return String(a.name).localeCompare(String(b.name)); }
  var red = audit.filter(function (s) { return _auStatusLine(s).cls === "over"; }).sort(az);
  var amber = audit.filter(function (s) { return _auStatusLine(s).cls !== "over"; }).sort(az);
  audit = red.concat(amber);
  window._auUnpaid = audit;
  // Active Trips' Status plate (design pass, 2026-11-25): the cards, red first, no gap; no tally line (user).
  section.innerHTML = audit.map(_auUnpaidCard).join("");
}

// Every payment reminder for a student, oldest first: [{ at: Date, kind:
// "Auto" | "Manual" }], from s.reminders (auditUnpaid).
function _auReminders(s) {
  var list = [];
  (s.reminders || []).forEach(function(r) {
    var d = new Date(r.at);
    if (!isNaN(d)) list.push({ at: d, kind: r.kind === "Auto" ? "Auto" : "Manual" });
  });
  list.sort(function(a, b) { return a.at - b.at; });
  return { list: list };
}

// "Sep 27, 2026 8:58 AM" for the Details window's Reminders list.
function _auRemWhen(d) {
  var h = d.getHours(), m = d.getMinutes();
  return MONTHS[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear() + " " +
    ((h % 12) || 12) + ":" + (m < 10 ? "0" : "") + m + (h < 12 ? " AM" : " PM");
}

function _auUnpaidCard(s, i) {
  var line = _auStatusLine(s);
  // Active Trips' card (design pass, 2026-11-25): name | status tag on top; Details | FINISHED · Lesson n under.
  var c = line.cls === "over" ? "var(--accent)" : "var(--warn)";
  var fin = String(line.detail).replace(/^Finished · /, "");
  return '<div class="en-card ts-row pa-row ' + line.cls + '" id="auCard-' + i + '">' +
      '<div class="ts-c-top"><span class="ts-row-name">' + _auEsc(s.name) + '</span>' +
        '<span class="ts-tag" style="color:' + c + '">' + _auEsc(line.text) + '</span></div>' +
      '<div class="ts-c-bot"><div class="ts-c-btns">' +
        '<button class="link-btn opens-window" onclick="_auPayDetails(' + i + ')" ' +
          'data-tip="Opens a window.\nShows where each payment landed among the lessons." data-tip-wrap>Details</button></div>' +
        '<div class="ts-facts"><div><label class="field-label ts-lbl">Finished</label><div class="ts-fact">' + _auEsc(fin) + '</div></div></div>' +
      '</div>' +
    '</div>';
}


// ─── UNPAID DETAILS: the payment grid (2026-09-28) ──────────────────────────
// The Counter's last two blocks laid out like Students Import (user,
// 2026-09-29): at a glance, is each block paid.
function _auPayDetails(i) {
  var s = (window._auUnpaid || [])[i]; if (!s) return;
  var ov = document.getElementById("auPayOverlay");
  if (!ov) {
    ov = document.createElement("div");
    ov.id = "auPayOverlay"; ov.className = "settings-overlay";
    ov.onclick = function(e) { if (e.target === ov) ov.style.display = "none"; };
    ov.innerHTML = '<div class="settings-modal fx-modal au-pay-modal" onclick="event.stopPropagation()">' +
      '<div class="settings-title"><span><span id="auPayTitle"></span><span class="win-sub"> · Details</span></span>' +
      '<button class="settings-close" onclick="document.getElementById(\'auPayOverlay\').style.display=\'none\'">✕</button></div>' +
      '<div id="auPayBody"></div></div>';
    document.body.appendChild(ov);
  }
  window._auPayIdx = i;
  document.getElementById("auPayTitle").textContent = s.name;
  var body = document.getElementById("auPayBody");
  body.innerHTML = '<div class="empty-state rpm-loading" style="padding:24px">Loading</div>';
  ov.style.display = "flex";
  fetch(getScriptUrl() + "?action=getStudentFixData&name=" + encodeURIComponent(s.name))
    .then(function(r) { return r.json(); })
    .then(function(resp) {
      if (!resp.success) { body.innerHTML = '<div class="empty-state" id="auPayFail"></div>'; rpmFail("auPayFail", resp.message || "unknown", "center"); return; }
      body.innerHTML = _auPayGridHtml(resp.data, s);
    })
    .catch(function() { body.innerHTML = '<div class="empty-state" id="auPayFail"></div>'; rpmFail("auPayFail", "No answer from Google.", "center"); });
}

function _auPayDay(disp) {
  var p = _fixParseMonDay(disp);
  return p ? new Date(_fixInferYear(p.mon, p.day), p.mon, p.day) : null;
}

function _auPayGridHtml(d, s) {
  var cDates = (d.counter && d.counter.dates) || [];
  var imp = d.importLessons || [];
  var cOff = cDates.length > 4 ? 0 : 4;
  var slots = [];
  for (var k = 0; k < 8; k++) slots.push(null);
  cDates.forEach(function(c, j) { if (cOff + j < 8 && c && !c.empty) slots[cOff + j] = c.value; });
  // Each Counter block's payment: the Import block holding any of its dates
  // (importBlocks, 2026-09-29; the old importLessons window can sit a block
  // ahead of the Counter). No match: no pill, never a guess by position.
  var ib = d.importBlocks || imp.filter(function(l, j) { return j % 4 === 0; }).map(function(l, j) {
    return { dates: imp.slice(j * 4, j * 4 + 4).filter(function(x) { return !x.empty; }).map(function(x) { return x.date; }),
             paid: l.paid, paymentDate: l.paymentDate, paymentNote: l.paymentNote };
  });
  var blockOf = {};
  ib.forEach(function(blk) { blk.dates.forEach(function(v) { blockOf[_dxN(v)] = blk; }); });
  var blocks = [0, 1].map(function(b) {
    var les = slots.slice(b * 4, b * 4 + 4), row = null;
    les.forEach(function(v) { if (!row && v && blockOf[_dxN(v)]) row = blockOf[_dxN(v)]; });
    var pay = row && row.paid ? { date: row.paymentDate, note: row.paymentNote } : null;
    return { les: les, pay: pay };
  });

  // 1234 1234 like the Unlogged Lessons grid; under each block one merged
  // cell in the same look as the dates: "Paid (Jun 19, $380)" when its
  // Import box is ticked, else an empty outlined cell (user, 2026-09-29).
  var head = '<th></th>', les = '<td class="lbl">Counter</td>', pay = '<td class="lbl">Payment</td>';
  blocks.forEach(function(blk, b) {
    if (b) { head += '<th class="gap"></th>'; les += '<td class="gap"></td>'; pay += '<td class="gap"></td>'; }
    for (var k = 1; k <= 4; k++) head += '<th>' + k + '</th>';
    // The reminder emails' chart colours (2026-10-14): a paid block's lessons
    // green, an unpaid block's red; had = filled, empty = dashed outline.
    var c = blk.pay ? "pg-g" : "pg-r";
    blk.les.forEach(function(v) { les += v ? '<td class="' + c + '">' + _auEsc(_dxShort(v)) + '</td>' : '<td class="empty ' + c + '"></td>'; });
    // Two lines: the check (om-63) over "Sep 5 · $380.00" (the date look).
    pay += blk.pay
      ? '<td colspan="4" class="pg-pay"><div class="pg-lbl">' + PAID_CHECK_ICON + '</div><div>' +
          _auEsc([_dxShort(blk.pay.date), blk.pay.note].filter(Boolean).join(' · ')) + '</div></td>'
      : '<td colspan="4" class="pg-pay empty"></td>';
  });
  // The payment window icon (om-46) on top, like the Trial Payment window.
  return '<div style="margin:4px 0 18px">' + PAY_ICON + '</div>' +
    '<table class="au-grid au-paygrid"><tr>' + head + '</tr><tr>' + les + '</tr><tr class="pg-space"><td colspan="10"></td></tr><tr>' + pay + '</tr></table>' +
    _auPayRemList(s, _auPayDay(_dxShort(slots.filter(Boolean)[0] || "")));
}

// Under a divider, the reminders as a plain list, newest first (2026-09-29):
// AUTO on the left like the card's labels, when it went out beside it. Only
// the ones from the grid's first lesson on (from: a Date), so the list covers
// the same two blocks as the grid. Manual reminders were removed (user,
// 2026-09-29), so their old log rows are left out too.
function _auPayRemList(s, from) {
  var list = _auReminders(s).list.filter(function(r) {
    return r.kind === "Auto" && (!from || r.at >= from);
  }).reverse();
  return '<hr class="divider" style="margin:40px 0 28px">' +
    '<div class="au-head" style="margin-bottom:16px">Reminders</div>' +
    (list.length
      ? '<div class="inq-fields au-rem-list">' + list.map(function(r) {
          return '<span class="inq-flabel au-rem-kind ' + r.kind.toLowerCase() + '">' + r.kind + '</span>' +
            '<span class="inq-fval">' + _auEsc(_auRemWhen(r.at)) + '</span>';
        }).join("") + '</div>'
      : '<div class="au-rem-none">None sent yet</div>');
}

// ─── AUDIT 2 FIX MODAL ──────────────────────────────────────────────────────
var _fixCurrentName = null;

// mode: "Repair" when the card's Calendar and Counter disagree, else "Details";
// the window title follows the button that opened it.
function openAuditFixModal(studentName, mode) {
  _fixCurrentName = studentName;
  var fm = document.getElementById("auditFixMode");
  if (fm) fm.textContent = mode === "Repair" ? "Repair" : "Details";
  document.getElementById("auditFixOverlay").style.display = "flex";
  // The window's own magnifier, as on Today's All (user, 2026-11-25): rest on a lesson to read it bigger.
  var fxClose = document.querySelector("#auditFixContent .settings-close");
  if (fxClose && !document.querySelector("#auditFixContent .win-mag")) fxClose.insertAdjacentHTML("beforebegin", '<button class="win-mag' + (typeof _magOn !== "undefined" && _magOn ? ' on' : '') + '" data-mag onclick="magToggle()" aria-label="Magnifier" data-tip="Instant.\nMagnifier: rest the pointer on a lesson\nfor half a second to see it bigger." data-tip-left><span class="hdr-mag-i"></span></button>');
  document.getElementById("auditFixTitle").textContent = studentName;
  document.getElementById("auditFixBody").innerHTML = '<div class="empty-state rpm-loading" style="padding:24px">Loading</div>';
  _loadFixData(studentName);
}

function closeAuditFixModal(ev) {
  if (ev && ev.target && ev.target.id !== "auditFixOverlay") return;
  document.getElementById("auditFixOverlay").style.display = "none";
  _fixCurrentName = null;
  // Refresh audit so changes propagate
  if (typeof initAuditTab === "function") initAuditTab();
}

function _fixLoadFail(why) {
  var b = document.getElementById("auditFixBody");
  b.innerHTML = '<div class="empty-state" id="fxLoadFail"></div>';
  rpmFail("fxLoadFail", why, "center");
}

// A section's heading: the Trial windows' small grey caps field label.
function _fxHead(text, first) {
  var h = document.createElement("div");
  if (!first) { var hr = document.createElement("hr"); hr.className = "divider"; hr.style.margin = "20px 0"; h.appendChild(hr); }
  var l = document.createElement("div"); l.className = "field-label"; l.textContent = text; h.appendChild(l);
  return h;
}
// Bottom-right action row with a place for the Unsuccessful badge.
function _fxActs(btn) {
  var row = document.createElement("div"); row.className = "fx-acts";
  var st = document.createElement("span"); st.className = "fx-state"; row.appendChild(st);
  row.appendChild(btn);
  btn._fxState = st;
  return row;
}
function _fxBtn(label) {
  var b = document.createElement("button"); b.className = "link-btn bright";
  b.innerHTML = "<span>" + label + "</span>"; return b;
}
function _fxX(title) {
  var b = document.createElement("button"); b.className = "fx-x"; b.textContent = "✕"; b.setAttribute("data-tip", title); b.setAttribute("data-tip-left", "");
  return b;
}

function _loadFixData(studentName) {
  var url = getScriptUrl();
  if (!url) return;
  fetch(url + "?action=getStudentFixData&name=" + encodeURIComponent(studentName))
    .then(function(r) { return r.json(); })
    .then(function(resp) {
      if (!resp.success) {
        _fixLoadFail(resp.message || "unknown");
        return;
      }
      _renderFixData(resp.data);
    })
    .catch(function() {
      _fixLoadFail("No answer from Google.");
    });
}

// ─── MON/DAY DATE SPINNER (no year) — same feel as the Travel picker ────────
var _FIX_MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function _fixParseMonDay(disp) {
  var m = (disp || "").trim().match(/([A-Za-z]{3})[^\d]*(\d{1,2})/);
  if (!m) return null;
  var mon = _FIX_MONTHS.indexOf(m[1].charAt(0).toUpperCase() + m[1].slice(1, 3).toLowerCase());
  if (mon < 0) return null;
  return { mon: mon, day: parseInt(m[2], 10) };
}

// Pick the year that lands mon/day nearest today (handles Dec viewed in Jan).
function _fixInferYear(mon, day) {
  var now = new Date(), y = now.getFullYear();
  var cand = new Date(y, mon, day);
  if ((cand - now) > 60 * 24 * 60 * 60 * 1000) y--;
  return y;
}

function _fixDateSeg() {
  var b = document.createElement("button");
  b.type = "button"; b.tabIndex = 0;
  b.className = "fx-seg";
  b.onclick = function() { b.focus(); };
  return b;
}

// The portal's date picker (rpmDtpHtml), date only (2026-10-06, was a bare
// Mon / DD spinner). Blank shows —; the first press lands on today.
// Returns { box, getValue, clear }. getValue() → "" if blank, else
// "MMM d, yyyy" (year inferred from the cell's Mon d, so it stays a real date).
var _fixDtpSeq = 0;
function _fixDateSpinner(initialDisp, onChange) {
  var p = _fixParseMonDay(initialDisp);
  var id = "fxDt" + (++_fixDtpSeq);
  var ymd = p ? rpmDtpYmd(new Date(_fixInferYear(p.mon, p.day), p.mon, p.day)) : "";
  var box = document.createElement("span");
  box.innerHTML = rpmDtpHtml(id, { date: ymd, noTime: true, onChange: onChange });
  return {
    box: box,
    getValue: function() {
      var d = rpmDtpParse(rpmDtpGet(id, box).date);
      return d ? _FIX_MONTHS[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear() : "";
    },
    clear: function() { rpmDtpSet(id, "", null, box); }
  };
}

// Single-value keyboard cycler (e.g. Finished 1→2→3→4→1). ↑↓ steps, wraps.
function _fixCycleSpinner(initial, min, max) {
  var val = parseInt(initial, 10);
  if (isNaN(val) || val < min || val > max) val = min;
  var box = document.createElement("span");
  box.style.cssText = "display:inline-flex;align-items:center;color:var(--text)";
  var seg = _fixDateSeg();
  function refresh() { seg.textContent = String(val); }
  function step(dir) { val += dir; if (val > max) val = min; if (val < min) val = max; refresh(); }
  seg.onkeydown = function(e) {
    if (e.key === "ArrowUp")   { e.preventDefault(); step(+1); }
    if (e.key === "ArrowDown") { e.preventDefault(); step(-1); }
  };
  box.appendChild(seg);
  refresh();
  return {
    box: box,
    getValue: function() { return String(val); },
    setValue: function(v) {
      var n = parseInt(v, 10);
      if (isNaN(n)) return;
      val = Math.max(0, Math.min(max, n));
      refresh();
    }
  };
}

// ─── DETAILS WINDOW (was Fix), 2026-09-28 ────────────────────────────────────
// The card's grid again, with more in it: CALENDAR over COUNTER over IMPORT
// for the Counter's last two blocks, then every lesson in that span with its
// subject. Click a cell to change it in that sheet (the editor opens under
// the grid). Data: getStudentFixData (Counter cells with columns, Import rows
// with row numbers + subjects, the last 8 past calendar events with ids).
var _dx = null;   // { d, slots, cal, extras, counterSp[], editing }

function _dxN(disp) {
  var p = _fixParseMonDay(disp);
  return p ? p.mon + "-" + p.day : "";
}
function _dxShort(disp) {
  var p = _fixParseMonDay(disp);
  return p ? _FIX_MONTHS[p.mon] + " " + p.day : (disp || "");
}

function _renderFixData(d) {
  var body = document.getElementById("auditFixBody");

  // 8 slots: previous block 1-4, current block 1-4. With only one Counter
  // block, it sits in the second half and the first half stays empty.
  var cDates = d.counter.dates || [];
  var imp    = d.importLessons || [];
  var slots  = [];
  for (var k = 0; k < 8; k++) slots.push({ k: k, counter: null, imp: null });
  var cOff = cDates.length > 4 ? 0 : 4;
  cDates.forEach(function(c, i) { if (slots[cOff + i]) slots[cOff + i].counter = c; });
  // Import is matched to the Counter by DATE, not by position: the backend's
  // Import window moves on a block once Import's block is complete, so by
  // position it could sit a whole block off (Antonio, 2026-09-28).
  var impBy = {}, impFirst = null;
  imp.forEach(function(l) {
    if (!l || l.empty || !l.date) return;
    impBy[_dxN(l.date)] = l;
    var p = _fixParseMonDay(l.date);
    if (p) { var dd = new Date(_fixInferYear(p.mon, p.day), p.mon, p.day); if (!impFirst || dd < impFirst) impFirst = dd; }
  });
  var used = {};
  slots.forEach(function(sl) {
    if (!sl.counter || sl.counter.empty) return;
    var key = _dxN(sl.counter.value);
    if (impBy[key]) { sl.imp = impBy[key]; used[key] = true; return; }
    // Older than every Import row the backend sent: can't tell, so it isn't
    // called missing (the card, which reads Import properly, is the judge).
    var p = _fixParseMonDay(sl.counter.value);
    if (p && impFirst && new Date(_fixInferYear(p.mon, p.day), p.mon, p.day) < impFirst) sl.impUnknown = true;
  });
  // Import lessons in the span that match no Counter date.
  var impExtras = [];
  imp.forEach(function(l) { if (l && !l.empty && l.date && !used[_dxN(l.date)]) impExtras.push(l); });

  // Calendar events land on the slot whose Counter date they match. Any
  // other event inside the grid's span is an extra (on the calendar, not
  // counted); older ones are outside the picture and left out.
  var byDate = {};
  slots.forEach(function(s) { if (s.counter && !s.counter.empty) byDate[_dxN(s.counter.value)] = s; });
  var firstDate = null;
  slots.forEach(function(s) { if (!firstDate && s.counter && !s.counter.empty) firstDate = _fixParseMonDay(s.counter.value); });
  // The Calendar row is the calendar's OWN events in date order, starting
  // under the first Counter date (user, 2026-09-28): an extra event pushes
  // the row one ahead of the Counter from that point on, so the shift shows
  // exactly where it starts; a counted lesson with no event pulls it back.
  var calSeq = [];
  (d.calendar || []).forEach(function(ev) {
    var p = _fixParseMonDay(ev.date);
    if (!p || !firstDate) return;
    var y = _fixInferYear(p.mon, p.day), fy = _fixInferYear(firstDate.mon, firstDate.day);
    if (new Date(y, p.mon, p.day) >= new Date(fy, firstDate.mon, firstDate.day)) calSeq.push(ev);
  });
  var firstIdx = -1;
  slots.forEach(function(sl, k) { if (firstIdx < 0 && sl.counter && !sl.counter.empty) firstIdx = k; });
  calSeq.forEach(function(ev, i) { var k = firstIdx + i; if (firstIdx >= 0 && k < 8) slots[k].cal = ev; });
  // Events that didn't fit in the 8 slots are listed under the grid.
  var extras = firstIdx >= 0 ? calSeq.slice(8 - firstIdx) : [];

  // Counter spinners for every slot: the editor shows one at a time, Save
  // sends them all (the old window's saveCounterRow, unchanged).
  var counterSp = slots.map(function(s) {
    return s.counter ? _fixDateSpinner(s.counter.value) : null;
  });
  _dx = { d: d, slots: slots, extras: extras, counterSp: counterSp, cOff: cOff };

  body.innerHTML = "";
  // The window icon under the title, as in the Trial windows.
  var ic = document.createElement("div"); ic.style.margin = "4px 0 34px";
  ic.innerHTML = FIX_WIN_ICON;   // the gear (om-69) of the Dropbox Fix window (2026-10-08; was the wrench om-58)
  body.appendChild(ic);
  var gl = document.createElement("div"); gl.className = "field-label"; gl.textContent = "Last two blocks";
  body.appendChild(gl);
  // In a box like Lessons below (2026-10-08).
  var gb = document.createElement("div"); gb.className = "db-panel im-list dx-gridbox";
  gb.appendChild(_dxGrid());
  body.appendChild(gb);
  if (extras.length) {
    var ex = document.createElement("div"); ex.className = "dx-extra";
    ex.innerHTML = "More on the calendar, past these slots: " + extras.map(function(e, i) {
      return '<span class="dx-exchip" onclick="_dxEdit(\'extra\',' + i + ')">' + _auEsc(_dxShort(e.date)) + ' ▸</span>';
    }).join(" ");
    body.appendChild(ex);
  }
  // Only Import lessons dated inside the grid's span count as extras.
  var fp = firstDate ? new Date(_fixInferYear(firstDate.mon, firstDate.day), firstDate.mon, firstDate.day) : null;
  impExtras = impExtras.filter(function(l) {
    var p = _fixParseMonDay(l.date); if (!p || !fp) return false;
    return new Date(_fixInferYear(p.mon, p.day), p.mon, p.day) >= fp;
  });
  if (impExtras.length) {
    var ix = document.createElement("div"); ix.className = "dx-extra";
    ix.textContent = "In Import, not in the Counter: " + impExtras.map(function(l) { return _dxShort(l.date); }).join(", ");
    body.appendChild(ix);
  }
  var ed = document.createElement("div"); ed.id = "dxEditor"; body.appendChild(ed);

  var hr = document.createElement("hr"); hr.className = "divider"; hr.style.margin = "36px 0"; body.appendChild(hr);
  var ll = document.createElement("div"); ll.className = "field-label"; ll.textContent = "Lessons"; body.appendChild(ll);
  body.appendChild(_dxLessons());
  // Lines cut short with "…" show their full text on hover (import.js), once laid out.
  setTimeout(function() { if (typeof _imFixTips === "function") _imFixTips(body); }, 0);
}

function _dxGrid() {
  var s = _dx.slots;
  function head() {
    var h = '<th></th>';
    for (var k = 0; k < 8; k++) h += (k === 4 ? '<th class="gap"></th>' : '') + '<th>' + (k % 4 + 1) + '</th>';
    return '<tr>' + h + '</tr>';
  }
  function row(label, cell) {
    var h = '<td class="lbl dx-l-' + label.toLowerCase() + '">' + label + '</td>';
    for (var k = 0; k < 8; k++) h += (k === 4 ? '<td class="gap"></td>' : '') + cell(s[k], k);
    return '<tr>' + h + '</tr>';
  }
  // Each column (2026-10-08): Calendar, Counter and Import all on the same day →
  // dim; anything different or missing → the three cells brighter.
  var col = s.map(function(sl) {
    var c = sl.cal ? _dxN(sl.cal.date) : "", n = sl.counter && !sl.counter.empty ? _dxN(sl.counter.value) : "";
    var i = sl.imp && !sl.imp.empty ? _dxN(sl.imp.date) : "";
    if ((!c && !n && !i) || sl.impUnknown) return "";
    return c && c === n && n === i ? " dx-same" : " dx-diff";
  });
  function td(cls, text, which, k, tip) {
    return '<td class="' + cls + col[k] + ' dx-c dx-r-' + which + '" onclick="_dxEdit(\'' + which + '\',' + k + ')"' +
      (tip ? ' data-tip="' + tip + '"' : '') + '>' + _auEsc(text) + '</td>';
  }
  // Red / amber by DATE, not slot by slot (user, 2026-09-28): one extra event
  // shifts the row, and slot-by-slot then painted every later cell red.
  // Red = on the calendar, not in the Counter. Amber outline = counted, no
  // calendar event that day (the card's look).
  // The backend sends only the last 8 past events, so a Counter date older
  // than the oldest of them can't be checked: no amber there.
  var inCounter = {}, onCal = {}, calOldest = null;
  function _dxDay(v) { var p = _fixParseMonDay(v); return p ? new Date(_fixInferYear(p.mon, p.day), p.mon, p.day) : null; }
  s.forEach(function(sl) { if (sl.counter && !sl.counter.empty) inCounter[_dxN(sl.counter.value)] = true; });
  (_dx.d.calendar || []).forEach(function(ev) {
    onCal[_dxN(ev.date)] = true;
    var dd = _dxDay(ev.date); if (dd && (!calOldest || dd < calOldest)) calOldest = dd;
  });
  var cal = row("Calendar", function(sl, k) {
    if (!sl.cal) return '<td class="empty"></td>';
    var counted = inCounter[_dxN(sl.cal.date)];
    return td(counted ? "" : "miss", _dxShort(sl.cal.date), "cal", k, counted ? "" : "On the calendar, not in the Counter.");
  });
  var cnt = row("Counter", function(sl, k) {
    if (!sl.counter) return '<td class="empty"></td>';
    if (sl.counter.empty) return td("empty", "", "counter", k, "Adds a date here.");
    var cd = _dxDay(sl.counter.value);
    var noEv = !onCal[_dxN(sl.counter.value)] && !!(cd && calOldest && cd >= calOldest);
    return td(noEv ? "nocal" : "", _dxShort(sl.counter.value), "counter", k, noEv ? "Counted, but no calendar event on this day." : "");
  });
  var firstMiss = -1;
  s.forEach(function(sl, k) {
    var has = sl.counter && !sl.counter.empty;
    var logged = sl.imp && !sl.imp.empty;
    if (firstMiss < 0 && has && !logged && !sl.impUnknown) firstMiss = k;
  });
  _dx.firstMiss = firstMiss;
  var imp = row("Import", function(sl, k) {
    var has = sl.counter && !sl.counter.empty;
    var logged = sl.imp && !sl.imp.empty;
    if (logged) {
      var off = has && _dxN(sl.imp.date) !== _dxN(sl.counter.value);
      return td(off ? "miss" : "", _dxShort(sl.imp.date), "imp", k, off ? "Import has a different date than the Counter here." : "");
    }
    if (has && sl.impUnknown) return '<td class="empty" data-tip="Older than what Import sent here.\nSee the sheet.">·</td>';
    if (has) return td("miss unlog" + (k === firstMiss ? " go" : ""), _dxShort(sl.counter.value), "imp", k,
      k === firstMiss ? "Opens a window.\nLog lesson.\nLogs " + _dxShort(sl.counter.value) + " into Students Import." : "Log the earlier date first.\nImport fills its rows in order.");
    return '<td class="empty"></td>';
  });
  var t = document.createElement("div");
  t.innerHTML = '<table class="au-grid au-cardgrid dx-grid">' + head() + cal + cnt + imp + '</table>';
  return t.firstChild;
}

// Import's look (2026-10-08): its box, 1-4 · lesson · date on the right,
// newest first — the later block on top, 4 3 2 1 inside (was oldest first, 1234 1234).
function _dxLessons() {
  var wrap = document.createElement("div"); wrap.className = "db-panel im-list dx-lessons";
  var html = "";
  [4, 0].forEach(function(b) {
    var rows = "";
    for (var k = b + 3; k >= b; k--) {
      var sl = _dx.slots[k];
      if (!sl) continue;
      var has = sl.counter && !sl.counter.empty;
      var logged = sl.imp && !sl.imp.empty;
      var n = '<span class="im-n">' + (k % 4 + 1) + '</span>', cls = "im-row", sub = "", date = "";
      if (logged) {
        date = _dxShort(sl.imp.date);
        sub = sl.imp.subject ? _auEsc(sl.imp.subject) : '<span style="color:var(--muted)">—</span>';
      } else if (has && !sl.impUnknown) {
        cls += " dx-miss"; date = _dxShort(sl.counter.value); sub = "Not logged";
      } else if (has) {
        date = _dxShort(sl.counter.value);   // older than what Import sent: the date, nothing to judge
      } else {
        cls += " im-empty";
      }
      rows += '<div class="' + cls + '">' + n + '<span class="im-s">' + sub + '</span><span class="im-d">' + (date ? _auEsc(date) : "—") + '</span></div>';
    }
    if (rows) html += '<div class="im-block">' + rows + '</div>';
  });
  wrap.innerHTML = html;
  return wrap;
}

// The editor under the grid, for the clicked cell. One at a time; clicking
// the same cell again closes it.
function _dxEdit(which, k) {
  var ed = document.getElementById("dxEditor");
  if (!ed || !_dx) return;
  var key = which + k;
  document.querySelectorAll(".dx-grid td.sel").forEach(function(t) { t.classList.remove("sel"); });
  if (_dx.editing === key) { _dx.editing = null; ed.innerHTML = ""; return; }
  _dx.editing = key;
  var sl = _dx.slots[k];
  var cells = document.querySelectorAll(".dx-grid td.dx-c");
  Array.prototype.forEach.call(cells, function(t) { if ((t.getAttribute("onclick") || "").indexOf("'" + which + "'," + k + ")") >= 0) t.classList.add("sel"); });

  ed.innerHTML = "";
  var box = document.createElement("div"); box.className = "dx-ed";
  var title = document.createElement("div"); title.className = "fx-sub";
  var line = document.createElement("div"); line.className = "dx-line";
  var st = document.createElement("span"); st.className = "fx-state";
  box.appendChild(title); box.appendChild(line);
  // ✕ top right closes the box (clicking the same cell again still does too).
  var cx = document.createElement("button"); cx.type = "button"; cx.className = "settings-close dx-close";
  cx.setAttribute("aria-label", "Close");
  cx.onclick = function() {
    _dx.editing = null; ed.innerHTML = "";
    document.querySelectorAll(".dx-grid td.sel").forEach(function(t) { t.classList.remove("sel"); });
  };
  box.appendChild(cx);

  if (which === "counter") {
    title.textContent = "Counter · " + (k < 4 ? "previous" : "current") + " block, lesson " + (k % 4 + 1);
    var sp = _dx.counterSp[k];
    line.appendChild(sp.box);
    // Clearing the date is a trash icon, so the only ✕ in the box closes it.
    var had = sl.counter && !sl.counter.empty;
    var clr = _fxX(had ? "Clears this date: the lesson didn't happen.\nSave logs it as a skip and deletes that day's calendar lesson."
                       : "Clears this date.\nNothing saves until Save.");
    clr.innerHTML = TRASH_ICON; clr.classList.add("fx-trash");
    line.appendChild(clr);
    line.appendChild(st);
    var save = _fxBtn("Save"); save._fxState = st; line.appendChild(save);
    // Deleting a date that was there = the lesson didn't happen = a skip
    // (2026-11-09, Tianyi Nov 6): who + reason, then Save logs it to Skip Logs
    // and deletes that day's calendar lesson too.
    var skip = had ? _dxSkipRow(sl.counter.value) : null;
    if (skip) box.appendChild(skip.el);
    clr.onclick = function() { sp.clear(); if (skip) skip.show(); };
    save.onclick = function() {
      var fields = [], last = -1;
      _dx.slots.forEach(function(s2, j) {
        if (!s2.counter) return;
        var v = _dx.counterSp[j].getValue();
        fields.push({ col: s2.counter.col, value: v });
        if (v) last = j;
      });
      // E = the slot (1-4) of the last date left in the row. Every block before
      // the grid is full, so nothing left in the grid = 4 (was: count the
      // current block's dates, 0 → 1, which set Tianyi's E to 1, not 4).
      var fin = last >= 0 ? String(last % 4 + 1) : (_dx.cOff === 0 ? "4" : "");
      var cleared = had && !sp.getValue();
      if (cleared && !skip.who()) { skip.show(); rpmHalf(st, "Pick who skipped"); return; }
      if (!cleared) { _saveCounterRow(_dx.d.counter.row, fields, fin, save, "Save"); return; }
      _dxSaveSkip(sl.counter.value, skip, fields, fin, save);
    };
  } else if (which === "imp") {
    var logged = sl.imp && !sl.imp.empty;
    if (logged) {
      title.textContent = "Students Import · " + _dxShort(sl.imp.date);
      var s1 = document.createElement("span"); s1.className = "fx-s"; s1.textContent = sl.imp.subject || "(no subject)"; line.appendChild(s1);
      line.appendChild(st);
      var rm = _fxBtn("Remove line"); rm._fxState = st; line.appendChild(rm);
      rm.onclick = function() { _clearImportLesson(sl.imp.row, (sl.imp.date || "") + " " + (sl.imp.subject || ""), rm); };
    } else if (k === _dx.firstMiss) {
      // The one Log lesson window, as everywhere else: Details closes and it
      // opens on this date (like the card's red cell). The card's hidden
      // marker carries the exact date text, so a log clears it there too.
      var nm = _fixCurrentName;
      var chip = document.querySelector('[data-audit-student="' + (window.CSS && CSS.escape ? CSS.escape(nm) : nm) + '"] .audit-missing-chip');
      var disp = chip ? chip.getAttribute("data-audit-date") : _dxShort(sl.counter.value);
      _dx.editing = null; ed.innerHTML = "";
      document.getElementById("auditFixOverlay").style.display = "none";
      _fixCurrentName = null;
      openAuditLessonLog(nm, disp);
      window._dxBackTo = nm;   // closing the Log window brings Details back (closeLogPanel)
      return;
    } else {
      title.textContent = "Students Import · not logged";
      line.innerHTML = '<span class="fx-hint">Log the earlier date first. Import fills its rows in order.</span>';
    }
  } else if (which === "cal" || which === "extra") {
    // In the portal, not Google Calendar (user, 2026-11-22). A past lesson with its Counter date:
    // the Counter cell's delete (Student / Teacher / Vacation / Not a skip). A past one with no
    // Counter date: taken out here, as Not a skip. Ahead: the Change appointment window.
    var ev = which === "cal" ? sl.cal : _dx.extras[k];
    title.textContent = "Calendar · " + ev.date;
    var evDay = new Date((ev.ymd || "") + "T23:59:59"), past = evDay < new Date();
    var counted = which === "cal" && sl.counter && !sl.counter.empty && _dxN(sl.counter.value) === _dxN(ev.date);
    if (!past) {
      var chg = _fxBtn("Change appointment");
      chg.onclick = function() {
        var nm = _fixCurrentName;
        _dx.editing = null; ed.innerHTML = "";
        document.getElementById("auditFixOverlay").style.display = "none";
        _fixCurrentName = null;
        _imReschedule(nm, { pre: ev.ymd, onDone: function() {} });
      };
      line.appendChild(chg);
    } else if (counted) {
      line.innerHTML = '<span class="fx-hint">Counted in the Counter. Take it out there with the trash on the Counter date.</span>';
      var go = _fxBtn("Open Counter date"); line.appendChild(go);
      go.onclick = function() { _dxEdit("counter", k); };
    } else {
      line.innerHTML = '<span class="fx-hint">Not counted. Taking it out writes it as Not a skip.</span>';
      line.appendChild(st);
      var rm = _fxBtn("Remove lesson"); rm._fxState = st; line.appendChild(rm);
      rm.onclick = function() {
        rm.disabled = true; _trSetLabel(rm, "Removing…"); _fxBusy(rm, true);
        _fxCall("logSkipManual", { name: _fixCurrentName, date: ev.ymd, who: "Removed", note: "Removed from the audit" }).then(function(r) {
          if (!r.ok) return r;
          return _fxCall("deleteCalendarEvent", { calId: ev.calId, eventId: ev.id, date: ev.ymd });
        }).then(function(r) {
          _fxBusy(rm, false);
          if (r.ok) { _trSetLabel(rm, "Removed ✓"); setTimeout(function() { if (_fixCurrentName) _loadFixData(_fixCurrentName); }, 500); }
          else { rm.disabled = false; _trSetLabel(rm, "Remove lesson"); rpmFail(st, r.why || "Remove failed"); }
        });
      };
    }
  }
  ed.appendChild(box);
}

// Fix window feedback, the Trial windows' rule: the window dims with the
// moving dots on the pressed button; success says nothing (the window reloads
// with the new state); failure is the red Unsuccessful badge by the button,
// reason in its tooltip. A ✕ with no action row fails as a toast.
function _fxBusy(btn, on) { rpmBusy(document.getElementById("auditFixContent"), btn, on); }
function _fxCall(action, params) {
  var url = getScriptUrl();
  var q = url + "?action=" + action;
  for (var k in params) q += "&" + k + "=" + encodeURIComponent(params[k]);
  return fetch(q).then(function(r) { return r.json(); })
    .then(function(d) { return { ok: !!(d && d.success), why: (d && d.message) || "" }; })
    .catch(function() { return { ok: false, why: "No answer from Google." }; });
}

// Commit the whole Counter row at once: every block cell + Finished (E).
function _saveCounterRow(row, fields, finished, btn, label) {
  label = label || "Save Counter";
  if (btn._fxState) btn._fxState.innerHTML = "";
  btn.disabled = true; _trSetLabel(btn, "Saving…"); _fxBusy(btn, true);
  _fxCall("saveCounterRow", { row: row, finished: finished, fields: JSON.stringify(fields) }).then(function(r) {
    _fxBusy(btn, false);
    if (r.ok) { _trSetLabel(btn, "Saved ✓"); setTimeout(function() { if (_fixCurrentName) _loadFixData(_fixCurrentName); }, 500); }
    else { btn.disabled = false; _trSetLabel(btn, label); rpmFail(btn._fxState, r.why || "Save failed"); }
  });
}

// The Counter date's year: the nearest past one (cells hold "Nov /6", no year).
function _dxYmd(disp) {
  var p = _fixParseMonDay(disp);
  return p ? rpmDtpYmd(new Date(_fixInferYear(p.mon, p.day), p.mon, p.day)) : "";
}

// Skipped by Student / Teacher / Vacation + reason, under a deleted date.
// Hidden until the trash is pressed.
function _dxSkipRow(disp) {
  var el = document.createElement("div"); el.className = "dx-skip"; el.hidden = true;
  var who = "";
  var lab = document.createElement("div"); lab.className = "fx-sub";
  lab.textContent = "Skip · " + _dxShort(disp) + " · who skipped?";
  el.appendChild(lab);
  var row = document.createElement("div"); row.className = "dx-line";
  // Not a skip (user, 2026-11-22): a past lesson that's simply taken out, e.g. a free pass. It writes a
  // "Removed" line to Skip Logs: counted as a skip nowhere, and Density doesn't hold the slot against them.
  var btns = ["Student", "Teacher", "Vacation", "Not a skip"].map(function(w) {
    var b = document.createElement("button"); b.type = "button";
    b.className = "link-btn"; b.setAttribute("data-toggle", ""); b.textContent = w;
    if (w === "Not a skip") b.setAttribute("data-tip", "Instant.\nThe lesson is just taken out: no skip counted for anyone,\nand Density doesn't count the slot.");
    b.onclick = function() { who = w === "Not a skip" ? "Removed" : w; btns.forEach(function(x) { x.classList.toggle("pressed", x === b); }); };
    row.appendChild(b); return b;
  });
  var note = document.createElement("input"); note.type = "text";
  note.className = "rpm-field dx-skip-note"; note.placeholder = "Reason (optional)";
  row.appendChild(note);
  el.appendChild(row);
  // Income only recounts the last 3 weeks (RPM Accountant, 6am): older than
  // 2 weeks may already be frozen there.
  var d = new Date(_dxYmd(disp) + "T12:00:00");
  if (Date.now() - d.getTime() > 14 * 864e5) {
    var w = document.createElement("div"); w.className = "fx-hint dx-skip-warn";
    w.textContent = "Older than 2 weeks: Income may not recount that week. Check the Income tab by hand.";
    el.appendChild(w);
  }
  return {
    el: el,
    show: function() { el.hidden = false; },
    who: function() { return who; },
    note: function() { return note.value.trim(); }
  };
}

// Counter row → Skip Logs → that day's calendar lesson (if still there).
// Stops at the first failure and says which steps already went through.
function _dxSaveSkip(disp, skip, fields, fin, btn) {
  var ymd = _dxYmd(disp), name = _fixCurrentName;
  var ev = (_dx.d.calendar || []).filter(function(e) { return e.ymd === ymd; })[0];
  if (btn._fxState) btn._fxState.innerHTML = "";
  btn.disabled = true; _trSetLabel(btn, "Saving…"); _fxBusy(btn, true);
  var done = [];
  function fail(why) {
    _fxBusy(btn, false); btn.disabled = false; _trSetLabel(btn, "Save");
    rpmFail(btn._fxState, (done.length ? "Done: " + done.join(", ") + ". " : "") + why);
  }
  _fxCall("saveCounterRow", { row: _dx.d.counter.row, finished: fin, fields: JSON.stringify(fields) }).then(function(r) {
    if (!r.ok) return fail(r.why || "Counter save failed");
    done.push("Counter");
    return _fxCall("logSkipManual", { name: name, date: ymd, who: skip.who(), note: skip.note() }).then(function(r2) {
      if (!r2.ok) return fail(r2.why || "Skip log failed");
      done.push("Skip Logs");
      if (!ev) return true;
      return _fxCall("deleteCalendarEvent", { calId: ev.calId, eventId: ev.id, date: ymd }).then(function(r3) {
        if (!r3.ok) return fail(r3.why || "Calendar delete failed");
        return true;
      });
    });
  }).then(function(ok) {
    if (ok !== true) return;
    _fxBusy(btn, false); _trSetLabel(btn, "Saved ✓");
    setTimeout(function() { if (_fixCurrentName) _loadFixData(_fixCurrentName); }, 500);
  });
}

// Remove a single already-logged Students Import line (the ✕ on a filled row).
// Confirms first, then clears that row's subject + date and reloads the window.
function _clearImportLesson(row, label, btn) {
  if (!window.confirm("Remove this logged line?\n\n" + (label || "").trim())) return;
  var was = btn._fxState ? "Remove line" : "✕";
  if (btn._fxState) { _trSetLabel(btn, "Removing…"); _fxBusy(btn, true); } else btn.textContent = "…";
  btn.disabled = true;
  _fxCall("clearImportLesson", { name: _fixCurrentName, row: row }).then(function(r) {
    if (r.ok) { if (_fixCurrentName) _loadFixData(_fixCurrentName); }
    else {
      btn.disabled = false;
      if (btn._fxState) { _fxBusy(btn, false); _trSetLabel(btn, was); rpmFail(btn._fxState, r.why || "Remove failed"); }
      else { btn.textContent = was; rpmToast("fail", "Unsuccessful", r.why || "Remove failed"); }
    }
  });
}

// Log every filled-in empty Students Import row (subject + date) in order,
// via logLesson. One button, N rows. Stops at the first failure so Import
// never gets a later date before an earlier one.
function _logImportSection(controls, btn, label) {
  label = label || "Log to Import";
  if (btn._fxState) btn._fxState.innerHTML = "";
  var pending = controls.filter(function(c) { return c.subjIn.value.trim() && c.sp.getValue(); });
  if (!pending.length) { rpmHalf(btn._fxState, "Fill a subject and date"); return; }
  btn.disabled = true; _trSetLabel(btn, "Logging…"); _fxBusy(btn, true);
  var i = 0;
  function next() {
    if (i >= pending.length) {
      _fxBusy(btn, false); _trSetLabel(btn, "Logged ✓");
      setTimeout(function() { if (_fixCurrentName) _loadFixData(_fixCurrentName); }, 600);
      return;
    }
    var c = pending[i++];
    _fxCall("logLesson", {
      studentName: _fixCurrentName,
      subject:     (typeof toSentenceCase === "function") ? toSentenceCase(c.subjIn.value) : c.subjIn.value,
      lessonDate:  c.sp.getValue(),
      trialPaid:   "0"
    }).then(function(r) {
      if (r.ok) { next(); return; }
      _fxBusy(btn, false); btn.disabled = false; _trSetLabel(btn, label);
      rpmFail(btn._fxState, (i - 1 ? (i - 1) + " logged, then: " : "") + (r.why || "Log failed"));
    });
  }
  next();
}

// Convert an audit display date like "Jun 19" into a local-noon date string
// that logLesson can parse without any timezone off-by-one. Picks the year
// that lands the date closest to today (handles Dec dates viewed in Jan).
function _auditDateToEventDate(disp) {
  var m = (disp || "").trim().match(/^([A-Za-z]{3})\s+(\d{1,2})$/);
  if (!m) return null;
  var mon = MONTHS.indexOf(m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase());
  if (mon < 0) return null;
  var day = parseInt(m[2], 10);
  var now = new Date();
  var year = now.getFullYear();
  var cand = new Date(year, mon, day);
  // If the candidate is far in the future, it's really last year's date.
  if ((cand - now) > 60 * 24 * 60 * 60 * 1000) year--;
  var mm = String(mon + 1).length === 1 ? "0" + (mon + 1) : "" + (mon + 1);
  var dd = day < 10 ? "0" + day : "" + day;
  return year + "-" + mm + "-" + dd + "T12:00:00";
}

// Open the same lesson-log modal used on the Lessons tab, pre-set to this
// student + this missing date. LOG IT writes the lesson (date + notes) into
// Students Import via logLesson, exactly like a normal lesson.
function openAuditLessonLog(name, disp) {
  var eventDate = _auditDateToEventDate(disp);
  if (!eventDate) { addLog("auditFeed", "Could not read date: " + disp, "error"); return; }
  // The Log lesson window (2026-10-08, import.js _imLogWinOpen): Checklist,
  // Log lesson, HW, Schedule for this lesson's date. All three ticked → Done ✓, it closes.
  // eventDate is "2026-10-06T12:00:00" (_auditDateToEventDate).
  var p = String(eventDate).match(/^(\d{4})-(\d{2})-(\d{2})/), day = p[1] + "-" + p[2] + "-" + p[3];
  _imLogWinOpen({ name: name, eventDate: eventDate, calType: "regular" }, undefined, day, _ckItem(name, day));
  window._auditFixActive = true;
  window._auditResolve = { name: name, disp: disp };
}

// ─── OPTIMISTIC REMOVAL ──────────────────────────────────────────────────────
// After a successful log from the audit flow we already know that one date is
// resolved — so drop the chip locally instead of re-running the whole audit.
// The ↻ Refresh button re-verifies against the sheets whenever you want.
function _auditRemoveResolved(name, disp) {
  var section = document.getElementById("auditLessonSection");
  if (!section) return;
  var cards = section.querySelectorAll('[data-audit-student]');
  for (var i = 0; i < cards.length; i++) {
    if (cards[i].getAttribute("data-audit-student") !== name) continue;
    var card = cards[i];
    var chips = card.querySelectorAll('.audit-missing-chip');
    for (var j = 0; j < chips.length; j++) {
      if (chips[j].getAttribute("data-audit-date") !== disp) continue;
      var chip = chips[j];
      chip.onclick = null;
      chip.style.cursor = "default";
      setTimeout(function() {
        chip.style.opacity = "0";
        setTimeout(function() { chip.remove(); _auChipsNext(card); _auditCollapseIfEmpty(card); }, 300);
      }, 350);
      return;
    }
    _auditCollapseIfEmpty(card);
    return;
  }
}

// When a card has no missing chips AND no format warnings left, fade it out.
// Cards with warnings stay put — those still need a manual look. Block-sync
// chips don't block the fade: logging the missing date is what fixes the sync,
// so the leftover mismatch info is stale — ↻ Refresh re-verifies for real.
function _auditCollapseIfEmpty(card) {
  if (!card) return;
  var missing = card.querySelectorAll('.audit-missing-chip').length;
  var warns   = card.querySelectorAll('.audit-warn-chip').length;
  if (missing > 0 || warns > 0) return;
  card.style.transition = "opacity 0.4s";
  card.style.opacity = "0";
  setTimeout(function() { card.remove(); _auditCheckAllClear(); }, 400);
}

// If every card is gone, show the green all-clear message.
function _auditCheckAllClear() {
  var section = document.getElementById("auditLessonSection");
  if (!section) return;
  if (!section.querySelector('[data-audit-student]')) {
    section.innerHTML = _auAllGood();
  }
}

// 📊 Counter / Students Import buttons — open the two source sheets in a new tab.
function openCounterSheet() {
  window.open("https://docs.google.com/spreadsheets/d/1n-vZaaIgbs1nBCwrE-dAUNyz3q8LWjkB4uO0BSKTCQc/edit", "_blank", "noopener");
}
function openImportSheet() {
  window.open("https://docs.google.com/spreadsheets/d/1GJB4BGETT4zeG1M7AKk48rhLaQw5ZqlImIDBC4ZepW4/edit", "_blank", "noopener");
}

// 📅 Calendar button — open Google Calendar in a new tab.
function openGoogleCalendar() {
  window.open("https://calendar.google.com/calendar/r", "_blank", "noopener");
}

// Re-runs all three audits against the live sheets. The Refresh button that
// used to call this is gone; Run Audit at the bottom of the tab does the same.
function refreshAudit(btn) {
  if (btn) {
    var orig = btn.textContent;
    btn.textContent = "↻ Refreshing...";
    btn.disabled = true;
    setTimeout(function() { btn.textContent = orig; btn.disabled = false; }, 2500);
  }
  if (typeof initAuditTab === "function") initAuditTab();
}

// The log modal lives inside the Home tab (display:none when another tab is
// active). Every opener (Today grid, student page, Audit) lifts it into a
// floating overlay on <body>, then restores it to its original spot when it
// closes. Sized like the Trial windows (460 wide).
function _floatLogPanel() {
  var panel = document.getElementById("logPanel");
  if (!panel || window._logPanelHome) return; // already floated
  window._logPanelHome = {
    parent: panel.parentNode,
    next:   panel.nextSibling,
    css:    panel.style.cssText
  };
  var back = document.createElement("div");
  back.id = "auditLogBackdrop";
  back.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:9998;display:flex;align-items:center;justify-content:center;padding:16px";
  back.onclick = function(e) { if (e.target === back) closeLogPanel(); };
  document.body.appendChild(back);
  back.appendChild(panel);
  panel.style.cssText = "width:min(460px,94vw);box-sizing:border-box;max-height:90vh;overflow:auto;margin:0;z-index:9999";
}

function _unfloatLogPanel() {
  var home = window._logPanelHome;
  if (!home) return;
  var panel = document.getElementById("logPanel");
  panel.style.cssText = home.css;
  home.parent.insertBefore(panel, home.next);
  var back = document.getElementById("auditLogBackdrop");
  if (back) back.remove();
  window._logPanelHome = null;
}

// ─── LESSON SYNC: Inquiries-style cards (2026-09-27) ─────────────────────────
// Audits 1 (Counter dates missing from Students Import) + 2 (block sync)
// merged into one card per student, same card as Unpaid Students:
//   name
//   caps line   what is wrong, amber: "2 missing from Import · Sheets disagree"
//   rows        Counter / Import: lesson in block · latest date (when audit 2 ran)
//   chips       Missing from Import: a date ▸ opens the Log lesson window for it
//               Format check: cells to fix by hand
//   button      Fix ▸ (bright, right): Counter + Import + Calendar side by side
function renderMergedAuditCards(dateAudit, syncAudit, calAudit) {
  var section = document.getElementById("auditLessonSection");

  // Merge by student name — date-audit students first, then sync-only ones.
  var byName = {}, order = [];
  dateAudit.forEach(function(s) {
    byName[s.name] = { name: s.name, missing: s.missing || [], warnings: s.warnings || [], grid: s.grid || null, sync: null };
    order.push(s.name);
  });
  syncAudit.forEach(function(s) {
    if (!byName[s.name]) {
      byName[s.name] = { name: s.name, missing: [], warnings: [], sync: s };
      order.push(s.name);
    } else {
      byName[s.name].sync = s;
    }
  });

  (calAudit || []).forEach(function(c) {
    if (!byName[c.name]) {
      byName[c.name] = { name: c.name, missing: [], warnings: [], grid: c.grid || null, sync: null };
      order.push(c.name);
    }
    byName[c.name].cal = c;
    if (!byName[c.name].grid) byName[c.name].grid = c.grid || null;
  });

  if (!order.length) { section.innerHTML = _auAllGood(); return; }
  window._auSync = byName;
  section.innerHTML = order.map(function(nm) { return _auSyncCard(byName[nm]); }).join("");
}

// Title: UNLOGGED (· 2 LESSONS). The lesson itself sits over the Log lesson
// button (_auMissingLines), oldest on top: the one that button logs. Its lesson
// number is known when it is the Counter's latest date (the usual case).
// Just "IMPORT MISSING": the red grid cells show how many (2026-09-28).
function _auUnloggedTitle(dates) {
  return "Import missing";
}
// One amber line per missing lesson, oldest on top (the one Log lesson logs
// first): "LESSON 1 · SEP 18". Lesson numbers come from the Counter when the
// missing dates are its newest ones (the usual case: Import just hasn't caught
// up); otherwise just the date.
function _auMissingLines(dates, s) {
  var n = dates.length;
  var know = s && n && _psNormD(dates[n - 1]) === _psNormD(s.counterDate) && Number(s.counterLesson) >= 1;
  return dates.map(function(d, k) {
    if (!know) return _auDate(d);
    var num = ((Number(s.counterLesson) - (n - 1 - k) - 1) % 4 + 4) % 4 + 1;
    return "Lesson " + num + " · " + _auDate(d);
  });
}
// The 1234 1234 grid (2026-09-28): the Counter's last two blocks over the
// same slots in Import. A slot the Counter has but Import doesn't is amber;
// the oldest one is outlined and logs on click (Import fills rows in order).
function _auGridHtml(grid, missing, nmArg, locked, noCal) {
  var noEv = {};
  (noCal || []).forEach(function(d) { noEv[_psNormD(d)] = true; });
  var miss = {};
  missing.forEach(function(d) { miss[_psNormD(d)] = true; });
  var first = missing.length ? _psNormD(missing[0]) : "";
  function head() {
    var h = '<th></th>';
    for (var k = 0; k < 8; k++) h += (k === 4 ? '<th class="gap"></th>' : '') + '<th>' + (k % 4 + 1) + '</th>';
    return '<tr>' + h + '</tr>';
  }
  function row(label, cell) {
    var h = '<td class="lbl">' + label + '</td>';
    for (var k = 0; k < 8; k++) h += (k === 4 ? '<td class="gap"></td>' : '') + cell(grid[k] || "");
    return '<tr>' + h + '</tr>';
  }
  var counter = row("Counter", function(d) {
    if (!d) return '<td class="empty"></td>';
    return noEv[_psNormD(d)] ? '<td class="nocal" data-tip="Counted, but no calendar event on this day.">' + _auEsc(d) + '</td>' : '<td>' + _auEsc(d) + '</td>';
  });
  var imp = row("Import", function(d) {
    if (!d) return '<td class="empty"></td>';
    var n = _psNormD(d);
    if (!miss[n]) return '<td>' + _auEsc(d) + '</td>';
    var go = n === first && !locked;
    return '<td class="miss unlog au-gcell' + (go ? ' go' : '') + '" data-d="' + _auEsc(d) + '"' +
      (go ? ' onclick="_auGridLog(this,' + nmArg + ')" data-tip="Opens a window.\nLog lesson.\nLogs ' + _auEsc(d) + ' into Students Import."'
          : ' data-tip="' + (locked ? 'Calendar and Counter disagree.\nFix that first with Mismatch.' : 'Log the earlier date first.\nImport fills its rows in order.') + '"') + '>' + _auEsc(d) + '</td>';
  });
  return '<table class="au-grid au-cardgrid">' + head() + counter + imp + '</table>';
}
function _auInGrid(grid, d) {
  var n = _psNormD(d);
  return (grid || []).some(function(g) { return _psNormD(g) === n; });
}
function _auGridLog(td, name) {
  if (!td.classList.contains("go")) return;
  var card = td.closest("[data-audit-student]");
  var chip = card && card.querySelector(".audit-missing-chip");
  if (chip) openAuditLessonLog(name, chip.getAttribute("data-audit-date"));
}

function _auMissingHtml(dates, s) {
  return _auMissingLines(dates, s).map(function(t) {
    return '<div class="au-sub due" style="margin:0 0 4px">' + _auEsc(t) + '</div>';
  }).join("");
}
function _psNormD(v) { return (v || "").toString().replace(/\s+/g, ""); }

// Log lesson: always the OLDEST unlogged date. Import writes into its next
// empty row whatever the date, so logging a later one first would put the
// dates (and column M's lesson numbers) out of order.
function _auLogNext(btn) {
  var card = btn.closest("[data-audit-student]");
  var chip = card && card.querySelector(".audit-missing-chip");
  if (!chip) return;
  openAuditLessonLog(card.getAttribute("data-audit-student"), chip.getAttribute("data-audit-date"));
}

// After a date is logged (its hidden marker leaves): the line and the
// button's tooltip move on to the next one.
function _auChipsNext(card) {
  if (!card) return;
  var left = Array.prototype.map.call(card.querySelectorAll(".audit-missing-chip"), function(c) { return c.getAttribute("data-audit-date"); });
  var st = (window._auSync || {})[card.getAttribute("data-audit-student")] || {};
  var line = card.querySelector(".au-sub");
  if (line && left.length) {
    line.textContent = _auUnloggedTitle(left);
  }
  var next = card.querySelector(".au-next");
  if (next && left.length) next.innerHTML = _auMissingHtml(left, st.sync);
  // The oldest is back inside the grid: its outlined cell takes over, so the
  // off-grid note and Log lesson go. Still outside: the note names the new oldest.
  var og = card.querySelector(".au-offgrid");
  if (st.grid && left.length && _auInGrid(st.grid, left[0])) {
    if (og) og.remove();
    var lb = card.querySelector(".au-logbtn"); if (lb) lb.remove();
  } else if (og && left.length) {
    og.textContent = "Oldest first: " + _auDate(left[0]) + ", before these blocks";
  }
  // Grid: logged slots turn plain, the next oldest gets the outline.
  var want = {}; left.forEach(function(d) { want[_psNormD(d)] = true; });
  var firstLeft = left.length ? _psNormD(left[0]) : "";
  Array.prototype.forEach.call(card.querySelectorAll(".au-gcell"), function(td) {
    var n = _psNormD(td.getAttribute("data-d"));
    if (!want[n]) { td.className = ""; td.removeAttribute("data-tip"); td.onclick = null; td.removeAttribute("onclick"); return; }
    if (n === firstLeft) {
      td.classList.add("go");
      td.setAttribute("onclick", "_auGridLog(this," + JSON.stringify(card.getAttribute("data-audit-student")) + ")");
      td.setAttribute("data-tip", "Opens a window.\nLog lesson.\nLogs " + td.getAttribute("data-d") + " into Students Import.");
    }
  });
  var b = card.querySelector(".au-logbtn");
  if (b && left.length) b.setAttribute("data-tip", "Opens a window.\nLogs " + _auDate(left[0]) + " into Students Import." + (left.length > 1 ? "\n(Oldest first.)" : ""));
}

function _auSyncCard(st) {
  var s = st.sync, nm = _auEsc(st.name), nmArg = _auEsc(JSON.stringify(st.name));
  // Mismatch: the Calendar and the Counter disagree (so the Counter itself may
  // be wrong), or the sheets disagree without a lesson simply missing. Then
  // logging is locked and the Mismatch button turns red.
  var calBad = !!(st.cal && (st.cal.counterOnly.length || st.cal.calOnly.length));
  var mismatch = calBad || (!st.missing.length && s && (!s.dateMatch || !s.posMatch)) || (s && s.countMatch === false);
  var bits = [];
  if (calBad) bits.push("Calendar mismatch");
  if (st.missing.length) bits.push(_auUnloggedTitle(st.missing));
  var offGrid = !!(st.grid && st.missing.length && !_auInGrid(st.grid, st.missing[0]));
  // Missing lessons already explain why the sheets differ; "Sheets
  // disagree" only when nothing is missing (a real mismatch for Fix).
  if (!st.missing.length && s && (!s.dateMatch || !s.posMatch)) bits.push("Sheets disagree");
  if (s && s.countMatch === false) bits.push("Counter count off");
  if (st.warnings.length) bits.push(st.warnings.length + " to check by hand");

  var counterRow = s ? '<span class="inq-flabel au-caps">Counter</span><span class="inq-fval au-caps">Lesson ' + _auEsc(s.counterLesson) + ' · ' + _auEsc(_auDate(s.counterDate || "?")) + '</span>' : '';
  var rows = "";
  // Calendar-only days: a warning on the button row, left of Repair
  // (icon: user's om-60).
  var calOnlyNote = calBad && st.cal.calOnly.length
    ? '<div class="au-calonly">' + (window._auWarnIcon || WARN_TRI_ICON) +
        '<span>On the calendar, not in the Counter: ' + st.cal.calOnly.map(_auEsc).join(", ") + '</span></div>' : '';
  var gridNoRule = !!(st.grid && (st.missing.length || calBad));
  if (gridNoRule) {
    // The grid says it all: Counter's last two blocks over Import's.
    // No rules around the grid: 37px + the numbers' ~3px line-height and
    // the table's 3px spacing = 40px above; 52px down to the button.
    rows = '<div class="au-grid-wrap">' +
      _auGridHtml(st.grid, st.missing, nmArg, mismatch, calBad ? st.cal.counterOnly : null) + '</div>';
  } else if (s) {
    rows = '<hr class="divider" style="margin:18px 0">' +
      '<div class="au-head">Last logged</div>' +
      '<div class="inq-fields">' +
        // Import first, Counter under it: the Counter is always the later date.
        '<span class="inq-flabel au-caps">Import</span><span class="inq-fval au-caps">Lesson ' + _auEsc(s.importLesson != null ? s.importLesson : "?") + ' · ' + _auEsc(_auDate(s.importDate || "?")) + '</span>' +
        counterRow +
        (s.countMatch === false
          ? '<span class="inq-flabel au-caps">Counter E</span><span class="inq-fval au-caps">E = ' + _auEsc(s.counterLesson) + ' · ' + _auEsc(s.blockDateCount) + ' dates in the block</span>'
          : '') +
      '</div>';
  }

  // The unlogged dates ride along as hidden markers: Log lesson reads the
  // oldest, and a successful log removes it (_auditRemoveResolved).
  var chips = "";
  if (st.missing.length) {
    chips += '<div hidden>' + st.missing.map(function(d) {
      return '<span class="audit-missing-chip" data-audit-date="' + _auEsc(d) + '"></span>';
    }).join("") + '</div>';
  }
  if (st.warnings.length) {
    chips += '<hr class="divider" style="margin:18px 0">' +
      '<div class="au-head">Check by hand</div><div>' +
      st.warnings.map(function(w) {
        return '<span class="au-chip audit-warn-chip">' + _auEsc(w.sheet + " " + w.cell + ": “" + (w.value || "") + "”") + '</span>';
      }).join("") + '</div>';
  }

  // Active Trips' card (design pass, 2026-11-25): name | status tag (amber to log, red when something is off),
  // the grid, then the buttons bottom left. The blue UNLOGGED tag is gone: the tag and the blue cells say it.
  return '<div class="en-card ts-row pa-row" data-audit-student="' + nm + '">' +
      '<div class="ts-c-top"><span class="ts-row-name">' + nm + '</span>' +
        '<span class="ts-tag au-sub ' + (st.missing.length && !mismatch ? 'due' : 'over') + '">' + _auEsc(bits.join(" · ")) + '</span></div>' +
      rows + chips +
      // Every missing lesson, amber, right over the button; Log lesson logs the top (oldest) one.
      (st.missing.length && !st.grid ? '<div class="au-next">' + _auMissingHtml(st.missing, s) + '</div>' : '') +
      // The grid's outlined cell logs the oldest. Only when the oldest missing date is older than the
      // grid's two blocks does the card need a note and the Log lesson button to reach it.
      (offGrid ? '<div class="au-sub due au-offgrid">Oldest first: ' + _auEsc(_auDate(st.missing[0])) + ', before these blocks</div>' : '') +
      '<div class="au-acts">' +
        // Mismatch: dim when Calendar and Counter agree, red when they don't.
        '<button class="link-btn opens-window' + (mismatch ? ' red' : '') + '" onclick="openAuditFixModal(' + nmArg + ',\'' + (mismatch ? 'Repair' : 'Details') + '\')" ' +
          'data-tip="' + (mismatch
            ? 'Opens a window.\nCalendar and Counter disagree: fix that first.\nLogging is locked until then.'
            : 'Opens a window.\nShows Calendar, Counter and Import side by side.\nNothing mismatched right now.') + '" data-tip-wrap>' + (mismatch ? 'Repair' : 'Details') + '</button>' +
        (st.missing.length && !mismatch && (!st.grid || offGrid)
          ? '<button class="link-btn opens-window au-logbtn" onclick="_auLogNext(this)" ' +
              'data-tip="Opens a window.\nLogs ' + _auEsc(_auDate(st.missing[0])) + ' into Students Import.' + (st.missing.length > 1 ? '\n(Oldest first.)' : '') + '" data-tip-wrap>＋ Log lesson</button>'
          : '') +
        calOnlyNote +
        '<span class="au-state"></span>' +
      '</div>' +
    '</div>';
}
