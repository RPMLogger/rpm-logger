// ─── TRIAL TAB ───────────────────────────────────────────────────────────────
// Reach out, converse, and book. One door: the booking form below the cards.
//   Door 1  Manual: type First/Middle/Last + email + date + time. The portal
//           creates the RPM - Trial calendar event AND the Students Import tab.
//   Door 2  From calendar: you made the event yourself (email in Guests). The
//           portal lists upcoming RPM - Trial events; tap one to pull it in
//           (creates the Students Import tab). Events already pulled show a ✓.
// Backend: bookTrialManual / getTrialAccepted / getTrialStage (RPM_Trial.js).

function initTrialTab() {
  var url = getScriptUrl();
  var body = document.getElementById('trialBody');
  if (!url) { body.innerHTML = '<div class="empty-state">Set your Apps Script URL in settings first.</div>'; return; }
  // Booking is the exit door of this tab, not its furniture: the form and the
  // calendar list stay hidden until he actually decides to book someone.
  body.innerHTML =
    // 12px on top of the label's own 16, so the first card doesn't hug the title.
    // Padding, not margin: a margin would collapse into the label's.
    // Available times sits on the title line now (index.html, user 2026-11-16).
    '<div id="trAccepted"><div class="empty-state rpm-loading">Loading</div></div>' +
    '<div id="trBookArea" style="display:none">' +
      '<hr class="divider" style="margin:22px 0 16px">' +
      _trManualFormHtml() + '<div id="trStatus"></div>' +
    '</div>' +
    '';
  _trAvStyle();
  _trLoadAccepted();
  _trLoadRate();
}

// The trial price for the draft, read from the Website Rates Archive when the
// tab loads. Fetched here rather than when the composer opens so there is no
// wait at the moment he wants to write.
//
// Left null if it cannot be read. The draft then points at the site instead of
// naming a number, because a stale price in an email is a promise you have to
// honour when they turn up.
var _trTrialRate = null;

function _trLoadRate() {
  var url = getScriptUrl();
  if (!url) return;
  fetch(url + '?action=getWebsiteRate&type=Trial')
    .then(function (r) { return r.json(); })
    .then(function (d) { _trTrialRate = (d && d.success && d.rate) ? d.rate : null; })
    .catch(function () { _trTrialRate = null; });
}

// ── Accepted (Yes from Inquiries, not yet booked) ────────────────────────────
function _trLoadAccepted() {
  var url = getScriptUrl();
  var box = document.getElementById('trAccepted');
  if (!box || !url) return;
  fetch(url + '?action=getTrialAccepted')
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!d.success) { box.innerHTML = '<div class="empty-state">⚠ ' + (d.message || 'Could not load') + '</div>'; return; }
      _trAcceptedCache = d.accepted || [];
      if (!d.accepted || !d.accepted.length) {
        box.innerHTML = '<div class="empty-state">None</div>';
        // Nobody left in Initiate, so nobody can be waiting on a reply. The
        // thread fetch below is skipped on this path, and the badge kept the
        // count from before the last person moved to Trial.
        _trSetInitiateBadge({});
        return;
      }
      box.innerHTML = d.accepted.map(_trAcceptedCard).join('');
      _trLoadThreads();
      _trLoadOffers();
    })
    .catch(function () { box.innerHTML = '<div class="empty-state">❌ Could not load.</div>'; });
}

var _TR_BACK_LABEL = 'Move to Inquiries';

function _trAcceptedCard(a) {
  // Identical markup to an Inquiries card (same classes, same field renderer),
  // so a student's card doesn't change shape when they cross from Inquiries to
  // Trial. Only the action row differs: Book / send back instead of Yes/No.
  var em = _trEsc(a.email || "");
  return '<div class="inq-dcard accepted">' +
      '<div class="inq-drow"><span class="inq-chan">' + inqEsc(a.channel || "Gmail") + '</span>' +
        '<span class="fc-sent-row" id="fcsent-' + emailToId(a.email || "") + '"></span></div>' +
      '<div class="inq-name-line"><span class="inq-name">' + inqEsc(a.name || "\u2014") + '</span>' +
        '<span class="fc-newmsg" id="fcnm-' + emailToId(a.email || "") + '"></span></div>' +
      '<div class="inq-fields">' + inqCardFieldsHtml(a) + '</div>' +
      '<div class="fc-thread" id="fcth-' + emailToId(a.email || "") + '"></div>' +
      '<div class="tr-offer" id="fcof-' + emailToId(a.email || "") + '"></div>' +
      '<div class="inq-acts">' +
        // Send-back sits bottom left, away from Email/Book, so it is never the
        // button your hand is already on. Link-button face (.link-btn, like
        // Inquiry Archive): Email amber (your move), Book in the
        // composer Send button's brighter grey (.bright).
        '<button class="link-btn tr-back-btn opens-window" onclick="_trReopenAsk(\'' + em + '\',' + (a.col || 0) + ', this)" ' +
          'data-tip="Asks first.\nCard goes back to Inquiries undecided.\nNothing is sent.\n(Not in Email list.)" data-tip-wrap>' + _TR_BACK_LABEL + '</button>' +
        // No Delete here (removed 2026-09-24): deleting a real person shrinks
        // the inquiry counts and loses their history. Someone who went quiet
        // goes Move to Inquiries, then No reply. Test inquiries: delete the column
        // in the sheet by hand.
        // ONE door to the conversation (user, 2026-12-08): Email/Text until the
        // first message goes either way, then it turns into Thread.
        _trConvBtnHtml(a) +
        '<button class="link-btn bright opens-window" onclick="_trBookAccepted(\'' + _trEsc(a.name || "") + '\',\'' + em + '\')" ' +
          'data-tip="Opens a window.\nBooking with their name and email.\nYou pick the date and time.\nCard moves to Trial Lesson once booked.\n(Not in Email list.)" data-tip-wrap data-tip-left>' + CALENDAR_ICON + '<span>Book</span></button>' +
      '</div>' +
    '</div>';
}

// Move to Inquiries asks first (2026-09-24; was "Undo move", then "← Inquiries"): a confirm box, the circular-arrow icon
// on its action, then the real send-back.
function _trReopenAsk(email, col, btn) {
  rpmConfirm({
    title: "Move to Inquiries?",
    confirmLabel: "Move",
    icon: REDO_ICON
  }).then(function (ok) { if (ok) _trReopen(email, col, btn); });
}

// Send an accepted student back to the Inquiries tab. Clears the Decision cell;
// nothing is deleted, so they reappear there as an open card with every field
// intact. For the ones you said Yes to and then never booked.
function _trReopen(email, col, btn) {
  var url = getScriptUrl();
  if (!url || !email) return;
  // The card dims while it works, the same .inq-busy fade as an Inquiries
  // card after Yes / No.
  var card = btn && btn.closest('.inq-dcard');
  if (card) card.classList.add('inq-busy');
  if (btn) { btn.disabled = true; btn.textContent = "Moving\u2026"; }
  fetch(url + '?action=reopenInquiry&email=' + encodeURIComponent(email) + '&col=' + encodeURIComponent(col || ''))
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!d.success) {
        if (card) card.classList.remove('inq-busy');
        if (btn) { btn.disabled = false; btn.innerHTML = _TR_BACK_LABEL; }
        rpmToast('fail', 'Unsuccessful', d.message || '');
        return;
      }
      // Success says nothing: the card leaves Initiate.
      _trLoadAccepted();
    })
    .catch(function () {
      if (card) card.classList.remove('inq-busy');
      if (btn) { btn.disabled = false; btn.innerHTML = _TR_BACK_LABEL; }
      rpmToast('fail', 'Unsuccessful', 'could not reach Google');
    });
}

// ── First contact composer ───────────────────────────────────────────────────
// Temporary, deliberately dumb: you write the email, this supplies the logo and
// the house formatting and sends it. No canned body — the point of this email is
// that it is written to the person. The SMS below is fixed and gets copied into
// iMessage by hand, because that conversation stays on the personal number.
var _trAcceptedCache = [];

// Both composers and the Trial tab's fields carry class="rpm-field" now - the
// one type the whole portal types into, defined in styles.css. They used to be
// three inline settings built as strings here.
function _trFindAccepted(email) {
  var all = _trAcceptedCache.concat(_trStageCache || []);
  for (var i = 0; i < all.length; i++) {
    if ((all[i].email || "") === email) return all[i];
  }
  return null;
}

function _trSmsText(first) {
  return "Hey " + first + "! This is Bilgehan from RED PICK MUSIC. " +
         "I received your request for a trial lesson and just responded via email.";
}

// Show the email exchange on each card. Gmail is the record, nothing is stored
// here. Incoming messages get a green edge so a reply is obvious at a glance.
// ── Offered times → one-click booking ────────────────────────────────────────
// Parse the times out of HIS OWN sent messages, never out of their reply.
// "Monday generally works, we can try Sep 7" is prose and any parser for it
// would be confidently wrong sometimes. The offered lines are a format he
// controls: "Wed, Sep 2 at 4:30 pm". He reads which one they took and clicks it.
// Year comes from the card's inquiry date, per his rule.
var _trThreadCache = {};
var _TR_MONTHS = { jan:0, feb:1, mar:2, apr:3, may:4, jun:5, jul:6, aug:7, sep:8, oct:9, nov:10, dec:11 };

function _trYearFromCard(a) {
  var m = /(\d{4})/.exec((a && a.date) || '');
  return m ? parseInt(m[1], 10) : (new Date()).getFullYear();
}

function _trPad(n) { return (n < 10 ? '0' : '') + n; }

// Returns [{label, date:"yyyy-mm-dd", time:"HH:mm"}], in the order offered,
// de-duplicated.
function _trParseOfferedTimes(text, year) {
  var out = [], seen = {};
  var re = /\b(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*\.?,?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})\s*(?:at|@|,)?\s*(\d{1,2}):(\d{2})\s*([ap])\.?m\.?/gi;
  var m;
  while ((m = re.exec(text || '')) !== null) {
    var mon = _TR_MONTHS[m[1].slice(0, 3).toLowerCase()];
    var day = parseInt(m[2], 10);
    var hr  = parseInt(m[3], 10) % 12;
    var min = parseInt(m[4], 10);
    if (m[5].toLowerCase() === 'p') hr += 12;
    if (mon === undefined || day < 1 || day > 31) continue;
    var iso = year + '-' + _trPad(mon + 1) + '-' + _trPad(day);
    var hhmm = _trPad(hr) + ':' + _trPad(min);
    var key = iso + 'T' + hhmm;
    if (seen[key]) continue;
    seen[key] = true;
    var d = new Date(year, mon, day);
    var dayName = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()];
    var monName = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][mon];
    var h12 = (hr % 12) || 12;
    out.push({
      label: dayName + ' ' + monName + ' ' + day + ', ' + h12 + ':' + _trPad(min) + ' ' + (hr < 12 ? 'am' : 'pm'),
      date:  iso,
      time:  hhmm
    });
  }
  return out;
}

// Paint the offered times INTO the booking step. They belong next to the date
// and time fields they fill, not under the conversation.
function _trRenderOfferedSlots(email, p) {
  p = p || 'tr';
  var box = document.getElementById(p + 'OfferedSlots');
  if (!box) return;
  var a = _trFindAccepted(email);
  var t = _trThreadCache && _trThreadCache[email];
  if (!a || !t || !t.messages) { box.innerHTML = ''; return; }

  var mine = t.messages.filter(function (m) { return m.fromMe; })
                       .map(function (m) { return m.text; }).join('\n');
  var slots = _trParseOfferedTimes(mine, _trYearFromCard(a));
  if (!slots.length) { box.innerHTML = ''; return; }

  box.innerHTML =
    '<div style="margin:2px 0 2px">' +
      '<div style="font-family:\'DM Mono\',monospace;font-size:10px;letter-spacing:1px;color:var(--muted);margin-bottom:6px">TIMES YOU OFFERED</div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        slots.map(function (s) {
          return '<button class="db-mini-btn" onclick="_trPickSlot(\'' + s.date + '\',\'' + s.time + '\',\'' + p + '\')">' +
                   inqEsc(s.label) +
                 '</button>';
        }).join('') +
      '</div>' +
    '</div>';
}

// Chip click just fills date and time; name and email are already in place.
function _trPickSlot(date, time, p) {
  p = p || 'tr';
  function set(id, v) { var el = document.getElementById(id); if (el) el.value = v || ''; }
  set(p + 'Date', date);
  set(p + 'Time', time);
  _trDtShow(p);
  if (p === 'tb') _trBookWinPaint();
  else _trStatus('Set to ' + date + ' at ' + time + '. Check it, then Book trial.', 'var(--accent2)');
}

// The new-message flag, on the card itself. This replaced the ACTIVE/WAITING
// strip that used to sit above the cards: a list of first names at the top of
// the tab said nothing the cards could not say, and it said it in a second
// place that had to be read separately. What actually matters is the one thing
// you cannot see from a closed card — they wrote back and you have not answered.
// Shown only when the LAST message in the thread is theirs, so it clears itself
// the moment you reply.
//
// Mark read (user, 2026-10-31) clears it for a message he is not going to
// answer. It remembers WHICH message (its date, time and the thread length),
// so the flag comes back on its own if they write again. Kept in this
// browser's localStorage only.
var _TR_READ_KEY = 'rpmMarkedRead';

function _trReadMarks() {
  try { return JSON.parse(localStorage.getItem(_TR_READ_KEY) || '{}') || {}; }
  catch (e) { return {}; }
}

function _trLastMsgKey(t) {
  var m = t && t.messages && t.messages[t.messages.length - 1];
  return m ? (t.count + '|' + m.date + '|' + m.time) : '';
}

// Their turn AND not marked read: the one test the flag and the badge share.
function _trNeedsReply(email, t) {
  if (!t || !t.theirTurn) return false;
  var mark = _trReadMarks()[(email || '').toLowerCase()];
  return !mark || mark !== _trLastMsgKey(t);
}

function _trMarkRead(email) {
  var t = _trThreadCache && _trThreadCache[email];
  if (!t) return;
  var marks = _trReadMarks();
  marks[email.toLowerCase()] = _trLastMsgKey(t);
  try { localStorage.setItem(_TR_READ_KEY, JSON.stringify(marks)); } catch (e) {}
  _trPaintNewMsg(email, t);
  _trSetInitiateBadge(_trThreadCache);
}

function _trPaintNewMsg(email, t) {
  var el = document.getElementById('fcnm-' + emailToId(email || ''));
  if (!el) return;
  el.innerHTML = _trNeedsReply(email, t)
    ? '<span class="fc-new">\u25cf New message</span>' +
      '<button class="fc-mark-read" onclick="_trMarkRead(\'' + _trEsc(email) + '\')" ' +
        'data-tip="Instant.\nClears the flag.\nNothing is sent.\nComes back if they write again." data-tip-wrap>Mark read</button>'
    : '';
}

// Sent markers (user, 2026-12-07): once the first email / text has gone out,
// the card's top row says so. Read from the same thread the card already
// loads (Gmail + RPM-line texts), so nothing is stored. A text that came back
// undelivered or failed does not count.
function _trPaintSent(email, t) {
  var el = document.getElementById('fcsent-' + emailToId(email || ''));
  if (!el) return;
  var msgs = (t && t.messages) || [], em = false, tx = false;
  msgs.forEach(function (m) {
    if (!m.fromMe) return;
    if (m.sms) { if (!/^(undelivered|failed)$/.test(m.status || '')) tx = true; }
    else em = true;
  });
  // One plain word, no colour (user, 2026-12-07).
  el.innerHTML = (em || tx) ? '<span class="fc-sent">Contacted</span>' : '';
}

// The Initiate nav badge: how many people are waiting on a reply FROM HIM.
// Fetched once at portal load, so a reply is visible without opening the tab.
// This is a load-time fetch, not polling; the same call also renders the tab,
// so opening Initiate costs nothing extra.
var _trThreadsPrimed = null;

function _trSetInitiateBadge(threads) {
  var el = document.getElementById('initNavBadge');
  if (!el) return;
  var n = 0;
  Object.keys(threads || {}).forEach(function (em) {
    var t = threads[em];
    if (t && t.stage === 'initiate' && _trNeedsReply(em, t)) n++;
  });
  if (n > 0) { el.textContent = n; el.style.display = 'inline-block'; }
  else       { el.style.display = 'none'; }
  // Trial replies have no badge: the messages rack's TRIAL light reads this (user, 2026-11-14).
  _trTrialReplies = Object.keys(threads || {}).filter(function (em) {
    var t = threads[em];
    return t && t.stage === 'trial' && _trNeedsReply(em, t);
  }).length;
}
var _trTrialReplies = 0;

function refreshInitiateBadge() {
  var url = getScriptUrl();
  if (!url) return;
  fetch(url + '?action=getFirstContactThreads')
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!d.success || !d.threads) return;
      _trThreadsPrimed = d.threads;      // reused by the tab so it does not refetch
      _trSetInitiateBadge(d.threads);
    })
    .catch(function () {});
}

function _trLoadThreads(onDone) {
  var url = getScriptUrl();
  if (!url) return;
  fetch(url + '?action=getFirstContactThreads')
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!d.success || !d.threads) return;
      _trThreadCache = d.threads;
      _trThreadsKnown = true;
      _trSetInitiateBadge(d.threads);
      Object.keys(d.threads).forEach(function (email) {
        var box = document.getElementById('fcth-' + emailToId(email));
        if (!box) return;
        var t = d.threads[email];
        _trPaintNewMsg(email, t);
        _trPaintSent(email, t);
        if (!t.messages || !t.messages.length) { box.innerHTML = ''; return; }
        var id = emailToId(email);
        // The thread itself opens in its own window (_trThreadWin); the card
        // keeps only the one-line summary.
        box.innerHTML =
          '<div style="margin-top:10px;border-top:1px solid var(--border);padding-top:16px">' +
            _trBounceRow(t) +
            _trThreadSummary(id, t.messages) +
          '</div>';
      });
      _trConvSyncAll();   // Email/Text or Thread, now that we know
      if (onDone) onDone();
    })
    .catch(function () { /* leave the cards alone if Gmail is unreachable */ });
}

// A delivery failure is the one state that looks identical to "they just have
// not answered yet". Say it plainly, at the top of the thread.
function _trBounceRow(t) {
  if (!t || !t.bouncedOn) return '';
  return '<div style="border-left:2px solid var(--accent);padding:0 0 0 9px;margin-bottom:10px">' +
      '<div style="font-family:\'DM Mono\',monospace;font-size:11px;color:var(--accent)">' +
        '⚠ Mail to this address bounced on ' + inqEsc(t.bouncedOn) + '. Check the spelling.' +
      '</div>' +
    '</div>';
}

// them: their first name, so the header reads as the title of each message.
// The website's form email (Bandzoogle) opens the thread under their address,
// so it read as their first message: tracking links plus the form fields the
// card already shows. It collapses to one line.
function _trIsFormEmail(m) {
  var t = (m && m.text) || '';
  return !m.fromMe && (/New form submission for/i.test(t) || /bandzoogle\.com\/ls\/click/i.test(t));
}

// A Gmail reaction (their 🎸 on my email, user 2026-12-10) is a small tag on my
// email before it, like a tapback in Comms, not a bubble of its own. The backend
// marks it (m.reaction, RPM_Emails.js rpmGmailReaction_). With no email of mine
// before it, it stays a one-line note.
function _trTagReactions(list) {
  list.forEach(function (m) { m._rxTags = null; m._rxOn = false; });
  list.forEach(function (m, i) {
    if (!m.reaction) return;
    for (var j = i - 1; j >= 0; j--) {
      if (list[j].fromMe && !list[j].reaction) { (list[j]._rxTags = list[j]._rxTags || []).push(m.reaction); m._rxOn = true; return; }
    }
  });
}

function _trMsgRow(m, them) {
  if (m.reaction) return m._rxOn ? '' :
    '<div class="cm-stamp tr-stamp">' + inqEsc(m.date) + ' ' + inqEsc(m.time) + '</div>' +
    '<div class="cm-react-note">' + inqEsc(m.reaction) + ' Reacted to your email</div>';
  // Messages-style bubbles (user, 2026-11-20; were left-edged blocks): yours blue on the right, theirs grey on
  // the left, the time centred over each, "Email" or "Text" after it. Long emails show their first lines; Show all opens them.
  if (_trIsFormEmail(m)) return '<div class="cm-stamp tr-stamp">Form submitted · ' + inqEsc(m.date) + ' ' + inqEsc(m.time) + '</div>';
  var mine = !!m.fromMe;
  var kind = m.sms ? 'Text' + (mine && /^(undelivered|failed)$/.test(m.status || '') ? ' · Not delivered' : '') : 'Email';
  var text = String(m.text || '');
  var long = !m.sms && (text.length > 420 || text.split('\n').length > 12);
  return '<div class="cm-stamp tr-stamp">' + inqEsc(m.date) + ' ' + inqEsc(m.time) + (m.sms ? '' : '') + (kind !== 'Email' && kind !== 'Text' ? ' · ' + kind.replace(/^Text · /, '') : '') + '</div>' +
    // Emails: an outlined bubble with the Email tag inside (user, 2026-11-20); texts stay solid with the tail
    '<div class="cm-msg ' + (mine ? 'out' : 'in') + ' tr-bub' + (long ? ' tr-long' : '') + (m._rxTags ? ' cm-has-tag' : '') + '">' +   // emails and texts look alike: the section title says which
      '<div class="tr-bub-txt">' + inqEsc(text) + '</div>' +
      (m._rxTags ? '<span class="cm-tag">' + inqEsc(m._rxTags.join('')) + '</span>' : '') +
      (long ? '<button type="button" class="link-btn tr-more" onclick="var b=this.closest(\'.tr-bub\');b.classList.toggle(\'tr-open\');this.textContent=b.classList.contains(\'tr-open\')?\'Show less\':\'Show all\'">Show all</button>' : '') +
    '</div>';
}

function _trPhonePretty(raw) {
  var d = (raw || "").toString().replace(/\D/g, "");
  if (d.length === 11 && d.charAt(0) === "1") d = d.slice(1);
  if (d.length !== 10) return (raw || "").toString();
  return "(" + d.slice(0, 3) + ") " + d.slice(3, 6) + "-" + d.slice(6);
}

// Set a button's words without eating its icon: the iconed buttons are an
// <svg> plus a <span>, and textContent on the button itself would replace both
// with a bare string. Safe on plain buttons too - they have no span, so it
// falls back to the button.
function _trSetLabel(btn, msg) {
  if (!btn) return;
  (btn.querySelector("span") || btn).textContent = msg;
}

// The same, put back after a moment: the Copied confirmation.
function _trFlashLabel(btn, msg) {
  var el = btn.querySelector("span") || btn;
  var was = el.textContent;
  el.textContent = msg;
  setTimeout(function () { el.textContent = was; }, 1600);
}

function _trCopyPhone(btn, digits) {
  var done = function () { _trFlashLabel(btn, "Copied \u2713"); };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(digits).then(done, done);
  } else { done(); }
}


// ── The first-contact draft ──────────────────────────────────────────────────
// Lifted from the three he actually sent (Cathy Sep 1, Gene Sep 1, Daniyal
// Sep 2). Those were about 70% identical: the same thanks line, the same
// beginner line, the same overbooked paragraph word for word, the same price
// and details lines. He was retyping all of it, which is why the wording drifted
// between them ("reach your goal" / "achieve your goal").
//
// So the letter arrives written and he edits it like any email: add, cut,
// reorder. It is a starting point, not a form.
//
// Deliberately NO placeholder text anywhere. No [write here], no {TIMES}. A
// placeholder is a thing that gets sent by accident, which is exactly how a
// student once received an email containing the literal text {FORM LINK}. The
// slots are blank lines instead, and the cursor lands on the personal one.
function _trDraftHead(first) {
  return "Hi " + first + "!\n\n" +
         "Thanks for your inquiry. I can definitely help you reach your goal.\n";
}

