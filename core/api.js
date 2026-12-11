// ─── CORE / API.JS ───────────────────────────────────────────────────────────

// Google retry (2026-10-07): now and then Apps Script answers with an HTML
// error page instead of JSON (or the request drops), and the portal showed
// "Unsuccessful" / stuck Loading. READS only (get…, preview…, check…, audit…)
// are tried again, twice, 1.5s then 3s apart. Writes are never retried: the
// error page doesn't say whether the write already happened.
//
// Silent calls (2026-12-09): about 1 call in 10 to Google gets no answer at all,
// on Google's side (it takes the connection and goes quiet), so a tab sat on
// Loading forever and the retry above never started. Now:
//   READS: if there's no answer after 15s, a second copy is sent; after 35s, a
//   third. The first good answer wins; a slow read that's still working isn't
//   cut off. After 2 minutes with nothing, it fails like any other error.
//   WRITES: still never retried. After 2 minutes with no answer the browser
//   stops waiting, so the tab shows its error instead of hanging. That does not
//   undo a write Google already ran.
(function () {
  var realFetch = window.fetch.bind(window);
  var READ = /^(get|preview|check|audit)/;
  var HEDGE = [15000, 35000];   // send another copy of a read still waiting this long
  var CAP = 120000;             // give up on any call after this long
  function noAnswer() { var e = new Error('No answer from Google.'); e.name = 'TimeoutError'; return e; }
  function withSignal(init, sig) { var o = {}; for (var k in init) o[k] = init[k]; o.signal = sig; return o; }
  window.fetch = function (input, init) {
    var url = String((input && input.url) || input);
    var method = ((init && init.method) || 'GET').toUpperCase();
    var m = url.match(/[?&]action=([A-Za-z]+)/);
    if (method !== 'GET' || !/script\.google(usercontent)?\.com/.test(url) || !m) return realFetch(input, init);
    var ctrl = new AbortController();
    var opts = withSignal(init || {}, ctrl.signal);

    if (!READ.test(m[1])) {   // a write: one try, capped
      return new Promise(function (resolve, reject) {
        var t = setTimeout(function () { ctrl.abort(); reject(noAnswer()); }, CAP);
        realFetch(input, opts).then(function (r) { clearTimeout(t); resolve(r); },
                                    function (e) { clearTimeout(t); reject(e); });
      });
    }

    return new Promise(function (resolve, reject) {
      var MAX = 3, launched = 0, failed = 0, done = false, lastBad = null, lastErr = null, timers = [];
      var waits = [1500, 3000];   // after an error page / dropped call, before the next try
      function finish(ok, v) {
        if (done) return;
        done = true;
        timers.forEach(clearTimeout);
        (ok ? resolve : reject)(v);
        ctrl.abort();             // stop the copies that lost (the winner is already read)
      }
      function launch() {
        if (done || launched >= MAX) return;
        launched++;
        realFetch(input, opts).then(function (r) {
          return r.text().then(function (t) {
            var resp = new Response(t, { status: r.status, statusText: r.statusText, headers: { 'Content-Type': 'application/json' } });
            var c = t.replace(/^\s+/, '').charAt(0);
            if (c === '{' || c === '[') finish(true, resp);
            else { lastBad = resp; failedOne(); }
          });
        }).catch(function (e) { lastErr = e; failedOne(); });
      }
      function failedOne() {
        if (done) return;
        failed++;
        if (failed >= MAX) { if (lastBad) finish(true, lastBad); else finish(false, lastErr || noAnswer()); return; }
        if (failed === launched) timers.push(setTimeout(launch, waits[failed - 1] || 3000));   // nothing else in flight
      }
      HEDGE.forEach(function (ms) { timers.push(setTimeout(launch, ms)); });
      timers.push(setTimeout(function () { finish(false, noAnswer()); }, CAP));
      launch();
    });
  };
})();

