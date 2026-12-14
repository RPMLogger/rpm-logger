// ─── TABS / INQARCHIVE.JS ────────────────────────────────────────────────────
// Every inquiry ever written, in one read-only list, newest first, split by
// year.
//
// The Inquiries tab is a QUEUE: the moment you press Yes / Maybe / No the card
// leaves it. That is right for working through the morning's post and useless
// for "who was that guy who wrote in last March", or for seeing the students
// you have now next to the inquiry they arrived as. The archive is the other
// half of the same data: the sheet, but readable.
//
// READ-ONLY ON PURPOSE. Same card as the Inquiries tab, minus the decision
// buttons. A decision belongs to the tab where you are actually deciding one;
// a page you open to look things up should not have a No button on it.
//
// Every visit re-reads the sheet, so there is no Reload button: the last copy
// shows at once (no spinner on a return visit) and is swapped for the fresh
// one when it arrives.

var _iaCache = null;
var _iaTrial = null;   // getTrialStats: booked / noShow / students / didntContinue / inProgress

// Same source as the Inquiries tab. getInquiries returns EVERY column in the
// sheet with its Decision; the Inquiries tab is the thing doing the filtering,
// not the backend, so the archive just declines to filter.
function initInqArchiveTab() {
  var host = document.getElementById("inqArchiveList");
  if (!host) return;
  var url = getScriptUrl();
  if (_iaCache) _iaRender(_iaCache);
  else host.innerHTML = "<div class='inq-empty rpm-loading'>Loading</div>";
  if (!url) return;
  fetch(url + "?action=getInquiries")
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!d || !d.success) {
        if (!_iaCache) host.innerHTML = "<div class='inq-empty'>Could not load the archive</div>";
        return;
      }
      _iaCache = d.inquiries || [];
      _iaRender(_iaCache);
    })
    .catch(function () {
      if (!_iaCache) host.innerHTML = "<div class='inq-empty'>Could not load the archive</div>";
    });
}

// "Sep 17, 2026" → 2026. Anything unparseable lands in its own group at the
// bottom rather than being dropped: a row with a bad date is still a person.
function _iaYear(inq) {
  var d = new Date(inq.date);
  if (!isNaN(d)) return d.getFullYear();
  var m = (inq.date || "").toString().match(/(20\d{2})/);
  return m ? parseInt(m[1], 10) : 0;
}

// Decision → a class stem. Blank means nobody has answered this one yet, which
// on the Inquiries tab is the only kind of card there is, and here is the thing
// most worth spotting. Drives both the chip and the card's left edge.
function _iaCls(decision) {
  var d = (decision || "").toString().trim();
  return d ? d.toLowerCase().replace(/[^a-z]/g, "") : "open";
}

function _iaChip(decision) {
  var d = (decision || "").toString().trim();
  return "<span class='ia-chip ia-" + _iaCls(decision) + "'>" + inqEsc(d || "Open") + "</span>";
}