function _trDraftTail() {
  var price = _trTrialRate
    ? "The trial lesson is $" + _trTrialRate + ", and the ongoing rates are on the site at redpickmusic.com/lessons."
    : "The trial lesson price and the ongoing rates are on the site at redpickmusic.com/lessons.";
  return "\nBeing a beginner is totally okay.\n\n" +
         "I have been overbooked since the beginning of this year, but finally some spots are about to open, " +
         "so your request came at a really good time. Spots fill up very quickly, so if you can make it, " +
         "let's have a trial lesson to meet and play.\n\n" +
         "Do you own a guitar?\n\n" +
         "Can you make any of these times for a trial lesson?\n\n" +
         "\n\n" +
         price + "\n\n" +
         "Once we set a time, you'll automatically receive an email with all the details: " +
         "the address, how to get in, parking and transit, rates, and payment options.\n\n" +
         "Looking forward to meeting you!";
}

// The first-contact email draft, shared by the old Compose window and the
// Thread window's first email (user, 2026-11-21).
function _trFirstDraft(email, first) {
  var body = _trDraftHead(first) + _trDraftTail();
  // The times picked for them in Available times go on the blank line under
  // the question, in date order (user, 2026-10-28).
  var offered = _trOffersFor(email).map(function (o) { return _trOfferLabel(o); });
  if (offered.length) body = body.replace(_TR_OFFER_Q + "\n\n\n", _TR_OFFER_Q + "\n\n" + offered.join("\n") + "\n");
  return body;
}

function _trOpenEmail(email) {
  var a = _trFindAccepted(email);
  if (!a) return;
  var first = (a.name || "").split(" ")[0];
  var head  = _trDraftHead(first);
  var body  = _trFirstDraft(email, first);

  var overlay = document.createElement("div");
  overlay.id = "trFcModal";
  overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;" +
                          "align-items:center;justify-content:center;padding:18px;overflow:auto";
  // The Trial step-window standard (2026-09-27): 460 wide, the icon under the
  // title, a title above every box, the action bright grey at the bottom right.
  function lbl(t, id) { return "<label class='field-label'" + (id ? " for='" + id + "'" : "") + ">" + t + "</label>"; }
  function ro(v) { return "<input class='rpm-field' readonly tabindex='-1' style='cursor:default' value=\"" + _msAttr(v) + "\">"; }
  overlay.innerHTML =
    "<div style='background:var(--surface);border:1px solid var(--border);border-radius:14px;max-width:460px;width:100%;padding:28px;box-sizing:border-box;max-height:92vh;overflow:auto'>" +
      // Same header as the lesson card modal: NAME in Bebas and accent, the
      // section after it in grey. One header shape for every panel that is
      // about one person, instead of this one inventing its own.
      "<div class='settings-title'>" +
        "<span>" + inqEsc(a.name || "") +
          "<span style='color:var(--muted);font-weight:400'> \u00b7 Compose</span></span>" +
        "<button class='settings-close' onclick='_trCloseEmail()'>✕</button>" +
      "</div>" +
      "<div style='margin:4px 0 18px'>" + EMAIL_WIN_ICON + "</div>" +
      // To as a plain line like the Reviews Email window (user, 2026-11-20; was a read-only box)
      // Trial window spacing (user, 2026-11-21): .tl-f sections 24 apart, label 10 to its box, buttons 32 below.
      "<div class='tl-f'><div class='td-mini-row rv-to-line'><span class='td-mini-t'>To:</span> <span class='td-wk-name'>" + inqEsc(email) + "</span></div></div>" +
      "<div class='tl-f'>" + lbl("Subject", "trFcSubject") +
        "<input id='trFcSubject' value='About Your Trial Lesson Request' class='rpm-field'></div>" +
      "<div class='tl-f'>" + lbl("Message", "trFcBody") +
      "<textarea id='trFcBody' rows='16' class='rpm-field'>" + inqEsc(body) + "</textarea></div>" +
      "<div id='trFcStatus' class='tl-msg' style='margin-top:12px'></div>" +
      // Preview dim, Send bright: the action is the one that stands out.
      // Not green: green in this portal means done. The span holds the words:
      // _trSetLabel writes it for Sending and Sent, so the plane survives.
      _tlActs(
        "<button class='link-btn' id='trFcPrevBtn' onclick='_trPreviewEmail()'>" + DETAILS_ICON + "<span>Preview</span></button>" +
        "<button class='link-btn bright' id='trFcSendBtn' onclick='_trSendEmail()'>" + SEND_ICON + "<span>Send</span></button>") +
      "<div id='trFcPreview'></div>" +
      // The text half moved to its own window (Text on the card, 2026-09-27).
    "</div>";
  overlay.addEventListener("click", function (ev) { if (ev.target === overlay) _trCloseEmail(); });
  document.body.appendChild(overlay);
  overlay._email = email;

  var ta = document.getElementById("trFcBody");
  if (ta) {
    ta.focus();
    // The blank line after the thanks line: the one part only he can write.
    var at = head.length;
    ta.setSelectionRange(at, at);
    ta.scrollTop = 0;
  }
}

function _trCloseEmail() {
  var m = document.getElementById("trFcModal");
  if (m) m.remove();
}

// ── Available times: offering trial times before the email ─────────────────
// (user, 2026-10-28) The button at the top of the Initiate tab opens two weeks
// of the teaching grid as small squares, with everyone in Initiate as name
// buttons above it. Pick a name, then the squares to offer them: Compose writes
// those times into their draft, and their card lists them, each one opening
// Book with that date and time. The same time can go to several people; he
// decides who gets it when the replies come. Offers lapse after 3 days
// (RPM_Offers.gs, "Offered Times" tab in the Inquiries sheet).
//
// A square is open when it is a teaching-grid slot (FC_GRID, fixedcal.js) that
// nobody holds as their regular slot (getFixedCalendar, pencilled trials
// included) and nothing is on the calendar then (getCalendarWeek). Dashed =
// the free half of a biweekly slot: biweekly only.
var _trOffers   = [];     // [{ email, name, date, time, until }] from getOffers
var _trAvEvents = null;   // calendar events, this week and next, for "taken"
var _trAvState  = null;   // { cells, mon, who } while the window is open
var _TR_OFFER_Q = "Can you make any of these times for a trial lesson?";
var _TR_AV_ROWS = [630, 690, 750, 810, 870, 930, 990, 1050, 1110, 1170, 1230];

function _trYmd(d) { return d.getFullYear() + "-" + _trPad(d.getMonth() + 1) + "-" + _trPad(d.getDate()); }
function _trMinOf(hhmm) { var p = hhmm.split(":"); return +p[0] * 60 + +p[1]; }
function _trHhmm(m) { return _trPad(Math.floor(m / 60)) + ":" + _trPad(m % 60); }
function _trShortTime(m) { var h = Math.floor(m / 60); return ((h % 12) || 12) + ":" + _trPad(m % 60); }

// "Thu Oct 29, 6:30 pm": the shape _trParseOfferedTimes reads back.
function _trOfferLabel(o) {
  var p = o.date.split("-"), d = new Date(+p[0], +p[1] - 1, +p[2]), m = _trMinOf(o.time), h = Math.floor(m / 60);
  return ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][d.getDay()] + " " +
         ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()] + " " +
         d.getDate() + ", " + _trShortTime(m) + (h < 12 ? " am" : " pm");
}

// Only people still in Initiate count; once booked they have left the tab.
function _trOffersFor(email) {
  email = (email || "").toLowerCase();
  return _trOffers.filter(function (o) { return o.email === email; })
                  .sort(function (x, y) { return (x.date + x.time) < (y.date + y.time) ? -1 : 1; });
}
function _trOffersLive() {
  var ems = {};
  _trAcceptedCache.forEach(function (a) { ems[(a.email || "").toLowerCase()] = true; });
  return _trOffers.filter(function (o) { return ems[o.email]; });
}

// Something on the calendar at that date and hour.
function _trAvBusy(date, m) {
  var hit = null;
  (_trAvEvents || []).some(function (e) {
    if (e.date === date && e.startMin < m + 60 && e.endMin > m) { hit = e; return true; }
    return false;
  });
  return hit;
}

function _trLoadOffers() {
  var url = getScriptUrl();
  if (!url) return;
  fetch(url + "?action=getOffers")
    .then(function (r) { return r.json(); })
    .then(function (d) { if (d && d.success) { _trOffers = d.offers || []; _trPaintOfferLines(); _trLoadAvEvents(); } })
    .catch(function () {});
}

function _trAvWeeks() {
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var mon = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (today.getDay() + 6) % 7);
  return { today: today, mon: mon };
}

function _trLoadAvEvents(done) {
  var url = getScriptUrl();
  if (!url) return;
  var w = _trAvWeeks();
  Promise.all([0, 7].map(function (n) {
    var d = new Date(w.mon.getFullYear(), w.mon.getMonth(), w.mon.getDate() + n);
    return fetch(url + "?action=getCalendarWeek&weekStart=" + _trYmd(d)).then(function (r) { return r.json(); });
  })).then(function (res) {
    if (!res.every(function (d) { return d && d.success; })) throw 0;
    _trAvEvents = [].concat.apply([], res.map(function (d) { return d.events || []; }));
    _trPaintOfferLines();
    if (done) done(true);
  }).catch(function () { if (done) done(false); });
}

// ── On the card: what they were offered ─────────────────────────────────────
function _trPaintOfferLines() {
  _trAcceptedCache.forEach(function (a) {
    var box = document.getElementById("fcof-" + emailToId(a.email || ""));
    if (!box) return;
    var list = _trOffersFor(a.email);
    if (!list.length) { box.innerHTML = ""; return; }
    box.innerHTML =
      "<div class='tr-offer-h'>Offered · until " + inqEsc(_trOfferUntil(list)) + "</div>" +
      "<div class='tr-offer-row'>" + list.map(function (o) {
        var lbl = _trOfferLabel(o);
        var ev  = _trAvBusy(o.date, _trMinOf(o.time));
        if (ev) return "<span class='tr-offer-chip taken' data-tip=\"" + _msAttr("Taken.\n" + (ev.title || "") + " is on the calendar then.") + "\">" + inqEsc(lbl) + "</span>";
        return "<button class='tr-offer-chip' onclick=\"_trBookOffered('" + _trEsc(a.email) + "','" + o.date + "','" + o.time + "')\" " +
                 "data-tip=\"Opens a window.\nBook, with this date and time.\">" + inqEsc(lbl) + "</button>";
      }).join("") + "</div>";
  });
}

function _trOfferUntil(list) {
  var u = list.map(function (o) { return o.until || ""; }).sort().pop() || "";
  var p = u.split("-");
  if (p.length !== 3) return "";
  var d = new Date(+p[0], +p[1] - 1, +p[2]);
  return ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()] + " " + d.getDate();
}

function _trBookOffered(email, date, time) {
  var a = _trFindAccepted(email);
  if (!a) return;
  _trBookAccepted(a.name, a.email);
  _trPickSlot(date, time, "tb");
}

// ── The window ──────────────────────────────────────────────────────────────
function _trAvOpen() {
  var url = getScriptUrl();
  if (!url) return;
  var first = _trAcceptedCache[0];
  _trAvState = { who: first ? (first.email || "").toLowerCase() : "" };

  var ov = document.createElement("div");
  ov.id = "trAvModal";
  ov.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;" +
                     "align-items:center;justify-content:center;padding:18px;overflow:auto";
  ov.innerHTML =
    "<div id='trAvWin' style='background:var(--surface);border:1px solid var(--border);border-radius:14px;max-width:600px;width:100%;padding:28px;box-sizing:border-box;max-height:92vh;overflow:auto'>" +
      "<div class='settings-title'><span>Available times</span>" +
        "<button class='settings-close' onclick='_trAvClose()'>✕</button></div>" +
      "<div style='margin:4px 0 18px'>" + _tlCalIcon() + "</div>" +
      "<div id='trAvBody' style='min-height:200px'></div>" +
    "</div>";
  ov.addEventListener("click", function (ev) { if (ev.target === ov) _trAvClose(); });
  document.body.appendChild(ov);
  rpmBusy(document.getElementById("trAvWin"), null, true, "Loading");

  // Fresh every time it opens: the calendar moves between emails.
  var fixed = fetch(url + "?action=getFixedCalendar").then(function (r) { return r.json(); });
  var offers = fetch(url + "?action=getOffers").then(function (r) { return r.json(); }).catch(function () { return null; });
  var events = new Promise(function (res) { _trLoadAvEvents(res); });
  Promise.all([fixed, offers, events]).then(function (r) {
    var win = document.getElementById("trAvWin");
    if (!win) return;
    rpmBusy(win, null, false);
    if (!r[0] || !r[0].success || !r[2]) { rpmFail(document.getElementById("trAvBody"), "Could not read the calendar", "left"); return; }
    if (r[1] && r[1].success) _trOffers = r[1].offers || [];
    _trAvState.cells = _fcCells(r[0].students || [], r[0].pencilled || []);
    _trAvPaint();
  }).catch(function () {
    var win = document.getElementById("trAvWin");
    if (win) { rpmBusy(win, null, false); rpmFail(document.getElementById("trAvBody"), "Could not read the calendar", "left"); }
  });
}

// Styles live here, not in styles.css, like fixedcal.js's: one place for the feature.
function _trAvStyle() {
  if (document.getElementById("trAvStyle")) return;
  var el = document.createElement("style");
  el.id = "trAvStyle";
  el.textContent =
    ".tr-av-names{display:flex;flex-wrap:wrap;gap:6px}" +
    ".tr-av-name{font-family:'DM Mono',monospace;font-size:11px;padding:5px 10px;border-radius:6px;cursor:pointer;" +
      "background:transparent;color:var(--muted);border:1px solid var(--border)}" +
    ".tr-av-name:hover:where(:not(.on)){color:var(--text)}" +
    ".tr-av-name.on{color:var(--t-bright,#fff);border-color:rgba(255,255,255,.6);background:rgba(255,255,255,.08)}" +
    ".tr-av-name .n{margin-left:6px;color:color-mix(in srgb, var(--accent2) 70%, transparent)}" +
    ".tr-av-key{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:14px;font-family:'DM Mono',monospace;font-size:10px;color:var(--muted)}" +
    ".tr-av-key .k{display:inline-block;width:12px;height:10px;border-radius:2px;margin-left:8px}" +
    ".tr-av-key .k:first-child{margin-left:0}" +
    ".tr-av-key .k.open{border:1px solid rgba(180,180,180,.45)}" +
    ".tr-av-key .k.bi{border:1px dashed rgba(180,180,180,.6)}" +
    ".tr-av-key .k.off{border:1px solid var(--accent2);background:color-mix(in srgb,var(--accent2) 22%,transparent)}" +
    ".tr-av-key .k.me{border:1px solid rgba(255,255,255,.7);background:rgba(255,255,255,.14)}" +
    ".tr-av-grid{display:grid;grid-template-columns:38px repeat(7,1fr);gap:3px;font-family:'DM Mono',monospace;" +
      "background:var(--panel);border:1px solid var(--border);border-radius:6px;padding:6px}" +
    ".tr-av-day{text-align:center;font-size:9px;letter-spacing:.5px;color:var(--muted);padding-bottom:3px}" +
    ".tr-av-day b{display:block;font-size:14px;font-weight:500;color:var(--text)}" +
    ".tr-av-day.past,.tr-av-day.past b{color:rgba(180,180,180,.25)}" +
    ".tr-av-time{font-size:9px;color:var(--muted);text-align:right;padding-right:4px;line-height:22px}" +
    ".tr-av-sq{height:22px;border-radius:3px;font-family:inherit;font-size:9px;line-height:20px;text-align:center;" +
      "overflow:hidden;white-space:nowrap;text-overflow:ellipsis;padding:0 2px;box-sizing:border-box;border:1px solid transparent}" +
    ".tr-av-sq.off{background:rgba(255,255,255,.015)}" +
    ".tr-av-sq.past{background:transparent}" +
    ".tr-av-sq.taken{background:rgba(255,255,255,.06);color:rgba(180,180,180,.45)}" +
    ".tr-av-sq.open{background:transparent;border-color:rgba(180,180,180,.45);color:var(--text);cursor:pointer}" +
    ".tr-av-sq.open.bi{border-style:dashed;border-color:rgba(180,180,180,.6)}" +
    ".tr-av-sq.open:hover{border-color:var(--text)}" +
    ".tr-av-sq.offered{border-color:var(--accent2);color:color-mix(in srgb, var(--accent2) 70%, transparent);background:color-mix(in srgb,var(--accent2) 18%,transparent)}" +
    ".tr-av-sq.mine{border-color:rgba(255,255,255,.75);color:#fff;background:rgba(255,255,255,.14)}" +
    ".tr-offer:empty{display:none}" +
    ".tr-offer{margin:12px 0 2px}" +
    ".tr-offer-h{font-family:'DM Mono',monospace;font-size:10px;letter-spacing:1px;color:var(--muted);text-transform:uppercase;margin-bottom:6px}" +
    ".tr-offer-row{display:flex;flex-wrap:wrap;gap:6px}" +
    ".tr-offer-chip{font-family:'DM Mono',monospace;font-size:11px;padding:4px 9px;border-radius:5px;background:transparent;" +
      "color:color-mix(in srgb, var(--accent2) 70%, transparent);border:1px solid color-mix(in srgb,var(--accent2) 60%,transparent);cursor:pointer}" +
    ".tr-offer-chip:hover:where(:not(.taken)){background:color-mix(in srgb,var(--accent2) 15%,transparent)}" +
    ".tr-offer-chip.taken{color:var(--muted);border-color:var(--border);text-decoration:line-through;cursor:default}";
  document.head.appendChild(el);
}

function _trAvClose() {
  var m = document.getElementById("trAvModal");
  if (m) m.remove();
  _trAvState = null;
  _trPaintOfferLines();
}

function _trAvPick(email) { if (_trAvState) { _trAvState.who = email; _trAvPaint(); } }

function _trAvPaint() {
  var body = document.getElementById("trAvBody");
  if (!body || !_trAvState) return;
  var st = _trAvState, w = _trAvWeeks(), live = _trOffersLive();
  var anchorA = new Date(2026, 8, 14);   // Week A Monday, as RPM_FixedCal.gs
  var DAYS = ["MON","TUE","WED","THU","FRI","SAT","SUN"];
  var whoName = "";

  var names = _trAcceptedCache.map(function (a) {
    var em = (a.email || "").toLowerCase(), on = em === st.who;
    if (on) whoName = (a.name || "").split(" ")[0];
    var n = _trOffersFor(em).length;
    return "<button class='tr-av-name" + (on ? " on" : "") + "' onclick=\"_trAvPick('" + _trEsc(em) + "')\">" +
             inqEsc(a.name || em) + (n ? "<span class='n'>" + n + "</span>" : "") + "</button>";
  }).join("");

  var html =
    "<label class='field-label'>Offer to</label>" +
    "<div class='tr-av-names'>" + (names || "<span style='color:var(--muted)'>Nobody in Initiate</span>") + "</div>" +
    "<div class='tr-av-key'><i class='k open'></i>Open <i class='k bi'></i>Biweekly only <i class='k off'></i>Offered " +
      "<i class='k me'></i>" + (whoName ? inqEsc(whoName) + "’s" : "Picked") + "</div>";

  ["This week", "Next week"].forEach(function (title, k) {
    var mon = new Date(w.mon.getFullYear(), w.mon.getMonth(), w.mon.getDate() + k * 7);
    var wk  = (Math.round((mon - anchorA) / 604800000) % 2 + 2) % 2 === 0 ? "A" : "B";
    html += "<label class='field-label' style='margin-top:18px'>" + title + "</label><div class='tr-av-grid'><div></div>";
    for (var i = 0; i < 7; i++) {
      var dd = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i);
      html += "<div class='tr-av-day" + (dd <= w.today ? " past" : "") + "'>" + DAYS[i] + "<b>" + dd.getDate() + "</b></div>";
    }
    _TR_AV_ROWS.forEach(function (m) {
      html += "<div class='tr-av-time'>" + _trShortTime(m) + "</div>";
      for (var i = 0; i < 7; i++) {
        var day = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i);
        html += _trAvSquare(day, i, m, wk, st, live, w.today);
      }
    });
    html += "</div>";
  });
  body.innerHTML = html;
}

function _trAvSquare(day, dIdx, m, wk, st, live, today) {
  var date = _trYmd(day), inGrid = (FC_GRID[dIdx] || []).indexOf(m) !== -1;
  var ev = _trAvBusy(date, m);
  var c  = st.cells[dIdx + "|" + m];
  var holder = c && (c.weekly[0] || c[wk][0]);
  var first = function (t) { return inqEsc(String(t || "").split(" ")[0]); };

  if (day <= today) return "<div class='tr-av-sq past'></div>";
  if (ev)     return "<div class='tr-av-sq taken' data-tip=\"" + _msAttr(ev.title || "") + "\">" + first(ev.title) + "</div>";
  if (!inGrid) return "<div class='tr-av-sq off'></div>";
  if (holder) return "<div class='tr-av-sq taken' data-tip=\"" + _msAttr(holder.name + (holder.pencil ? ", pencilled" : "")) + "\">" + first(holder.name) + "</div>";

  var bi = !!c;   // the other half of a biweekly pair is taken
  var here = live.filter(function (o) { return o.date === date && o.time === _trHhmm(m); });
  var mine = here.some(function (o) { return o.email === st.who; });
  var others = here.filter(function (o) { return o.email !== st.who; });
  var tip = (bi ? "Biweekly only, opposite " + (c.A[0] || c.B[0]).name + "." : "Open, weekly or biweekly.") +
            (here.length ? "\nOffered to " + here.map(function (o) { return o.name; }).join(", ") + "." : "") +
            (st.who ? (mine ? "\nClick to take it back." : "\nClick to offer.") : "");
  // Yours: a tick, plus how many others have it too. Someone else's: their name.
  var label = mine ? "\u2713" + (others.length ? " +" + others.length : "")
                   : (others.length ? first(others[0].name) + (others.length > 1 ? " +" + (others.length - 1) : "") : "");
  return "<button class='tr-av-sq open" + (bi ? " bi" : "") + (others.length ? " offered" : "") + (mine ? " mine" : "") + "' " +
           "data-tip=\"" + _msAttr(tip) + "\" onclick=\"_trAvToggle('" + date + "','" + _trHhmm(m) + "')\">" + label + "</button>";
}

// Saves at once; the square changes first and changes back if Google says no.
function _trAvToggle(date, time) {
  var st = _trAvState, url = getScriptUrl();
  if (!st || !st.who || !url) return;
  var a = _trFindAccepted(st.who) || {};
  var idx = -1;
  _trOffers.forEach(function (o, i) { if (o.email === st.who && o.date === date && o.time === time) idx = i; });
  var on = idx === -1, removed = null;
  if (on) {
    var u = new Date(); u.setDate(u.getDate() + 3);
    _trOffers.push({ email: st.who, name: a.name || st.who, date: date, time: time, until: _trYmd(u) });
  } else removed = _trOffers.splice(idx, 1)[0];
  _trAvPaint();
  fetch(url + "?action=setOffer&email=" + encodeURIComponent(st.who) + "&name=" + encodeURIComponent(a.name || "") +
        "&date=" + date + "&time=" + time + "&on=" + (on ? 1 : 0))
    .then(function (r) { return r.json(); })
    .then(function (d) { if (!d.success) throw d.message || ""; })
    .catch(function (msg) {
      if (on) _trOffers = _trOffers.filter(function (o) { return !(o.email === st.who && o.date === date && o.time === time); });
      else if (removed) _trOffers.push(removed);
      _trAvPaint();
      rpmToast("fail", "Unsuccessful", typeof msg === "string" && msg ? msg : "could not reach Google");
    });
}