function loadData() {
  var url = getScriptUrl();
  if (!url) return;
  document.getElementById("todayGrid").innerHTML     = "<div class='empty-state rpm-loading'>Loading</div>";
  document.getElementById("inquiriesList").innerHTML = _inqPlate("<div class='inq-empty rpm-loading'>Loading</div>");
  ["loadTotal","loadNorm","loadWeekly","loadBiweekly","loadIncome","loadGregorian"].forEach(function(id){
    document.getElementById(id).textContent = "—";
  });
  fetchWeekStudents(url);
  fetchAllStudents(url);
  fetchStudentLoad(url);
  fetchInquiries(url);
  fetchCommsSummary(url);
  if (typeof fetchEmailsUnread === "function") fetchEmailsUnread();
}
function fetchWeekStudents(url) {
  fetch(url + "?action=getWeekStudents")
    .then(function(r) { return r.json(); })
    .then(function(data) {
      if (!(data.success && data.students)) {
        addLog("lessonFeed", data.message || "No students found", "error");
        return;
      }
      var f = data.students.filter(function(s) { return isReal(s.name); });
      f.sort(function(a, b) {
        var da = a.eventDate ? new Date(a.eventDate) : new Date(0);
        var db = b.eventDate ? new Date(b.eventDate) : new Date(0);
        return da - db;
      });
      weekStudents  = f;
      todayStudents = f.filter(function(s) { return s.isToday; });
      // Today tab (2026-10-06): which day this read was, so it can re-read on a new day.
      var _wd = new Date(), _wm = _wd.getMonth() + 1, _wdd = _wd.getDate();
      window._weekFetchedDay = _wd.getFullYear() + "-" + (_wm < 10 ? "0" + _wm : _wm) + "-" + (_wdd < 10 ? "0" + _wdd : _wdd);
      if (typeof _tdWeekReady === "function") _tdWeekReady();

      // Render each section independently — a failure in one is reported
      // but no longer aborts the others.
      [renderTodayGrid]
        .forEach(function(fn) {
          try { fn(); }
          catch (err) { addLog("lessonFeed", "⚠ Render error: " + (err && err.message ? err.message : err), "error"); }
        });

      fetch(url + "?action=getCycleCounters")
        .then(function(r) { return r.json(); })
        .then(function(d) {
          if (d.success && d.counters) {
            lessonCounts = d.counters;
            try { renderTodayGrid(); } catch (e) {}
          }
        })
        .catch(function() {});
    })
    .catch(function() {
      addLog("lessonFeed", "❌ Could not connect.", "error");
    });
}
function fetchAllStudents(url) {
  fetch(url + "?action=getAllStudents")
    .then(function(r) { return r.json(); })
    .then(function(data) {
      if (data.success && data.students) renderPaymentStudents(data.students);
    }).catch(function() {});
}
function fetchStudentLoad(url) {
  fetch(url + "?action=getStudentLoad")
    .then(function(r) { return r.json(); })
    .then(function(data) {
      // A failure here now means a student could not be priced, which used to
      // be papered over with a house rate. Silently leaving dashes would hide
      // the very thing removing that fallback was meant to reveal.
      var warn = document.getElementById("loadWarning");
      if (warn) warn.innerHTML = (data && data.success) ? "" : _apiRateWarning(data);
      if (data.success) {
        document.getElementById("loadTotal").textContent     = data.totalStudents;
        document.getElementById("loadNorm").textContent      = data.normalized;
        document.getElementById("loadWeekly").textContent    = data.weeklyCount;
        document.getElementById("loadBiweekly").textContent  = data.biweeklyCount;
        document.getElementById("loadIncome").textContent    = "$" + data.totalIncome.toLocaleString();
        document.getElementById("loadGregorian").textContent = "$" + data.gregorian.toLocaleString();
        // The Dashboard's headline, like Skips' Total skips line: STUDENTS 24 · NORMALIZED 17.5 · INCOME $6,940
        document.getElementById("loadSum").innerHTML =   // label first, the number amber after it (user 2026-10-23)
          "Students <span class='f2-hi sk-hi'>" + data.totalStudents + "</span> · " +
          "Normalized <span class='f2-hi sk-hi'>" + data.normalized + "</span> · " +
          "Income <span class='f2-hi sk-hi'>$" + data.totalIncome.toLocaleString() + "</span>";
      }
    }).catch(function() {});
}
function fetchInquiries(url) {
  fetch(url + "?action=getInquiries")
    .then(function(r) { return r.json(); })
    .then(function(data) {
      if (data.success) {
        renderInquiries(data.inquiries || []);
        updateCommsSummary("email", (data.inquiries || []).length);
      }
      else document.getElementById("inquiriesList").innerHTML = _inqPlate("<div class='inq-empty'>No inquiries found</div>");
    }).catch(function() {
      document.getElementById("inquiriesList").innerHTML = _inqPlate("<div class='inq-empty'>Could not load inquiries</div>");
    });
}
function fetchCommsSummary(url) {
  fetch(url + "?action=getCommsSummary")
    .then(function(r) { return r.json(); })
    .then(function(data) {
      if (data.success) {
        updateCommsSummary("sms", data.sms);
        updateCommsSummary("voicemail", data.voicemail);
        // Runs at startup, before the Comms tab has ever been opened — so the
        // nav badge and the strip are right without going there first.
        var open = document.getElementById("commsOpen"), openCount = document.getElementById("commsOpenCount");
        if (data.unresponded > 0 && open && openCount) {
          open.style.display = "";
          openCount.textContent = data.unresponded;
        }
        var badge = document.getElementById("commsNavBadge");
        if (badge) {
          badge.textContent = data.unresponded;
          badge.style.display = data.unresponded > 0 ? "" : "none";
        }
        var bar = document.getElementById("commsSummary");
        if (bar) bar.style.display = "";
      }
    }).catch(function() {});
}
function updateCommsSummary(type, count) {
  var map = { email: "commsEmailCount", sms: "commsSmsCount", voicemail: "commsVoicemailCount" };
  var el = document.getElementById(map[type]);
  if (el) el.textContent = count;
  var summary = document.getElementById("commsSummary");
  if (summary) summary.style.display = "";
}

