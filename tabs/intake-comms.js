// ─── TABS / INTAKE-COMMS.JS ─────────────────────────────────────────────────
// Intake Comms (user, 2026-12-10): the Comms page and the Emails page, but
// for the people I said Yes to who are not students yet (Initiate + Trial
// Lesson cards). Not a copy of either page: both run in an "intake mode" with
// their own title, their own list, and the Texts / Emails switch staying in it.
//
//   Who is in it   everyone on the Initiate and Trial Lesson tabs. They show
//                  once a text or email has gone either way: the First
//                  Contact window's one Send puts them here. They leave when
//                  they become a student (off those tabs) or are removed.
//   Texts          their texts on the RPM line, Messages look, reply here.
//                  These no longer show under Comms → Others.
//   Emails         one conversation per person, their emails and mine, like
//                  the Emails tab. Read from getFirstContactThreads (Gmail is
//                  the record, nothing is stored).
//
// Nothing new on the backend: getTrialAccepted + getTrialStage give the
// people, getFirstContactThreads their emails.
//
// People I closed (user, 2026-12-14): Went quiet, Found another teacher, Maybe,
// No, No reply, a trial that didn't continue. They are in nobody's list until
// they write back, then they join this one with their whole conversation and
// why they were closed beside the name. No time limit. getClosedReplies
// (RPM_PastIntake.js) sends only those who wrote. Read once when the portal
// opens and every 15 minutes, so the Home lights know too.

var icMode = false;      // the page on screen is in intake mode
var icNext = false;      // the next initCommsTab / initEmailsTab opens in intake mode
var icPeople = null;     // [{ name, email, number, stage }], null until loaded
var icByPhone = {};      // 10-digit phone → person
var icLoadedAt = 0;
var icLoading = null;    // the load in flight (a Promise)
var icPast = [];         // closed people who wrote back (getClosedReplies)

// The nav item and the Texts / Emails switch come here.
function icOpen(tab) {
  icNext = true;
  switchTab(tab || "comms");
  icNavPaint();
}

// Called first by initCommsTab / initEmailsTab: takes the one-shot flag.
function icTakeMode() {
  var was = icMode;
  icMode = icNext;
  icNext = false;
  return was !== icMode;
}

// switchTab lights the Comms / Emails nav button; in intake mode light Intake Comms instead.
function icNavPaint() {
  var on = icMode;
  document.querySelectorAll('.tab-btn[data-tab="comms"], .tab-btn[data-tab="emails"]').forEach(function (b) {
    if (on) b.classList.remove("active");
  });
  var me = document.querySelector('.tab-btn[data-tab="intakecomms"]');
  if (me) me.classList.toggle("active", on);
  var drop = me && me.closest(".nav-drop");
  if (drop && on) { var t = drop.querySelector(".nav-toggle"); if (t) t.classList.add("active"); }
}

// The Texts / Emails switch: stays in whichever mode the page is in.
function rpmMsgSwitch(tab) {
  if (icMode) icOpen(tab); else switchTab(tab);
}

// ── The people ──────────────────────────────────────────────────────────────
function icPhoneKey(n) {
  var d = String(n || "").replace(/\D/g, "");
  return d.length > 10 ? d.slice(-10) : d;
}

// Initiate + Trial Lesson people. Re-read at most every 2 minutes; done() runs
// when they are in (at once if they already are).
function icLoadPeople(done) {
  var url = getScriptUrl();
  if (!url) return;
  if (icPeople && Date.now() - icLoadedAt < 120000) { if (done) done(); return; }
  if (!icLoading) {
    var get = function (a) { return fetch(url + "?action=" + a).then(function (r) { return r.json(); }).catch(function () { return null; }); };
    icLoading = Promise.all([get("getTrialAccepted"), get("getTrialStage"), get("getClosedReplies")]).then(function (r) {
      icLoading = null;
      if (!r[0] || !r[0].success) return;   // keep what we had
      var list = [], seen = {};
      if (r[2] && r[2].success) icPast = r[2].people || [];   // didn't load: keep what we had
      var add = function (a, stage) {
        var em = String(a.email || "").toLowerCase();
        if (!em || seen[em]) return;
        seen[em] = true;
        list.push({ name: a.name || a.email, email: em, number: a.phone ? "+1" + icPhoneKey(a.phone) : "", stage: stage, how: a.how || "" });
      };
      (r[0].accepted || []).forEach(function (a) { add(a, "initiate"); });
      ((r[1] && r[1].success && r[1].booked) || []).forEach(function (a) { add(a, "trial"); });
      icPast.forEach(function (a) { add(a, "closed"); });
      icPeople = list;
      icLoadedAt = Date.now();
      icByPhone = {};
      list.forEach(function (p) { var k = icPhoneKey(p.number); if (k) icByPhone[k] = p; });
    });
  }
  icLoading.then(function () {
    if (typeof renderCommsInbox === "function") renderCommsInbox();   // Others drops them, Intake lists them
    if (done) done();
  });
}