// ── The Text window ─────────────────────────────────────────────────────────
// From Initiate on, the personal number is out of the picture (user,
// 2026-11-14): the text goes out from the RPM (Twilio) line, right here, and
// their answer comes back into the card's thread and the Initiate badge. It
// used to be Copy text + Open Messages + a contact card for the phone.
function _trOpenText(email) {
  var a = _trFindAccepted(email);
  if (!a) return;
  var first = (a.name || "").split(" ")[0];
  var phoneDigits = (a.phone || "").toString().replace(/\D/g, "");
  var phonePretty = _trPhonePretty(a.phone);
  // Texted before? Then a fresh box, not the first-contact line again.
  var t = (_trThreadCache || {})[email];
  var texted = !!(t && (t.messages || []).some(function (m) { return m.sms && m.fromMe; }));

  var overlay = document.createElement("div");
  overlay.id = "trTxModal";
  overlay.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;" +
                          "align-items:center;justify-content:center;padding:18px;overflow:auto";
  function lbl(t, id) { return "<label class='field-label'" + (id ? " for='" + id + "'" : "") + ">" + t + "</label>"; }
  function ro(v) { return "<input class='rpm-field' readonly tabindex='-1' style='cursor:default' value=\"" + _msAttr(v) + "\">"; }
  overlay.innerHTML =
    "<div id='trTxWin' style='background:var(--surface);border:1px solid var(--border);border-radius:14px;max-width:460px;width:100%;padding:28px;box-sizing:border-box;max-height:92vh;overflow:auto'>" +
      "<div class='settings-title'>" +
        "<span>" + inqEsc(a.name || "") +
          "<span style='color:var(--muted);font-weight:400'> · Text</span></span>" +
        "<button class='settings-close' onclick='_trCloseText()'>✕</button>" +
      "</div>" +
      "<div style='margin:4px 0 18px'>" + TEXT_WIN_ICON + "</div>" +
      // To as a plain line like the other Text windows (user, 2026-11-20; was a read-only Phone box)
      // Trial window spacing (user, 2026-11-21)
      "<div class='tl-f'><div class='td-mini-row rv-to-line'><span class='td-mini-t'>To:</span> <span class='td-wk-name'>" + inqEsc(phonePretty || "No phone number on file") + "</span></div></div>" +
      (phoneDigits
        ? "<div class='tl-f'>" + lbl("Message", "trFcSms") +
          "<textarea id='trFcSms' rows='4' class='rpm-field'>" + inqEsc(texted ? "" : _trSmsText(first)) + "</textarea></div>" +
          "<div id='trTxStatus' class='tl-msg' style='margin-top:12px'></div>" +
          _tlActs("<button class='link-btn bright' id='trTxBtn' onclick='_trSendText()'>" + SEND_ICON + "<span>Send</span></button>")   // the other Text windows' Send (user, 2026-11-20; was blue with the text icon)
        : "") +
    "</div>";
  overlay.addEventListener("click", function (ev) { if (ev.target === overlay && !overlay._busy) _trCloseText(); });
  document.body.appendChild(overlay);
  overlay._card = a;
  var ta = document.getElementById("trFcSms");
  if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
}

function _trCloseText() {
  var m = document.getElementById("trTxModal");
  if (m && !m._busy) m.remove();
}

// Texts stay plain characters (GSM-7): curly quotes and long dashes would
// double the cost of every piece.
function _trSmsPlain(s) {
  return String(s || "").replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-").replace(/\u2026/g, "...").replace(/[\u200B-\u200D\uFEFF]/g, "");
}

// One sender for the Text window and the thread window's Text button:
// sendCommsReply texts from the RPM line and saves it in the Comms Inbox, which
// is where the card's thread reads it back from.
function _trTextSend(to, body, btn, st, win, ov, onSent) {
  var url = getScriptUrl();
  if (!url) return;
  body = _trSmsPlain(body);
  if (!body.trim()) { rpmHalf(st, "Write something first"); return; }
  var label = btn.textContent;
  st.innerHTML = "";
  btn.disabled = true; _trSetLabel(btn, "Sending…");
  rpmBusy(win, btn, true); ov._busy = true;
  fetch(url + "?action=sendCommsReply&to=" + encodeURIComponent(to) + "&body=" + encodeURIComponent(body))
    .then(function (r) { return r.json(); })
    .then(function (d) {
      rpmBusy(win, btn, false); ov._busy = false;
      if (!d.success) { btn.disabled = false; _trSetLabel(btn, label); rpmFail(st, d.message || ""); return; }
      _trSetLabel(btn, "Sent ✓");
      onSent();
    })
    .catch(function () {
      rpmBusy(win, btn, false); ov._busy = false;
      btn.disabled = false; _trSetLabel(btn, label);
      rpmFail(st, "No answer from Google. It may have gone out: check Comms before sending again.");
    });
}

function _trSendText() {
  var ov = document.getElementById("trTxModal");
  if (!ov) return;
  var a = ov._card || {};
  var d = (a.phone || "").toString().replace(/\D/g, "");
  if (d.length > 10) d = d.slice(-10);
  _trTextSend("+1" + d, (document.getElementById("trFcSms") || {}).value || "",
    document.getElementById("trTxBtn"), document.getElementById("trTxStatus"),
    document.getElementById("trTxWin"), ov,
    function () {
      // The card's thread picks the text up; the window closes a moment later.
      _trRefreshThreads();
      setTimeout(function () { ov._busy = false; _trCloseText(); }, 900);
    });
}

// Render exactly what will be sent (logo shown as a placeholder — the real one
// is a cid: attachment that only resolves inside the email itself).
function _trPreviewEmail() {
  _trRenderPreview((document.getElementById("trFcBody") || {}).value || "", "trFcPreview");
}

// Shared by every composer that sends the house email (Initiate here, and the
// Inquiries Maybe / No popup): renders body in the real shell into boxId.
function _trRenderPreview(body, boxId) {
  var url = getScriptUrl();
  var box = document.getElementById(boxId);
  if (!url || !box) return;
  box.innerHTML = "<div class='empty-state rpm-loading'>Loading</div>";   // the portal's rolling LOADING (user, 2026-11-23; was a plain "Rendering…")
  fetch(url + "?action=previewFirstContact&body=" + encodeURIComponent(body))
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!d.success) { rpmFail(box, d.message || "Could not render", "left"); return; }
      // The logo is a cid: attachment that only resolves inside the real
      // email; the preview shows the portal's own copy of it, like the Log
      // window does (user, 2026-10-26; was a dashed LOGO box).
      var html = d.html.replace(/cid:logo/g, new URL('img/email-logo.png', location.href).href);
      box.innerHTML =
        // 20 above and below the buttons, so they sit centred between the
        // box you typed in and the paper it becomes.
        "<div style='margin-top:20px'>" +
          // Same face and metrics as the box you typed it in, so the preview
          // is the same text on paper rather than a different setting.
          //
          // Paper, but dimmed: a white card in a portal this dark is a jolt
          // every time it opens. #d9d5ce still reads as light-on-dark - which
          // is what the recipient will see - without the glare.
          "<div class='fc-preview' style='position:relative;background:#d9d5ce;color:#1b1b1b;border:1px solid var(--border);border-radius:10px;padding:22px;" +
              "font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6'>" + html +
            // The portal's own close icon, painted dark for the paper.
            // No data-tip: the tooltip draws in ::before, which is where
            // .settings-close paints its icon.
            "<button class='settings-close fc-preview-x' aria-label='Close preview' " +
              "onclick='document.getElementById(\"" + boxId + "\").innerHTML=\"\"'>✕</button>" +
          "</div>" +
          // Closes from the bottom, where you are once you have read it - the
          // same quiet Hide as an opened email thread.
          "<button class='tr-open-btn small' style='margin-top:10px' " +
            "onclick='document.getElementById(\"" + boxId + "\").innerHTML=\"\"'>Hide \u25b4</button>" +
        "</div>";
    })
    .catch(function () { rpmFail(box, "could not reach Google", "left"); });
}

function _trSendEmail() {
  var overlay = document.getElementById("trFcModal");
  var url = getScriptUrl();
  if (!overlay || !url) return;
  var email   = overlay._email;
  var subject = (document.getElementById("trFcSubject") || {}).value || "";
  var body    = (document.getElementById("trFcBody") || {}).value || "";
  var st      = document.getElementById("trFcStatus");
  var btn     = document.getElementById("trFcSendBtn");

  if (!body.trim()) { rpmHalf(st, "Write something first"); return; }
  // The window dims; the button's dots say it is sending. No line.
  if (st) st.innerHTML = "";
  if (btn) { btn.disabled = true; _trSetLabel(btn, "Sending…"); }
  var win = overlay.firstElementChild;
  rpmBusy(win, btn, true);

  // col so the "Email Sent" stamp lands on THIS inquiry, not the first column
  // that happens to share the address.
  var card = _trFindAccepted(email);
  fetch(url + "?action=sendFirstContact" +
        "&email="   + encodeURIComponent(email) +
        "&col="     + encodeURIComponent((card && card.col) || "") +
        "&subject=" + encodeURIComponent(subject) +
        "&body="    + encodeURIComponent(body))
    .then(function (r) { return r.json(); })
    .then(function (d) {
      rpmBusy(win, btn, false);
      if (!d.success) {
        if (btn) { btn.disabled = false; _trSetLabel(btn, "Send"); }
        rpmFail(st, d.message || "");
        return;
      }
      // Success says nothing: the button reads Sent ✓.
      if (btn) _trSetLabel(btn, "Sent ✓");
      _trLoadAccepted();
    })
    .catch(function () {
      rpmBusy(win, btn, false);
      if (btn) { btn.disabled = false; _trSetLabel(btn, "Send"); }
      rpmFail(st, "No answer from Google. It may have gone out: check Sent mail before sending again.");
    });
}

// The booking half is hidden until it is wanted.
function _trShowBookArea(scroll) {
  var area = document.getElementById('trBookArea');
  var tog  = document.getElementById('trBookToggle');
  if (!area) return;
  area.style.display = '';
  if (tog) tog.style.display = 'none';
  var sb = document.getElementById('trOfferedSlots');
  if (sb && scroll) sb.innerHTML = '';   // opened manually: no card, no offers
  if (scroll) {
    var f = document.getElementById('trFirst');
    if (f) f.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

// ── Booking an accepted inquiry: its own window ─────────────────────────────
// Booking someone who already inquired used to unfold the manual form further
// down the tab, prefill four boxes with what the card already said, and leave
// you to scroll and read a status line telling you what to do next. The card
// already knows who they are; the only open question is when. So it opens the
// same kind of window as Pick a time: the name in the title, one picker, one
// button that says exactly what it will do.
// The fields _trBook needs ride along as hidden inputs under the "tb" prefix,
// so the booking call itself is unchanged.
var _trBookWin = null;   // { name, email, busy }

function _trBookAccepted(name, email) {
  var parts = (name || '').split(' ');
  var last  = parts.length > 1 ? parts.pop() : '';
  var first = parts.join(' ');
  _trBookWin = { name: name || '', email: email || '', first: first, last: last, busy: false };

  var ov = document.getElementById('tbOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.className = 'settings-overlay';
    ov.id = 'tbOverlay';
    // 460, the width every Trial step window shares (2026-09-25, was 380).
    ov.innerHTML = '<div class="settings-modal" id="tbModal" style="max-width:460px"></div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) _trBookWinClose(); });
    document.body.appendChild(ov);
  }
  ov.classList.add('open');

  var def = _trDtDefault();
  document.getElementById('tbModal').innerHTML =
    '<div class="settings-title"><span>' + inqEsc(name || '') +
      '<span class="win-sub"> · Book a trial</span></span>' +
      '<button class="settings-close" onclick="_trBookWinClose()">✕</button></div>' +
    '<input type="hidden" id="tbFirst" value="' + _trEsc(first) + '">' +
    '<input type="hidden" id="tbLast" value="' + _trEsc(last) + '">' +
    '<input type="hidden" id="tbEmail" value="' + _trEsc(email || '') + '">' +
    '<input type="hidden" id="tbPhone" value="">' +
    _tlCalIcon() +
    '<div id="tbOfferedSlots" style="margin-bottom:10px"></div>' +
    // The label is a sentence the picker finishes, so the button underneath
    // does not have to say the date a third time - the title already has the
    // name, this line has the when, and Book trial is just the verb. It needs
    // room to read as a sentence rather than a caption stuck to the row.
    // Left, like Pick a time (2026-09-25, was centered).
    // Titled like Book a trial manually (2026-09-27).
    '<div class="field-label">Trial</div>' +
    '<div>' + _trDtHtml('tb') + '</div>' +   // Trial window spacing (user, 2026-11-21)
    '<div id="tbStatus" class="tl-msg" style="margin-top:12px"></div>' +
    // Bottom right, where every other window in the portal puts the button
    // that ends it. Just "Book": the title says a trial, the line above says
    // when, so the verb is the only word left to add.
    // Green, the same .go as Save, because the footer slot is shared between
    // buttons that commit and buttons that only close. Plain down there reads
    // as Done - the harmless way out every other window trains you to click -
    // and this one creates a calendar event and mails the student.
    // The ✕ in the corner is the way out (2026-09-25, was a Cancel here):
    // the footer holds only the action.
    '<div class="tl-acts" style="display:flex;justify-content:flex-end;gap:8px">' +
      // Trying (2026-09-24): the card's Book face (bright grey + calendar)
      // instead of green, and keyboard-only: Enter on the date/time lands
      // here, Enter again books.
      '<button class="link-btn bright" id="tbBookBtn" ' +
        'onclick="_trBook(\'tb\')" data-tip="Instant.\nCreates the calendar event.\nEmails them the confirmation." data-tip-wrap data-tip-left>' + _TR_TB_BOOK_LABEL + '</button>' +
    '</div>';

  _trRenderOfferedSlots(email, 'tb');
}

var _TR_TB_BOOK_LABEL = CALENDAR_ICON + '<span>Book</span>';

function _trBookWinClose() {
  if (_trBookWin && _trBookWin.busy) return;   // never close mid-send
  var ov = document.getElementById('tbOverlay');
  if (ov) ov.classList.remove('open');
  _trBookWin = null;
}

// The button reads Book and stays that way; the date it will use is the one in
// the sentence above it, which is the only place that has to be right.
function _trBookWinPaint() {
  var btn = document.getElementById('tbBookBtn');
  if (!btn || btn.disabled) return;
  btn.innerHTML = _TR_TB_BOOK_LABEL;
}

// ── Door 1: manual booking form ──────────────────────────────────────────────
function _trManualFormHtml(p) {
  p = p || 'tr';
  function inp(id, ph, type) {
    return '<input id="' + id + '" type="' + (type || 'text') + '" placeholder="' + ph + '" class="rpm-field">';
  }
  return '<div class="section-label" style="margin-bottom:10px">Book a trial</div>' +
    '<div style="display:flex;flex-direction:column;gap:8px;margin-bottom:10px">' +
      // Booked from a card, the name and email are already known - the card is
      // where they came from. Four boxes asking for them again is four chances
      // to typo something that was right. They collapse to one line, with Edit
      // for the rare case the inquiry had the address wrong.
      '<div id="' + p + 'Who" style="display:none"></div>' +
      '<div id="' + p + 'Ident" style="display:flex;flex-direction:column;gap:8px">' +
        '<div style="display:flex;gap:8px">' +
          '<span style="flex:1">' + inp(p + 'First', 'First') + '</span>' +
          '<span style="flex:1">' + inp(p + 'Last', 'Last') + '</span>' +
        '</div>' +
        inp(p + 'Email', 'Email', 'email') +
        inp(p + 'Phone', 'Phone', 'tel') +
      '</div>' +
      '<div id="' + p + 'OfferedSlots"></div>' +
      _trDtHtml(p) +
    '</div>' +
    '<button class="db-mini-btn" id="' + p + 'BookBtn" onclick="_trBook(\'' + p + '\')" ' +
      'style="min-width:120px;text-align:left;' + _TR_CAPS + ';font-size:9px;padding:5px 10px;color:var(--btn-main);' +
      'background:transparent;border-color:color-mix(in srgb, var(--muted) 80%, transparent)">＋ Book trial</button>';
}

function _trBook(p) {
  p = p || 'tr';
  var url = getScriptUrl();
  var first = _trVal(p + 'First'), middle = _trVal(p + 'Middle'), last = _trVal(p + 'Last');
  var email = _trVal(p + 'Email'), date = _trVal(p + 'Date'), time = _trVal(p + 'Time');
  var phone = _trVal(p + 'Phone');
  // All four are required. Without an email the calendar event has no guest,
  // so Secretary sends no confirmation and they arrive knowing nothing.
  // Typos to fix, not failed saves: amber, saying what is missing.
  var stEl = p + 'Status';
  if (!first)                    { rpmHalf(stEl, 'First name missing'); return; }
  if (!email)                    { rpmHalf(stEl, 'Email missing', 'Without it they never get the confirmation.'); return; }
  if (email.indexOf('@') === -1) { rpmHalf(stEl, 'Not an email address'); return; }
  if (!date || !time)            { rpmHalf(stEl, 'Pick a date and time'); return; }
  var stBox = document.getElementById(stEl); if (stBox) stBox.innerHTML = '';
  var btn = document.getElementById(p + 'BookBtn');
  if (p === 'tb') {
    // The card's window: the whole window dims, Book too, and BOOKING sits mid-window (2026-10-23).
    if (btn) { btn.disabled = true; btn.style.cursor = 'wait'; btn.textContent = 'Creating event…'; }
    rpmBusy(document.getElementById('tbModal'), btn, true, 'Booking');
  } else if (btn) {
    btn.disabled = true; btn.style.cursor = 'wait'; btn.textContent = 'Booking…';
    if (p === 'ts') rpmBusy(document.getElementById('tsModal'), btn, true);
  }
  if (p === 'tb' && _trBookWin) _trBookWin.busy = true;   // Done and ✕ are dead until it lands
  if (p === 'ts') _tsBusy = true;
  // Nothing is written while it books: the button shows Booking + dots.
  var qs = 'action=bookTrialManual' +
    '&first=' + encodeURIComponent(first) + '&middle=' + encodeURIComponent(middle) +
    '&last=' + encodeURIComponent(last) + '&email=' + encodeURIComponent(email) +
    '&phone=' + encodeURIComponent(phone) +
    '&date=' + encodeURIComponent(date) + '&time=' + encodeURIComponent(time);
  fetch(url + '?' + qs)
    .then(function (r) { return r.json(); })
    .then(function (d) {
      _trRestoreBook(p);
      if (!d.success) { rpmFail(stEl, d.message || ''); return; }
      // Success says nothing: the window closes and the card moves to Trial.
      if (p === 'tb') {
        // The window's whole job is done; say so on the tab behind it, where
        // the card that started this is about to disappear.
        if (_trBookWin) _trBookWin.busy = false;
        _trBookWinClose();
        _trLoadAccepted();
        return;
      }
      if (p === 'ts') {
        // The new card lands on the tab behind the window.
        _tsBusy = false;
        _tsClose();
        initTrialStageTab();
        return;
      }
      ['First','Middle','Last','Email','Phone','Date','Time'].forEach(function (f) { var el = document.getElementById(p + f); if (el) el.value = ''; });
      _trDtShow(p);
      var sb = document.getElementById(p + 'OfferedSlots'); if (sb) sb.innerHTML = '';
      if (p === 'tr') _trLoadAccepted(); else initTrialStageTab();
    })
    .catch(function () { _trRestoreBook(p); rpmFail(stEl, 'No answer from Google. It may have gone through: check the calendar before booking again.'); });
}

function _trRestoreBook(p) {
  p = p || 'tr';
  if (p === 'tb' && _trBookWin) _trBookWin.busy = false;
  if (p === 'tb') rpmBusy(document.getElementById('tbModal'), null, false);
  if (p === 'ts') _tsBusy = false;
  var btn = document.getElementById(p + 'BookBtn');
  if (!btn) return;
  if (p === 'ts') rpmBusy(document.getElementById('tsModal'), btn, false);
  btn.disabled = false; btn.style.opacity = ''; btn.style.cursor = 'pointer';
  if (p === 'tb') _trBookWinPaint();
  else if (p === 'ts') btn.textContent = 'Book';
  else btn.textContent = '＋ Book trial';
}

// ── Trial date/time picker ──────────────────────────────────────────────────
// The portal's one picker (rpmDtpHtml, core/utils.js): a date box and a time
// box, chevrons above and below, a day or 15 minutes a step. The values live in
// hidden inputs p+'Date' (yyyy-MM-dd) and p+'Time' (HH:mm), so _trBook,
// _trPickSlot and the reset keep reading/writing them as before. A blank value
// shows as tomorrow at 5:00 PM. The windows (tb, ts) take the keys as they
// open; in tb, Enter lands on Book and a second Enter books.
function _trDtDefault() {
  var d = new Date(); d.setDate(d.getDate() + 1);
  return { date: rpmDtpYmd(d), time: '17:00' };
}

function _trDtHtml(p) {
  var def = _trDtDefault();
  return rpmDtpHtml(p, {
    date: def.date, time: def.time, keys: p === 'tb' || p === 'ts', step: 15,   // the only picker on quarter hours (user, 2026-10-29)
    onChange: function () { if (p === 'tb') _trBookWinPaint(); },
    onEnter: p === 'tb' ? function () {
      var bk = document.getElementById('tbBookBtn');
      if (bk && !bk.disabled) bk.focus();
    } : null
  });
}

// Fill blanks with the default and redraw both labels.
function _trDtShow(p) {
  var v = rpmDtpGet(p), def = _trDtDefault();
  rpmDtpSet(p, rpmDtpParse(v.date) ? v.date : def.date, /^\d{1,2}:\d{2}$/.test(v.time) ? v.time : def.time);
  if (p === 'tb') _trBookWinPaint();
}

// ── helpers ──────────────────────────────────────────────────────────────────
function _trVal(id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; }
function _trStatus(msg, color, p) {
  var st = document.getElementById((p || 'tr') + 'Status');
  if (!st) return;
  st.innerHTML = msg ? '<div style="background:var(--surface2);border:1px solid var(--border);border-left:3px solid ' +
    (color || 'var(--muted)') + ';border-radius:8px;padding:10px 14px;margin-top:10px;' +
    'font-family:\'DM Mono\',monospace;font-size:12px;color:var(--text)">' + msg + '</div>' : '';
}
function _trEsc(s) {
  return (s || '').toString().replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');
}


// ─── TRIAL STAGE TAB ─────────────────────────────────────────────────────────
// Booked, and not yet a student. Same card and same conversation as Initiate,
// carried across untouched; only the booked slot is added. Nothing is copied,
// the card is rebuilt from the same inquiry archive and the thread is read from
// Gmail, so there is no second copy of anything to drift.
var _trStageCache = [];
var _trStageLoaded = false;   // has the booked list arrived yet?

function initTrialStageTab() {
  var url = getScriptUrl();
  var body = document.getElementById('trialStageBody');
  if (!body) return;
  // Title plate (Payments inside it): screws and the title icon (user, 2026-11-16)
  var top = document.getElementById('trTop');
  if (top && typeof TD_BOLTS === 'string' && !top.querySelector(':scope > .td-bolt')) top.insertAdjacentHTML('afterbegin', TD_BOLTS);
  var ic = document.getElementById('trIcon');
  if (ic && !ic.innerHTML) ic.innerHTML = CHECKLIST_ICON.replace(/class="[^"]*"/, 'class="win-icon"');
  // Documents: the same link rows as the step windows. Terms + Dropbox open the
  // Drive PDF; the form opens in the pop-up (_tlFormOpen) like Send Terms' Form.
  var docs = document.getElementById('trDocs');
  if (docs && !docs.innerHTML) {
    var row = function (label, attrs) { return '<a class="tl-doc" ' + attrs + '><span>' + label + '</span>' + OPEN_OUT_ICON + '</a>'; };
    docs.innerHTML = '<div class="tl-docs">' +
      row('Terms & Conditions', 'href="' + _TL_LINKS.terms + '" target="_blank" rel="noopener"') +
      row('Dropbox Instructions', 'href="' + DB_PDF_LINK + '" target="_blank" rel="noopener"') +
      row('Acknowledgment Form', 'href="#" onclick="_tlFormOpen();return false"') +   // order: Terms, Dropbox, Form (user, 2026-11-21)
    '</div>';
  }
  if (!url) { body.innerHTML = _trPlate('<div class="empty-state">Set your Apps Script URL in settings first.</div>'); return; }
  body.innerHTML = _trPlate('<div class="section-label">Booked</div><div class="empty-state rpm-loading">Loading</div>');

  // Payments go first and run in parallel. Reading the booked list means
  // reading the inquiry archive and the calendar, which is slow, and the
  // payments are the thing to see before clicking on anyone.
  _trLoadPayments();

  fetch(url + '?action=getTrialStage')
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!d.success) { body.innerHTML = _trPlate('<div class="empty-state">⚠ ' + (d.message || 'Could not load') + '</div>'); return; }
      _trStageCache = d.booked || [];
      _trStageLoaded = true;
      // The payments list is already on screen by now, drawn without matches.
      // Now that we know who is booked, redraw just those notes.
      _trPayRender();
      // The opener goes first, not last. Booking by hand is something you
      // arrive at the tab already meaning to do; it should not be behind a
      // scroll past every trial in progress.
      if (!_trStageCache.length) { body.innerHTML = _trStageNoneHtml(); return; }
      body.innerHTML = _trStageCache.map(function (a) { return _trPlate(_trStageCard(a), 'tr-card-plate rpm-card-plate'); }).join('');
      _trPaintPaid();
      _trLoadStageThreads();
    })
    .catch(function () { body.innerHTML = _trPlate('<div class="empty-state">❌ Could not load.</div>'); });
}