// ─── DROPBOX UPLOAD (shared by the student page + Dropbox tab) ───────────────
// Reads each file as base64 and POSTs it one at a time. text/plain body avoids
// a CORS preflight; the Apps Script doPost handles action=uploadDropboxFile.
//   opts.onProgress(filename, index, total) — before each file
//   opts.onDone(ok, fail, total)            — when all files are finished
// A file may carry `_rpmPath` (or webkitRelativePath from a folder picker): its
// path inside the student folder, e.g. "Lesson 5/tab.pdf". Subfolders are kept.
// Everything uploaded in one day goes inside one folder for that lesson,
// "HW - OCT 4" (2026-10-04, caps by the user; was LESSON - OCT 4), so a lesson's HW stays together in the
// student's Dropbox. Dropbox makes the folder on the first upload; a second
// upload the same day lands in the same folder.
// d: the lesson's day, a Date or "2026-10-16" (2026-10-17: the lesson day, not
// the upload day, so HW put in late still says the lesson's date).
function lessonFolderName(d) {
  if (typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d)) { var p = d.split("-"); d = new Date(+p[0], +p[1] - 1, +p[2].slice(0, 2)); }
  d = d instanceof Date && !isNaN(d) ? d : new Date();
  return ("HW - " + MONTHS[d.getMonth()] + " " + d.getDate()).toUpperCase();
}