// ─── INTAKE ANALYSIS (Data tab; was Trial Analysis until 2026-12-14) ──────────────────────────────────────────────
// Its own tab under Data (was a button on the Archive until 2026-09-24): the
// whole funnel, all time. Inquiries from the Inquiries sheet; the trial lines from
// the Trial Lessons sheet (getTrialStats).
//   Trials booked = From website + Manual booking
//                 = No shows + Students + Didn't continue + In progress
// No Show is its own outcome, never counted with Didn't continue (Dismiss).
// A zero or a number not loaded yet reads "—".
function _iaAnalysisHtml() {
  var t = _iaTrial || {};
  var inq = (_iaCache || []).length;
  function num(x) { return x ? x : "—"; }
  function pct(a, b) { return (a && b) ? Math.round(a / b * 100) + "%" : ""; }
  // The Dashboard's row (2026-10-23): label · number, then the share (of the
  // line it splits) after it in the dark grey. lead = brighter number.
  function row(label, n, share, cls) {
    return "<div class='ld-row " + (cls || "sub") + "'>" +
      "<span class='ld-l'>" + label + "</span>" +
      "<span class='ld-v'>" + num(n) + (share ? "<span class='ld-vmo'>" + share + "</span>" : "") + "</span></div>";
  }

  // Reviews Dashboard look (user, 2026-11-24): a grey engraved heading above each
  // card, its note after it, then a screwed card with only the rows.
  function group(head, sum, rows) {
    return "<div class='rv-group'><div class='rv-yhead'>" + head +
      (sum ? "<span class='rv-ysum'>" + sum + "</span>" : "") + "</div>" +
      "<div class='ld-card rv-card'>" + rows + "</div></div>";
  }

  // Section 1: who wrote in, and who got a trial (and how it was booked).
  // Section 2, Who Applies: level, free times, city, age, from the form.
  // Section 3, Answer Times: how long each of them waited for me.
  // Section 4, Trial Outcome: every booked trial by how it ended, counts only.
  return "<div class='ld-cards'>" +
    group("Analysis", "All time",
      row("Inquiries",          inq,        "",                       "lead") +
      row("Trials Booked",    t.booked,   pct(t.booked, inq),       "lead") +
      row("From Website",     t.website,  pct(t.website, t.booked)) +
      row("Manual Booking",   t.manual,   pct(t.manual, t.booked))) +
    _iaWhoHtml(group, row) +
    _iaAnswersHtml(group) +
    // Every booked trial, best ending first: these four add up to Trials Booked.
    group("Trial Outcome", t.booked ? t.booked + " trials" : "",
      row("Turned Students", t.students) +
      row("Not Continued",   t.didntContinue) +
      row("In Progress",     t.inProgress) +
      row("No Shows",        t.noShow)) +
    "</div>";
}

// Section 2, Who Applies (user, 2026-12-14): the form's own answers, sorted into
// a few lines. People type these by hand ("Weekdays After 5:30pm, Weekends All
// Day"), so each one is read by its words; what can't be read counts as Unclear
// rather than being guessed.
function _iaLevel(i) {
  var t = (i.level || "").toLowerCase();
  if (!t.trim()) return "Not said";
  var beg = /begin|new|basic|never/.test(t), mid = /interm|immediate/.test(t);
  if ((beg && mid) || /(advanced|experienced) beg/.test(t)) return "In between";
  if (mid) return "Intermediate";
  if (beg) return "Beginner";
  return /advanced/.test(t) ? "Advanced" : "Not said";
}

function _iaAge(i) {
  var n = parseInt(i.age, 10);
  if (!n) return "Not said";
  return n < 18 ? "Under 18" : n < 30 ? "18 – 29" : n < 40 ? "30 – 39" : n < 50 ? "40 – 49" : "50 and up";
}

// "Jeresy City", "JC" and Journal Square are all Jersey City.
function _iaCity(i) {
  var c = (i.city || "").trim();
  if (!c) return "Not said";
  return /^je[a-z]* city|^jc\b|journal square/i.test(c) ? "Jersey City" : c;
}

// When they could come: any of day (weekday before 5), eve (weekday evening),
// sat, sun. The form asks "daytime?" apart, and a No there rules weekday
// daytime out whatever the sentence says.
function _iaTimes(i) {
  var t = (i.availability || "").toLowerCase().replace(/(not available|except)\s+\w+/g, "");
  var d = (i.daytime || "").toLowerCase(), dayOk = /^yes|day/.test(d);
  if (!/^(yes|no)\b/.test(d)) t += " " + d;
  var out = [];
  var week = /week ?day|week ?night|\b(mon|tues?|wed(nes)?|thu(rs?)?|fri)(day)?s?\b/.test(t);
  var wknd = /weekend/.test(t), sat = wknd || /\bsat/.test(t), sun = wknd || /\bsun/.test(t);
  // No day named at all, but open to anything: every day.
  if (!week && !sat && !sun && /whenever|any ?day|any ?time|flexible|pretty available/.test(t)) week = sat = sun = true;
  var eveWord = /week ?night|night|evening|after \d|around [67]|1[7-9]:/.test(t) && !/evenings? (is|are) tough/.test(t);
  var dayOnly = !eveWord && /noon|morning|\d ?pm ?(to|-) ?\d|evenings? (is|are) tough|during day/.test(t);
  if (week && dayOk)    out.push("day");
  if (week && !dayOnly) out.push("eve");
  if (sat) out.push("sat");
  if (sun) out.push("sun");
  return out;
}