// One screwed plate (the Lessons student page's box look); each booked trial gets its own (user, 2026-11-16).
function _trPlate(inner, cls) {
  return '<div class="td-wk-box tr-box' + (cls ? ' ' + cls : '') + '">' + (typeof TD_BOLTS === 'string' ? TD_BOLTS : '') + inner + '</div>';
}
function _trStageNoneHtml() { return _trPlate('<div class="section-label">Booked</div><div class="empty-state">None</div>'); }

function _trStageCard(a) {
  var when = a.trialDateLabel || '';
  return '<div class="inq-dcard accepted" id="trcard-' + emailToId(a.email || '') + '">' +
      '<div class="inq-name-line"><span class="inq-name">' + inqEsc(a.name || '—') + '</span></div>' +
      // "TRIAL - Sun, Sep 13 - 11:15 AM" on its own line, then a divider.
      (when
        ? '<div style="font-family:\'DM Mono\',monospace;font-size:11px;letter-spacing:0.3px;margin-top:4px;color:color-mix(in srgb, var(--accent2) 70%, transparent)">' +   // amber: coming up = needs your eye; green means done (user, 2026-11-17)
            'TRIAL ON - ' + inqEsc(when.replace(/^(\w{3})\s+/, '$1, ').replace(/\s+·\s+/, ', ')) +
          '</div>'
        : '') +
      '<hr class="divider" style="margin:18px 0 0">' +
      '<div id="trpaid-' + emailToId(a.email || '') + '"></div>' +
      _trStepsHtml(a) +
      '<hr class="divider" style="margin:0 0 20px">' +
      '<div class="inq-fields">' + inqCardFieldsHtml(a) + '</div>' +
      '<div class="fc-thread" id="fcth-' + emailToId(a.email || '') + '"></div>' +
      _trActionsHtml(a) +
    '</div>';
}

// ── The checklist ────────────────────────────────────────────────────────────
// Two lists of step buttons at the top of each card. Each opens its own small
// window; a done step just gets a check mark. Make student (red, bottom of the
// card) only works once the six decision steps on the left AND Log lesson are done.
//   Left, the decision:
//   Info        Save pressed in the Info window (boxes may stay empty)
//   Dropbox     folder created + shared with their Dropbox email
//   Frequency   Weekly / Biweekly
//   Pick a time the first regular lesson, date + time, in the future
//   Payment     ticks when the trial payment is found (or Paid on the row); window shows it
//   Terms       the button ticks once they are sent, but Make student still
//               waits for the acknowledgment form to come back
//   Right, the lesson itself:
//   Log lesson  typed or dictated (REQUIRED for Make student)
//   Send HW     drop files into their Dropbox folder (never required)
// Everything is read from and saved to the Trial Lessons row.
// Backend: getTrialRecord / saveTrialRecord (RPM_TrialSheet.gs),
// trialDropbox / previewTrialTerms / sendTrialTerms (RPM_TrialLesson.gs).
var _TR_INFO = [
  { key: 'city',         label: 'City' },
  { key: 'schoolJob',    label: 'School / Job' },
  { key: 'guitar',       label: 'Guitar' },
  { key: 'availability', label: 'Availability', multi: true },
  { key: 'goals',        label: 'Goals / Styles', multi: true }   // one box; saves to the Goals column
];

// Left: the path to a decision (all needed for Make student).
// Right: the lesson itself. Log lesson is required; Send HW never is.
var _TR_STEPS = [
  { key: 'info',  label: 'Info' },
  { key: 'dbx',   label: 'Dropbox' },
  { key: 'freq',  label: 'Frequency' },
  { key: 'time',  label: 'Pick a time' },
  { key: 'pay',   label: 'Payment' },                   // trial payment; the window shows what was found
  { key: 'terms', label: 'Send Terms' },               // email 1: Terms & Conditions + form
  // 'Send Documents' (email 2) removed 2026-11-12: the Dropbox step sends the
  // Dropbox Instructions itself, and the welcome text covers the phone line.
  { key: 'log',   label: 'Log lesson', lesson: true, required: true },
  { key: 'hw',    label: 'Send HW',    lesson: true, required: true }
];
// From 2026-10-23 Log lesson is the regular Log lesson window (Lesson + HW,
// then Materials, then the Trial Recap email; no Schedule). Since 2026-11-11 the
// email is part of step 8, not its own step 9: it was the same window anyway.
// A trial logged the old way (Lesson Log, no HW Log) keeps Log lesson + Send HW.
var _TR_LESSON_NEW = [
  { key: 'log',   label: 'Log lesson', lesson: true, required: true }
];
function _trOldLog(s) { s = s || {}; return _trFilled(s.whatWeDid) && !_trFilled(s.hwLog); }
function _trSteps(a) {
  if (_trOldLog(a && a.lesson)) return _TR_STEPS;
  return _TR_STEPS.filter(function (x) { return !x.lesson; }).concat(_TR_LESSON_NEW);
}

function _trFilled(v) { return !!String(v == null ? '' : v).trim(); }

// "2026-09-20 14:30" → Date, or null.
function _trFirstLessonDate(v) {
  var m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})$/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
}

function _trFirstLessonLabel(v) {
  var d = _trFirstLessonDate(v);
  if (!d) return '';
  var h = d.getHours(), mi = d.getMinutes();
  return _MS_DAYS[d.getDay()] + ', ' + _MS_MONTHS[d.getMonth()] + ' ' + d.getDate() +
         ' at ' + ((h % 12) || 12) + ':' + _msPad(mi) + (h < 12 ? ' AM' : ' PM');
}

// { info, dbx, log, freq, time, terms: true/false, termsBack, termsSent, ready, missing[] }
// terms is the GATE: form back, nothing less. termsSent only brightens the
// step button, so a sent-but-not-returned form still blocks Make student.
function _trStepState(a) {
  var s = a.lesson || {};
  var st = {
    info:  s.infoDone === true || String(s.infoDone || '').toUpperCase() === 'TRUE',
    dbx:   !!s.dropboxMade,
    log:   _trFilled(s.whatWeDid),
    hw:    s.hwSent === true || String(s.hwSent || '').toUpperCase() === 'TRUE',
    mail:  String(s.recap || '').trim() === 'Sent',
    freq:  /^(weekly|biweekly)$/i.test(String(s.frequency || '').trim()),
    time:  (function () { var d = _trFirstLessonDate(s.firstLesson); return !!d && d > new Date(); })(),
    pay:   s.paid === true || String(s.paid || '').toUpperCase() === 'TRUE' || !!_trTrialPayFor(a.email),
    terms: !!s.termsSent,
    back:  !!s.termsBack,
    termsBack: !!s.termsBack,
    termsSent: !!s.termsSent,
    setup: !!s.setupSent,
    setupSent: !!s.setupSent
  };
  // The new Log lesson is done once the lesson, its HW, the materials AND the
  // Trial Recap email are all in (the email is the window's last page).
  var logIn = st.log && _trFilled(s.hwLog) && st.hw;
  if (!_trOldLog(s)) st.log = logIn && st.mail;
  st.missing = _trSteps(a).filter(function (x) { return (!x.lesson || x.required) && !st[x.key]; })
    .map(function (x) {
      // The button labels are steps, not reasons. Say what is actually missing.
      if (x.key === 'terms') return 'Terms not sent';
      if (x.key === 'setup') return 'Dropbox instructions not sent';
      if (x.key === 'log' && !_trOldLog(s) && logIn) return 'Trial recap not sent';
      return x.label;
    });
  // Terms back is not a step (it happens on its own), but Make student still
  // waits for it. The card's Status bar shows it.
  if (!st.termsBack) st.missing.push('Terms not back yet');
  st.ready = !st.missing.length;
  return st;
}

// Status: where the documents stand. Not a step - nothing to do here, it
// changes on its own (Send Terms → Waiting, form back → Accepted) - so it
// sits in the bottom row, left of Confirm Student, the same size, opening the
// dates. Grey / amber / green like the Inquiries decision buttons.
function _trStatusHtml(a) {
  var st = _trStepState(a);
  var v = st.termsBack ? ['Accepted', ' yes'] : (st.termsSent ? ['Waiting', ' maybe'] : ['Not sent', '']);
  return '<button class="inq-db opens-window' + v[1] + '" style="margin-right:auto" ' +
      'onclick="_tlOpen(\'' + _trEsc(a.email || '') + '\',\'status\')">Status: ' + v[0] + '</button>';
}

var _TR_CAPS = 'color:var(--t-text);text-transform:uppercase;letter-spacing:1px;font-size:10px;padding:5px 9px';

// The step lists, at the top of the card: decision steps on the left, lesson
// steps on the right. Every box looks the same; done just gets a check mark.
function _trStepsHtml(a) {
  var id = emailToId(a.email || '');
  var em = _trEsc(a.email || '');
  var st = _trStepState(a);

  // One numbered list, split across two columns rather than two lists that
  // each start at 1. The lesson steps used to number themselves 1 and 2 beside
  // a left column that ran 1 to 7, which read as two separate checklists when
  // it is one: eight steps, five then three.
  var steps = _trSteps(a);
  var all = steps.filter(function (x) { return !x.lesson; })
              .concat(steps.filter(function (x) { return x.lesson; }));
  var SPLIT = 5;

  function step(x, n) {
    var done = x.key === 'terms' ? (st.termsBack || st.termsSent) : st[x.key];
    // A logged lesson is logged: step 8 keeps its tick but no longer opens.
    // The Trial Recap is sent once, too.
    var flat = x.noWindow || ((x.key === 'log' || x.key === 'mail') && done);
    return '<div class="tr-step' + (done ? ' is-done' : '') + '">' +
             '<span class="tr-step-n">' + n + '.</span>' +
             '<button class="tr-step-b' + (x.lesson ? ' lesson' : '') + (done ? ' done' : '') + (flat ? ' flat' : '') + '" ' +
               (flat ? 'tabindex="-1"' : 'onclick="' + _trStepClick(a, x.key) + '"') + '>' +
               '<span>' + x.label + '</span>' +
             '</button>' +
           '</div>';
  }
  function col(from, to) {
    return '<div class="tr-col">' +
      all.slice(from, to).map(function (x, i) { return step(x, from + i + 1); }).join('') +
    '</div>';
  }
  return '<div class="tr-steps" id="trsteps-' + id + '">' +
      col(0, SPLIT) + col(SPLIT, all.length) +
    '</div>';
}

// Make student + Not continuing, at the bottom of the card. Make student is
// red; it only works once the five decision steps are done.
function _trActionsHtml(a) {
  var id = emailToId(a.email || '');
  var em = _trEsc(a.email || '');
  // The same pair as the inquiry card's Yes / No, one stage later: two
  // mutually exclusive outcomes, either of which ends the card. So they use
  // the same buttons, .inq-db yes / no, rather than a look of their own.
  // Confirm is always clickable: _msOpen says what is still missing.
  return '<div id="tracts-' + id + '" style="margin-top:20px;border-top:1px solid var(--border);padding-top:16px">' +
      // margin-top:0 - the wrapper's padding is the gap; the accepted-card
      // .inq-acts margin on top of it left a hole under the divider.
      '<div class="inq-acts" style="margin-top:0">' +
        _trStatusHtml(a) +
        '<button class="inq-db yes opens-window" onclick="_msOpen(\'' + em + '\')" ' +
          'data-tip="Opens a window.\nChecks the steps and makes them a student.\nCard disappears from Trial Lesson.\nStays in Inquiry Archive.\n(Not in Email list.)" data-tip-wrap data-tip-left>Confirm Student</button>' +
        '<button class="inq-db no opens-window" id="trnobtn-' + id + '" ' +
          'onclick="_trNotContinuing(\'' + id + '\',\'' + em + '\',\'' + _trEsc(a.name || '') + '\')" ' +
          'data-tip="Opens a window.\nPick Not Continued or No Show.\nCard disappears from Trial Lesson.\nStays in Inquiry Archive.\n(Not in Email list.)" data-tip-wrap data-tip-left>Dismiss</button>' +
      '</div>' +
    '</div>';
}

// A step's onclick. The new Log lesson and Email open the regular Log lesson
// and Email windows (import.js); every other step opens its Trial window.
function _trStepClick(a, key) {
  var em = _trEsc(a.email || '');
  if (!_trOldLog(a.lesson) && key === 'log')  return "_trLogOpen('" + em + "')";
  if (!_trOldLog(a.lesson) && key === 'mail') return "_trMailOpen('" + em + "')";
  return "_tlOpen('" + em + "','" + key + "')";
}

// ── Log lesson (2026-10-23): the regular Log lesson window for the trial ──
// Lesson + HW, then Materials (Files need the Dropbox folder: step 2); no
// Schedule. Saves to the trial row (Lesson Log, HW Log, HW Sent) and HW
// Tracking; then 3. Email the student sends the Trial Recap from the same window.
function _trLogOpen(email) {
  var a = _trStageCache.filter(function (x) { return (x.email || '') === email; })[0];
  if (!a) return;
  var s = a.lesson || {};
  var day = /^\d{4}-\d{2}-\d{2}$/.test(String(a.trialDate || '')) ? a.trialDate : _tdYmd();
  var student = { name: a.name, eventDate: day, calType: 'trial', trialEmail: a.email };
  // Logged already, materials still open: the log stays locked with its text.
  var item = _trFilled(s.whatWeDid) ? { log: true, logText: s.whatWeDid } : null;
  _imLogWinOpen(student, -1, day, item, null);
  // Files wait for the Dropbox step (video and web links don't).
  if (logHw && !s.dropboxMade) { logHw.noDbx = true; _logHwRender(); }
  if (item && logHw && _trFilled(s.hwLog)) {
    _logHwTextFill(logHw, s.hwLog);
    logHw.textLocked = true;
    llLock(_hwRowsBox());
    var hm = document.getElementById('logHwMic');
    if (hm) hm.disabled = true;
  }
}

// ── Email (2026-10-23): the Trial Recap ──
// Its own step on the card; since 2026-10-25 it's 3. Email the student in the
// Log lesson window (what's done already shows done there).
function _trMailOpen(email) { _trLogOpen(email); }

var _tl = null;   // { card, step, rec, busy }

function _tlOpen(email, step) {
  var a = _trStageCache.filter(function (x) { return (x.email || '') === email; })[0];
  if (!a) return;
  _tl = { card: a, step: step || 'info', rec: null, busy: false };

  var ov = document.getElementById('tlOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.className = 'settings-overlay';
    ov.id = 'tlOverlay';
    // 460, the one width every Trial window and Book a trial share (2026-09-25).
    ov.innerHTML = '<div class="settings-modal" id="tlModal" style="max-width:460px;max-height:90vh;overflow-y:auto"></div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) _tlClose(); });
    document.body.appendChild(ov);
  }
  ov.classList.add('open');
  document.getElementById('tlModal').innerHTML = _tlTitle() + '<div class="empty-state rpm-loading">Loading</div>';

  var url = getScriptUrl();
  if (!url) { _tl.rec = {}; _tlRender(); return; }
  fetch(url + '?action=getTrialRecord&email=' + encodeURIComponent(email))
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!_tl) return;
      // A trial with no row yet is not an error: the row is written when the
      // Trial tab loads, so this only happens on a very fresh booking.
      _tl.rec = (d && d.success && d.record) || {};
      if (d && !d.success) _tl.loadError = d.message || d.error || 'Could not load';
      _tlSyncCard();
      _tlRender();
    })
    .catch(function () { if (_tl) { _tl.rec = {}; _tl.loadError = 'Could not load the record'; _tlRender(); } });
}

// The sheet row is the truth: copy what it says onto the card so the
// checklist matches it, even if the tab was loaded a while ago.
function _tlSyncCard() {
  var rec = _tl.rec || {}, patch = {};
  if (!rec.row) return;
  ['first', 'last', 'goals', 'availability', 'guitar', 'whatWeDid', 'firstLesson', 'frequency',
   'pencilledSpot', 'phone', 'city', 'schoolJob', 'interests', 'dropboxEmail', 'sentDate', 'returnDate', 'setupDate', 'hwLog', 'recap']
    .forEach(function (k) { patch[k] = rec[k] || ''; });
  patch.dropboxMade = String(rec.dropboxMade || '').toUpperCase() === 'TRUE';
  patch.termsSent   = String(rec.termsSent || '').toUpperCase() === 'TRUE';
  patch.termsBack   = String(rec.termsBack || '').toUpperCase() === 'TRUE';
  patch.setupSent   = String(rec.setupSent || '').toUpperCase() === 'TRUE';
  patch.infoDone    = String(rec.infoDone || '').toUpperCase() === 'TRUE';
  patch.paid        = String(rec.paid || '').toUpperCase() === 'TRUE';
  _tlMark(patch);
}

function _tlClose() {
  if (_tl && _tl.busy) return;     // never close mid-send
  if (_tlMicRec) { try { _tlMicRec.stop(); } catch (e) {} }
  var ov = document.getElementById('tlOverlay');
  if (ov) ov.classList.remove('open');
  _tl = null;
}

function _tlTitle() {
  var a = _tl.card;
  var step = _trSteps(a).filter(function (x) { return x.key === _tl.step; })[0] ||
             (_tl.step === 'status' ? { label: 'Status' } : null);
  return '<div class="settings-title"><span>' + inqEsc(a.name || '') +
      (step ? '<span class="win-sub"> · ' + step.label + '</span>' : '') +
      '</span><button class="settings-close" onclick="_tlClose()">✕</button></div>';
}

function _tlSection(title) {
  return '<div style="font-family:\'DM Mono\',monospace;font-size:11px;letter-spacing:1.5px;color:var(--blue);' +
    'border-top:1px solid var(--border);padding-top:12px;margin:14px 0 8px">' + title + '</div>';
}

function _tlMsg(id) {
  return '<div class="tl-msg" id="' + id + '" style="font-family:\'DM Mono\',monospace;font-size:11px;color:var(--muted);margin-top:6px;min-height:14px"></div>';
}

// The row a step's buttons sit in: bottom right, where Save and Book sit.
// One face for all of them (.link-btn): the action bright grey, anything
// beside it dim, green only once it has worked (2026-09-25).
function _tlActs(html) {
  return '<div class="tl-acts" style="display:flex;justify-content:flex-end;align-items:center;gap:8px">' + html + '</div>';
}

function _tlRender() {
  if (!_tl) return;
  var a = _tl.card, s = a.lesson || {};
  var body = { info: _tlInfoHtml, dbx: _tlDbxHtml, log: _tlLogHtml, hw: _tlHwHtml,
               freq: _tlFreqHtml, time: _tlTimeHtml, pay: _tlPayHtml, terms: _tlTermsHtml, setup: _tlSetupHtml, status: _tlStatusHtml }[_tl.step] || _tlInfoHtml;
  document.getElementById('tlModal').innerHTML =
    _tlTitle() +
    (_tl.loadError ? '<div style="font-family:\'DM Mono\',monospace;font-size:11px;color:var(--accent);margin-bottom:8px">⚠ ' + inqEsc(_tl.loadError) + '</div>' : '') +
    body(a, s) +
    // The ✕ is the only way out (2026-09-25); the footer holds just the
    // action, bottom right, bright grey (green is for done, and an unpressed
    // Save isn't). Steps with nothing to save have no footer at all.
    (_tl.step === 'info' || _tl.step === 'freq'
      ? '<div class="tl-acts" style="display:flex;justify-content:flex-end;gap:8px">' +
          (_tl.step === 'info'
            ? '<button class="link-btn bright" id="tlInfoSave" onclick="_tlSaveInfo()">Save</button>'
            : '<button class="link-btn bright" id="tlFreqSave" onclick="_tlSaveFreq()">Save</button>') +
        '</div>'
      : '');
  if (_tl.step === 'log') { llWire(_tlBox(), _tlRow, _tlLogReady, function () {
    var b = document.getElementById('tlLogBtn');
    if (b && !b.disabled) _tlLogWhat();
  }); llPlaceMic(_tlBox()); }
}