// Fast save (user, 2026-12-08): with the Mac's Dropbox folder linked (Dropbox tab →
// Link Mac folder, Chrome only), files are written straight into
// <Dropbox>/<student>/HW - DEC 8/… on this Mac, like dragging them in Finder;
// the Dropbox app syncs them. Same HW-day folder, subfolders, hidden files
// skipped, "name (1).mp3" on a clash. Falls back to the upload through Google
// when the folder isn't linked, Chrome's permission is off, the student's
// folder isn't on this Mac, or a file won't write.
//   opts.onDone gets a 4th argument: the paths saved on the Mac this time
//   ("HW - DEC 8/Lesson 6/x.mp3"), empty when everything went through Google.
function uploadFilesToDropbox(folderName, fileList, opts) {
  opts = opts || {};
  var files = Array.prototype.slice.call(fileList);
  var total = files.length;
  var wrap = lessonFolderName(opts.day);
  dbxLocalStudentDir(folderName).then(function (dir) {
    if (!dir) {
      _dbxUploadViaGoogle(folderName, files, opts, 0, 0, []);
      dbxLocalState().then(function (s) {   // linked but Chrome wants a click: say where, once a visit
        if (s !== "ask" || window._dbxAskToasted || typeof rpmToast !== "function") return;
        window._dbxAskToasted = true;
        rpmToast("half", "Uploading the slow way", "Chrome needs one click to allow your Mac's Dropbox folder: Allow Mac folder, in the Files box or the Dropbox tab.");
      });
      return;
    }
    var ok = 0, saved = [], rest = [];
    function next(i) {
      if (i >= total) {
        if (!rest.length) { if (opts.onDone) opts.onDone(ok, 0, total, saved); return; }
        _dbxUploadViaGoogle(folderName, rest, opts, ok, total - rest.length, saved, total);
        return;
      }
      var file = files[i];
      var relPath = file._rpmPath || file.webkitRelativePath || file.name;
      if (opts.onProgress) opts.onProgress(relPath, i, total);
      _dbxWriteLocal(dir, wrap + "/" + relPath, file)
        .then(function (path) { ok++; saved.push(path); next(i + 1); })
        .catch(function () { rest.push(file); next(i + 1); });
    }
    next(0);
  });
}