function _iaWhoHtml(group, row) {
  var all = (_iaCache || []).filter(function (i) { return !/^scam$/i.test(i.decision || ""); }), n = all.length;
  if (!_iaCache) return group("Who Applies", "", "<div class='empty-state rpm-loading'>Loading</div>");
  if (!n) return group("Who Applies", "", "<div class='empty-state'>None</div>");
  function pct(a) { return a ? Math.round(a / n * 100) + "%" : ""; }
  function tally(fn) { var c = {}; all.forEach(function (i) { var k = fn(i); c[k] = (c[k] || 0) + 1; }); return c; }
  function sub(head, note) { return "<div class='ia-sub'>" + head + (note ? "<span>" + note + "</span>" : "") + "</div>"; }
  function lines(c, order) { return order.filter(function (k) { return c[k]; }).map(function (k) { return row(inqEsc(k), c[k], pct(c[k])); }).join(""); }

  var t = { day: 0, eve: 0, sat: 0, sun: 0, none: 0 };
  all.forEach(function (i) { var x = _iaTimes(i); if (!x.length) t.none++; x.forEach(function (k) { t[k]++; }); });
  var city = tally(_iaCity);
  var others = Object.keys(city).filter(function (k) { return k !== "Jersey City" && k !== "Not said"; })
    .sort(function (a, b) { return city[b] - city[a] || (a < b ? -1 : 1); });

  return group("Who Applies", n + " applications",
    sub("Can come", "one person can count in several") +
      row("Weekday evening", t.eve, pct(t.eve)) + row("Sunday", t.sun, pct(t.sun)) +
      row("Saturday", t.sat, pct(t.sat)) + row("Weekday daytime", t.day, pct(t.day)) +
      (t.none ? row("Unclear", t.none, pct(t.none)) : "") +
    sub("Level") + lines(tally(_iaLevel), ["Beginner", "In between", "Intermediate", "Advanced", "Not said"]) +
    sub("Age")   + lines(tally(_iaAge), ["Under 18", "18 – 29", "30 – 39", "40 – 49", "50 and up", "Not said"]) +
    sub("City")  + lines(city, ["Jersey City"].concat(others, ["Not said"])));
}

// Section 3, Answer Times (user, 2026-12-14): one line per person. When they
// applied, when I first answered, how long that took, how it ended. Rows come
// from getAnswerTimes; null = not loaded yet, a string = why it didn't load.
var _iaAnswers = null;

function _iaAnswersHtml(group) {
  var rows = _iaAnswers;
  if (rows === null) return group("Answer Times", "", "<div class='empty-state rpm-loading'>Loading</div>");
  if (typeof rows === "string") return group("Answer Times", "", "<div class='empty-state'>" + inqEsc(rows) + "</div>");
  if (!rows.length) return group("Answer Times", "", "<div class='empty-state'>None</div>");
  function days(n) { return n + (n === 1 ? " day" : " days"); }
  // "2026-12-07" → "Dec 7", with the year once it isn't this one.
  function day(s) {
    if (!s) return "—";
    var p = s.split("-"), d = new Date(+p[0], +p[1] - 1, +p[2]);
    var o = { month: "short", day: "numeric" };
    if (d.getFullYear() !== new Date().getFullYear()) o.year = "numeric";
    return d.toLocaleDateString("en-US", o);
  }
  function result(r) {
    if (r.result === "Went quiet") return "Went quiet" + (r.waited === null ? "" : " after " + days(r.waited));
    if (r.waited !== null && (r.result === "Waiting" || r.result === "Not answered yet")) return r.result + " · " + days(r.waited);
    return r.result;
  }
  var head = "<div class='ia-ans ia-ans-head'><span>Name</span><span>Applied</span><span>I answered</span><span>My delay</span><span>Result</span></div>";
  return "<div class='ia-ans-wrap'>" + group("Answer Times", rows.length + " people", head + rows.map(function (r) {
    return "<div class='ia-ans'><span class='ia-ans-n'>" + inqEsc(r.name || "—") + "</span><span>" + day(r.applied) + "</span><span>" + day(r.answered) +
      "</span><span>" + (r.delay === null ? "—" : r.delay === 0 ? "Same day" : days(r.delay)) + "</span><span>" + inqEsc(result(r)) + "</span></div>";
  }).join("")) + "</div>";
}