// ── 1 · Info ──
// Same size and gray as the card's fields. Nothing saves until Save, and any
// box can stay empty: Save is what marks Info done.
function _tlInfoHtml(a, s) {
  var rec = _tl.rec || {};
  function val(k) {
    var v = rec[k] || s[k] || '';
    if (!v && (k === 'city' || k === 'availability')) v = a[k] || '';
    if (!v && k === 'goals') v = a.interests || '';
    return v;
  }
  // The window's icon sits under the title, above the first field.
  return '<div style="margin:4px 0 18px">' + INFO_ICON + '</div>' +
  _TR_INFO.map(function (f) {
    var v = inqEsc(val(f.key));
    return '<div class="tl-f">' +
        '<div class="field-label">' + f.label + '</div>' +
        (f.multi
          ? '<textarea id="tli-' + f.key + '" rows="3" class="rpm-field">' + v + '</textarea>'
          : '<input id="tli-' + f.key + '" type="text" value="' + v.replace(/"/g, '&quot;') + '" class="rpm-field">') +
      '</div>';
  }).join('') +
  _tlMsg('tlInfoMsg');
}

function _tlSaveInfo() {
  if (!_tl || _tl.busy) return;
  var fields = { infoDone: 'true' };
  _TR_INFO.forEach(function (f) {
    var el = document.getElementById('tli-' + f.key);
    if (el) fields[f.key] = el.value.trim();
  });
  var btn = document.getElementById('tlInfoSave');
  if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
  // A failed save leaves the window open with the message; _tlSaveFields
  // puts Save back so he can retry.
  _tlSaveFields(fields, 'tlInfoMsg', function () { _tlClose(); });
}

// ── 2 · Dropbox ──
function _tlDbxHtml(a, s) {
  var rec = _tl.rec || {};
  var made = !!s.dropboxMade;
  var dbxEmail = rec.dropboxEmail || s.dropboxEmail || a.email || '';
  // The folder name is shown, not editable: Send HW and Make Student both
  // expect the folder to be exactly the student's full name.
  return '<div style="margin:4px 0 18px">' + DBX_ICON + '</div>' +
    // Same rhythm as Info: label on its box, 16px to the next label.
    '<div class="tl-f">' +
      '<div class="field-label">Folder name</div>' +
      // A box like the email's so the two values line up, but read-only:
      // Send HW and Make Student find the folder by the student's full name.
      '<div class="ms-val" id="tlDbxFolder">' + inqEsc(a.name || '') + '</div>' +   // plain text, not a box (user, 2026-11-21)
    '</div>' +
    '<div class="tl-f"><label class="field-label" for="tlDbxEmail">Account email</label>' +
    '<input class="rpm-field" id="tlDbxEmail" value="' + _msAttr(dbxEmail) + '"' + (made ? ' disabled' : '') + '></div>' +
    // Create & share also emails the Dropbox Instructions (2026-11-12).
    '<div class="tl-f"><div class="field-label">Email \u00b7 Dropbox Instructions</div>' +
    '<div class="tl-docs"><a class="tl-doc" href="' + DB_PDF_LINK + '" target="_blank" rel="noopener"><span>Dropbox Instructions - 2026.pdf</span>' + OPEN_OUT_ICON + '</a></div></div>' +
    _tlMsg('tlDbxMsg') +
    _tlActs('<button class="link-btn" id="tlDbxPrevBtn" onclick="_tlDbxPreview()">' + DETAILS_ICON + '<span>Preview</span></button>' +
      '<button class="link-btn ' + (made ? 'green' : 'bright') + '" id="tlDbxBtn"' +
      (made ? ' disabled' : '') + ' onclick="_tlDropbox()">' +
      (made ? 'Folder made ✓' : 'Create & share') + '</button>') +
    '<div id="tlDbxPrev"></div>';
}

// Preview the Dropbox Instructions email the way every other Preview does:
// the real house email on dimmed paper, from the read-only previewFirstContact
// (same wrapper rpmSendHouseEmail_ uses). Body copied from RPM_Dropbox.js
// _dbSendInstructions_ fallback: change it there too (user, 2026-11-21).
var TL_DBX_BODY = 'Here are the instructions on how to manage OUR SHARED Dropbox folder.';
// Shown like Send Terms' preview: subject on the paper, no ✕ / Hide (user, 2026-11-21).
// Subject copied from _dbSendInstructions_ too.
function _tlDbxPreview() {
  var url = getScriptUrl(), box = document.getElementById('tlDbxPrev');
  if (!url || !box || !_tl) return;
  box.innerHTML = '<div class="empty-state rpm-loading">Loading</div>';
  fetch(url + '?action=previewFirstContact&body=' + encodeURIComponent(TL_DBX_BODY))
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!_tl) return;
      if (!d.success) { rpmFail(box, d.message || 'No preview'); return; }
      box.innerHTML = _tlPreviewHtml('Dropbox Instructions', d.html, _tl.card.email);
    })
    .catch(function () { rpmFail(box, 'could not reach Google'); });
}

// ── Log lesson ──
// The same window as Home's Log Lesson (#logPanel, lessons.js): one row to
// start, Enter / ＋ row add more (llWire, core/utils.js), mic button, Log.
// Rows join as "Row 1, row 2, row 3" (2026-10-06), sentence case. Only
// Log saves, and a logged lesson is final: step 8 stops opening this window
// (see _trStepsHtml), so it always starts empty.
function _tlBox() { return document.getElementById('tlRows'); }

function _tlLogHtml(a, s) {
  _tl.row = 0;
  return '<div style="margin:4px 0 18px">' + LOG_ICON + '</div>' +
    // The mic sits inside the right end of the row you are in (llPlaceMic),
    // where most apps put it.
    '<div class="ll-wrap">' +
      '<div class="ll-rows" id="tlRows"><textarea rows="1" class="rpm-field ll-row active"></textarea></div>' +
      '<button class="link-btn tl-mic" id="tlMicBtn" data-tip="Instant.\nStarts or stops dictation." data-tip-left onclick="_tlMic()">' + MIC_ICON + '</button>' +
    '</div>' +
    llAddHtml() +
    '<div class="ll-acts tl-acts">' +
      '<span class="ll-state" id="tlWhatMsg" style="flex:1"></span>' +
      '<button class="link-btn bright" id="tlLogBtn" data-tip="' + LL_LOG_TIP + '" data-tip-left onclick="_tlLogWhat()" disabled>＋ Log</button>' +
    '</div>';
}

// The grey ring (.active) marks the row the mic writes into.
function _tlRow(i) {
  if (!_tl) return;
  _tl.row = i;
  llRows(_tlBox()).forEach(function (el, j) { el.classList.toggle('active', j === i); });
}

// Log wakes up once any row has words in it, as on Home.
function _tlLogReady() {
  var b = document.getElementById('tlLogBtn');
  if (!b || !_tl || _tl.logged || _tl.logging) return;
  b.disabled = !llValues(_tlBox()).some(function (x) { return x; });
}

var _tlMicRec = null;

function _tlMic() {
  if (_tlMicRec) { try { _tlMicRec.stop(); } catch (e) {} return; }
  if (!_tl || _tl.logged) return;
  var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Rec) { _tlSetMsg('tlWhatMsg', '⚠ Speech not supported here. Use Chrome.', 'var(--accent)'); return; }
  var r = new Rec();
  r.lang = 'en-US'; r.continuous = true; r.interimResults = true;

  // Words go into whichever row is active; tapping another row mid-recording
  // carries on there, appending to what that row already holds.
  var cur = -1, base = '', finals = '';
  function target() {
    var i = (_tl && _tl.row) || 0;
    if (i !== cur) {
      cur = i; finals = '';
      var t0 = llRows(_tlBox())[i];
      base = t0 ? t0.value.replace(/\s+$/, '') : '';
    }
    return llRows(_tlBox())[i];
  }
  function join(interim) {
    var said = (finals + ' ' + (interim || '')).replace(/\s+/g, ' ').trim();
    return [base, said].filter(function (x) { return x; }).join(' ');
  }
  function micLook(on) {
    var b = document.getElementById('tlMicBtn');
    if (b) { b.innerHTML = on ? MIC_STOP_ICON : MIC_ICON; b.classList.toggle('rec', on); }
  }
  r.onstart = function () {
    micLook(true);
    _tlSetMsg('tlWhatMsg', 'Recording', 'var(--accent)');
    try { playBeep(880, 100); } catch (e) {}
  };
  r.onresult = function (ev) {
    var t = target();
    var interim = '';
    for (var i = ev.resultIndex; i < ev.results.length; i++) {
      if (ev.results[i].isFinal) finals += ' ' + ev.results[i][0].transcript;
      else interim += ev.results[i][0].transcript;
    }
    if (t) t.value = join(interim);
    _tlLogReady();
  };
  r.onend = function () {
    _tlMicRec = null;
    var t = cur >= 0 ? llRows(_tlBox())[cur] : null;
    if (t) t.value = join('');
    micLook(false);
    _tlSetMsg('tlWhatMsg', '');
    try { playBeep(440, 80, 0.15); } catch (e) {}
    if (_tl && _tl.logAfterMic) { _tl.logAfterMic = false; _tlLogWhat(); }
  };
  r.onerror = function (e) {
    if (e.error === 'no-speech') return;
    _tlSetMsg('tlWhatMsg', '⚠ Mic: ' + e.error, 'var(--accent)');
  };
  _tlMicRec = r;
  r.start();
}

// Log: join the rows and save. If the mic is still on, stop it first and log
// once the last words are in. The window stays open and says so; Done closes.
function _tlLogWhat() {
  if (!_tl || _tl.logged || _tl.logging) return;
  if (_tlMicRec) { _tl.logAfterMic = true; try { _tlMicRec.stop(); } catch (e) {} return; }
  var v = llValues(_tlBox())
    .filter(function (x) { return x; }).join(', ');
  v = v ? toSentenceCase(v) : '';
  if (!v) { _tlSetMsg('tlWhatMsg', 'Nothing to log yet.', 'var(--accent)'); return; }
  var btn = document.getElementById('tlLogBtn');
  if (btn) { btn.disabled = true; btn.textContent = 'Logging…'; }
  _tl.logging = true;
  _tlSaveFields({ whatWeDid: v }, 'tlWhatMsg', function () {
    if (!_tl) return;
    _tl.logged = true;
    llLock(_tlBox());
    var mic = document.getElementById('tlMicBtn');
    if (mic) mic.disabled = true;
    var b = document.getElementById('tlLogBtn');
    if (b) { b.textContent = 'Logged ✓'; b.className = 'link-btn green'; }
  });
  setTimeout(function () {
    if (!_tl || _tl.logged) return;
    _tl.logging = false;
    var b = document.getElementById('tlLogBtn');
    if (b) { b.disabled = false; b.textContent = '＋ Log'; }
  }, 8000);
}

// ── + · Send HW ──
function _tlHwHtml(a, s) {
  if (!s.dropboxMade) {
    // Same voice as FREQUENCY NOT SET / NOT PAID (2026-09-26).
    return '<div class="pt-sum" style="margin-top:4px"><span class="pt-freq">No Dropbox folder</span></div>' +
      _tlActs('<button class="link-btn" onclick="_tl.step=\'dbx\';_tlRender()">Go to Dropbox →</button>');
  }
  var done = s.hwSent === true || String(s.hwSent || '').toUpperCase() === 'TRUE';
  // Some trials genuinely have nothing to send. The step still has to be
  // answered, so say so on the record rather than leaving it hanging.
  return '<div id="tlUpload">' + _tlUploadHtml(a.name) + '</div>' +
    _tlMsg('tlHwMsg') +
    _tlActs('<button class="link-btn' + (done ? ' green' : '') + '" id="tlHwNoneBtn" onclick="_tlHwNone()">' +
        (done ? 'Sent \u2713 \u00b7 undo' : 'No material to send') +
      '</button>');
}

// Marks the step done (or undoes it) without an upload.
function _tlHwNone() {
  if (!_tl) return;
  var s = _tl.card.lesson || {};
  var done = s.hwSent === true || String(s.hwSent || '').toUpperCase() === 'TRUE';
  _tlSaveFields({ hwSent: done ? 'false' : 'true' }, 'tlHwMsg', function () {
    if (_tl) _tlRender();
  });
}

// ── 4 · Frequency ──
// Tapping only picks; tapping the picked one again un-picks it. Save writes
// it (blank included, to reset) and closes. Closing without Save keeps
// whatever was saved before.
function _tlFreqCur() {
  return String(_tl.freqPick !== undefined ? _tl.freqPick : ((_tl.card.lesson || {}).frequency || ''));
}

// The window icon row (under the title) for Frequency and Pick a time.
function _tlCalIcon() {
  return '<div style="margin:4px 0 18px">' +
    CALENDAR_ICON.replace('class="calendar-icon"', 'class="win-icon"') + '</div>';
}

function _tlFreqHtml(a, s) {
  var f = _tlFreqCur().toLowerCase();
  function pick(v) {
    var on = f === v.toLowerCase();
    // The date / time pickers' grey box (2026-09-25), in caps: the picked
    // one lit soft white, the other dim. ←→ pick, Enter saves.
    return '<button type="button" class="tl-seg-opt' + (on ? ' on' : '') + '" tabindex="-1"' +
      ' onclick="_tlSetFreq(\'' + v + '\')">' + v + '</button>';
  }
  return _tlCalIcon() +
    '<div class="tl-seg">' + pick('Weekly') + pick('Biweekly') + '</div>' +
    _tlMsg('tlFreqMsg');
}

function _tlSetFreq(v) {
  if (!_tl) return;
  _tl.freqPick = _tlFreqCur().toLowerCase() === v.toLowerCase() ? '' : v;
  _tlRender();
}

document.addEventListener('keydown', function (e) {
  if (!_tl || _tl.step !== 'freq' || _tl.busy) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    _tl.freqPick = e.key === 'ArrowLeft' ? 'Weekly' : 'Biweekly';
    _tlRender();
  } else if (e.key === 'Enter') {
    e.preventDefault();
    _tlSaveFreq();
  }
});

function _tlSaveFreq() {
  if (!_tl) return;
  var v = _tlFreqCur();
  var btn = document.getElementById('tlFreqSave');
  if (btn) { btn.disabled = true; btn.textContent = 'Saving\u2026'; }
  _tlSaveFields({ frequency: v }, 'tlFreqMsg', function () { _tlClose(); });
}

// ── 5 · Pick a time (first lesson) ──
// Nothing is saved until Set. Saves First Lesson
// ("2026-09-20 14:30") and Pencilled Spot ("Sun 2:30 PM"), which the Fixed
// Calendar reads to draw the pencilled slot. Time steps in 15 minutes.
function _tlTimeState() {
  if (_tl.when) return _tl.when;
  var s = _tl.card.lesson || {};
  var d = _trFirstLessonDate(s.firstLesson);
  if (d) {
    _tl.when = { date: new Date(d.getFullYear(), d.getMonth(), d.getDate()), mins: d.getHours() * 60 + d.getMinutes() };
  } else {
    var def = _msDefaultStart(_tl.card);
    _tl.when = { date: def.date, mins: Math.round(def.mins / 15) * 15 };
  }
  return _tl.when;
}

function _tlTimeValue() {
  var w = _tlTimeState(), d = w.date;
  return d.getFullYear() + '-' + _msPad(d.getMonth() + 1) + '-' + _msPad(d.getDate()) + ' ' +
         _msPad(Math.floor(w.mins / 60)) + ':' + _msPad(w.mins % 60);
}

// The first lesson's date and time in the portal's one picker (rpmDtpHtml).
// The regular spot is not asked for separately: it is the first lesson's
// weekday and time, so the line under it says so. Every step redraws the
// window; Enter sets. The date never steps back into the past.
function _tlTimeHtml(a, s) {
  var w = _tlTimeState();
  var v = _tlTimeValue();
  var spot = _tlSpotStr(w.date.getDay(), w.mins);
  var saved = String(s.firstLesson || '') === v && String(s.pencilledSpot || '') === spot;
  var past = _trFirstLessonDate(v) <= new Date();
  var freq = String(s.frequency || '').trim();
  var h = Math.floor(w.mins / 60), mi = w.mins % 60, d = w.date;
  var dateTxt = _MS_DAYS[d.getDay()] + ', ' + _MS_MONTHS[d.getMonth()] + ' ' + d.getDate();
  var timeTxt = ((h % 12) || 12) + ':' + _msPad(mi) + (h < 12 ? ' AM' : ' PM');
  return '<div style="margin:4px 0 18px">' + TIME_ICON + '</div>' +
    '<div style="margin-top:6px">' + rpmDtpHtml('tl', {
      date: rpmDtpYmd(d), time: _msPad(h) + ':' + _msPad(mi), min: 'now', keys: true,
      onChange: _tlDtpChanged,
      onEnter: function () { if (_tl && !_tl.busy) _tlSaveTime(); }
    }) + '</div>' +
    '<div class="pt-sum">Starting ' + inqEsc(dateTxt) + ' · ' + timeTxt + ' · ' +
      '<span class="pt-freq">' + (freq ? inqEsc(freq) : 'Frequency not set') + '</span></div>' +
    (past ? '<div style="font-family:\'DM Mono\',monospace;font-size:11px;color:var(--accent);margin-top:8px">⚠ That is in the past.</div>' : '') +
    _tlMsg('tlTimeMsg') +
    _tlActs(saved
        ? '<button class="link-btn green" disabled>Set ✓</button>'
        : '<button class="link-btn bright" id="tlTimeSet"' + (past ? ' disabled' : '') +
            ' onclick="_tlSaveTime()">Set</button>');
}

function _tlDtpChanged() {
  if (!_tl || _tl.busy) { _tlRender(); return; }
  var v = rpmDtpGet('tl'), w = _tlTimeState();
  var nd = rpmDtpParse(v.date), m = v.time.split(':');
  if (nd) w.date = nd;
  if (m.length === 2) w.mins = +m[0] * 60 + +m[1];
  _tlRender();
}

// Set (or Enter): save, then close like the Frequency window.
function _tlSaveTime() {
  if (!_tl) return;
  var w = _tlTimeState();
  var v = _tlTimeValue();
  if (_trFirstLessonDate(v) <= new Date()) return;
  var spot = _tlSpotStr(w.date.getDay(), w.mins);
  var btn = document.getElementById('tlTimeSet');
  if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
  _tlMark({ firstLesson: v, pencilledSpot: spot });
  _tlSaveFields({ firstLesson: v, pencilledSpot: spot }, 'tlTimeMsg', function () { _tlClose(); });
}

function _tlSpotStr(day, mins) {
  var h = Math.floor(mins / 60), mi = mins % 60;
  return _MS_DAYS[day] + ' ' + ((h % 12) || 12) + ':' + _msPad(mi) + (h < 12 ? ' AM' : ' PM');
}