// ── The Mac's Dropbox folder (File System Access API, Chrome) ──
// The folder handle is kept in IndexedDB (rpm-fsa / handles / dropboxRoot), so
// it's picked once. Chrome may still ask to allow it again on a later visit
// until "Allow on every visit" is chosen.
var DBX_FSA_DB = "rpm-fsa";
function _dbxIdb(mode, fn) {
  return new Promise(function (res, rej) {
    if (!window.indexedDB) { rej(new Error("no IndexedDB")); return; }
    var open = indexedDB.open(DBX_FSA_DB, 1);
    open.onupgradeneeded = function () { open.result.createObjectStore("handles"); };
    open.onerror = function () { rej(open.error); };
    open.onsuccess = function () {
      var tx = open.result.transaction("handles", mode), st = tx.objectStore("handles");
      var req = fn(st);
      tx.oncomplete = function () { res(req && req.result); open.result.close(); };
      tx.onerror = function () { rej(tx.error); open.result.close(); };
    };
  });
}
function dbxLocalRootHandle() {
  if (!window.showDirectoryPicker) return Promise.resolve(null);
  return _dbxIdb("readonly", function (st) { return st.get("dropboxRoot"); }).catch(function () { return null; });
}
// "on" (linked + allowed), "ask" (linked, Chrome wants a click to allow), "off" (not linked), "none" (browser can't).
function dbxLocalState() {
  if (!window.showDirectoryPicker) return Promise.resolve("none");
  return dbxLocalRootHandle().then(function (h) {
    if (!h) return "off";
    return h.queryPermission({ mode: "readwrite" }).then(function (p) { return p === "granted" ? "on" : "ask"; }, function () { return "ask"; });
  });
}
// From a click: pick the folder (or allow the linked one again). Resolves the new state.
function dbxLinkLocal(repick) {
  return dbxLocalRootHandle().then(function (h) {
    if (h && !repick) {
      return h.requestPermission({ mode: "readwrite" }).then(function (p) { return p === "granted" ? "on" : "ask"; });
    }
    return window.showDirectoryPicker({ id: "rpm-dropbox-root", mode: "readwrite" }).then(function (dir) {
      return _dbxIdb("readwrite", function (st) { return st.put(dir, "dropboxRoot"); }).then(function () { return "on"; });
    });
  });
}
// The student's folder inside the linked Dropbox folder, or null (not linked,
// not allowed, or no such folder on this Mac: never makes a student folder).
function dbxLocalStudentDir(folderName) {
  return dbxLocalRootHandle().then(function (root) {
    if (!root || !folderName) return null;
    return root.queryPermission({ mode: "readwrite" }).then(function (p) {
      if (p !== "granted") return null;
      return root.getDirectoryHandle(folderName).catch(function () { return null; });
    });
  }).catch(function () { return null; });
}
// Writes one file at dir/<path>, making subfolders; a taken name gets " (1)",
// " (2)"… like Dropbox's autorename. Resolves the path actually used.
function _dbxWriteLocal(dir, path, file) {
  var parts = path.split("/").map(function (s) { return s.trim(); });
  if (parts.some(function (s) { return !s || s === "." || s === ".."; })) return Promise.reject(new Error("bad path"));
  var name = parts.pop();
  var p = Promise.resolve(dir);
  parts.forEach(function (seg) { p = p.then(function (d) { return d.getDirectoryHandle(seg, { create: true }); }); });
  return p.then(function (d) {
    var dot = name.lastIndexOf("."), base = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : "";
    function freeName(n) {
      var tryName = n ? base + " (" + n + ")" + ext : name;
      return d.getFileHandle(tryName).then(function () { return n < 50 ? freeName(n + 1) : Promise.reject(new Error("too many copies")); },
                                           function () { return tryName; });
    }
    return freeName(0).then(function (finalName) {
      return d.getFileHandle(finalName, { create: true }).then(function (fh) {
        return fh.createWritable().then(function (w) {
          return w.write(file).then(function () { return w.close(); }, function (e) { return w.abort().then(function () { throw e; }); });
        }).then(function () { return parts.concat(finalName).join("/"); });
      });
    });
  });
}

// The upload through Google (the way before fast save, and its fallback).
// Carries on counting from what fast save already did: okBefore saved, index
// numbers from startAt, out of grandTotal.
function _dbxUploadViaGoogle(folderName, fileList, opts, okBefore, startAt, saved, grandTotal) {
  var wrap = lessonFolderName(opts.day);   // opts.day: the lesson day (default today)
  var url = getScriptUrl();
  var files = Array.prototype.slice.call(fileList);
  var shown = grandTotal || files.length;
  var total = files.length;
  okBefore = okBefore || 0; startAt = startAt || 0; saved = saved || [];
  if (!url) { if (opts.onDone) opts.onDone(okBefore, total, shown, saved); return; }
  var MAX = 25 * 1024 * 1024; // 25 MB per file (Apps Script payload ceiling)
  var ok = okBefore, fail = 0;
  function next(i) {
    if (i >= total) { if (opts.onDone) opts.onDone(ok, fail, shown, saved); return; }
    var file = files[i];
    var relPath = file._rpmPath || file.webkitRelativePath || file.name;
    if (opts.onProgress) opts.onProgress(relPath, startAt + i, shown);
    relPath = wrap + "/" + relPath;
    if (file.size > MAX) { fail++; next(i + 1); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var b64 = String(reader.result).split(",")[1] || "";
      fetch(url, {
        method: "post",
        body: JSON.stringify({ action: "uploadDropboxFile", folder: folderName, filename: relPath, dataB64: b64 })
      })
        .then(function (r) { return r.json(); })
        .then(function (d) { if (d.success) ok++; else fail++; next(i + 1); })
        .catch(function () { fail++; next(i + 1); });
    };
    reader.onerror = function () { fail++; next(i + 1); };
    reader.readAsDataURL(file);
  }
  next(0);
}

