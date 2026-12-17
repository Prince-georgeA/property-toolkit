/* Online saving: email sign-in and sync with a Supabase table, using its REST API.
   The browser copy (localStorage) stays as the offline copy; the online copy follows you
   to any device once you sign in. */
(function () {
  var PW = window.PW, A = PW.app;
  var AUTH = 'propertyToolkit.auth', META = 'propertyToolkit.meta', CFG = 'propertyToolkit.cloudcfg';
  var cloud = (A.cloud = { status: 'off', msg: '', email: '', busy: false });

  // ---------- small storage helpers ----------
  function rd(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function wr(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function meta() { return rd(META) || {}; }
  function setMeta(m) { wr(META, Object.assign(meta(), m)); }

  // ---------- config ----------
  cloud.cfg = function () {
    var c = PW.CLOUD || {}, own = rd(CFG) || {};
    var url = (c.url || own.url || '').trim().replace(/\/+$/, ''), key = (c.key || own.key || '').trim();
    return { url: url, key: key, fromFile: !!(c.url && c.key) };
  };
  cloud.ready = function () { var c = cloud.cfg(); return !!(c.url && c.key); };
  function validUrl(u) { return /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(u) || /^https:\/\/[a-z0-9.-]+$/i.test(u); }

  // ---------- HTTP ----------
  function call(path, opt) {
    var c = cloud.cfg(); opt = opt || {};
    var h = { apikey: c.key, 'Content-Type': 'application/json' };
    var s = rd(AUTH);
    if (opt.auth && s) h.Authorization = 'Bearer ' + s.access_token;
    Object.assign(h, opt.headers || {});
    return fetch(c.url + path, { method: opt.method || 'GET', headers: h, body: opt.body ? JSON.stringify(opt.body) : undefined })
      .then(function (r) {
        return r.text().then(function (t) {
          var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { }
          if (!r.ok) { var err = new Error((j && (j.msg || j.message || j.error_description || j.error)) || ('HTTP ' + r.status)); err.status = r.status; throw err; }
          return j;
        });
      });
  }
  function keepSession(j) {
    if (!j || !j.access_token) throw new Error('No session returned');
    var s = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (+j.expires_in || 3600), email: (j.user && j.user.email) || cloud.email, user_id: j.user && j.user.id };
    wr(AUTH, s); return s;
  }
  // refresh the session when it is about to run out
  function session() {
    var s = rd(AUTH); if (!s) return Promise.resolve(null);
    if (s.expires_at - 60 > Date.now() / 1000) return Promise.resolve(s);
    return call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: s.refresh_token } })
      .then(function (j) { var n = keepSession(j); n.email = n.email || s.email; n.user_id = n.user_id || s.user_id; wr(AUTH, n); return n; })
      .catch(function (e) { if (e.status === 400 || e.status === 401) { wr(AUTH, null); setStatus('out', 'Your sign-in ran out. Sign in again to keep saving online.'); return null; } throw e; });
  }
  function userId(s) {
    if (s.user_id) return Promise.resolve(s.user_id);
    return call('/auth/v1/user', { auth: true }).then(function (u) { s.user_id = u.id; s.email = u.email; wr(AUTH, s); return u.id; });
  }

  // ---------- status ----------
  function setStatus(st, msg) { cloud.status = st; cloud.msg = msg || ''; paint(); }
  function ago(t) { if (!t) return ''; var m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : new Date(t).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }); }
  cloud.label = function () {
    if (!cloud.ready()) return '';
    var s = rd(AUTH);
    if (!s) return 'Not saving online';
    if (cloud.status === 'saving') return 'Saving online…';
    if (cloud.status === 'error') return 'Online save failed';
    if (cloud.status === 'conflict') return 'Choose which copy to keep';
    var m = meta(); return m.syncedAt ? 'Saved online ' + ago(m.syncedAt) : 'Signed in';
  };
  function paint() {
    var el = document.getElementById('cloudPill'); if (!el) return;
    var lab = cloud.label(); el.textContent = lab; el.hidden = !lab;
    el.className = 'pill ' + (cloud.status === 'error' || cloud.status === 'conflict' ? 'bad' : rd(AUTH) ? 'good' : '');
    if (A.route && A.route() === 'account') { var m = document.getElementById('main'); if (m && !m.contains(document.activeElement)) A.render(); }
  }
  setInterval(paint, 60000);

  // ---------- sync ----------
  var pushT = null, pulling = false;
  // called by app.js after every save to this browser
  A.onSaved = function () {
    setMeta({ localAt: Date.now() });
    if (!cloud.ready() || !rd(AUTH) || pulling || cloud.status === 'conflict') { A.flash('Saved in this browser'); return; }
    clearTimeout(pushT); pushT = setTimeout(cloud.push, 1200);
    setStatus('saving');
  };
  cloud.push = function () {
    if (!cloud.ready()) return Promise.resolve();
    return session().then(function (s) {
      if (!s) return;
      setStatus('saving');
      return userId(s).then(function (uid) {
        var now = new Date().toISOString();
        return call('/rest/v1/toolkit_state?on_conflict=user_id', { method: 'POST', auth: true, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: { user_id: uid, data: A.S, updated_at: now } })
          .then(function () { setMeta({ syncedAt: Date.now(), cloudAt: now, localAt: null }); setStatus('ok'); A.flash('Saved online'); });
      });
    }).catch(function (e) { setStatus('error', explain(e)); A.flash('Saved in this browser, but not online'); });
  };
  function fetchRow() {
    return session().then(function (s) {
      if (!s) return null;
      return call('/rest/v1/toolkit_state?select=data,updated_at', { auth: true }).then(function (rows) { return { row: rows && rows[0] }; });
    });
  }
  function takeCloud(row) {
    pulling = true;
    A.replaceState(row.data);
    setMeta({ syncedAt: Date.now(), cloudAt: row.updated_at, localAt: null });
    pulling = false; setStatus('ok'); A.render(); A.flash('Loaded your figures from online');
  }
  // compare this browser's copy with the online copy and settle which one wins
  cloud.pull = function (manual) {
    if (!cloud.ready() || !rd(AUTH)) return Promise.resolve();
    return fetchRow().then(function (r) {
      if (!r) return;
      var row = r.row, m = meta();
      if (!row) return cloud.push(); // nothing online yet: upload this browser's copy
      var cloudNewer = !m.cloudAt || new Date(row.updated_at) > new Date(m.cloudAt);
      var localChanged = !!m.localAt && (!m.syncedAt || m.localAt > m.syncedAt);
      if (!m.syncedAt && !localChanged && A.S.sample) return takeCloud(row); // fresh device with only sample data
      if (cloudNewer && !localChanged) return takeCloud(row);
      if (!cloudNewer && localChanged) return cloud.push();
      if (!cloudNewer && !localChanged) { setStatus('ok'); if (manual) A.flash('Already up to date'); return; }
      // both changed since the last sync
      setStatus('conflict');
      A.ask('Your figures changed both online (' + new Date(row.updated_at).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' }) + ') and in this browser. Which copy should I keep? The other one is replaced.',
        'Keep the online copy', function () { takeCloud(row); },
        'Keep this browser’s copy', function () { setStatus('ok'); cloud.push(); });
    }).catch(function (e) { setStatus('error', explain(e)); });
  };
  function explain(e) {
    var m = (e && e.message) || 'Something went wrong';
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Can’t reach the database right now. Your figures are still saved in this browser.';
    if (/relation .*toolkit_state|toolkit_state.*does not exist|Could not find the table/i.test(m)) return 'The database table isn’t set up yet. Run the setup SQL in Supabase (see the README).';
    if (/row-level security|violates/i.test(m)) return 'The database refused the save. Check the setup SQL ran in full.';
    if (/Invalid API key|No API key/i.test(m)) return 'The Supabase key looks wrong. Check the project URL and anon key.';
    return m;
  }

  // ---------- sign-in ----------
  cloud.sendLink = function (email) {
    email = (email || '').trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { setStatus('out', 'Enter a valid email address.'); return; }
    cloud.email = email; cloud.busy = true; setStatus('out', '');
    var back = location.origin + location.pathname;
    call('/auth/v1/otp?redirect_to=' + encodeURIComponent(back), { method: 'POST', body: { email: email, create_user: true } })
      .then(function () { cloud.busy = false; wr('propertyToolkit.pendingEmail', email); setStatus('sent', 'Check ' + email + '. Tap the sign-in link in that email on this device, or type the code from it below.'); })
      .catch(function (e) { cloud.busy = false; setStatus('out', /signups? not allowed|Signups not allowed/i.test(e.message) ? 'That email isn’t allowed to sign in to this app.' : /rate|seconds/i.test(e.message) ? 'Please wait a minute before asking for another email.' : explain(e)); });
  };
  cloud.verifyCode = function (code) {
    code = (code || '').replace(/\s/g, '');
    var email = cloud.email || rd('propertyToolkit.pendingEmail');
    if (!email || !/^\d{6,10}$/.test(code)) { setStatus('sent', 'Type the code from the email.'); return; }
    cloud.busy = true; paint();
    call('/auth/v1/verify', { method: 'POST', body: { type: 'email', email: email, token: code } })
      .then(function (j) { cloud.busy = false; keepSession(j); wr('propertyToolkit.pendingEmail', null); setStatus('ok'); return cloud.pull(); })
      .catch(function (e) { cloud.busy = false; setStatus('sent', /expired|invalid/i.test(e.message) ? 'That code is wrong or has run out. Ask for a new email.' : explain(e)); });
  };
  cloud.signOut = function () {
    var s = rd(AUTH);
    if (s) call('/auth/v1/logout', { method: 'POST', auth: true }).catch(function () { });
    wr(AUTH, null); setMeta({ syncedAt: null, cloudAt: null });
    setStatus('off'); A.flash('Signed out. Your figures stay in this browser.');
  };
  cloud.saveCfg = function (url, key) {
    url = (url || '').trim().replace(/\/+$/, ''); key = (key || '').trim();
    if (!validUrl(url) || key.length < 20) { setStatus('off', 'Paste the project URL (https://….supabase.co) and the anon key from Supabase.'); return; }
    if (/service_role|sb_secret_/i.test(key) || /"role":"service_role"/.test(atobSafe(key.split('.')[1] || ''))) { setStatus('off', 'That is the secret service key. Use the anon (publishable) key instead, and keep the secret one private.'); return; }
    wr(CFG, { url: url, key: key }); setStatus('off', 'Connected to your Supabase project. Now sign in with your email.');
  };
  function atobSafe(s) { try { return atob(s.replace(/-/g, '+').replace(/_/g, '/')); } catch (e) { return ''; } }

  // a sign-in link brings the session back in the address: #access_token=…&refresh_token=…
  (function catchLink() {
    var h = location.hash || '';
    if (/access_token=|error_description=/.test(h)) {
      var p = {}; h.replace(/^#/, '').split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) p[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' ')); });
      try { history.replaceState(null, '', location.pathname + location.search + '#/account'); } catch (e) { location.hash = '#/account'; }
      if (p.access_token) {
        keepSession({ access_token: p.access_token, refresh_token: p.refresh_token, expires_at: +p.expires_at || null, expires_in: +p.expires_in || 3600 });
        wr('propertyToolkit.pendingEmail', null);
        cloud.afterLoad = function () { userId(rd(AUTH)).then(function () { setStatus('ok'); cloud.pull(); }).catch(function (e) { setStatus('error', explain(e)); }); };
      } else {
        cloud.status = 'out'; cloud.msg = /expired/i.test(p.error_description || '') ? 'That sign-in link has run out or was already used. Ask for a new one.' : (p.error_description || 'Sign-in didn’t work. Try again.');
      }
    }
  })();

  // ---------- page ----------
  function esc(s) { return A.esc(s); }
  A.routes.account = function () {
    var c = cloud.cfg(), s = rd(AUTH), m = meta(), msg = cloud.msg ? '<div class="note' + (cloud.status === 'error' ? ' bad' : cloud.status === 'ok' ? ' good' : '') + '">' + esc(cloud.msg) + '</div>' : '';
    var head = '<div class="pagehead"><h1>Save online</h1><p>Sign in with your email to keep your figures in your own database, so they follow you to your phone and other computers. Without signing in, everything stays in this browser only.</p></div>';
    if (!cloud.ready()) {
      return head + msg + '<div class="card"><h3>Connect your Supabase project</h3><p class="muted">One-time setup. In Supabase, open Project Settings › API and copy the Project URL and the publishable (anon) key. Never paste the secret or service_role key.</p>' +
        '<div class="fields"><label class="field wide"><span class="lbl">Project URL</span><input type="text" id="cfgUrl" autocomplete="off" placeholder="https://xxxx.supabase.co"></label>' +
        '<label class="field wide"><span class="lbl">Anon (publishable) key</span><input type="text" id="cfgKey" autocomplete="off" placeholder="eyJ… or sb_publishable_…"></label></div>' +
        '<div class="rowbtns"><button class="btn primary" data-act="cloudCfg">Connect</button></div>' +
        '<p class="muted small">These stay in this browser only and are never added to the site. Connect each browser or phone once.</p></div>';
    }
    if (!s) {
      var sent = cloud.status === 'sent';
      return head + msg + '<div class="card"><h3>Sign in</h3><p class="muted">We’ll email you a sign-in link. No password needed.</p>' +
        '<div class="fields"><label class="field wide"><span class="lbl">Your email</span><input type="text" id="signEmail" inputmode="email" autocomplete="email" value="' + esc(cloud.email || rd('propertyToolkit.pendingEmail') || '') + '"></label></div>' +
        '<div class="rowbtns"><button class="btn primary" data-act="cloudSend"' + (cloud.busy ? ' disabled' : '') + '>' + (sent ? 'Send another email' : 'Email me a sign-in link') + '</button></div>' +
        (sent ? '<div class="fields one"><label class="field"><span class="lbl">Or type the code from the email</span><input type="text" id="signCode" inputmode="numeric" autocomplete="one-time-code" placeholder="123456"></label></div><div class="rowbtns"><button class="btn" data-act="cloudCode">Sign in with code</button></div>' : '') +
        '</div>' + (c.fromFile ? '' : '<p class="muted small"><button class="btn sm" data-act="cloudForget">Use a different Supabase project</button></p>');
    }
    return head + msg + '<div class="card"><h3>Signed in as ' + esc(s.email || 'you') + '</h3>' +
      '<div class="stats sm">' + A.stat('Status', esc(cloud.label())) + A.stat('This browser changed', m.localAt && (!m.syncedAt || m.localAt > m.syncedAt) ? 'Not yet saved online' : 'Up to date') + '</div>' +
      '<p class="muted">Every change saves to this browser at once and online a second later. When you open the app on another device and sign in, it loads your online figures.</p>' +
      '<div class="rowbtns"><button class="btn" data-act="cloudSync">Check for changes now</button><button class="btn danger" data-act="cloudOut">Sign out</button></div></div>';
  };
  function val(id) { var e = document.getElementById(id); return e ? e.value : ''; }
  A.actions.cloudCfg = function () { cloud.saveCfg(val('cfgUrl'), val('cfgKey')); A.render(); };
  A.actions.cloudForget = function () { wr(CFG, null); wr(AUTH, null); setStatus('off'); A.render(); };
  A.actions.cloudSend = function () { cloud.sendLink(val('signEmail')); A.render(); };
  A.actions.cloudCode = function () { cloud.verifyCode(val('signCode')); A.render(); };
  A.actions.cloudSync = function () { cloud.pull(true); };
  A.actions.cloudOut = function () { A.ask('Sign out? Your figures stay in this browser and online.', 'Sign out', cloud.signOut); };
  A.actions.cloudPage = function () { A.go('account'); };
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || !e.target.id) return;
    if (e.target.id === 'signEmail') A.actions.cloudSend();
    if (e.target.id === 'signCode') A.actions.cloudCode();
  });

  // ---------- start ----------
  document.addEventListener('DOMContentLoaded', function () {
    paint();
    if (cloud.afterLoad) cloud.afterLoad();
    else if (cloud.ready() && rd(AUTH)) cloud.pull();
  });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && cloud.ready() && rd(AUTH) && cloud.status !== 'conflict') cloud.pull(); });
  window.addEventListener('online', function () { if (cloud.ready() && rd(AUTH)) cloud.pull(); });
})();