// "Tue 5:30 PM" → { day, mins }, or null.
function _tlParseSpot(str) {
  var m = String(str || '').match(/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)\w*\s+(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return null;
  var day = _MS_DAYS.map(function (d) { return d.toLowerCase(); }).indexOf(m[1].toLowerCase());
  var h = +m[2] % 12 + (m[4].toUpperCase() === 'PM' ? 12 : 0);
  return { day: day, mins: h * 60 + +m[3] };
}

// ── 5 · Payment ──
// Read only: the trial payment matched from Zelle / Venmo, or Paid on the row.
function _tlPayHtml(a, s) {
  var p = _trTrialPayFor(a.email);
  // PAID or NOT PAID in Pick a time's summary voice (small spaced caps);
  // not paid in amber, like FREQUENCY NOT SET (2026-09-26).
  var line = function (html) {
    return '<div style="margin:4px 0 18px">' + PAY_ICON + '</div>' +
      '<div class="pt-sum" style="margin-top:0">' + html + '</div>';
  };
  // Paid = small title PAID on top, the details under it in plain small text,
  // like Dropbox's Folder name (user, 2026-11-21; was one caps line).
  var paid = function (detail) {
    return '<div style="margin:4px 0 18px">' + PAY_ICON + '</div>' +
      '<div class="field-label">Paid</div><div class="ms-val">' + detail + '</div>';
  };
  if (p) {
    var date = String(p.date || '').replace(/,?\s*\d{4}$/, '');
    return paid(inqEsc(p.method || '') + ' ' + inqEsc(p.amount || '') + ' · ' + inqEsc(date));
  }
  if (s.paid === true || String(s.paid || '').toUpperCase() === 'TRUE') return paid('Ticked on the Trial row');
  return line('<span class="pt-freq">Not paid</span>');
}

// ── 6 · Terms ──
// Two emails, two steps (2026-09-26): with everything in one email the terms
// got skimmed. Send Terms is the terms alone. The old Send Documents step
// (email 2) was removed 2026-11-12; its window code below is unused. Each list opens the real documents.
// Same links as TL_LINK_* in RPM_TrialLesson.gs - change them in both places.
var _TL_LINKS = {
  dropbox: 'https://drive.google.com/file/d/1OnCnnQi9AuEqz9oZs0Dru3iF98SKxFjJ/view?usp=sharing',
  terms:   'https://drive.google.com/file/d/1u-gC8TH6lFhCdR4VMuHXviZG8MbTWU6g/view?usp=sharing',
  form:    'https://docs.google.com/forms/d/e/1FAIpQLSeBKLJUKPqf6ExNsfvD5pdt9UqR1nNt6Flu_VJv6LMsCFCfug/viewform'
};

// One email's window body: icon, its documents, Preview + Send, the preview.
// Each email is sent once: after that its Send stays off, green.
function _tlEmailHtml(which, list, sent, lockNote) {
  return '<div style="margin:4px 0 18px">' + PAGE_ICON + '</div>' +
    '<div class="field-label">Attachments</div>' +
    '<div class="tl-docs">' + list.map(function (x) {
      return '<a class="tl-doc" href="' + x[1] + '" target="_blank" rel="noopener">' +
        '<span>' + inqEsc(x[0]) + '</span>' + OPEN_OUT_ICON + '</a>';
    }).join('') + '</div>' +
    _tlMsg('tlMsg-' + which) +
    // A locked Send says why in its tooltip, not in a line beside it.
    _tlActs((which === 'terms' ? '<button class="link-btn" onclick="_tlFormOpen()"><span>Form</span></button>' : '') +   // the real form in a pop-up (user, 2026-11-21)
      '<button class="link-btn" onclick="_tlPreview(\'' + which + '\')">' + DETAILS_ICON + '<span>Preview</span></button>' +
      '<button class="link-btn ' + (sent ? 'green' : 'bright') + '" id="tlSendBtn-' + which + '"' +
        (lockNote && !sent ? ' data-tip="' + lockNote + '" data-tip-wrap data-tip-left' : '') +
        (sent || lockNote ? ' disabled' : ' onclick="_tlSend(\'' + which + '\')"') + '>' +
        (sent ? '<span>Sent ✓</span>' : SEND_ICON + '<span>Send</span>') + '</button>') +
    '<div id="tlPreview-' + which + '"></div>';
}

// The Acknowledgment Form itself in a pop-up over Send Terms, Google's own
// embedded view. It is the live form: submitting here is a real answer, so
// look, don't fill (user, 2026-11-21).
function _tlFormOpen() {
  var ov = document.getElementById('tlFormOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.className = 'settings-overlay';
    ov.id = 'tlFormOverlay';
    ov.innerHTML = '<div class="settings-modal" id="tlFormModal" style="max-width:760px;width:94vw">' +
      '<div class="settings-title"><span>Acknowledgment Form<span class="win-sub"> · What the student fills out</span></span>' +
        '<button class="settings-close" onclick="_tlFormClose()">✕</button></div>' +
      '<iframe id="tlFormFrame" title="Acknowledgment Form" style="display:block;width:100%;height:70vh;border:0;border-radius:8px;background:#fff"></iframe>' +
    '</div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) _tlFormClose(); });
    document.body.appendChild(ov);
  }
  var f = document.getElementById('tlFormFrame');
  if (!f.getAttribute('src')) f.src = _TL_LINKS.form.replace(/\?.*$/, '') + '?embedded=true';
  ov.classList.add('open');
}
function _tlFormClose() {
  var ov = document.getElementById('tlFormOverlay');
  if (ov) ov.classList.remove('open');
}

function _tlTermsHtml(a, s) {
  return _tlEmailHtml('terms', [['Terms & Conditions', _TL_LINKS.terms], ['Acknowledgment Form', _TL_LINKS.form]], !!s.termsSent);
}

// Preview works anytime, so what goes out later can be read now.
function _tlSetupHtml(a, s) {
  var locked = !s.termsBack && !s.setupSent;
  return _tlEmailHtml('setup', [['Dropbox Instructions', _TL_LINKS.dropbox]], !!s.setupSent,
    locked ? 'Locked until the terms are back.' : '');
}

// ── Status ──
// Read-only: when the documents went out, and when the form came back.
function _tlStatusHtml(a, s) {
  var rec = _tl.rec || {};
  var sent = s.termsSent ? (rec.sentDate || s.sentDate || 'Sent') : 'Not sent';
  var back = s.termsBack ? (rec.returnDate || s.returnDate || 'Back') : (s.termsSent ? 'Waiting' : 'Not sent yet');
  function box(label, v) {
    return '<div class="tl-f"><div class="field-label">' + label + '</div>' +
      '<div class="ms-val">' + inqEsc(v) + '</div></div>';   // plain text, not a box (user, 2026-11-21)
  }
  return '<div style="margin:4px 0 18px">' + STATUS_ICON + '</div>' +
    box('Terms sent on', sent) + box('Terms back on', back);
}

// One save call for any Trial Lessons fields. saveTrialRecord_ only writes the
// keys it is sent, so nothing else on the row can be clobbered.
// Saving… → the window closes (saved) or a red line (not saved, press Save
// again). If Google has not answered in 20s, say so instead of waiting forever.
var _TL_SAVE_LIMIT = 20000;

function _tlSaveFields(fields, msgId, onOk) {
  var url = getScriptUrl();
  if (!url || !_tl) return;
  var email = _tl.card.email || '';
  _tlSetMsg(msgId, '');
  var m0 = document.getElementById(msgId); if (m0) m0.style.textAlign = '';
  // The window dims while Google works, Save too, and SAVING sits mid-window
  // (2026-10-23). Success closes it, failure brings it back with "Unsuccessful".
  var md = document.getElementById('tlModal');
  rpmBusy(md, _tlBusyBtn(md), true);
  function undim() { rpmBusy(document.getElementById('tlModal'), null, false); }
  // One badge for every failure, "Unsuccessful"; the reason is in its tooltip.
  function fail(why) { undim(); _tlResetSaveBtns(); _tlFail(msgId, why); }
  var timer = setTimeout(function () { fail('no answer from Google in 20 seconds'); }, _TL_SAVE_LIMIT);
  var qs = Object.keys(fields).map(function (k) { return '&' + k + '=' + encodeURIComponent(fields[k]); }).join('');
  fetch(url + '?action=saveTrialRecord&email=' + encodeURIComponent(email) + qs)
    .then(function (r) { return r.json(); })
    .then(function (d) {
      clearTimeout(timer);
      if (!d.success) { fail(d.message || ''); return; }
      if (d.skipped && d.skipped.length) { fail('no column on the sheet: ' + d.skipped.join(', ')); return; }
      if (_tl && _tl.rec) Object.keys(fields).forEach(function (k) { _tl.rec[k] = fields[k]; });
      _tlMarkEmail(email, fields);
      undim();
      // Success says nothing: the window closes, or its button's words change.
      if (onOk) onOk();
    })
    .catch(function () { clearTimeout(timer); fail('could not reach Google'); });
}

// The pressed button: the one already saying "Saving…" / "Logging…", for the centre word.
function _tlBusyBtn(md) {
  return md ? [].filter.call(md.querySelectorAll('button'), function (b) { return /…$/.test(b.textContent.trim()); })[0] : null;
}

// After a failed save, put the Save / Set buttons back so it can be retried.
// "Unsuccessful", right above the button, red badge. The reason is in its
// tooltip, for when it keeps failing and someone needs to know why.
function _tlFail(msgId, why) { rpmFail(msgId, why); }

// Half-success note, right above the button: amber, the same shape as
// "Unsuccessful". The detail is in its tooltip.
function _tlHalf(msgId, text, tip) { rpmHalf(msgId, text, tip); }

function _tlResetSaveBtns() {
  if (!_tl) return;
  [['tlInfoSave', 'Save'], ['tlFreqSave', 'Save'], ['tlTimeSet', 'Set']].forEach(function (x) {
    var b = document.getElementById(x[0]);
    if (b) { b.disabled = false; b.textContent = x[1]; }
  });
}


// ── Upload into the trial's Dropbox folder ───────────────────────────────────
// Same as the Home drop zone: files or whole folders (subfolders kept, hidden
// files skipped), via uploadFilesToDropbox / collectDroppedFiles (core/api.js).
// Shown once the folder exists. No "new homework" email: that only goes to
// students on the Counter, which a trial person is not.
function _tlUploadHtml(folder) {
  var idle = '\u2b06 Drag homework files or folders here, or click to pick files';
  return '<div id="tlDrop" data-folder="' + _msAttr(folder) + '" data-idle="' + _msAttr(idle) + '" ' +
      'onclick="document.getElementById(\'tlFileIn\').click()" ' +
      'ondragover="event.preventDefault();this.style.borderColor=\'#5b9dff\';this.style.background=\'rgba(91,157,255,0.08)\'" ' +
      'ondragleave="this.style.borderColor=\'rgba(91,157,255,0.4)\';this.style.background=\'transparent\'" ' +
      'ondrop="_tlDrop(event)" ' +
      'style="margin-top:10px;padding:34px 12px;border:1.5px dashed rgba(91,157,255,0.4);border-radius:8px;text-align:center;' +
      'font-family:\'DM Mono\',monospace;font-size:11px;color:var(--muted);cursor:pointer">' + inqEsc(idle) + '</div>' +
    '<div style="display:flex;gap:8px;margin-top:8px">' +
      '<button class="link-btn" style="flex:1;justify-content:center" onclick="openDropboxLocalFolder(document.getElementById(\'tlDrop\').dataset.folder)" ' +
        'data-tip="Opens elsewhere.\nTheir Dropbox folder in Finder.\nDrag folders in and Dropbox uploads them."><span>Open in Finder</span>' + OPEN_OUT_ICON + '</button>' +
      '<button class="link-btn" style="flex:1;justify-content:center" onclick="document.getElementById(\'tlFolderIn\').click()">\ud83d\udcc2 Browse folder</button>' +
    '</div>' +
    '<input type="file" id="tlFileIn" multiple style="display:none" onchange="_tlPicked(this, false)">' +
    '<input type="file" id="tlFolderIn" multiple webkitdirectory style="display:none" onchange="_tlPicked(this, true)">';
}

function _tlDrop(ev) {
  ev.preventDefault();
  var zone = document.getElementById('tlDrop');
  if (!zone || !ev.dataTransfer) return;
  zone.style.borderColor = 'rgba(91,157,255,0.4)'; zone.style.background = 'transparent';
  rpmSetLoading(zone, 'Reading');
  collectDroppedFiles(ev.dataTransfer, function (files) {
    if (files.length) _tlUpload(files); else zone.textContent = zone.dataset.idle;
  });
}

function _tlPicked(input, isFolder) {
  var files = Array.prototype.slice.call(input.files || []);
  if (isFolder) files = files.filter(function (f) {
    return !f.webkitRelativePath.split('/').some(function (seg) { return seg.charAt(0) === '.'; });
  });
  input.value = '';
  if (files.length) _tlUpload(files);
}

function _tlUpload(files) {
  var zone = document.getElementById('tlDrop');
  if (!zone) return;
  var folder = zone.dataset.folder;
  uploadFilesToDropbox(folder, files, {
    onProgress: function (name, i, total) {
      var z = document.getElementById('tlDrop');
      if (z) rpmSetLoading(z, 'Uploading ' + (i + 1) + '/' + total + ': ' + name);
    },
    onDone: function (ok, fail, total) {
      var z = document.getElementById('tlDrop');
      if (!z) return;
      z.textContent = (fail ? '\u26a0 ' : '\u2713 ') + ok + '/' + total + ' uploaded to ' + folder +
        (fail ? ', ' + fail + ' failed' : '') + ' \u00b7 click to add more';
      z.style.color = fail ? 'var(--accent)' : 'var(--green)';
      if (ok) _tlSaveFields({ hwSent: 'true' }, 'tlHwMsg');
      setTimeout(function () {
        var z2 = document.getElementById('tlDrop');
        if (z2) { z2.textContent = z2.dataset.idle; z2.style.color = 'var(--muted)'; }
      }, 8000);
    }
  });
}

function _tlSetMsg(elId, txt, color) {
  var el = document.getElementById(elId);
  if (el) { el.textContent = txt; el.style.color = color || 'var(--muted)'; }
}

// Keep the card's checklist in step with what just happened in the window.
function _tlMark(patch) {
  var a = _tl && _tl.card;
  if (a) _tlMarkEmail(a.email, patch);
}

// Same, by email, so a save that lands after the window closed still counts.
function _tlMarkEmail(email, patch) {
  var a = (_trStageCache || []).filter(function (x) { return (x.email || '') === email; })[0];
  if (!a) return;
  a.lesson = a.lesson || {};
  Object.keys(patch).forEach(function (k) { a.lesson[k] = patch[k]; });
  var old = document.getElementById('trsteps-' + emailToId(a.email || ''));
  if (old) old.outerHTML = _trStepsHtml(a);
  var acts = document.getElementById('tracts-' + emailToId(a.email || ''));
  if (acts) acts.outerHTML = _trActionsHtml(a);
}

function _tlDropbox() {
  var url = getScriptUrl();
  if (!url || !_tl || _tl.busy) return;
  var a = _tl.card;
  var dbx = document.getElementById('tlDbxEmail').value.trim();
  var btn = document.getElementById('tlDbxBtn');
  // Not a failed save, a typo to fix, so it says what is wrong (amber).
  if (dbx.indexOf('@') === -1) { _tlHalf('tlDbxMsg', 'Not an email address'); return; }
  // Same as every step window: the window dims, the button's dots say it is
  // working, success says nothing (the button's words change), failure is
  // "Unsuccessful" with the reason in its tooltip.
  _tl.busy = true; btn.disabled = true; btn.textContent = 'Creating…';
  _tlSetMsg('tlDbxMsg', '');
  var md = document.getElementById('tlModal');
  rpmBusy(md, _tlBusyBtn(md), true);
  function undim() { rpmBusy(document.getElementById('tlModal'), null, false); }
  fetch(url + '?action=trialDropbox&email=' + encodeURIComponent(a.email || '') +
        '&name=' + encodeURIComponent(a.name || '') + '&dropboxEmail=' + encodeURIComponent(dbx))
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!_tl) return;
      undim();
      _tl.busy = false;
      if (!d.success) {
        btn.disabled = false; btn.textContent = 'Create & share';
        _tlFail('tlDbxMsg', d.message || 'Not created');
        return;
      }
      btn.textContent = 'Folder made ✓'; btn.className = 'link-btn green';
      document.getElementById('tlDbxEmail').disabled = true;
      _tl.rec = _tl.rec || {}; _tl.rec.dropboxEmail = dbx; _tl.rec.dropboxMade = 'TRUE';
      _tlMark({ dropboxMade: true, dropboxEmail: dbx });
      var up = document.getElementById('tlUpload');
      if (up) up.innerHTML = _tlUploadHtml(a.name);
      // Shared, but the sheet did not record it: do not create it again.
      // That warning keeps the window open; otherwise it closes, like Info's Save
      // (user, 2026-11-11). The card's Dropbox step ticks.
      if (!d.stamped) _tlHalf('tlDbxMsg', 'Shared, not ticked on the sheet',
        'The folder was made and shared, but the sheet did not record it. Do not create it again.');
      else _tlClose();
    })
    .catch(function () {
      if (!_tl) return;
      undim();
      _tl.busy = false; btn.disabled = false; btn.textContent = 'Create & share';
      _tlFail('tlDbxMsg', 'No answer from Google. It may have gone through: check the Dropbox tab before trying again.');
    });
}

// which: 'terms' (email 1) or 'setup' (email 2)
function _tlPreview(which) {
  var url = getScriptUrl();
  if (!url || !_tl) return;
  var box = document.getElementById('tlPreview-' + which);
  box.innerHTML = '<div class="empty-state rpm-loading">Loading</div>';
  fetch(url + '?action=previewTrialTerms&which=' + which + '&name=' + encodeURIComponent(_tl.card.name || ''))
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!_tl) return;
      if (!d.success) { rpmFail(box, d.message || 'No preview'); return; }
      box.innerHTML = _tlPreviewHtml(d.subject, d.html, _tl.card.email);
    })
    .catch(function () { rpmFail(box, 'could not reach Google'); });
}

// The email on a white card, the way a mail client shows it. The logo is a
// cid: reference that only exists in the real email, so the preview shows the
// portal's own copy (user, 2026-10-26; was a dashed LOGO box).
function _tlPreviewHtml(subject, html, to) {
  var body = String(html || '').replace(/cid:logo/g, new URL('img/email-logo.png', location.href).href);
  // No To line (the window already says who). The subject sits inside the
  // white card, above the body, set apart by a rule (2026-09-26).
  return '<div style="margin-top:20px;border:1px solid var(--border);border-radius:10px;overflow:hidden">' +
      '<div class="fc-preview" style="background:#d9d5ce;color:#1b1b1b;padding:16px 18px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.6">' +
        '<div style="padding-bottom:10px;margin-bottom:14px;border-bottom:1px solid #b9b5ad">SBJ: ' + inqEsc(subject || '') + '</div>' +
        body + '</div>' +
    '</div>';
}

function _tlSend(which) {
  var url = getScriptUrl();
  if (!url || !_tl || _tl.busy) return;
  var a = _tl.card, msg = 'tlMsg-' + which, setup = which === 'setup';
  var btn = document.getElementById('tlSendBtn-' + which);
  var lbl = btn.querySelector('span');
  // No "Sending to …" line: the window dims and the button's moving dots say it.
  _tl.busy = true; btn.disabled = true; lbl.textContent = 'Sending…';
  _tlSetMsg(msg, '');
  var md = document.getElementById('tlModal');
  rpmBusy(md, _tlBusyBtn(md), true);
  function undim() { rpmBusy(document.getElementById('tlModal'), null, false); }
  fetch(url + '?action=sendTrialTerms&which=' + which + '&email=' + encodeURIComponent(a.email || '') + '&name=' + encodeURIComponent(a.name || ''))
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!_tl) return;
      undim();
      _tl.busy = false; btn.disabled = false;
      if (!d.success) { lbl.textContent = 'Send'; _tlFail(msg, d.message || ''); return; }
      btn.innerHTML = '<span>Sent ✓</span>'; btn.disabled = true; btn.onclick = null;
      btn.className = 'link-btn green';
      _tl.rec = _tl.rec || {};
      var patch = setup ? { setupSent: true, setupDate: d.sentDate } : { termsSent: true, sentDate: d.sentDate };
      Object.keys(patch).forEach(function (k) { _tl.rec[k] = patch[k] === true ? 'TRUE' : patch[k]; });
      _tlMark(patch);
      // Success says nothing: Sent ✓ on the button is the answer. Only a
      // half-success speaks - the email went, the sheet tick did not - and it
      // must not say "try again", which would send it twice.
      _tlSetMsg(msg, '');
      if (!d.stamped) _tlHalf(msg, 'Sent, not ticked on the sheet', d.stampMessage || 'The email went out, but the sheet did not record it. Do not send again.');
    })
    .catch(function () {
      if (!_tl) return;
      undim();
      _tl.busy = false; btn.disabled = false; lbl.textContent = 'Send';
      // No answer: it may still have gone out, so check before resending.
      _tlFail(msg, 'No answer from Google. It may have gone out: check Sent mail before sending again.');
    });
}

function _trFieldHtml(id, email, f, val) {
  var multi = (f.key === 'notes' || f.key === 'goals' || f.key === 'availability');
  var common = 'id="trf-' + id + '-' + f.key + '" ' +
    'onblur="_trSaveField(\'' + id + '\',\'' + _trEsc(email) + '\',\'' + f.key + '\',this)" ' +
    'class="rpm-field"';
  return '<div style="margin-bottom:7px">' +
      '<div style="font-family:\'DM Mono\',monospace;font-size:9px;letter-spacing:1px;' +
        'text-transform:uppercase;color:var(--muted);margin-bottom:3px">' + f.label + '</div>' +
      (multi
        ? '<textarea rows="2" ' + common + '>' + inqEsc(val) + '</textarea>'
        : '<input type="text" value="' + inqEsc(val).replace(/"/g, '&quot;') + '" ' + common + '>') +
    '</div>';
}

// One field, one write. saveTrialRecord_ only touches the keys it is sent, so
// nothing else on the row can be clobbered by a save from here.
function _trSaveField(id, email, key, el) {
  var url = getScriptUrl();
  var msg = document.getElementById('trrecmsg-' + id);
  if (!url || !email) return;
  var val = (el && el.value != null) ? el.value : '';
  if (el && el.getAttribute('data-last') === val) return;   // nothing changed
  if (msg) { msg.textContent = 'Saving\u2026'; msg.style.color = 'var(--muted)'; }

  fetch(url + '?action=saveTrialRecord&email=' + encodeURIComponent(email) +
        '&' + key + '=' + encodeURIComponent(val))
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!d.success) {
        if (msg) { msg.textContent = '\u26a0 ' + (d.message || d.error || 'Not saved'); msg.style.color = 'var(--accent)'; }
        return;
      }
      if (el) el.setAttribute('data-last', val);
      if (_tl && _tl.rec) _tl.rec[key] = val;
      var patch = {}; patch[key] = val;
      _tlMarkEmail(email, patch);
      if (msg) { msg.textContent = 'Saved \u2713'; msg.style.color = 'var(--green)'; }
    })
    .catch(function () {
      if (msg) { msg.textContent = '\u274c Not saved'; msg.style.color = 'var(--accent)'; }
    });
}

// ── Trial outcome: Unsuccessful by hand ──────────────────────────────────────
// Writes Outcome = Unsuccessful on their Trial Lessons row and takes the card
// off the tab. The row stays on the sheet as the record. Successful is never
// set here: that comes from Make Student (or them being on the Counter).
// Manual only: there is no automatic Unsuccessful, no day limit.
// Dismiss opens a window with the two ways a Trial can end without a student:
// Not Continued (took the lesson, outcome Unsuccessful) or No Show (never
// came, outcome No Show). Picking one closes the Trial; closing the window
// changes nothing. No Show used to live in the Log lesson window.
function _trNotContinuing(id, email, name) {
  var url = getScriptUrl();
  if (!url || !email) return;
  _trDismissClose();
  var ov = document.createElement('div');
  ov.className = 'rpm-dlg-overlay';
  ov.id = 'trDismissWin';
  ov.innerHTML =
    '<div class="rpm-dlg" role="dialog" aria-modal="true">' +
      '<div class="settings-title" style="margin-bottom:26px">' +   // Trial window spacing (user, 2026-11-21; was 10)
        '<span>' + inqEsc(name || email) + '<span style="color:var(--muted)"> \u00b7 Dismiss</span></span>' +
        '<button class="settings-close" onclick="_trDismissClose()">\u2715</button>' +
      '</div>' +
      '<div class="rpm-dlg-msg">How did the Trial end?</div>' +
      '<div id="trDzMsg" class="tl-msg" style="margin-top:8px"></div>' +
      '<div class="rpm-dlg-acts" style="justify-content:flex-start;margin-top:32px">' +
        '<button class="inq-db no" id="trDzNC" onclick="_trNotContinuingGo(\'' + id + '\',\'' + _trEsc(email) + '\',\'Unsuccessful\')">Not Continued</button>' +
        '<button class="inq-db maybe" id="trDzNS" onclick="_trNotContinuingGo(\'' + id + '\',\'' + _trEsc(email) + '\',\'No Show\')">No Show</button>' +
      '</div>' +
    '</div>';
  ov.addEventListener('click', function (e) { if (e.target === ov) _trDismissClose(); });
  document.body.appendChild(ov);
}

function _trDismissClose() {
  var w = document.getElementById('trDismissWin');
  if (w && !w._busy) w.remove();
}

function _trNotContinuingGo(id, email, outcome) {
  var url = getScriptUrl();
  var win = document.getElementById('trDismissWin');
  if (!url || !win || win._busy) return;
  win._busy = true;
  var nc = document.getElementById('trDzNC'), ns = document.getElementById('trDzNS');
  var pressed = outcome === 'No Show' ? ns : nc;
  [nc, ns].forEach(function (b) { if (b) b.disabled = true; });
  if (pressed) pressed.textContent = 'Saving\u2026';
  var dlg = win.querySelector('.rpm-dlg');
  rpmBusy(dlg, pressed, true);
  var m = document.getElementById('trDzMsg');
  if (m) m.innerHTML = '';
  fetch(url + '?action=closeTrial&email=' + encodeURIComponent(email) + '&outcome=' + encodeURIComponent(outcome))
    .then(function (r) { return r.json(); })
    .then(function (d) {
      win._busy = false;
      rpmBusy(dlg, pressed, false);
      if (!d || !d.success) {
        [nc, ns].forEach(function (b) { if (b) b.disabled = false; });
        if (nc) nc.textContent = 'Not Continued';
        if (ns) ns.textContent = 'No Show';
        rpmFail(m, (d && d.message) || '', 'left');
        return;
      }
      _trDismissClose();
      _trDropStageCard(email);
    })
    .catch(function () {
      win._busy = false;
      rpmBusy(dlg, pressed, false);
      [nc, ns].forEach(function (b) { if (b) b.disabled = false; });
      if (nc) nc.textContent = 'Not Continued';
      if (ns) ns.textContent = 'No Show';
      rpmFail(m, 'could not reach Google', 'left');
    });
}

// Take one person off the Trial tab (outcome settled): cache, card, payments.
function _trDropStageCard(email) {
  _trStageCache = _trStageCache.filter(function (a) { return (a.email || '') !== email; });
  var card = document.getElementById('trcard-' + emailToId(email || ''));
  if (card) (card.closest('.tr-card-plate') || card).remove();   // its whole plate
  _trPayRender();
  var body = document.getElementById('trialStageBody');
  if (body && !_trStageCache.length) body.innerHTML = _trStageNoneHtml();
}

// After a reply lands, redraw whichever stage is on screen.
function _trRefreshThreads(onDone) {
  var trial = document.getElementById('tab-trial');
  if (trial && trial.classList.contains('active')) { _trLoadStageThreads(onDone); return; }
  _trLoadThreads(onDone);
}

// Same reader as Initiate; it returns both stages in one payload.
function _trLoadStageThreads(onDone) {
  var url = getScriptUrl();
  if (!url) return;
  fetch(url + '?action=getFirstContactThreads')
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!d.success || !d.threads) return;
      _trThreadCache = d.threads;
      _trThreadsKnown = true;   // the same payload Initiate reads; the thread window reads it
      _trStageCache.forEach(function (a) {
        var id  = emailToId(a.email || '');
        var box = document.getElementById('fcth-' + id);
        if (!box) return;
        var t = d.threads[a.email];
        var msgs = (t && t.messages) || [];
        box.innerHTML =
          '<div style="margin-top:10px;border-top:1px solid var(--border);padding-top:16px">' +
            // A bounce is never hidden. It is the one thing on this card that
            // means something is broken right now.
            _trBounceRow(t) +
            _trThreadSummary(id, msgs) +
            // The same one button as Initiate (2026-12-08): Email/Text when
            // nothing has gone either way (booked straight into the calendar),
            // Thread once it has. Replaces Show and the old Email fallback.
            '<div class="inq-acts" style="margin-top:4px">' + _trConvBtnHtml(a) + '</div>' +
          '</div>';
      });
      if (onDone) onDone();
    })
    .catch(function () { /* leave the cards alone */ });
}

// Booking someone by hand belongs here, not in Initiate. Initiate is for people
// who inquired, and booking one of them is driven from their card. This is the
// other case: a trial that never came through the form. Own id prefix ("ts") so
// its fields cannot collide with Initiate's, since both panels live in the DOM.
// Opened from the small link on the title plate (index.html). It opens a window
// like every other form on this tab, rather than unfolding the form in the page.

var _tsBusy = false;