// Screenshots → one PDF, in the browser (user, 2026-11-30: HW screenshots go to
// Dropbox as one named PDF). Each image is a page, letter-width (612pt), as tall
// as the image needs, so nothing is cropped. Images are redrawn as JPEG (longest
// side up to 2000px, white under any transparency) to keep the file small.
// No library: a minimal PDF with one DCTDecode image per page. → Promise<Blob>
function imagesToPdf(files) {
  var enc = new TextEncoder(), pages = [];
  function load(f) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(f), im = new Image();
      im.onload = function () { URL.revokeObjectURL(u); res(im); };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error("Couldn't read " + f.name)); };
      im.src = u;
    });
  }
  function toJpeg(im) {
    var k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight));
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(im.naturalWidth * k));
    c.height = Math.max(1, Math.round(im.naturalHeight * k));
    var g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.drawImage(im, 0, 0, c.width, c.height);
    return new Promise(function (res) { c.toBlob(res, "image/jpeg", 0.85); })
      .then(function (b) { return b.arrayBuffer(); })
      .then(function (buf) { return { w: c.width, h: c.height, data: new Uint8Array(buf) }; });
  }
  var chain = Promise.resolve();
  files.forEach(function (f) { chain = chain.then(function () { return load(f).then(toJpeg).then(function (p) { pages.push(p); }); }); });
  return chain.then(function () {
    var parts = [], offs = [], len = 0;
    function put(x) { var b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); len += b.length; }
    function obj(n, body) { offs[n] = len; put(n + " 0 obj\n"); body(); put("\nendobj\n"); }
    var n = pages.length, kids = [];
    for (var i = 0; i < n; i++) kids.push((3 + i * 3) + " 0 R");
    put("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
    obj(1, function () { put("<< /Type /Catalog /Pages 2 0 R >>"); });
    obj(2, function () { put("<< /Type /Pages /Kids [" + kids.join(" ") + "] /Count " + n + " >>"); });
    pages.forEach(function (p, i) {
      var pg = 3 + i * 3, W = 612, H = Math.round(612 * p.h / p.w * 100) / 100;
      var cs = "q " + W + " 0 0 " + H + " 0 0 cm /Im0 Do Q";
      obj(pg, function () { put("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + W + " " + H + "] /Resources << /XObject << /Im0 " + (pg + 2) + " 0 R >> >> /Contents " + (pg + 1) + " 0 R >>"); });
      obj(pg + 1, function () { put("<< /Length " + cs.length + " >>\nstream\n" + cs + "\nendstream"); });
      obj(pg + 2, function () {
        put("<< /Type /XObject /Subtype /Image /Width " + p.w + " /Height " + p.h + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + p.data.length + " >>\nstream\n");
        put(p.data); put("\nendstream");
      });
    });
    var total = 3 + n * 3, xref = len, x = "xref\n0 " + total + "\n0000000000 65535 f \n";
    for (var j = 1; j < total; j++) x += String(offs[j]).padStart(10, "0") + " 00000 n \n";
    put(x + "trailer\n<< /Size " + total + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
    return new Blob(parts, { type: "application/pdf" });
  });
}

// Everything dropped on a zone, folders included, as a flat list of files. Each
// file from inside a dropped folder gets `_rpmPath` = "Folder/sub/file.pdf".
// Hidden files (.DS_Store and friends) are skipped. Calls done(files).
function collectDroppedFiles(dataTransfer, done) {
  var items = dataTransfer && dataTransfer.items;
  var canWalk = items && items.length && typeof items[0].webkitGetAsEntry === "function";
  if (!canWalk) {
    done(Array.prototype.slice.call((dataTransfer && dataTransfer.files) || []).filter(function (f) { return f.name.charAt(0) !== "."; }));
    return;
  }
  var entries = [];
  for (var i = 0; i < items.length; i++) {
    var en = items[i].webkitGetAsEntry && items[i].webkitGetAsEntry();
    if (en) entries.push(en);
  }
  if (!entries.length) {   // no entries to walk (e.g. some pastes): the plain file list
    done(Array.prototype.slice.call(dataTransfer.files || []).filter(function (f) { return f.name.charAt(0) !== "."; }));
    return;
  }
  var out = [], pending = 0;
  function finish() { if (pending === 0) done(out); }
  function walk(entry, prefix) {
    if (entry.name.charAt(0) === ".") return;
    pending++;
    if (entry.isFile) {
      entry.file(function (f) {
        if (prefix) { try { f._rpmPath = prefix + f.name; } catch (e) {} }
        out.push(f); pending--; finish();
      }, function () { pending--; finish(); });
    } else if (entry.isDirectory) {
      var reader = entry.createReader();
      var readBatch = function () {
        reader.readEntries(function (batch) {
          if (!batch.length) { pending--; finish(); return; }
          batch.forEach(function (child) { walk(child, prefix + entry.name + "/"); });
          readBatch();                       // readEntries returns in chunks
        }, function () { pending--; finish(); });
      };
      readBatch();
    } else { pending--; }
  }
  entries.forEach(function (en) { walk(en, ""); });
  finish();
}

// Stop the browser from opening/navigating to a file dropped outside a drop zone.
// Zone-specific handlers still fire first (this only kills the default fallback).
(function () {
  if (window._dbxDropGuard) return;
  window._dbxDropGuard = true;
  window.addEventListener("dragover", function (e) { e.preventDefault(); }, false);
  window.addEventListener("drop", function (e) { e.preventDefault(); }, false);
})();

// ⌘V puts copied files in (user, 2026-11-08): files copied in Finder, or a copied
// screenshot, go to the drop zone on screen as if dropped there. Typing boxes keep
// their own paste (Comms pastes images itself). Folders don't come through a paste.
(function () {
  if (window._dbxPasteGuard) return;
  window._dbxPasteGuard = true;
  document.addEventListener("paste", function (e) {
    var cd = e.clipboardData, t = e.target;
    if (!cd || !(cd.files || []).length) return;
    if (t && t.closest && t.closest("input, textarea, [contenteditable=''], [contenteditable='true']")) return;
    var zone = ["logHwFiles", "stDropZone", "tlDrop"].map(function (id) { return document.getElementById(id); })
      .filter(function (el) { return el && el.offsetParent && typeof el.ondrop === "function"; })[0];
    if (!zone) return;
    e.preventDefault();
    // Folders open up like a drop, where the browser allows it (user, 2026-11-19: pasted folders didn't come in).
    collectDroppedFiles(cd, function (files) {
      files = files.filter(function (f) { return f.size || f.type || /\.[^.\/]+$/.test(f.name); });   // a folder that didn't open comes as an empty "file": skip it
      if (!files.length) return;
      zone.ondrop({ preventDefault: function () {}, stopPropagation: function () {}, target: zone, dataTransfer: { files: files } });
    });
  });
})();

// Shown wherever a rate could not be resolved. The backend message names the
// student, so it is repeated as-is rather than summarised into "an error".
function _apiRateWarning(data) {
  var msg = (data && (data.message || data.error)) || "Could not reach the portal.";
  return '<div style="border:1px solid var(--accent);border-radius:10px;padding:11px;margin-bottom:10px">' +
      '<div style="font-family:\'DM Mono\',monospace;font-size:9px;letter-spacing:1px;' +
        'text-transform:uppercase;color:var(--accent);margin-bottom:5px">Rates need a look</div>' +
      '<div style="font-size:12px;line-height:1.5">' + msg + '</div>' +
    '</div>';
}