// Why this person was closed ("Went quiet"), "" for everyone else.
function icHow(number) {
  var p = icByPhone[icPhoneKey(number)];
  return p && p.how ? p.how : "";
}

// Their emails I haven't answered or opened: lights the Intake light on Home.
function icPastEmailWaits() {
  var seen = icSeen();
  return icPast.some(function (a) { return icThreadRow(a.email, a, { name: a.name, how: a.how }, seen).isNew; });
}

setTimeout(function () { icLoadPeople(); }, 15000);
setInterval(function () { if (!document.hidden) icLoadPeople(); }, 15 * 60 * 1000);

// Tag each text with the intake person it belongs to (m.intake = name).
// Students keep their own tag; they never count as intake.
function icTag() {
  var tag = function (m) {
    if (m.student) { delete m.intake; return; }
    var p = icByPhone[icPhoneKey(m.fromNumber)];
    if (p) m.intake = p.name; else delete m.intake;
  };
  (typeof commsMessages !== "undefined" ? commsMessages : []).forEach(tag);
  (typeof commsArchived !== "undefined" ? commsArchived : []).forEach(tag);
}

// The list the left column, New text and To: draw from.
function commsRoster() {
  if (!icMode) return commsStudents;
  return (icPeople || []).filter(function (p) { return p.number; })
    .map(function (p) { return { name: p.name, number: p.number }; });
}

// An empty conversation with someone (nothing texted yet).
function commsBlank(s) {
  var d = { row: 0, source: "sms", fromNumber: s.number, fromName: s.name, responded: true, blank: true };
  d[icMode ? "intake" : "student"] = s.name;
  return d;
}

// ── Comms page in / out of intake mode ──────────────────────────────────────
function icPaintComms(changed) {
  var head = document.querySelector("#commsBody .cm-headbox .td-wk-title > span");
  if (head && head.firstChild && head.firstChild.nodeType === 3) head.firstChild.textContent = icMode ? "Intake Texts" : "Twilio";
  // Templates, Announcements and Others are about students: not on the intake page.
  ["cmTplWrap", "cmAnnWrap"].forEach(function (id) { var x = document.getElementById(id); if (x) x.style.display = icMode ? "none" : ""; });
  ["commsOthersBtn", "commsTripBtn"].forEach(function (id) {   // Others + Active Trips knobs
    var b = document.getElementById(id);
    if (b && b.parentElement) b.parentElement.style.display = icMode ? "none" : "";
  });
  var more = document.getElementById("cmMoreWrap");
  if (more) more.style.display = icMode ? "none" : "";
  if (changed) {   // a different list: start clean
    commsPaneDetail = null;
    commsComposing = false; commsOnDraft = false; commsDraftTo = null; commsDraftText = "";
    commsStuEditing = false; commsStuPicked = {};
    var q = document.getElementById("cmSearch"); if (q) q.value = "";
  }
  var empty = document.querySelector("#commsStuList .cm-list-empty");
  if (empty && icMode) empty.textContent = "No conversations yet. They show here after the first Send.";
  icNavPaint();
}

// ── Emails page in / out of intake mode ─────────────────────────────────────
var IC_SEEN_KEY = "rpmIcEmSeen";
function icSeen() { try { return JSON.parse(localStorage.getItem(IC_SEEN_KEY) || "{}") || {}; } catch (e) { return {}; } }
function icMarkSeen(id) {
  var s = icSeen(); s[id] = 1;
  try { localStorage.setItem(IC_SEEN_KEY, JSON.stringify(s)); } catch (e) {}
}

function icPaintEmails() {
  var title = document.querySelector("#tab-emails .em-headbox .td-wk-title > span");
  if (title && title.firstChild && title.firstChild.nodeType === 3) title.firstChild.textContent = icMode ? "Intake Emails" : "Emails";
  document.querySelectorAll("#tab-emails .em-box").forEach(function (b) {
    var intake = b.getAttribute("data-em") === "intake";
    b.style.display = intake === icMode ? "" : "none";
  });
  var side = document.querySelector("#tab-emails .em-side");
  if (side && !side.querySelector('[data-em="intake"]')) {
    side.insertAdjacentHTML("beforeend",
      '<button class="em-box" data-em="intake" onclick="emShow(\'intake\')"' + (icMode ? '' : ' style="display:none"') + '>' +
        '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M3 13l2.5-7.5h13L21 13v6H3z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/></svg>' +
        '<span class="em-box-name">Intake</span><span class="em-box-n" id="emIcN"></span></button>');
  }
  icNavPaint();
}