function _tsShowBook() {
  var ov = document.getElementById('tsOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.className = 'settings-overlay';
    ov.id = 'tsOverlay';
    ov.innerHTML = '<div class="settings-modal" id="tsModal" style="max-width:460px"></div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) _tsClose(); });
    document.body.appendChild(ov);
  }
  _tsBusy = false;
  // Title above each box, as in every other Trial window (2026-09-26).
  function inp(id, label, type) {
    return '<div style="flex:1;margin-bottom:24px"><label class="field-label" for="' + id + '">' + label + '</label>' +   // Trial window protocol (user, 2026-11-21; was 16)
      '<input class="rpm-field" id="' + id + '" type="' + (type || 'text') + '"></div>';
  }
  document.getElementById('tsModal').innerHTML =
    '<div class="settings-title"><span>Book a trial' +
      '<span class="win-sub"> · Manually</span></span>' +
      '<button class="settings-close" onclick="_tsClose()">✕</button></div>' +
    _tlCalIcon() +
    '<div style="display:flex;gap:12px">' + inp('tsFirst', 'First') + inp('tsLast', 'Last') + '</div>' +
    inp('tsEmail', 'Email', 'email') +
    inp('tsPhone', 'Phone', 'tel') +
    '<div class="field-label">Trial</div>' +
    '<div>' + _trDtHtml('ts') + '</div>' +
    '<div id="tsStatus" class="tl-msg" style="margin-top:12px"></div>' +
    // Same footer as the Book window on an inquiry card: green, bottom right,
    // because it creates a calendar event and mails the student.
    '<div class="tl-acts" style="display:flex;justify-content:flex-end">' +
      '<button class="db-mini-btn go" id="tsBookBtn" ' +
        'onclick="_trBook(\'ts\')" data-tip="Instant.\nCreates the calendar event.\nEmails them the confirmation." data-tip-wrap data-tip-left>Book</button>' +
    '</div>';
  ov.classList.add('open');
  var f = document.getElementById('tsFirst');
  if (f) f.focus();
}

function _tsClose() {
  if (_tsBusy) return;   // never close mid-send
  var ov = document.getElementById('tsOverlay');
  if (ov) ov.classList.remove('open');
}


// ─── TRIAL PAYMENTS ──────────────────────────────────────────────────────────
// Top of the tab, before any student is clicked, because a payment can arrive
// from someone you have not thought about yet. A per-student view only answers
// questions you already knew to ask.
//
// The filter is the trial rate, read from the rates chart, so a price change
// carries itself. There is no fallback rate on purpose: if the rate cannot be
// read we say so instead of filtering for the wrong number and looking empty.
var _trPayCache = [];
var _trPayOk    = false;   // did the payments call actually succeed?

function _trLoadPayments() {
  var url  = getScriptUrl();
  var body = document.getElementById('trialPayBody');
  if (!body) return;
  if (!url) { body.innerHTML = '<div class="empty-state">Set your Apps Script URL in settings first.</div>'; return; }
  body.innerHTML = '<div class="empty-state rpm-loading">Loading</div>';

  fetch(url + '?action=getTrialPayments')
    .then(function (r) { return r.json(); })
    .then(function (d) {
      _trPayCache = [];
      _trPayOk    = false;
      if (!d.success) {
        // d.error catches a missing router line, which otherwise reads as a
        // vague "could not load" and sends you looking in the wrong place.
        body.innerHTML = '<div class="empty-state">⚠ ' + inqEsc(d.message || d.error || 'Could not load') + '</div>';
        return;
      }
      _trPayCache = d.payments || [];
      _trPayOk    = true;
      _trPayRender();
    })
    .catch(function () { body.innerHTML = '<div class="empty-state">❌ Could not load.</div>'; });
}

// Drawn twice: once as soon as the payments land, then again when the booked
// list arrives and the match notes can be filled in.
function _trPayRender() {
  var body = document.getElementById('trialPayBody');
  if (!body) return;
  // Never draw over a failure. The booked list arriving is not news about the
  // payments, and redrawing here once turned "could not load" into the much
  // worse "No trial payments waiting", which reads as "nobody has paid".
  if (!_trPayOk) return;
  if (!_trPayCache.length) { body.innerHTML = '<div class="empty-state">None</div>'; _trPaintPaid(); return; }
  body.innerHTML = _trPayCache.map(_trPayCard).join('');
  _trPaintPaid();
}

// The trial payment (flagged by the backend) for one person, if it is still in
// the incoming list.
function _trTrialPayFor(email) {
  var e = (email || '').toLowerCase();
  return (_trPayCache || []).filter(function (p) { return p.trial && (p.trial.email || '').toLowerCase() === e; })[0] || null;
}

// Payments arrived: redraw each card's checklist (Payment step).
function _trPaintPaid() {
  // The payment itself now lives in the Payment step's window; this only
  // refreshes the checklist once the payments list has arrived.
  (_trStageCache || []).forEach(function (a) { _tlMarkEmail(a.email, {}); });
}

// Which booked trial does this payment look like? Full name first, then first
// name, the same order getIncomingPayments uses against the student sheets.
//
// A miss is not a failure, it is the interesting case: the name on the bank
// account is often the person's actual name, and the inquiry form has whatever
// they introduced themselves as. Seeing both before the lesson gives you
// something to ask them about in the first three minutes.
function _trPayMatch(name) {
  var n = (name || '').toLowerCase().trim();
  if (!n) return null;
  var first = n.split(' ')[0];
  var byFull = null, byFirst = null;
  (_trStageCache || []).forEach(function (a) {
    var an = (a.name || '').toLowerCase().trim();
    if (!an) return;
    if (an === n) byFull = a;
    else if (!byFirst && an.split(' ')[0] === first) byFirst = a;
  });
  return byFull || byFirst;
}

function _trPayCard(p) {
  // Until the booked list has loaded there is nothing to match against, and
  // claiming "not one of your booked trials" then would be a lie that corrects
  // itself a second later. Say nothing instead.
  var hit  = _trStageLoaded ? _trPayMatch(p.name) : null;
  var note = p.trial
    ? ''
    : !_trStageLoaded ? ''
    : hit
      ? '<div class="incoming-nomatch" style="color:var(--green)">→ ' + inqEsc(hit.name) + '</div>'
      : '<div class="incoming-nomatch">⚠ Not one of your booked trials</div>';
  return '<div class="incoming-card">' +
      '<div class="incoming-left">' +
        '<div class="incoming-name">' + inqEsc(p.name || '—') + '</div>' +
        '<div class="incoming-meta">' +
          '<span class="incoming-method ' + inqEsc((p.method || '').toLowerCase()) + '">' + inqEsc(p.method || '') + '</span>' +
          '<span class="incoming-amount">' + inqEsc(p.amount || '') + '</span>' +
          '<span class="incoming-date">' + inqEsc(String(p.date || '').replace(/,?\s*\d{4}$/, '')) + '</span>' +
        '</div>' +
        note +
      '</div>' +
    '</div>';
}


// ── Collapsed thread ─────────────────────────────────────────────────────────
// On the Trial tab they are already booked, so the exchange is background, not
// the job. It collapses to one line and opens when he wants to read it back,
// which in practice is just before the lesson.
//
// The one fact worth keeping visible is WHO WROTE LAST. That is the difference
// between waiting on them and them waiting on you, and it is the thing that let
// someone sit unnoticed for seven weeks before any of this existed.
//
// Initiate collapses the same way: long threads (quoted form notifications,
// tracking links) buried the cards.
// ── The thread window (2026-09-27) ──────────────────────────────────────────
// An email thread used to unfold inside the card, where it ran into the card's
// own fields. It opens in its own window now, like every other step: the
// messages, then Reply at the bottom. Initiate and Trial cards both use it.
function _trThreadEmail(id) {
  var c = _trThreadCache || {};
  var keys = Object.keys(c);
  for (var i = 0; i < keys.length; i++) if (emailToId(keys[i]) === id) return keys[i];
  // No thread yet (Contact, nothing written): find the card instead (2026-11-21).
  var cards = (_trAcceptedCache || []).concat(_trStageCache || []);
  for (var j = 0; j < cards.length; j++) if (cards[j].email && emailToId(cards[j].email) === id) return cards[j].email;
  return '';
}

var _trThreadWinEmail = '';

var _trThreadWinT = null, _trThreadWinCompose = false;

// focus: 'email' | 'text' (Contact's Email / Text buttons) puts the cursor in that side.
function _trThreadWin(id, focus) {
  var email = _trThreadEmail(id);
  if (!email) return;
  var a = _trFindAccepted(email) ||
          _trStageCache.filter(function (c) { return (c.email || '') === email; })[0] || {};
  // Contact uses this window too (user, 2026-11-21): with nothing written yet there is
  // no thread, so the window starts empty and the compose boxes hold the first-contact drafts.
  var t = (_trThreadCache || {})[email];
  if (!t) {
    var dg = (a.phone || '').toString().replace(/\D/g, '');
    if (dg.length > 10) dg = dg.slice(-10);
    t = { messages: [], phone: dg ? '+1' + dg : '' };
  }
  _trThreadWinEmail = email;
  _trThreadWinT = t;
  // From Contact's Email / Text buttons (a focus given) it is a COMPOSE window: the email and
  // the text side by side, no history; Show on the card is the Thread (user, 2026-11-21).
  var compose = !!focus;
  _trThreadWinCompose = compose;
  var first = (a.name || '').split(' ')[0];
  var ov = document.getElementById('thOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.className = 'settings-overlay';
    ov.id = 'thOverlay';
    ov.innerHTML = '<div class="settings-modal" id="thModal" style="max-width:460px"></div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) _trThreadWinClose(); });
    document.body.appendChild(ov);
  }
  document.getElementById('thModal').innerHTML =
    '<div class="settings-title"><span>' + inqEsc(a.name || email) +
      '<span class="win-sub"> · ' + (compose ? 'Compose' : 'Thread') + '</span></span>' +
      '<button class="settings-close" onclick="_trThreadWinClose()">✕</button></div>' +
    '<div style="margin:4px 0 18px">' + THREAD_WIN_ICON + '</div>' +
    _trBounceRow(t) +
    // Emails and texts apart, each in its own time order (user, 2026-11-20: one mixed thread was confusing).
    // A wide window in four parts (user, 2026-11-20): emails left, texts right, each with its own reply under it;
    // a line under the title, one down the middle, one between the messages and the replies.
    (function () {
      var tx = t.messages.filter(function (m) { return m.sms; }), em = t.messages.filter(function (m) { return !m.sms; });
      // EMAILS / TEXTS sit above the panels, outside their border (user, 2026-11-20).
      var head = function (label) { return '<div class="tr-cell tr-head"><label class="field-label tr-sec-l">' + label + '</label></div>'; };
      var msgs = function (label, list, none) { _trTagReactions(list); return '<div class="tr-cell tr-msgs' + (label === 'Emails' ? ' tr-emails' : '') + '">' + (list.length ? '<div class="tr-bubs">' + list.map(function (m) { return _trMsgRow(m, first); }).join('') + '</div>' : '<div class="tr-none">' + none + '</div>') + '</div>'; };
      // The first-contact templates only when nothing has gone either way yet; once you are
      // talking (texts or emails), the boxes start empty (user, 2026-11-21: template under Mario's texts was weird).
      var fresh = !t.messages.length && !!_trFindAccepted(email);
      // TO as a small title like SUBJECT, the address under it as plain text (user, 2026-11-21).
      var toLine = function (v) { return compose ? '<div class="th-to"><label class="field-label">To</label><div class="th-to-v">' + inqEsc(v) + '</div></div>' : ''; };
      // The email's buttons, status and preview. In the Compose window they sit at the bottom right
      // of the whole window, under the times (user, 2026-11-21); in the Thread under the email box.
      var emFirst = !t.threadId && !!_trFindAccepted(email);
      var emTail = (t.threadId || emFirst)
        ? '<div id="thStatus" style="margin-top:12px"></div>' +
          _tlActs((emFirst ? '<button class="link-btn" onclick="_trRenderPreview((document.getElementById(\'thBody\')||{}).value||\'\',\'thPrev\')">' + DETAILS_ICON + '<span>Preview</span></button>' : '') +
            '<button class="link-btn bright" id="thBtn" onclick="' + (emFirst ? '_trThreadWinFirst()' : '_trThreadWinSend(\'' + t.threadId + '\')') + '"' +
              (compose && emFirst && t.phone ? ' data-tip="Sends the email and the text together.\nThen they show in Intake Comms." data-tip-left data-tip-wrap' : '') + '>' + SEND_ICON + '<span>Send</span></button>') +
          (emFirst ? '<div id="thPrev"></div>' : '')
        : '';
      var emDown = compose && emFirst;   // buttons go to the bottom of the window
      var emReply = t.threadId
        ? '<div class="tr-cell tr-reply">' + toLine(email) + '<label class="field-label" for="thBody">Compose email</label>' +
            '<textarea id="thBody" rows="4" class="rpm-field"></textarea>' + (emDown ? '' : emTail) + '</div>'
        // No email thread yet: the first-contact email, with its subject and Preview (2026-11-21).
        : (emFirst
          ? '<div class="tr-cell tr-reply">' + toLine(email) + '<label class="field-label" for="thSubject">Subject</label>' +
              '<input id="thSubject" class="rpm-field" value="About Your Trial Lesson Request" style="margin-bottom:24px">' +
              '<label class="field-label" for="thBody">Compose email</label>' +
              '<textarea id="thBody" rows="' + (fresh ? 14 : 4) + '" class="rpm-field">' + (fresh ? inqEsc(_trFirstDraft(email, first)) : '') + '</textarea>' +
              (emDown ? '' : emTail) + '</div>'
          : '<div class="tr-cell tr-reply"></div>');
      // Nothing texted yet: the box starts with the first-contact text, and the button says Send (nothing to reply to).
      var txReply = t.phone
        ? '<div class="tr-cell tr-reply">' + toLine(_trPhonePretty(t.phone) || t.phone) + '<label class="field-label" for="thTxBody">Compose text</label>' +
            // Compose window: the text as an editable blue bubble, like the other text windows (user, 2026-11-21).
            (compose
              ? '<div class="ts-thread tv-rv-thread rv-thread"><div id="thTxBody" class="ts-bub tv-rv-bub rv-bub" contenteditable="plaintext-only">' + (fresh ? inqEsc(_trSmsText(first)) : '') + '</div></div>'
              : '<textarea id="thTxBody" rows="4" class="rpm-field"></textarea>') +
            // Compose window: no Send of its own, the one Send at the bottom sends both (user, 2026-12-10).
            (compose ? '' : '<div id="thTxStatus" style="margin-top:12px"></div>' +
            _tlActs('<button class="link-btn bright" id="thTxBtn" onclick="_trThreadWinText()">' +
              (t.messages.some(function (m) { return m.sms; }) ? REPLY_ICON + '<span>Reply</span>' : SEND_ICON + '<span>Send</span>') + '</button>')) + '</div>'   // emails Send, texts Reply (user, 2026-11-20)
        : '<div class="tr-cell tr-reply"></div>';
      // Third part, full width: the open times to offer, ticked ones written into the email (user, 2026-11-21).
      var times = _trFindAccepted(email)
        ? '<div class="tr-cell th-times"><label class="field-label">Available times</label><div id="thTimes"><div class="empty-state rpm-loading">Loading</div></div>' +
            (emDown ? '<div class="th-foot">' + emTail + '</div>' : '') + '</div>'
        : '';
      if (compose) return '<div class="tr-cols th-compose">' + head('Email') + head('Text') + emReply + txReply + times + '</div>';
      return '<div class="tr-cols">' + head('Emails') + head('Texts') + msgs('Emails', em, 'No emails yet') + msgs('Texts', tx, 'No texts yet') + emReply + txReply + '</div>';
    })();
  ov.classList.add('open');
  if (compose && _trFindAccepted(email)) _trCmpLoadTimes(email);
  var fe = focus && document.getElementById(focus === 'text' ? 'thTxBody' : 'thBody');
  if (fe) {
    fe.focus();
    if (focus === 'text') {
      if (fe.setSelectionRange) fe.setSelectionRange(fe.value.length, fe.value.length);
      else { var rg = document.createRange(); rg.selectNodeContents(fe); rg.collapse(false); var sl = window.getSelection(); sl.removeAllRanges(); sl.addRange(rg); }
    }
  }
}

// ── Compose window: Available times (user, 2026-11-21) ───────────────────────
// The next two weeks of teaching-grid times, by day: open, half (the free half of
// a biweekly slot: biweekly only) and pencilled (held for someone's trial, shown
// dim). A tick writes the time into the email under the times question, in date
// order; the ticks are saved as offers (3-day holds, card chips) only when the
// email goes out. Same rules as the Available times window (_trAvSquare).
var _trCmp = null;   // { email, picks: [{date, time}], orig: [{date, time}] }
var _TR_LABEL_RE = /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}, \d{1,2}:\d{2} (am|pm)$/;

function _trCmpLoadTimes(email) {
  var url = getScriptUrl();
  var box = document.getElementById('thTimes');
  if (!url || !box) return;
  var mine = _trOffersFor(email).map(function (o) { return { date: o.date, time: o.time }; });
  _trCmp = { email: email, picks: mine.slice(), orig: mine.slice(), cells: null };
  var fixed  = fetch(url + '?action=getFixedCalendar').then(function (r) { return r.json(); });
  var events = new Promise(function (res) { _trLoadAvEvents(res); });
  Promise.all([fixed, events]).then(function (r) {
    if (!_trCmp || _trCmp.email !== email) return;
    if (!r[0] || !r[0].success || !r[1]) { rpmFail(box, 'Could not read the calendar', 'left'); return; }
    _trCmp.cells = _fcCells(r[0].students || [], r[0].pencilled || []);
    _trCmpPaint();
  }).catch(function () { rpmFail(box, 'Could not read the calendar', 'left'); });
}

function _trCmpPaint() {
  var box = document.getElementById('thTimes');
  if (!box || !_trCmp || !_trCmp.cells) return;
  // Three columns (user, 2026-11-21): Weekly spots once each, at their next free date
  // (Week A or B doesn't matter for them); Biweekly spots tagged with their free week;
  // Pencilled, held for someone's trial, dim.
  var w = _trAvWeeks(), anchorA = new Date(2026, 8, 14);
  var DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var cols = { open: [], half: [], pencilled: [] }, seen = {};
  for (var k = 0; k < 14; k++) {
    var day = new Date(w.mon.getFullYear(), w.mon.getMonth(), w.mon.getDate() + k);
    if (day <= w.today) continue;
    var dIdx = k % 7, date = _trYmd(day);
    var monK = new Date(w.mon.getFullYear(), w.mon.getMonth(), w.mon.getDate() + (k < 7 ? 0 : 7));
    var wk = (Math.round((monK - anchorA) / 604800000) % 2 + 2) % 2 === 0 ? 'A' : 'B';
    (FC_GRID[dIdx] || []).forEach(function (m) {
      if (_trAvBusy(date, m)) return;
      var c = _trCmp.cells[dIdx + '|' + m];
      var holder = c && (c.weekly[0] || c[wk][0]);
      if (holder && !holder.pencil) return;
      var kind = holder ? 'pencilled' : (c ? 'half' : 'open');
      if (kind === 'open') { if (seen[dIdx + '|' + m]) return; seen[dIdx + '|' + m] = true; }
      var time = _trHhmm(m), h = Math.floor(m / 60);
      var on = _trCmp.picks.some(function (p) { return p.date === date && p.time === time; });
      var tip = kind === 'pencilled' ? 'Pencilled for ' + holder.name + '\'s trial.' : kind === 'half' ? 'Biweekly only, opposite ' + (c.A[0] || c.B[0]).name + '.' : 'Open, weekly or biweekly.';
      cols[kind].push('<label class="th-t' + (kind === 'pencilled' ? ' pen' : '') + '" data-tip="' + _msAttr(tip) + '" data-tip-left>' +
          '<input type="checkbox"' + (on ? ' checked' : '') + ' onchange="_trCmpPick(\'' + date + '\',\'' + time + '\',this.checked)">' +
          '<span class="th-tt">' + DAYS[day.getDay()] + ', ' + MON[day.getMonth()] + ' ' + day.getDate() + ' \u00b7 ' + _trShortTime(m) + (h < 12 ? ' am' : ' pm') + '</span>' +
          (kind === 'half' ? '<span class="th-tag">Week ' + wk + '</span>' : '') +
        '</label>');
    });
  }
  var col = function (title, list) {
    return '<div class="th-col"><div class="th-col-l">' + title + '</div>' + (list.length ? list.join('') : '<div class="th-none">None</div>') + '</div>';
  };
  // Which week is which, first (user, 2026-11-21): the Biweekly tags read against it.
  var wkOf = function (n) { var mm = new Date(w.mon.getFullYear(), w.mon.getMonth(), w.mon.getDate() + n * 7); return (Math.round((mm - anchorA) / 604800000) % 2 + 2) % 2 === 0 ? 'A' : 'B'; };
  box.innerHTML = '<div class="th-wkline">This week: Week ' + wkOf(0) + '</div>' +   // next week is the other one (user, 2026-11-21)
    '<div class="th-cols">' + col('Weekly spots', cols.open) + col('Biweekly spots', cols.half) + col('Pencilled', cols.pencilled) + '</div>';
}

// A tick adds or takes out the time, then the email's times block is rewritten.
function _trCmpPick(date, time, on) {
  if (!_trCmp) return;
  _trCmp.picks = _trCmp.picks.filter(function (p) { return !(p.date === date && p.time === time); });
  if (on) _trCmp.picks.push({ date: date, time: time });
  _trCmp.picks.sort(function (x, y) { return (x.date + x.time) < (y.date + y.time) ? -1 : 1; });
  var ta = document.getElementById('thBody');
  if (!ta) return;
  var labels = _trCmp.picks.map(function (p) { return _trOfferLabel(p); });
  var val = ta.value, i = val.indexOf(_TR_OFFER_Q);
  if (i !== -1) {
    // Under the question: Q, a blank line, the times, a blank line, the rest.
    var rest = val.slice(i + _TR_OFFER_Q.length).replace(/^\n\n/, '');
    var lines = rest.split('\n');
    while (lines.length && _TR_LABEL_RE.test(lines[0])) lines.shift();
    rest = lines.join('\n').replace(/^\n+/, '');
    ta.value = val.slice(0, i) + _TR_OFFER_Q + '\n\n' + (labels.length ? labels.join('\n') + '\n\n' : '\n\n\n') + rest;
  } else {
    // A reply with no question: the times sit at the end.
    var ls = val.replace(/\n+$/, '').split('\n');
    while (ls.length && _TR_LABEL_RE.test(ls[ls.length - 1])) ls.pop();
    var base = ls.join('\n').replace(/\n+$/, '');
    ta.value = base + (labels.length ? (base ? '\n\n' : '') + labels.join('\n') : '');
  }
}

// After the email went out: what was ticked becomes the offers (setOffer, same as Available times).
function _trCmpSaveOffers(email) {
  var url = getScriptUrl();
  if (!url || !_trCmp || _trCmp.email !== email) return;
  var a = _trFindAccepted(email) || {}, key = function (p) { return p.date + ' ' + p.time; };
  var was = _trCmp.orig.map(key), now = _trCmp.picks.map(key);
  var add = _trCmp.picks.filter(function (p) { return was.indexOf(key(p)) === -1; });
  var drop = _trCmp.orig.filter(function (p) { return now.indexOf(key(p)) === -1; });
  var u = new Date(); u.setDate(u.getDate() + 3);
  add.forEach(function (p) { _trOffers.push({ email: email, name: a.name || email, date: p.date, time: p.time, until: _trYmd(u) }); });
  _trOffers = _trOffers.filter(function (o) { return !(o.email === email && drop.some(function (p) { return p.date === o.date && p.time === o.time; })); });
  _trCmp.orig = _trCmp.picks.slice();
  _trPaintOfferLines();
  add.map(function (p) { return [p, 1]; }).concat(drop.map(function (p) { return [p, 0]; })).forEach(function (x) {
    fetch(url + '?action=setOffer&email=' + encodeURIComponent(email) + '&name=' + encodeURIComponent(a.name || '') +
          '&date=' + x[0].date + '&time=' + x[0].time + '&on=' + x[1])
      .then(function (r) { return r.json(); })
      .then(function (d) { if (!d.success) throw d.message || ''; })
      .catch(function () { rpmToast('fail', 'Unsuccessful', 'The email went out, but an offered time was not saved'); });
  });
}