function _iaPaintAnalysis() {
  var box = document.getElementById("trialAnalysisBody");
  if (box) box.innerHTML = _iaAnalysisHtml();
}

// Data → Intake Analysis. Three reads, painted as each lands: the inquiry count
// (the archive's own list, reused when it is already in memory) and the trial
// numbers from the Trial Lessons sheet.
function initTrialAnalysisTab() {
  var url = getScriptUrl();
  if (!url) return;
  if (_iaCache || _iaTrial) _iaPaintAnalysis();
  fetch(url + "?action=getTrialStats")
    .then(function (r) { return r.json(); })
    .then(function (d) { if (d && d.success) { _iaTrial = d.stats; _iaPaintAnalysis(); } })
    .catch(function () {});
  // The last table stays up while a fresh one loads; a failure only shows when
  // there is no table yet.
  function noAnswers() { if (!Array.isArray(_iaAnswers)) { _iaAnswers = "Could not load"; _iaPaintAnalysis(); } }
  if (typeof _iaAnswers === "string") _iaAnswers = null;
  fetch(url + "?action=getAnswerTimes")
    .then(function (r) { return r.json(); })
    .then(function (d) { if (d && d.success) { _iaAnswers = d.rows || []; _iaPaintAnalysis(); } else noAnswers(); })
    .catch(noAnswers);
  fetch(url + "?action=getInquiries")
    .then(function (r) { return r.json(); })
    .then(function (d) { if (d && d.success) { _iaCache = d.inquiries || []; _iaPaintAnalysis(); } })
    .catch(function () {});
}

function _iaRender(inquiries) {
  var host = document.getElementById("inqArchiveList");
  if (!host) return;

  var all = (inquiries || []).slice();
  if (!all.length) { host.innerHTML = "<div class='inq-empty'>None</div>"; return; }

  all.sort(function (a, b) {
    var da = new Date(a.date), db = new Date(b.date);
    if (isNaN(da) && isNaN(db)) return 0;
    if (isNaN(da)) return 1;
    if (isNaN(db)) return -1;
    return db - da;
  });

  // Group into years, keeping the sorted order inside each one.
  var years = [], byYear = {};
  all.forEach(function (inq) {
    var y = _iaYear(inq);
    if (!byYear[y]) { byYear[y] = []; years.push(y); }
    byYear[y].push(inq);
  });
  years.sort(function (a, b) { return b - a; });

  // The page head: its label and the all-time count as one wide tile. No rule
  // under it: the year heading's own underline does that job (2026-09-24).
  var html = "<div class='rpm-counts'>" + _inqCount("Inquiries", all.length) + "</div>";

  years.forEach(function (y) {
    var rows = byYear[y];

    html +=
      "<div class='ia-year'>" +
        "<span class='ia-year-n'>" + (y || "No date") + "</span>" +
      "</div>";

    rows.forEach(function (inq) {
      html +=
        "<div class='inq-dcard archived'>" +
          "<div class='inq-drow'>" +
            "<span class='inq-chan'>" + inqEsc(inq.channel || "Gmail") + "</span>" +
            _iaChip(inq.decision) +
          "</div>" +
          "<div class='inq-name-line'>" +
            "<span class='inq-name'>" + inqEsc(inq.name || "—") + "</span>" +
          "</div>" +
          "<div class='inq-fields'>" + inqCardFieldsHtml(inq) + "</div>" +
        "</div>";
    });
  });

  host.innerHTML = html;
}
