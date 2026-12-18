/* Core: state, saving, routing, form binding, formatting and small charts. */
(function () {
  var PW = (window.PW = window.PW || {});
  var KEY = 'propertyToolkit.v1';
  var C = PW.calc;
  var A = (PW.app = {});

  // ---------- state ----------
  function merge(base, saved) {
    if (saved === null || saved === undefined) return base;
    if (Array.isArray(base) || typeof base !== 'object' || base === null) return saved;
    Object.keys(saved).forEach(function (k) { base[k] = k in base ? merge(base[k], saved[k]) : saved[k]; });
    return base;
  }
  // Older saves (version 1) used rupees by default; move them to dollars once.
  function upgrade(d) {
    if (d && typeof d === 'object' && !(d.version >= 2)) {
      if (d.buyRent && d.buyRent.currency === '₹') d.buyRent.currency = '$';
      d.version = 2;
    }
    // Version 3 rebuilt Buy or rent for Australia. Figures you had changed from the old defaults carry over.
    if (d && typeof d === 'object' && d.version < 3) {
      var o = d.buyRent || {}, n = PW.defaultBuyRent(), was = { price: 5000000, rent: 15000, downPct: 0.25, rate: 0.10, term: 20, growth: 0.08, rentInc: 0.10, invReturn: 0.12, maintPct: 0.005, maintInc: 0.05, period: 20 };
      var to = { downPct: 'depositPct', maintInc: 'costInc' };
      if (!o.currency || o.currency === '$') Object.keys(was).forEach(function (k) { if (typeof o[k] === 'number' && o[k] !== was[k]) n[to[k] || k] = k === 'rent' ? Math.round(o[k] * 12 / 52) : o[k]; });
      d.buyRent = n; d.version = 3;
    }
    return d;
  }
  A.upgrade = upgrade;
  A.load = function () {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { }
    if (raw) { try { return merge(PW.blankState(), upgrade(JSON.parse(raw))); } catch (e) { } }
    return PW.sampleState();
  };
  var saveTimer = null;
  A.save = function () {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(KEY, JSON.stringify(A.S)); if (A.onSaved) A.onSaved(); else A.flash('Saved in this browser'); } catch (e) { A.flash('Could not save — browser storage is full or blocked'); }
    }, 300);
  };
  A.merge = merge;
  A.KEY = KEY;
  A.replaceState = function (d) { A.S = merge(PW.blankState(), upgrade(d)); try { localStorage.setItem(KEY, JSON.stringify(A.S)); } catch (e) { } };
  A.S = A.load();
  A.T = PW.SRC;
  A.today = function () { return C.todayUTC(); };

  A.get = function (path) { return path.split('.').reduce(function (o, k) { return o === null || o === undefined ? undefined : o[k]; }, A.S); };
  A.set = function (path, v) {
    var ks = path.split('.'), o = A.S;
    for (var i = 0; i < ks.length - 1; i++) { if (o[ks[i]] === undefined || o[ks[i]] === null) o[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = v;
  };

  // ---------- formatting ----------
  var curLocale = function (cur) { return cur === '₹' ? 'en-IN' : 'en-AU'; };
  A.money = function (v, o) {
    o = o || {};
    if (v === null || v === undefined || isNaN(v)) return '—';
    if (!isFinite(v)) return '∞';
    var cur = o.cur || '$', dp = o.dp !== undefined ? o.dp : Math.abs(v) < 100 && v % 1 ? 2 : 0;
    var s = Math.abs(v).toLocaleString(curLocale(cur), { minimumFractionDigits: dp, maximumFractionDigits: dp });
    return (v < -0.0049 ? '−' : '') + cur + s;
  };
  A.short = function (v, cur) {
    cur = cur || '$';
    if (v === null || v === undefined || isNaN(v)) return '—';
    var a = Math.abs(v), sg = v < 0 ? '−' : '';
    if (cur === '₹') {
      if (a >= 1e7) return sg + '₹' + (a / 1e7).toFixed(2).replace(/\.?0+$/, '') + ' Cr';
      if (a >= 1e5) return sg + '₹' + (a / 1e5).toFixed(1).replace(/\.0$/, '') + ' L';
      return A.money(v, { cur: cur });
    }
    if (a >= 1e6) return sg + cur + (a / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'm';
    if (a >= 1e4) return sg + cur + Math.round(a / 1e3) + 'k';
    return A.money(v, { cur: cur });
  };
  A.pct = function (v, dp) { if (v === null || v === undefined || isNaN(v)) return '—'; return (v * 100).toFixed(dp === undefined ? 1 : dp).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1') + '%'; };
  A.num = function (v, dp) { if (v === null || v === undefined || isNaN(v)) return '—'; return (+v).toLocaleString('en-AU', { maximumFractionDigits: dp === undefined ? 1 : dp }); };
  A.date = function (s) { var x = C.parseDate(s); if (!x) return ''; return x.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); };
  A.esc = function (s) { return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  A.sign = function (v) { return v > 0.005 ? 'pos' : v < -0.005 ? 'neg' : ''; };

  // ---------- form fields ----------
  function rawValue(v, kind, cur) {
    if (v === null || v === undefined || v === '') return '';
    if (kind === 'pct') return String(+(v * 100).toFixed(4));
    if (kind === 'money') return (+v).toLocaleString(curLocale(cur), { maximumFractionDigits: 2 });
    return String(v);
  }
  function fmtDefault(v, kind, cur) {
    if (v === null || v === undefined || v === '' || (typeof v === 'number' && isNaN(v))) return '';
    if (kind === 'pct') return String(+(v * 100).toFixed(3));
    if (kind === 'money') return (+v).toLocaleString(curLocale(cur), { maximumFractionDigits: 2 });
    return String(v);
  }
  A.parse = function (str, kind) {
    if (kind === 'text' || kind === 'date' || kind === 'select') return str;
    var t = String(str).replace(/[^0-9.\-]/g, '');
    if (t === '' || t === '-' || t === '.') return null;
    var n = parseFloat(t);
    if (isNaN(n)) return null;
    return kind === 'pct' ? n / 100 : n;
  };
  /* field(label, path, {kind: money|pct|num|text|date|select|yesno, def, help, options, suffix, cur, wide}) */
  A.field = function (label, path, o) {
    o = o || {};
    var kind = o.kind || 'money', v = A.get(path), id = 'f-' + path.replace(/\./g, '-');
    var auto = o.def !== undefined;
    var isAuto = auto && (v === null || v === undefined || v === '');
    var inner;
    if (kind === 'select') {
      inner = '<select id="' + id + '" data-path="' + path + '" data-kind="select">' + (o.blank ? '<option value="">' + A.esc(o.blank) + '</option>' : '') +
        (o.options || []).map(function (op) { var val = typeof op === 'object' ? op.v : op, lab = typeof op === 'object' ? op.l : op; return '<option value="' + A.esc(val) + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + A.esc(lab) + '</option>'; }).join('') + '</select>';
    } else if (kind === 'yesno') {
      inner = '<select id="' + id + '" data-path="' + path + '" data-kind="yesno"><option value="1"' + (v ? ' selected' : '') + '>Yes</option><option value="0"' + (!v ? ' selected' : '') + '>No</option></select>';
    } else if (kind === 'textarea') {
      inner = '<textarea id="' + id + '" data-path="' + path + '" data-kind="text" rows="2" placeholder="' + A.esc(o.ph || '') + '">' + A.esc(v) + '</textarea>';
    } else {
      var type = kind === 'date' ? 'date' : 'text', mode = kind === 'text' ? '' : kind === 'date' ? '' : ' inputmode="decimal"';
      var pre = kind === 'money' ? '<i class="pre">' + A.esc(o.cur || '$') + '</i>' : '';
      var suf = kind === 'pct' ? '<i class="suf">%</i>' : o.suffix ? '<i class="suf">' + A.esc(o.suffix) + '</i>' : '';
      var ph = auto ? fmtDefault(o.def, kind, o.cur) : (o.ph || '');
      inner = '<span class="inp' + (pre ? ' has-pre' : '') + (suf ? ' has-suf' : '') + '">' + pre + '<input id="' + id + '" type="' + type + '"' + mode + ' autocomplete="off" data-path="' + path + '" data-kind="' + kind + '" value="' + A.esc(rawValue(v, kind, o.cur)) + '" placeholder="' + A.esc(ph) + '">' + suf + '</span>';
    }
    var chip = auto ? (isAuto ? '<span class="chip auto" title="Default from Settings or worked out for you. Type to override.">auto</span>' : '<button type="button" class="chip reset" data-act="clear" data-arg="' + path + '" title="Go back to the automatic value">↺ auto</button>') : '';
    return '<label class="field' + (o.wide ? ' wide' : '') + (isAuto ? ' is-auto' : '') + '" for="' + id + '"><span class="lbl">' + label + chip + '</span>' + inner + (o.help ? '<small class="help">' + o.help + '</small>' : '') + '</label>';
  };
  A.out = function (label, value, o) {
    o = o || {};
    return '<div class="out' + (o.cls ? ' ' + o.cls : '') + '"><span class="lbl">' + label + '</span><b>' + value + '</b>' + (o.help ? '<small class="help">' + o.help + '</small>' : '') + '</div>';
  };
  A.stat = function (label, value, o) {
    o = o || {};
    return '<div class="stat' + (o.cls ? ' ' + o.cls : '') + '"><span>' + label + '</span><b>' + value + '</b>' + (o.sub ? '<small>' + o.sub + '</small>' : '') + '</div>';
  };
  A.section = function (key, title, body, o) {
    o = o || {};
    var open = A.isOpen(key, o.open);
    return '<details class="sec" data-key="' + key + '"' + (open ? ' open' : '') + '><summary><span>' + title + '</span>' + (o.aside ? '<em>' + o.aside + '</em>' : '') + '</summary><div class="sec-body">' + body + '</div></details>';
  };
  var openState = {};
  try { openState = JSON.parse(sessionStorage.getItem('pw.open') || '{}'); } catch (e) { }
  A.isOpen = function (key, def) { return key in openState ? openState[key] : !!def; };
  A.setOpen = function (key, v) { openState[key] = v; try { sessionStorage.setItem('pw.open', JSON.stringify(openState)); } catch (e) { } };

  // ---------- charts (plain SVG) ----------
  A.lineChart = function (o) {
    var W = 640, H = o.height || 260, L = 64, R = 14, Tp = 16, B = 34;
    var all = [];
    o.series.forEach(function (s) { s.values.forEach(function (v) { if (v !== null && !isNaN(v)) all.push(v); }); });
    if (!all.length) return '';
    var min = Math.min(0, Math.min.apply(null, all)), max = Math.max.apply(null, all);
    if (max === min) max = min + 1;
    var step = niceStep((max - min) / 4); min = Math.floor(min / step) * step; max = Math.ceil(max / step) * step;
    var n = o.labels.length, x = function (i) { return L + (n <= 1 ? 0 : (i * (W - L - R)) / (n - 1)); };
    var y = function (v) { return Tp + ((max - v) * (H - Tp - B)) / (max - min); };
    var g = '';
    for (var v = min; v <= max + step / 2; v += step) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="' + (Math.abs(v) < step / 1e6 ? 'zero' : 'grid') + '"/><text x="' + (L - 8) + '" y="' + (y(v) + 4) + '" class="ax" text-anchor="end">' + (o.fmt ? o.fmt(v) : v) + '</text>';
    var every = Math.ceil(n / 10);
    o.labels.forEach(function (lb, i) { if (i % every === 0 || i === n - 1) g += '<text x="' + x(i) + '" y="' + (H - 12) + '" class="ax" text-anchor="middle">' + A.esc(lb) + '</text>'; });
    var lines = o.series.map(function (s, si) {
      var d = '', pts = '';
      s.values.forEach(function (v, i) { if (v === null || isNaN(v)) return; d += (d ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); });
      if (n <= 24) s.values.forEach(function (v, i) { if (v !== null && !isNaN(v)) pts += '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(v).toFixed(1) + '" r="3" class="s' + (s.cls !== undefined ? s.cls : si) + '"/>'; });
      return '<path d="' + d + '" class="ln s' + (s.cls !== undefined ? s.cls : si) + (s.dash ? ' dash' : '') + '"/>' + pts;
    }).join('');
    var legend = '<div class="legend">' + o.series.map(function (s, si) { return '<span><i class="s' + (s.cls !== undefined ? s.cls : si) + (s.dash ? ' dash' : '') + '"></i>' + A.esc(s.name) + '</span>'; }).join('') + '</div>';
    return '<figure class="chart">' + legend + '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + A.esc(o.title || 'Chart') + '">' + g + lines + '</svg></figure>';
  };
  function niceStep(raw) { var p = Math.pow(10, Math.floor(Math.log10(raw || 1))), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }

  // ---------- toast ----------
  var flashT;
  A.flash = function (msg) {
    var el = document.getElementById('toast'); if (!el) return;
    el.textContent = msg; el.classList.add('show'); clearTimeout(flashT);
    flashT = setTimeout(function () { el.classList.remove('show'); }, 1400);
  };

  // ---------- routing and rendering ----------
  A.routes = {};
  A.actions = {};
  A.route = function () { var h = location.hash.replace(/^#\/?/, ''); return h || 'home'; };
  A.render = function () {
    var r = A.route(), view = A.routes[r] || A.routes.home;
    var main = document.getElementById('main');
    // keep focus, caret and horizontal scroll across re-renders
    var ae = document.activeElement, fp = ae && ae.getAttribute && ae.getAttribute('data-path'), fval = ae && ae.value, s0 = null, s1 = null;
    try { s0 = ae.selectionStart; s1 = ae.selectionEnd; } catch (e) { }
    var scrolls = {};
    main.querySelectorAll('[data-scroll]').forEach(function (el) { scrolls[el.getAttribute('data-scroll')] = el.scrollLeft; });
    main.innerHTML = view();
    main.querySelectorAll('[data-scroll]').forEach(function (el) { var k = el.getAttribute('data-scroll'); if (scrolls[k]) el.scrollLeft = scrolls[k]; });
    if (fp) {
      var el = main.querySelector('[data-path="' + fp + '"]');
      if (el) { if (el.tagName === 'INPUT' && el.type === 'text') el.value = fval; el.focus({ preventScroll: true }); try { if (s0 !== null) el.setSelectionRange(s0, s1); } catch (e) { } }
    }
    document.querySelectorAll('[data-nav]').forEach(function (a) { a.classList.toggle('on', r === a.getAttribute('data-nav') || r.indexOf(a.getAttribute('data-nav') + '/') === 0 || (a.getAttribute('data-nav') === 'inv' && r.indexOf('inv/') === 0)); });
    document.body.classList.toggle('sample', !!A.S.sample && r.indexOf('inv') === 0);
  };
  A.go = function (r) { location.hash = '#/' + r; };

  function onInput(e) {
    var t = e.target, path = t.getAttribute && t.getAttribute('data-path'); if (!path) return;
    var kind = t.getAttribute('data-kind');
    var v;
    if (kind === 'yesno') v = t.value === '1';
    else if (kind === 'checkbox') v = t.checked;
    else if (kind === 'select') v = t.value === '' ? '' : (t.getAttribute('data-num') ? +t.value : t.value);
    else v = A.parse(t.value, kind);
    A.set(path, v);
    if (A.S.sample && path.indexOf('buyRent') !== 0) { /* editing sample data keeps it */ }
    A.save();
    A.render();
  }
  document.addEventListener('input', function (e) { if (e.target.tagName !== 'SELECT') onInput(e); });
  document.addEventListener('change', function (e) { if (e.target.tagName === 'SELECT' || e.target.type === 'checkbox') onInput(e); });
  document.addEventListener('toggle', function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-key'); if (k) A.setOpen(k, e.target.open); }, true);
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.menu-wrap')) document.getElementById('dataMenu').classList.remove('open');
    var b = e.target.closest('[data-act]'); if (!b) return;
    if (b.closest('#dataMenu')) document.getElementById('dataMenu').classList.remove('open');
    var f = A.actions[b.getAttribute('data-act')]; if (!f) return;
    e.preventDefault(); f(b.getAttribute('data-arg'), b);
  });

  A.actions.clear = function (path) { A.set(path, null); A.save(); A.render(); };
  A.actions.addRow = function (path, b) { var arr = A.get(path); if (!Array.isArray(arr)) { A.set(path, []); arr = A.get(path); } var tpl = b.getAttribute('data-tpl'); arr.push(tpl ? JSON.parse(tpl) : {}); A.save(); A.render(); };
  A.actions.delRow = function (arg) { var i = arg.lastIndexOf('.'), path = arg.slice(0, i), idx = +arg.slice(i + 1); var arr = A.get(path); if (!arr) return; A.ask('Delete this row?', 'Delete', function () { arr.splice(idx, 1); A.save(); A.render(); }); };

  // ---------- in-page confirm dialog ----------
  A.ask = function (msg, okLabel, fn, cancelLabel, cancelFn) {
    var d = document.getElementById('askBox');
    d.querySelector('p').textContent = msg;
    var ok = d.querySelector('[data-ok]'); ok.textContent = okLabel || 'OK';
    var cancel = d.querySelector('[data-cancel]'); cancel.textContent = cancelLabel || 'Cancel';
    d.classList.add('open'); ok.focus();
    function close() { d.classList.remove('open'); ok.onclick = null; d.onclick = null; document.removeEventListener('keydown', key); }
    function key(e) { if (e.key === 'Escape' && !cancelFn) close(); }
    document.addEventListener('keydown', key);
    ok.onclick = function () { close(); fn(); };
    d.onclick = function (e) {
      if (e.target.hasAttribute('data-cancel')) { close(); if (cancelFn) cancelFn(); }
      else if (e.target === d && !cancelFn) close();
    };
  };

  // ---------- data menu ----------
  A.actions.exportData = function () {
    var blob = new Blob([JSON.stringify(A.S, null, 1)], { type: 'application/json' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'property-toolkit-backup-' + C.isoDate(A.today()) + '.json'; document.body.appendChild(a); a.click(); a.remove();
    A.flash('Backup downloaded');
  };
  A.actions.importData = function () { document.getElementById('importFile').click(); };
  A.actions.clearSample = function () {
    A.ask('Clear the sample properties, loans, deals, markets, history and log so you can enter your own? Your Settings and Buy-or-rent inputs stay as they are. If you’re signed in, your online copy is cleared too.', 'Clear sample', function () {
      var b = PW.blankState(); b.settings = A.S.settings; b.buyRent = A.S.buyRent; A.S = b; A.save(); A.render(); A.flash('Sample cleared');
    });
  };
  A.actions.loadSample = function () { A.ask('Replace everything with the workbook’s sample data? If you’re signed in, your online copy is replaced too.', 'Load sample', function () { A.S = PW.sampleState(); A.save(); A.render(); }); };
  A.actions.resetAll = function () { A.ask('Erase everything saved in this browser and start again with the sample data? This also signs you out here. Your online copy, if you have one, stays.', 'Erase all', function () { try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('propertyToolkit.') === 0) localStorage.removeItem(k); }); } catch (e) { } if (A.cloud) A.cloud.status = 'off'; A.S = PW.sampleState(); A.render(); A.flash('Reset done'); }); };
  A.actions.menu = function () { document.getElementById('dataMenu').classList.toggle('open'); };

  document.addEventListener('DOMContentLoaded', function () {
    document.getElementById('importFile').addEventListener('change', function (e) {
      var f = e.target.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        try { var d = JSON.parse(rd.result); if (!d || !d.settings) throw new Error('x'); A.S = merge(PW.blankState(), upgrade(d)); A.save(); A.render(); A.flash('Backup restored'); }
        catch (err) { A.flash('That file is not a Property Toolkit backup'); }
        e.target.value = '';
      };
      rd.readAsText(f);
    });
    document.addEventListener('click', function (e) { var m = document.getElementById('dataMenu'); if (m.classList.contains('open') && !e.target.closest('#dataMenu') && !e.target.closest('[data-act="menu"]')) m.classList.remove('open'); });
    window.addEventListener('hashchange', function () { A.render(); try { window.scrollTo(0, 0); } catch (e) { } var m = document.getElementById('dataMenu'); m.classList.remove('open'); });
    A.render();
  });
})();