// The first email to someone in Contact, sent from the Thread window (2026-11-21).
// Same call as the old Compose window (sendFirstContact, the inquiry's col).
function _trThreadWinFirst() {
  var url = getScriptUrl(), email = _trThreadWinEmail;
  var st = document.getElementById('thStatus'), btn = document.getElementById('thBtn');
  var win = document.getElementById('thModal'), ov = document.getElementById('thOverlay');
  var body = (document.getElementById('thBody') || {}).value || '';
  var subject = (document.getElementById('thSubject') || {}).value || '';
  if (!url || !email) return;
  if (!body.trim()) { rpmHalf(st, 'Write something first'); return; }
  // Compose window: the text goes with the email, one Send (user, 2026-12-10).
  var txEl = _trThreadWinCompose ? document.getElementById('thTxBody') : null;
  var txBody = txEl ? _trSmsPlain((txEl.tagName === 'DIV' ? txEl.innerText : txEl.value) || '') : '';
  var txTo = txEl && _trThreadWinT && _trThreadWinT.phone;
  if (txEl && txTo && !txBody.trim()) { rpmHalf(st, 'Write the text too'); return; }
  st.innerHTML = '';
  btn.disabled = true; _trSetLabel(btn, 'Sending…');
  rpmBusy(win, btn, true); ov._busy = true;
  var card = _trFindAccepted(email);
  fetch(url + '?action=sendFirstContact&email=' + encodeURIComponent(email) +
        '&col=' + encodeURIComponent((card && card.col) || '') +
        '&subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body))
    .then(function (r) { return r.json(); })
    .then(function (d) {
      // Still busy while the text goes (the busy look ends below).
      if (!d.success) { rpmBusy(win, btn, false); ov._busy = false; btn.disabled = false; _trSetLabel(btn, 'Send'); rpmFail(st, d.message || ''); return; }
      _trCmpSaveOffers(email);
      // The email is out; now the text, if there is one.
      var textSent = !txTo ? Promise.resolve(true) :
        fetch(url + '?action=sendCommsReply&to=' + encodeURIComponent(txTo) + '&body=' + encodeURIComponent(txBody))
          .then(function (r) { return r.json(); })
          .then(function (x) { if (!x.success) throw new Error(x.message || ''); return true; });
      textSent.then(function () {
        rpmBusy(win, btn, false); ov._busy = false;
        _trSetLabel(btn, 'Sent ✓');
        _trLoadAccepted();
        _trRefreshThreads();
        // Both out: the window closes; the conversation carries on in Intake Comms (user, 2026-12-10).
        setTimeout(function () { _trThreadWinClose(); }, 900);
      }).catch(function () {
        rpmBusy(win, btn, false); ov._busy = false;
        _trSetLabel(btn, 'Sent ✓');
        _trLoadAccepted();
        _trRefreshThreads();
        rpmFail(st, 'The email went out, the text did not. Send the text from Intake Comms.');
      });
    })
    .catch(function () {
      rpmBusy(win, btn, false); ov._busy = false;
      btn.disabled = false; _trSetLabel(btn, 'Send');
      rpmFail(st, 'No answer from Google. It may have gone out: check Sent mail before sending again.');
    });
}

function _trThreadWinClose() {
  var ov = document.getElementById('thOverlay');
  if (ov && !ov._busy) ov.classList.remove('open');
}

function _trThreadWinSend(threadId) {
  var url = getScriptUrl();
  var ta = document.getElementById('thBody'), st = document.getElementById('thStatus');
  var btn = document.getElementById('thBtn'), win = document.getElementById('thModal');
  var ov = document.getElementById('thOverlay');
  if (!url || !ta) return;
  var body = ta.value || '';
  if (!body.trim()) { rpmHalf(st, 'Write something first'); return; }
  st.innerHTML = '';
  btn.disabled = true; _trSetLabel(btn, 'Sending…');
  rpmBusy(win, btn, true); ov._busy = true;
  fetch(url + '?action=replyFirstContact&threadId=' + encodeURIComponent(threadId) + '&body=' + encodeURIComponent(body))
    .then(function (r) { return r.json(); })
    .then(function (d) {
      rpmBusy(win, btn, false); ov._busy = false;
      if (!d.success) { btn.disabled = false; _trSetLabel(btn, 'Send'); rpmFail(st, d.message || ''); return; }
      // Success says nothing: the button reads Sent ✓, then the window redraws
      // with the reply in the thread and the cards behind it catch up.
      _trSetLabel(btn, 'Sent ✓');
      _trCmpSaveOffers(_trThreadWinEmail);
      var id = emailToId(_trThreadWinEmail || '');
      _trRefreshThreads(function () {
        var o = document.getElementById('thOverlay');
        if (o && o.classList.contains('open')) _trThreadWin(id);   // after a send the window is the Thread (user, 2026-11-21)
      });
      // From a Trial card, still repaint Initiate so its New message flag clears.
      var trial = document.getElementById('tab-trial');
      if (trial && trial.classList.contains('active')) _trLoadThreads();
    })
    .catch(function () {
      rpmBusy(win, btn, false); ov._busy = false;
      btn.disabled = false; _trSetLabel(btn, 'Send');
      rpmFail(st, 'No answer from Google. It may have gone out: check Sent mail before sending again.');
    });
}

function _trThreadWinText() {
  var t = (_trThreadCache || {})[_trThreadWinEmail] || _trThreadWinT;   // no thread yet: the phone from the card
  if (!t || !t.phone) return;
  var tb = document.getElementById('thTxBody') || document.getElementById('thBody') || {};
  _trTextSend(t.phone, (tb.tagName === 'DIV' ? tb.innerText : tb.value) || '',   // the bubble is a contenteditable div   // the texts side's own box (2026-11-20)
    document.getElementById('thTxBtn'), document.getElementById('thTxStatus') || document.getElementById('thStatus'),
    document.getElementById('thModal'), document.getElementById('thOverlay'),
    function () {
      var id = emailToId(_trThreadWinEmail || '');
      _trRefreshThreads(function () {
        var o = document.getElementById('thOverlay');
        if (o && o.classList.contains('open')) _trThreadWin(id);   // after a send the window is the Thread (user, 2026-11-21)
      });
      var trial = document.getElementById('tab-trial');
      if (trial && trial.classList.contains('active')) _trLoadThreads();
    });
}

function _trThreadSummary(id, msgs) {
  if (!msgs.length) {
    return '<div style="font-family:\'DM Mono\',monospace;font-size:10px;color:var(--muted);margin-bottom:8px">' +
        'Nothing sent yet.' +
      '</div>';
  }
  var real = msgs.filter(function (m) { return !m.reaction; });   // a Gmail 🎸 isn't a message
  var last = real[real.length - 1] || msgs[msgs.length - 1];
  // Who wrote last is the only thing worth saying (is it your turn or
  // theirs); the count said nothing. Grey, a step darker than Show, on its
  // own line under it (2026-09-27).
  // No Show button any more: the card's one Thread button opens it (2026-12-08).
  return '<div id="fcsum-' + id + '" style="display:flex;flex-direction:column;align-items:flex-start;gap:8px;margin-bottom:8px">' +
      '<span style="font-family:\'DM Mono\',monospace;font-size:10px;color:color-mix(in srgb, var(--muted) 72%, transparent)">' +
        'Last: ' + (last.fromMe ? 'You' : 'Them') + (last.sms ? ' · Text' : ' · Email') +
      '</span>' +
    '</div>';
}


// ── The one conversation button (user, 2026-12-08) ──────────────────────────
// Email and texts live in the same thread, so the card has ONE door to it.
// Before anything has gone either way it reads Email/Text and opens the
// Compose window (first-contact email + text side by side); the moment a
// message exists it reads Thread and opens the conversation. Same on Initiate
// and Trial. The label follows the thread cache; the click decides afresh, so
// a click before the threads load still lands in the right window.
// Until the threads have loaded we do not know which it is, so the button
// waits (disabled, "Thread") rather than say Email/Text and then flip.
var _trThreadsKnown = false;

function _trConvHas(email) {
  var t = (_trThreadCache || {})[email];
  return !!(t && t.messages && t.messages.length);
}

function _trConvInner(has) {
  return has ? TEXT_ICON + '<span>Thread</span>'
             : ENVELOPE_ICON + TEXT_ICON + '<span>Email/Text</span>';
}

function _trConvTip(has) {
  return has ? 'Opens a window.\nThe emails and texts with them.\nReply by email or text from there.'
             : 'Opens a window.\nFirst-contact email and text, side by side.\nNothing sends until you press Send.\n(Not in Email list.)';
}

function _trConvBtnHtml(a) {
  var id = emailToId(a.email || '');
  var has = !_trThreadsKnown || _trConvHas(a.email || '');
  return '<button class="link-btn amber opens-window" id="fcconv-' + id + '"' + (_trThreadsKnown ? '' : ' disabled') +
    ' onclick="_trConvOpen(\'' + id + '\')" ' +
    'data-tip="' + _trConvTip(has) + '" data-tip-wrap>' + _trConvInner(has) + '</button>';
}

function _trConvSyncAll() {
  Array.prototype.forEach.call(document.querySelectorAll('[id^="fcconv-"]'), function (b) {
    var has = _trConvHas(_trThreadEmail(b.id.slice(7)));
    b.disabled = false;
    b.innerHTML = _trConvInner(has);
    b.setAttribute('data-tip', _trConvTip(has));
  });
}

function _trConvOpen(id) {
  var email = _trThreadEmail(id);
  if (!email) return;
  if (_trConvHas(email)) _trThreadWin(id); else _trThreadWin(id, 'email');
}


// ─── MAKE STUDENT ────────────────────────────────────────────────────────────
// Opens only once every checklist step is done, so everything it needs was
// already decided on the card: name, frequency, first lesson (Trial Lessons
// row), phone and availability (same row, inquiry as fallback). All that is
// left here is the rate and the welcome text, then one button.
//
// While it runs the window is locked and says so; when it ends it says Done
// (or which step failed) in big letters, and stays open until closed.
// Backend: makeStudent (RPM_MakeStudent.gs).
var _ms = null;
var _msRates = null;   // { weekly: 110, biweekly: 120 }

var _MS_MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
var _MS_DAYS   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

function _msOpen(email) {
  var a = _trStageCache.filter(function (x) { return (x.email || '') === email; })[0];
  if (!a) return;
  var st = _trStepState(a);
  if (!st.ready) {
    // Tidied 2026-09-26: the card's own step buttons (same numbers, same
    // look), each opening its step; the title-above-box label; terms-not-back
    // in the summary line's amber caps; no OK, the ✕ closes it like every
    // step window.
    var steps = _trSteps(a);
    var all = steps.filter(function (x) { return !x.lesson; })
                .concat(steps.filter(function (x) { return x.lesson; }));
    var rows = all.map(function (x, n) {
      if ((x.lesson && !x.required) || st[x.key]) return '';
      return '<div class="tr-step"><span class="tr-step-n">' + (n + 1) + '.</span>' +
        '<button class="tr-step-b' + (x.lesson ? ' lesson' : '') + '" ' +
          'onclick="_msClose();' + _trStepClick(a, x.key) + '"><span>' + x.label + '</span></button></div>';
    }).join('');
    _msOverlay();
    document.getElementById('msModal').innerHTML =
      '<div class="settings-title"><span>' + inqEsc(a.name || '') +
        '<span class="win-sub"> · Not ready yet</span></span>' +
        '<button class="settings-close" onclick="_msClose()">✕</button></div>' +
      // Trial window protocol (user, 2026-11-21): small title, 10 to the list, 24 to the next line.
      (rows ? '<div class="field-label">Missing steps</div>' +
              '<div class="tr-col" style="margin-bottom:24px">' + rows + '</div>' : '') +
      (st.termsBack ? '' :
        '<div class="pt-sum" style="margin-top:0;cursor:pointer" onclick="_msClose();_tlOpen(\'' + _trEsc(email) + '\',\'status\')">' +
          '<span class="pt-freq">Terms not back yet</span></div>');
    return;
  }
  var s = a.lesson || {};
  _ms = {
    card: a,
    name: [s.first, s.last].filter(_trFilled).join(' ').trim() || a.name || '',
    cadence: String(s.frequency || '').toLowerCase() === 'biweekly' ? 'biweekly' : 'weekly',
    start: _trFirstLessonDate(s.firstLesson),
    rateEdited: false, busy: false, done: false
  };

  _msOverlay();
  _msRenderForm();
  _msLoadRates();
}

function _msOverlay() {
  var ov = document.getElementById('msOverlay');
  if (!ov) {
    ov = document.createElement('div');
    ov.className = 'settings-overlay';
    ov.id = 'msOverlay';
    ov.innerHTML = '<div class="settings-modal" id="msModal" style="max-width:460px;max-height:90vh;overflow-y:auto"></div>';
    ov.addEventListener('click', function (e) { if (e.target === ov) _msClose(); });
    document.body.appendChild(ov);
  }
  ov.classList.add('open');
}

function _msClose() {
  if (_ms && _ms.busy) return;     // never close mid-write
  var ov = document.getElementById('msOverlay');
  if (ov) ov.classList.remove('open');
  _ms = null;
}

// Default first lesson for Pick a time: the pencilled spot if one was picked
// (next date on that weekday, at that time), otherwise the trial's weekday and
// time one week later, moved forward a week at a time until it is in the future.
function _msDefaultStart(a) {
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var date;
  var sp = _tlParseSpot(a.lesson && a.lesson.pencilledSpot);
  if (sp) {
    date = new Date(today); date.setDate(date.getDate() + 1);
    while (date.getDay() !== sp.day) date.setDate(date.getDate() + 1);
    return { date: date, mins: sp.mins };
  }
  var m = String(a.trialDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    date = new Date(+m[1], +m[2] - 1, +m[3] + 7);
    while (date <= today) date.setDate(date.getDate() + 7);
  } else {
    date = new Date(today); date.setDate(date.getDate() + 7);
  }
  var t = String(a.trialTime || '').match(/^(\d{1,2}):(\d{2})$/);
  return { date: date, mins: t ? (+t[1] * 60 + +t[2]) : 17 * 60 };
}

function _msLbl(t) { return '<label class="field-label" style="margin-top:6px">' + t + '</label>'; }
function _msAttr(v) { return inqEsc(v == null ? '' : String(v)).replace(/"/g, '&quot;'); }
function _msPad(n) { return (n < 10 ? '0' : '') + n; }

function _msWhenLabel() {
  var d = _ms.start;
  if (!d) return '';
  var h = d.getHours(), mi = d.getMinutes();
  return _MS_DAYS[d.getDay()] + ', ' + _MS_MONTHS[d.getMonth()] + ' ' + d.getDate() +
         ' at ' + ((h % 12) || 12) + ':' + _msPad(mi) + (h < 12 ? ' AM' : ' PM');
}

function _msRenderForm() {
  var a  = _ms.card;
  var st = _trStepState(a);
  var rate = (_msRates && _msRates[_ms.cadence]) || '';
  var tp = _trTrialPayFor(a.email);

  // Same look as the trial step windows (2026-11-12, user: "looks nothing
  // like portal windows"): icon, labelled boxes, link-btn actions bottom
  // right, the welcome text below in a plain box.
  function ro(id, label, v) {
    return '<div class="tl-f"><div class="field-label">' + label + '</div>' +
      '<div class="ms-val" id="' + id + '">' + inqEsc(v == null ? '' : String(v)) + '</div></div>';   // decided already: plain text, not a box (user, 2026-11-21)
  }
  // Only what is missing gets a line, in the amber summary caps.
  var miss = [];
  if (!tp) miss.push('No trial payment found');
  if (!st.termsBack) miss.push(st.termsSent ? 'Terms not back' : 'Terms not sent');

  document.getElementById('msModal').innerHTML =
    '<div class="settings-title"><span>' + inqEsc(_ms.name) +
      '<span class="win-sub"> · Confirm student</span></span>' +
      '<button class="settings-close" id="msX" onclick="_msClose()">✕</button></div>' +
    ro('msFreq', 'Frequency', _ms.cadence === 'biweekly' ? 'Biweekly' : 'Weekly') +
    ro('msWhen', 'First lesson', _msWhenLabel()) +
    ro('msRateTxt', 'Rate', rate ? '$' + rate + ' per lesson' : 'Loading…') +
    '<input type="hidden" id="msRate" value="' + _msAttr(rate) + '">' +
    (miss.length ? '<div class="pt-sum ms-gap" style="margin:0"><span class="pt-freq">' + miss.join(' · ') + '</span></div>' : '') +
    '<label class="ms-gap" style="display:flex;align-items:center;gap:8px;font-family:\'DM Mono\',monospace;font-size:12px;color:var(--t-normal)">' +   // was --t-bright, too bright (user, 2026-11-21)
      '<input type="checkbox" id="msText" checked onchange="_msTextToggle()"> Send welcome text</label>' +
    _tlActs('<button class="link-btn bright" id="msGoBtn" onclick="_msMake()"><span>Confirm as student</span></button>') +
    '<div id="msResult"></div>' +
    '<div id="msPreview"></div>';
  _msRateHint();
  _msPreviewText();   // opens on its own at the bottom (user, 2026-11-12)
}

// The exact welcome text Make Student will send, from the backend's
// read-only getMakeStudentPreview (smsText), as plain text in a box.
function _msPreviewText() {
  var url = getScriptUrl();
  if (!url || !_ms) return;
  var box = document.getElementById('msPreview');
  box.innerHTML = '<div class="empty-state rpm-loading">Loading</div>';
  // The rate isn't in the text, and it may not have loaded yet: a stand-in
  // keeps the read-only preview from refusing an empty rate.
  var q = _msQuery().replace(/(^|&)rate=(&|$)/, '$1rate=1$2');
  fetch(url + '?action=getMakeStudentPreview&' + q)
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!_ms) return;
      if (!d || !d.success) { rpmFail(box, (d && d.message) || 'No preview'); return; }
      // A blue text bubble, like the other text-template windows (user, 2026-11-21; was a plain box).
      box.innerHTML = '<div style="margin-top:16px"><div class="ts-thread tv-rv-thread rv-thread">' +
        '<div class="ts-bub tv-rv-bub rv-bub" style="white-space:pre-wrap">' + inqEsc(d.smsText || '') + '</div></div></div>';
    })
    .catch(function () { rpmFail(box, 'could not reach Google'); });
}

// No text, nothing to preview.
function _msTextToggle() {
  var on = document.getElementById('msText').checked;
  if (on) _msPreviewText(); else document.getElementById('msPreview').innerHTML = '';
}

function _msRateHint() {
  var el = document.getElementById('msRateHint');
  if (!el) return;
  if (!_msRates) return rpmSetLoading(el, 'Loading website rates');
  el.textContent = 'Website: weekly $' + (_msRates.weekly || '?') + ' · biweekly $' + (_msRates.biweekly || '?');
}

function _msLoadRates() {
  var url = getScriptUrl();
  if (!url) return;
  fetch(url + '?action=getWebsiteRates')
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!d || !d.success) return;
      _msRates = {};
      (d.rates || []).forEach(function (r) {
        var t = String(r.type || '').toLowerCase();
        if (t === 'weekly' || t === 'biweekly') _msRates[t] = r.rate;
      });
      if (!_ms) return;
      var el = document.getElementById('msRate');
      if (el && !_ms.rateEdited && _msRates[_ms.cadence] && String(el.value) !== String(_msRates[_ms.cadence])) {
        el.value = _msRates[_ms.cadence];
        var tx = document.getElementById('msRateTxt');
        if (tx) tx.textContent = '$' + el.value + ' per lesson';
        _msPreviewText();   // the welcome text was built before the rate arrived (showed "$4 / 4 lessons")
      }
      _msRateHint();
    })
    .catch(function () {});
}

function _msQuery() {
  var a = _ms.card, s = a.lesson || {}, d = _ms.start;
  var q = {
    name: _ms.name,
    email: a.email || '',
    cadence: _ms.cadence,
    date: d.getFullYear() + '-' + _msPad(d.getMonth() + 1) + '-' + _msPad(d.getDate()),
    time: _msPad(d.getHours()) + ':' + _msPad(d.getMinutes()),
    rate: document.getElementById('msRate').value,
    // The Trial Lessons row first (edited at the lesson), the inquiry second.
    phone: s.phone || a.phone || '',
    availability: s.availability || a.availability || '',
    sendText: document.getElementById('msText').checked ? '1' : '0'
  };
  return Object.keys(q).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&');
}

function _msLine(t, color) {
  return '<div style="font-family:\'DM Mono\',monospace;font-size:12px;line-height:1.5;margin-bottom:3px;color:' +
    (color || 'var(--text)') + '">' + inqEsc(t) + '</div>';
}

function _msSteps(steps) {
  return (steps || []).map(function (st) {
    var bad = st.indexOf('⚠') === 0;
    return _msLine((bad ? '' : '✓ ') + st, bad ? 'var(--accent)' : 'var(--muted)');
  }).join('');
}

// Locks every control in the window while the write runs.
function _msLock(on) {
  ['msRate', 'msText', 'msGoBtn'].forEach(function (id) { var el = document.getElementById(id); if (el) el.disabled = on; });
  var x = document.getElementById('msX');
  if (x) x.style.visibility = on ? 'hidden' : '';
}

function _msMake() {
  var url = getScriptUrl();
  if (!url || !_ms || _ms.busy) return;
  var rate = parseFloat(String(document.getElementById('msRate').value || '').replace(/[^0-9.]/g, ''));
  var res = document.getElementById('msResult');
  if (!isFinite(rate) || rate <= 0) { rpmHalf(res, 'Enter the rate first'); return; }

  var email = _ms.card.email || '';
  var qs = _msQuery();
  _ms.busy = true;
  _msLock(true);
  var go = document.getElementById('msGoBtn');
  // Same as every window: it dims, the button's dots say it is working.
  // It takes about half a minute; the ✕ is hidden until it lands.
  go.style.cursor = 'wait';
  go.textContent = 'Confirming…';
  res.innerHTML = '';
  var msWin = document.getElementById('msModal');
  rpmBusy(msWin, go, true);

  fetch(url + '?action=makeStudent&confirm=1&' + qs)
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (!_ms) return;
      _ms.busy = false;
      rpmBusy(msWin, go, false);
      if (!d.success) {
        // Seven jobs in one: the list of which went through stays, because
        // "Unsuccessful" alone would not say what is half done.
        _msLock(false);
        go.style.cursor = 'pointer';
        go.textContent = 'Confirm as student';
        res.innerHTML = '<div id="msFail" style="margin-top:12px"></div>' + _msSteps(d.steps);
        rpmFail('msFail', d.message || '');
        return;
      }
      _ms.done = true;
      _trDropStageCard(email);
      var warns = (d.steps || []).filter(function (st) { return st.indexOf('⚠') === 0; }).length;
      // Success says nothing: the window closes and the card leaves the tab.
      if (!warns) { _msClose(); return; }
      // Half-success: done, but some steps need a look. Say which.
      document.getElementById('msModal').innerHTML =
        '<div class="settings-title"><span>' + inqEsc(_ms.name) + '<span class="win-sub"> · Confirm student</span></span>' +
          '<button class="settings-close" onclick="_msClose()">✕</button></div>' +
        '<div id="msHalf"></div>' +
        '<div style="margin-top:12px">' + _msSteps(d.steps) + '</div>';
      rpmHalf('msHalf', 'Done, ' + warns + ' step' + (warns === 1 ? '' : 's') + ' need a look',
        d.name + ' is a student' + (d.id ? ' (id ' + d.id + ')' : '') + '. The steps marked ⚠ below did not finish.', 'left');
    })
    .catch(function () {
      if (!_ms) return;
      _ms.busy = false;
      rpmBusy(msWin, go, false);
      _msLock(false);
      go.style.cursor = 'pointer';
      go.textContent = 'Confirm as student';
      res.innerHTML = '<div id="msFail" style="margin-top:12px"></div>';
      rpmFail('msFail', 'No answer from Google. It may have gone through: check the Counter before trying again.');
    });
}

