// ─── PRIVACY MODE (user, 2026-11-28) ────────────────────────────────────────
// "When I show the portal to friends the dollar amounts show." The amp's Privacy
// button (a knob until 2026-12-24) blurs every dollar amount on every tab: $1,234, -$48, $380.50, $1.2k.
// No tab has to know about it: while it's on, any text with a $ amount in it
// gets its amount wrapped in <span class="rpm-money">, which css blurs, and
// a watcher does the same to whatever a tab draws later (tables, windows,
// tooltips, the magnifier's bubble). Money boxes you type into are blurred too.
// The button again turns it off and puts the text back as it was.
// Remembered across reloads (localStorage), so it stays on until you turn it off.
//
// Misses: a number with no $ in front of it (a bare "1,200" in a column) and a
// $ and its digits drawn in two separate boxes.

var PRIV_KEY = 'rpmPrivacy';
var PRIV_RE  = /[-−]?\$\s?\d[\d,]*(?:\.\d+)?(?:\s?[kKmM]\b)?/g;
var PRIV_SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, NOSCRIPT: 1, OPTION: 1 };
var _privOn  = false;
var _privObs = null;

function privToggle() { _privSet(!_privOn); }

function _privSet(on) {
  _privOn = on;
  document.body.classList.toggle('priv-on', on);
  var b = document.getElementById('hdrPriv');
  if (b) {
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  try { localStorage.setItem(PRIV_KEY, on ? '1' : '0'); } catch (e) {}
  if (on) {
    _privScan(document.body);
    if (!_privObs) _privObs = new MutationObserver(_privMutations);
    _privObs.observe(document.body, { childList: true, subtree: true, characterData: true });
  } else {
    if (_privObs) { _privObs.takeRecords(); _privObs.disconnect(); }
    _privUnwrapAll();
  }
}

function _privMutations(list) {
  for (var i = 0; i < list.length; i++) {
    var m = list[i];
    if (m.type === 'characterData') { _privText(m.target); continue; }
    for (var j = 0; j < m.addedNodes.length; j++) {
      var n = m.addedNodes[j];
      if (n.nodeType === 3) _privText(n);
      else if (n.nodeType === 1) _privScan(n);
    }
  }
}

function _privScan(root) {
  if (root.nodeType === 1 && (PRIV_SKIP[root.tagName] || root.classList.contains('rpm-money'))) return;
  var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [], t;
  while ((t = w.nextNode())) if (t.nodeValue.indexOf('$') !== -1) nodes.push(t);
  nodes.forEach(_privText);
}

// Wrap each $ amount in one text node. SVG text can't hold an html span, so
// there the whole <text> is blurred instead.
function _privText(t) {
  var p = t.parentNode, s = t.nodeValue;
  if (!p || !t.isConnected || s.indexOf('$') === -1) return;
  if (p.nodeType !== 1 || PRIV_SKIP[p.tagName] || p.classList.contains('rpm-money')) return;
  PRIV_RE.lastIndex = 0;
  if (!PRIV_RE.test(s)) return;
  if (p.namespaceURI === 'http://www.w3.org/2000/svg') { p.classList.add('rpm-money-svg'); return; }
  PRIV_RE.lastIndex = 0;
  var frag = document.createDocumentFragment(), last = 0, m;
  while ((m = PRIV_RE.exec(s))) {
    if (m.index > last) frag.appendChild(document.createTextNode(s.slice(last, m.index)));
    var sp = document.createElement('span');
    sp.className = 'rpm-money';
    sp.textContent = m[0];
    frag.appendChild(sp);
    last = m.index + m[0].length;
  }
  if (last < s.length) frag.appendChild(document.createTextNode(s.slice(last)));
  p.replaceChild(frag, t);
}

function _privUnwrapAll() {
  document.querySelectorAll('.rpm-money').forEach(function (sp) {
    var p = sp.parentNode;
    if (!p) return;
    p.replaceChild(document.createTextNode(sp.textContent), sp);
    p.normalize();
  });
  document.querySelectorAll('.rpm-money-svg').forEach(function (el) { el.classList.remove('rpm-money-svg'); });
}

(function () {
  var on = false;
  try { on = localStorage.getItem(PRIV_KEY) === '1'; } catch (e) {}
  if (!on) return;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { _privSet(true); });
  else _privSet(true);
})();