// "Dec 9" + "3:05 PM" → a time (this year; a date still ahead means last year).
var IC_MON = { Jan:0, Feb:1, Mar:2, Apr:3, May:4, Jun:5, Jul:6, Aug:7, Sep:8, Oct:9, Nov:10, Dec:11 };
function icTs(date, time) {
  var d = /^(\w{3}) (\d{1,2})/.exec(date || ""), t = /(\d{1,2}):(\d{2})\s*([AP])M/i.exec(time || "");
  if (!d || IC_MON[d[1]] === undefined) return 0;
  var h = t ? (+t[1] % 12) + (/p/i.test(t[3]) ? 12 : 0) : 0, now = new Date();
  var x = new Date(now.getFullYear(), IC_MON[d[1]], +d[2], h, t ? +t[2] : 0);
  if (x - now > 2 * 86400000) x.setFullYear(x.getFullYear() - 1);
  return x.getTime();
}

// One conversation per person (user, 2026-12-10; was one row per email, theirs
// only): their emails AND mine (not texts), oldest first, in the Emails tab's
// conversation shape (tabs/emails.js). The row is the newest email. New = one
// of theirs written after my last email and not opened here yet; a Gmail
// reaction (🎸) is never New. Their ids stay email|time|index, so marks carry over.
//
// icThreadRow builds one row from a thread { threadId, messages }. A closed
// person's emails carry their own ts: it can be another year's.
function icThreadRow(em, t, p, seen) {
  var all = t.messages || [], lastMine = 0, msgs = [];
  var tsOf = function (m) { return m.ts || icTs(m.date, m.time); };
  all.forEach(function (m) { if (!m.sms && m.fromMe) lastMine = Math.max(lastMine, tsOf(m)); });
  all.forEach(function (m, i) {
    if (m.sms) return;
    var ts = tsOf(m), id = em + "|" + ts + "|" + i;
    var form = typeof _trIsFormEmail === "function" && _trIsFormEmail(m);   // their form, not an email from them
    msgs.push({
      id: id, mine: !!m.fromMe, ts: ts, date: m.date, time: m.time, form: form,
      text: m.reaction ? "" : String(m.text || "").trim(), reaction: m.reaction || "",
      isNew: !m.fromMe && !m.reaction && !form && ts > lastMine && !seen[id]
    });
  });
  if (!msgs.length) return { isNew: false, msgs: msgs };
  var last = msgs[msgs.length - 1];
  return {
    id: em, thread: t.threadId || "", name: p.name, from: p.name, email: em,
    subject: p.how || (p.stage === "trial" ? "Trial lesson" : "First contact"),
    snippet: last.form ? "Form submitted" : last.reaction ? "Reacted " + last.reaction + " to your email"
      : (last.mine ? "You: " : "") + last.text.replace(/\s+/g, " ").slice(0, 140),
    date: last.date, time: last.time, ts: last.ts, isNew: msgs.some(function (x) { return x.isNew; }), msgs: msgs
  };
}

function icFetchEmails() {
  var url = getScriptUrl();
  return new Promise(function (res, rej) {
    icLoadPeople(function () {
      fetch(url + "?action=getFirstContactThreads")
        .then(function (r) { return r.json(); })
        .then(function (data) {
          if (!data || !data.success) throw new Error((data && data.message) || "No answer");
          var seen = icSeen(), rows = [], byEmail = {}, nNew = 0;
          (icPeople || []).forEach(function (p) { byEmail[p.email] = p; });
          var take = function (em, t) {
            var p = byEmail[em.toLowerCase()], row = p && icThreadRow(em, t, p, seen);
            if (!row || !row.msgs.length) return;
            nNew += row.msgs.filter(function (x) { return x.isNew; }).length;
            rows.push(row);
          };
          Object.keys(data.threads || {}).forEach(function (em) { take(em, data.threads[em]); });
          icPast.forEach(function (a) { if (!(data.threads || {})[a.email]) take(a.email, a); });   // closed, and they wrote back
          rows.sort(function (a, b) { return b.ts - a.ts; });
          var n = document.getElementById("emIcN");
          if (n) n.textContent = nNew || "";
          res(rows);
        })
        .catch(rej);
    });
  });
}
