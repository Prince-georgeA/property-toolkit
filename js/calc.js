/* All calculations. Pure functions: (state, today) -> results.
   Rebuilt from the two workbooks; formulas were worked out from the sheets' own figures. */
(function () {
  var PW = (window.PW = window.PW || {});
  var C = (PW.calc = {});

  // ---------- generic finance helpers ----------
  function num(v, d) { return v === null || v === undefined || v === '' || isNaN(v) ? (d === undefined ? 0 : d) : +v; }
  function has(v) { return !(v === null || v === undefined || v === '' || (typeof v === 'number' && isNaN(v))); }
  function pick(v, def) { return has(v) ? +v : def; }
  C.num = num; C.has = has; C.pick = pick;

  // Payment per period on a loan (positive number)
  C.pmt = function (rate, n, pv) {
    if (!(n > 0) || !pv) return 0;
    if (!rate) return pv / n;
    return (pv * rate) / (1 - Math.pow(1 + rate, -n));
  };
  // Loan you can repay with payment per period
  C.pv = function (rate, n, pmt) {
    if (!(n > 0) || pmt <= 0) return 0;
    if (!rate) return pmt * n;
    return (pmt * (1 - Math.pow(1 + rate, -n))) / rate;
  };
  C.irr = function (cfs) {
    var npv = function (r) { var s = 0; for (var i = 0; i < cfs.length; i++) s += cfs[i] / Math.pow(1 + r, i); return s; };
    var lo = -0.99, hi = 1, flo = npv(lo), fhi = npv(hi);
    if (isNaN(flo) || isNaN(fhi) || flo * fhi > 0) return null;
    for (var k = 0; k < 200; k++) {
      var mid = (lo + hi) / 2, f = npv(mid);
      if (Math.abs(f) < 1e-9) return mid;
      if (f * flo < 0) { hi = mid; } else { lo = mid; flo = f; }
    }
    return (lo + hi) / 2;
  };

  // ---------- dates ----------
  function d(s) { if (!s) return null; var p = String(s).split('-'); if (p.length < 3) return null; var x = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); return isNaN(x) ? null : x; }
  C.parseDate = d;
  C.days = function (from, to) { return Math.round((to - from) / 86400000); };
  C.todayUTC = function (t) { t = t || new Date(); return new Date(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())); };
  C.fyStart = function (today) { var y = today.getUTCFullYear(); if (today.getUTCMonth() < 6) y--; return new Date(Date.UTC(y, 6, 1)); };
  C.fyLabel = function (date) { var y = date.getUTCFullYear(); if (date.getUTCMonth() < 6) y--; return y + '-' + String((y + 1) % 100).padStart(2, '0'); };
  C.isoDate = function (x) { return x.toISOString().slice(0, 10); };

  // ---------- tables (RATES AND RULES) ----------
  function bandTax(rows, value) {
    if (!(value > 0) || !rows.length) return 0;
    var r = null;
    for (var i = 0; i < rows.length; i++) if (rows[i].from <= value && (!r || rows[i].from >= r.from)) r = rows[i];
    if (!r) return 0;
    return r.base + r.rate * (value - r.from);
  }
  C.stampDuty = function (state, price, tables) {
    if (!(price > 0) || !state) return 0;
    if (state === 'NT' && price < 525000) { var v = price / 1000; return 0.06571441 * v * v + 15 * v; }
    return bandTax(tables.duty.filter(function (r) { return r.state === state; }), price);
  };
  C.landScale = function (owner) { return owner === 'Family trust' ? 'Trust' : owner === 'Company' ? 'Company' : 'Individual'; };
  // Land tax on one owner's combined land in a state (ACT: per property, handled by caller)
  C.landTax = function (state, scale, land, tables, settings) {
    if (!(land > 0) || !state) return 0;
    if (scale === 'SMSF') scale = state === 'QLD' ? 'Trust' : 'Individual'; // Queensland taxes super funds as trustees
    var rows = tables.land.filter(function (r) { return r.state === state && r.type === scale; });
    if (!rows.length) rows = tables.land.filter(function (r) { return r.state === state && r.type === 'Individual'; });
    var t = bandTax(rows, land);
    if (state === 'WA' && settings && settings.mrit) t += 0.0014 * Math.max(0, land - 300000);
    return t;
  };
  C.incomeTax = function (income, tables) { return bandTax(tables.income.map(function (r, i, a) { var base = 0; for (var k = 0; k < i; k++) base += a[k].rate * (a[k + 1].from - a[k].from); return { from: r.from, base: base, rate: r.rate }; }), income); };
  C.marginal = function (income, tables) { var r = 0; tables.income.forEach(function (b) { if (income > b.from) r = b.rate; }); return r; };

  // ---------- SETTINGS: owners ----------
  C.OWNERS = ['Owner A', 'Owner B', 'Joint (A & B)', 'Family trust', 'Company', 'SMSF'];
  C.owners = function (s, T) {
    var a = C.marginal(num(s.ownerAIncome), T) + num(s.medicare);
    var b = C.marginal(num(s.ownerBIncome), T) + num(s.medicare);
    if (!(num(s.ownerBIncome) > 0)) b = 0;
    return { a: a, b: b };
  };
  // rate, losses usable now, CGT discount for an owner type
  C.ownerTax = function (owner, s, T, jointShare) {
    var o = C.owners(s, T);
    var sh = pick(jointShare, num(s.jointShareA, 0.5));
    switch (owner) {
      case 'Owner A': return { rate: o.a, losses: true, cgt: 0.5, scale: 'Individual' };
      case 'Owner B': return { rate: o.b, losses: true, cgt: 0.5, scale: 'Individual' };
      case 'Joint (A & B)': return { rate: sh * o.a + (1 - sh) * o.b, losses: true, cgt: 0.5, scale: 'Individual' };
      case 'Family trust': return { rate: num(s.trustRate), losses: false, cgt: 0.5, scale: 'Trust' };
      case 'Company': return { rate: num(s.companyRate), losses: false, cgt: 0, scale: 'Company' };
      case 'SMSF': return { rate: num(s.smsfRate), losses: true, cgt: 1 / 3, scale: 'SMSF' };
    }
    return { rate: o.a, losses: true, cgt: 0.5, scale: 'Individual' };
  };

  // ---------- TAX RULES FROM 1 JULY 2027 ----------
  // Treasury Laws Amendment (Tax Reform No. 1) Act 2026:
  //  - losses on established homes contracted after 7:30pm AEST 12 May 2026 only offset residential property
  //    income and gains, and carry forward;
  //  - the 50% CGT discount stops for growth after that date: CPI indexation and a 30% minimum tax instead.
  //    First buyers of new builds can choose either method. Companies and SMSFs keep their CGT rules.
  C.REFORM = new Date(Date.UTC(2027, 6, 1));
  C.BUDGET_DAY = '2026-05-12';
  var YEAR = 365.25 * 86400000;
  C.addYears = function (x, n) { return new Date(+x + n * YEAR); };
  // share of the 12 months from `start` that falls before 1 July 2027
  function oldShare(start) { return Math.max(0, Math.min(1, (C.REFORM - start) / YEAR)); }

  // How losses on one property are treated
  C.lossRule = function (owner, contractDate, newBuild) {
    if (owner === 'Family trust' || owner === 'Company') return { code: 'trapped', label: 'Losses stay in the ' + (owner === 'Company' ? 'company' : 'trust'), help: 'A loss can’t cut your own tax. It carries forward against later profits here.' };
    if (owner === 'SMSF') return { code: 'full', label: 'Super fund: not affected', help: 'Super funds, including SMSFs, are outside the new negative gearing limit.' };
    if (newBuild) return { code: 'full', label: 'New build: keeps negative gearing', help: 'For the first buyer only. The next investor to buy it won’t get this, which can affect resale.' };
    if (contractDate && contractDate <= C.BUDGET_DAY) return { code: 'full', label: 'Bought before the 2026 Budget: keeps negative gearing', help: 'Contract signed by 7:30pm AEST, 12 May 2026.' };
    return { code: 'ring', label: 'Established home: losses carried forward from 1 July 2027', help: 'From then a loss only offsets residential rent and property gains, not salary. What you can’t use carries forward.' };
  };

  // Who pays the tax: [{ id, share }]
  C.parties = function (owner, s, jointShare) {
    var sh = pick(jointShare, num(s.jointShareA, 0.5));
    if (owner === 'Owner B') return [{ id: 'B', share: 1 }];
    if (owner === 'Joint (A & B)') return [{ id: 'A', share: sh }, { id: 'B', share: 1 - sh }];
    if (owner === 'Family trust' || owner === 'Company' || owner === 'SMSF') return [{ id: owner, share: 1 }];
    return [{ id: 'A', share: 1 }];
  };
  function partyIncome(id, s) { return id === 'A' ? num(s.ownerAIncome) : id === 'B' ? num(s.ownerBIncome) : 0; }
  function isPerson(id) { return id === 'A' || id === 'B'; }
  function flatRate(id, s) { return id === 'Family trust' ? num(s.trustRate) : id === 'Company' ? num(s.companyRate) : num(s.smsfRate); }
  // Total tax (with Medicare levy) on a taxable amount, bracket by bracket
  C.taxAt = function (id, x, s, T) {
    if (isPerson(id)) return x > 0 ? C.incomeTax(x, T) + num(s.medicare) * x : 0;
    return (id === 'SMSF' ? x : Math.max(0, x)) * flatRate(id, s);
  };
  // One owner's residential property tax for a year.
  // free = net rent where losses can cut any tax; ring = net rent where they can't; carry = losses brought forward
  C.partyYear = function (id, free, ring, carry, s, T) {
    var pool = num(carry) + Math.max(0, -ring), inc = Math.max(0, free) + Math.max(0, ring);
    var used = Math.min(pool, inc), taxable = free + Math.max(0, ring) - used, base = partyIncome(id, s);
    return { refund: C.taxAt(id, base, s, T) - C.taxAt(id, base + taxable, s, T), taxable: taxable, used: used, carry: pool - used };
  };
  // Yearly tax effect of adding one more property (profit) on top of what each owner already has.
  // others = { id: { free, ring } }; carry = { id: { w: with, o: without } }; old = share of the year under the old rules
  C.addedTax = function (profit, rule, parties, others, carry, old, s, T) {
    var out = { refund: 0, carry: {}, taxable: {} };
    parties.forEach(function (p) {
      var o = others[p.id] || { free: 0, ring: 0, carry: 0 }, c = carry && carry[p.id] || { w: num(o.carry), o: num(o.carry) };
      var mine = profit * p.share, f = rule.code === 'trapped' ? 0 : rule.code === 'ring' ? old : 1, k = isPerson(p.id) ? old : 0;
      var oFree = o.free + k * o.ring, oRing = (1 - k) * o.ring;
      var w = C.partyYear(p.id, oFree + f * mine, oRing + (1 - f) * mine, c.w, s, T), x = C.partyYear(p.id, oFree, oRing, c.o, s, T);
      out.refund += w.refund - x.refund; out.carry[p.id] = { w: w.carry, o: x.carry }; out.taxable[p.id] = w.taxable;
    });
    return out;
  };
  C.carriedLoss = function (carry) { return Object.keys(carry || {}).reduce(function (t, k) { return t + Math.max(0, carry[k].w - carry[k].o); }, 0); };

  // CGT on one sale.
  // x: owner, share, start, end (dates), buy, sell (prices), net (after selling costs), base (cost base before
  // capital works), cwPre, cwPost (capital works claimed before / after 1 July 2027), v27 (value then, or null),
  // newBuild, mr (main residence share), carry { id: amount }, taxable { id: other taxable rent }
  C.saleTax = function (x, s, T) {
    var held = C.days(x.start, x.end) >= 365, keep = 1 - num(x.mr), cw = num(x.cwPre) + num(x.cwPost), ot = C.ownerTax(x.owner, s, T, x.share);
    var gain = x.net - (x.base - cw), o = { gain: gain * keep, held: held, pre: 0, post: 0, v27: null, topUp: 0, tax: 0, method: '' };
    var indexed = (x.owner !== 'Company' && x.owner !== 'SMSF') && x.end >= C.REFORM;
    if (indexed) {
      var from = x.start, cost = x.base, preGain = 0;
      if (x.start < C.REFORM) {
        // ATO method: one steady growth rate from purchase to sale, unless there is a valuation
        o.v27 = has(x.v27) ? +x.v27 : x.buy > 0 && x.sell > 0 ? x.buy * Math.pow(x.sell / x.buy, (C.REFORM - x.start) / (x.end - x.start)) : x.sell;
        o.valued = has(x.v27);
        preGain = o.v27 - (x.base - num(x.cwPre)); from = C.REFORM; cost = o.v27;
      }
      o.index = held ? Math.pow(1 + num(s.cpi, 0.025), C.days(from, x.end) / 365.25) : 1;
      var plain = x.net - (cost - num(x.cwPost)), real = x.net - (cost * o.index - num(x.cwPost));
      var post = plain < 0 ? plain : Math.max(0, real); // indexation can't create a loss
      if (preGain < 0) { post += preGain; preGain = 0; }
      if (post < 0) { preGain = Math.max(0, preGain + post); post = 0; }
      o.pre = preGain * keep; o.post = post * keep;
    }
    function run(pre, post, disc, floor) { // carried losses come off the older gain first
      var r = { tax: 0, topUp: 0, used: 0, taxed: 0 };
      C.parties(x.owner, s, x.share).forEach(function (p) {
        var a = Math.max(0, pre * p.share), b = Math.max(0, post * p.share), c = num(x.carry && x.carry[p.id]);
        var u = Math.min(c, a), v = Math.min(c - u, b); a = (a - u) * (1 - disc); b -= v; r.used += u + v; r.taxed += a + b;
        var base = partyIncome(p.id, s) + num(x.taxable && x.taxable[p.id]);
        r.tax += C.taxAt(p.id, base + a + b, s, T) - C.taxAt(p.id, base, s, T);
        if (floor && b > 0) {
          var own = isPerson(p.id) ? C.incomeTax(Math.max(0, base + a + b), T) - C.incomeTax(Math.max(0, base + a), T) : b * flatRate(p.id, s);
          var top = Math.max(0, 0.3 * b - own); r.tax += top; r.topUp += top;
        }
      });
      return r;
    }
    var disc = held ? ot.cgt : 0, best = null;
    if (indexed) {
      best = run(o.pre, o.post, disc, true); o.method = o.pre > 0 ? 'Split at 1 July 2027: 50% discount before, indexation after' : 'Indexation, 30% minimum tax';
      if (x.newBuild) { var alt = run(o.gain, 0, disc, false); if (alt.tax <= best.tax) { best = alt; o.method = 'New build: 50% discount chosen'; o.discountChosen = true; } }
    } else { best = run(o.gain, 0, disc, false); o.method = !held ? 'No discount: held under 12 months' : disc ? (x.owner === 'SMSF' ? 'One-third discount' : '50% discount') : 'No discount for companies'; }
    o.tax = Math.max(0, best.tax); o.topUp = best.topUp; o.lossUsed = best.used; o.taxed = best.taxed;
    return o;
  };

  // ---------- MARKET WATCHLIST ----------
  C.WEIGHTS = [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.2, 0.2];
  C.weighted = function (p) { var s = 0; for (var i = 0; i < 8; i++) s += num(p && p[i]) * C.WEIGHTS[i]; return Math.round(s * 1e6) / 1e6; };
  C.grade = function (x) { return x === null ? '' : x >= 8 ? 'A' : x >= 6.5 ? 'B' : x >= 5 ? 'C' : 'D'; };
  C.gradeAction = { A: 'Prioritise for deal analysis', B: 'Progress to the Deal Analyser', C: "Monitor only — don't buy yet", D: "Don't invest — remove from active list" };
  C.markets = function (state) {
    return (state.markets || []).filter(function (m) { return m.name; }).map(function (m) {
      var rows = (state.scores || []).filter(function (r) { return r.market === m.name && r.date; }).sort(function (x, y) { return x.date < y.date ? 1 : x.date > y.date ? -1 : 0; });
      var last = rows[0], prev = rows[1];
      var now = last ? C.weighted(last.p) : null, pr = prev ? C.weighted(prev.p) : null;
      var ch = now !== null && pr !== null ? now - pr : null;
      var g = C.grade(now);
      return { name: m.name, state: m.state, last: last ? last.date : '', p: last ? last.p : [], score: now, prev: pr, change: ch,
        trend: ch === null ? (now === null ? '' : '• new') : ch > 0.0001 ? '▲ up' : ch < -0.0001 ? '▼ down' : '► steady',
        grade: g, months: rows.length, action: g ? C.gradeAction[g] : 'Add a score below' };
    });
  };

  // ---------- PORTFOLIO (needed by the deal analyser for existing land) ----------
  C.portfolio = function (state, today, T) {
    var s = state.settings, props = state.props || [], loans = state.loans || [], log = state.log || [];
    var fin = C.finance(state, today, T);
    var fy0 = C.fyStart(today), daysFY = C.days(fy0, today);
    var warn = num(s.warnDays, 90);
    var rows = props.map(function (p) {
      var value = num(p.value), share = (s.landShare || {})[p.type];
      var land = has(p.councilLand) ? +p.councilLand : value * num(share);
      var myLoans = loans.filter(function (l) { return l.prop === p.id; });
      var bal, off, intYr;
      if (myLoans.length) {
        bal = 0; off = 0; intYr = 0;
        myLoans.forEach(function (l) { var f = fin.loanCalc(l); bal += num(l.balance); off += num(l.offset); intYr += f.deductible; });
      } else { bal = num(p.loanBalance); off = 0; intYr = bal * num(p.rate); }
      var rentM = num(p.rent) * 52 / 12;
      var ot = C.ownerTax(p.owner, s, T, p.share);
      // holding costs: real last-12-month figures once the log has a year for this property
      var plog = log.filter(function (e) { return e.prop === p.id && e.date; });
      var first = plog.reduce(function (m, e) { return !m || e.date < m ? e.date : m; }, null);
      var holding = num(p.holding), holdingSource = 'estimate';
      if (first && C.days(d(first), today) >= 365) {
        var cutoff = new Date(today - 365 * 86400000), sum = 0;
        plog.forEach(function (e) { var c = C.category(e.cat); var dt = d(e.date); if (c && c.type === 'Expense' && dt > cutoff && dt <= today && ['Interest', 'Land tax', 'Capital', 'Not deductible'].indexOf(c.group) < 0) sum += num(e.amount); });
        holding = sum; holdingSource = 'log (last 12 months)';
      }
      var rentRecv = 0;
      plog.forEach(function (e) { var c = C.category(e.cat); var dt = d(e.date); if (c && c.type === 'Income' && dt >= fy0 && dt <= today) rentRecv += num(e.amount); });
      var expected = num(p.rent) * daysFY / 7;
      var alerts = [];
      function due(x) { var dt = d(x); return dt && C.days(today, dt) <= warn; }
      var rule = C.lossRule(p.owner, p.contractDate || p.purchaseDate, p.newBuild);
      // settled after Budget night (or no date): the contract date could change which tax rules apply
      var askContract = rule.code === 'ring' && !p.contractDate;
      if (askContract) alerts.push('Add contract date');
      if (due(p.leaseEnds)) alerts.push('Lease due');
      if (due(p.insRenews)) alerts.push('Insurance due');
      if (myLoans.some(function (l) { return fin.loanCalc(l).alerts.length; })) alerts.push('Loan date due (see Finance)');
      else if (!myLoans.length && p.loanType === 'IO' && due(p.ioEnds)) alerts.push('IO period ending');
      return { p: p, rule: rule, askContract: askContract, parties: C.parties(p.owner, s, p.share), kind: ot.scale, land: land, bal: bal, off: off, lvr: value ? bal / value : 0, equity: value - bal,
        usable: Math.max(0, value * 0.8 - bal), gy: value ? num(p.rent) * 52 / value : 0, rentM: rentM, intM: intYr / 12,
        holding: holding, holdingSource: holdingSource, ot: ot, group: p.owner + '|' + p.state,
        growth: num(p.price) ? value / num(p.price) - 1 : 0, rentRecv: rentRecv, rentExp: expected, gap: rentRecv - expected, alerts: alerts };
    });
    // land tax by owner & state
    var groups = {};
    rows.forEach(function (r) { if (!r.p.state) return; var g = groups[r.group] = groups[r.group] || { land: 0, rows: [] }; g.land += r.land; g.rows.push(r); });
    Object.keys(groups).forEach(function (k) {
      var g = groups[k], r0 = g.rows[0], st = r0.p.state;
      if (st === 'ACT') { g.tax = 0; g.rows.forEach(function (r) { r.landTax = C.landTax(st, r.kind, r.land, T, s); g.tax += r.landTax; }); }
      else { g.tax = C.landTax(st, r0.kind, g.land, T, s); g.rows.forEach(function (r) { r.landTax = g.land ? g.tax * r.land / g.land : 0; }); }
    });
    rows.forEach(function (r) {
      r.groupLand = (groups[r.group] || {}).land || 0; r.groupTax = (groups[r.group] || {}).tax || 0;
      if (r.landTax === undefined) r.landTax = 0;
      r.holdM = (r.holding + r.landTax) / 12;
      r.cfM = r.rentM - r.intM - r.holdM;
      r.profit = r.cfM * 12 - num(r.p.dep);
    });
    var now = C.portfolioTax(rows, s, T, today < C.REFORM), later = C.portfolioTax(rows, s, T, false);
    rows.forEach(function (r, i) {
      r.cfatM = r.cfM + now.rows[i].refund / 12; r.cfatLaterM = r.cfM + later.rows[i].refund / 12;
      r.taxRate = now.rows[i].rate; r.carryYear = later.rows[i].carried;
    });
    var t = { n: rows.length, value: 0, price: 0, loans: 0, off: 0, equity: 0, usable: 0, rentM: 0, intM: 0, holdM: 0, cfM: 0, cfatM: 0, cfatLaterM: 0, carryYear: 0, landTax: 0, gap: 0, recv: 0, exp: 0, alerts: 0 };
    rows.forEach(function (r) { t.value += num(r.p.value); t.price += num(r.p.price); t.loans += r.bal; t.off += r.off; t.equity += r.equity; t.usable += r.usable; t.rentM += r.rentM; t.intM += r.intM; t.holdM += r.holdM; t.cfM += r.cfM; t.cfatM += r.cfatM; t.cfatLaterM += r.cfatLaterM; t.carryYear += r.carryYear; t.landTax += r.landTax; t.gap += r.gap; t.recv += r.rentRecv; t.exp += r.rentExp; if (r.alerts.length) t.alerts++; });
    t.lvr = t.value ? t.loans / t.value : 0;
    var byState = ['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'].map(function (st) {
      var rs = rows.filter(function (r) { return r.p.state === st; });
      return { state: st, n: rs.length, land: rs.reduce(function (a, r) { return a + r.land; }, 0), tax: rs.reduce(function (a, r) { return a + r.landTax; }, 0) };
    });
    return { rows: rows, totals: t, groups: groups, byState: byState, fin: fin, others: later.parties };
  };
  // Tax on every property together, owner by owner, then shared back to each property.
  // old = true: rules up to 30 June 2027. extra = optional further losses per row.
  C.portfolioTax = function (rows, s, T, old, extra) {
    var P = {}, res = rows.map(function () { return { refund: 0, carried: 0, rate: 0 }; }), total = 0;
    rows.forEach(function (r, i) {
      var net = r.profit - num(extra && extra[i]);
      r.parties.forEach(function (p) {
        var q = P[p.id] = P[p.id] || { free: 0, ring: 0, pos: 0, neg: 0, carry: 0, items: [] }, v = net * p.share;
        var ring = r.rule.code === 'trapped' || (r.rule.code === 'ring' && !old);
        if (ring) { q.ring += v; if (v > 0) q.pos += v; else q.neg -= v; } else q.free += v;
        q.carry += num(r.p.carriedLoss) * p.share; q.items.push({ i: i, v: v, ring: ring, share: p.share });
      });
    });
    Object.keys(P).forEach(function (id) {
      var q = P[id], y = C.partyYear(id, q.free, q.ring, q.carry, s, T), base = partyIncome(id, s);
      var rate = Math.abs(y.taxable) > 1 ? -y.refund / y.taxable : isPerson(id) ? C.marginal(base, T) + num(s.medicare) : flatRate(id, s);
      var newUse = Math.max(0, y.used - q.carry), frac = q.neg ? Math.min(1, (q.ring >= 0 ? q.neg : q.pos + newUse) / q.neg) : 1;
      var carryUsed = y.used - newUse, plus = q.items.reduce(function (a, t) { return a + Math.max(0, t.v); }, 0);
      q.items.forEach(function (t) {
        var u = t.v < 0 && t.ring ? t.v * frac : t.v; if (t.v > 0 && plus) u -= carryUsed * t.v / plus;
        res[t.i].refund -= u * rate; res[t.i].rate += rate * t.share; if (t.v < 0 && t.ring) res[t.i].carried += -t.v * (1 - frac);
      });
      total += y.refund;
    });
    return { rows: res, parties: P, refund: total };
  };
  C.existingLand = function (state, today, T, owner, st) {
    var pf = C.portfolio(state, today, T), g = pf.groups[owner + '|' + st];
    return g ? g.land : 0;
  };

  C.category = function (name) { var c = (PW.CATEGORIES || []).filter(function (x) { return x.name === name; })[0]; return c || null; };

  // ---------- DEAL ANALYSER ----------
  C.dealDefaults = function (deal, s, T, state, today) {
    var type = deal.type || 'House', price = num(deal.price);
    var age = deal.built ? today.getUTCFullYear() - num(deal.built) : null;
    var strataType = type === 'Unit' || type === 'Townhouse';
    return {
      sd: C.stampDuty(deal.state, price, T),
      solicitor: s.solicitor, bp: s.buildingPest, strata: strataType ? s.strataReport : 0, loanFee: s.loanFee, valuation: s.valuation, title: s.titleIns,
      depSched: deal.built && num(deal.built) >= 1987 ? s.depSched : 0, other: s.otherPurchase,
      lvr: s.lvr, rate: s.rate, ioYears: s.ioYears, term: s.term, vacancy: s.vacancy, pmPct: s.pmFee,
      landValue: price * num((s.landShare || {})[type]),
      existingLand: state ? C.existingLand(state, today, T, deal.entity || 'Owner A', deal.state) : 0,
      buildingIns: strataType ? 0 : s.buildingIns,
      maint: price * num(s.maintPct), capex: price * num(s.capexPct), accountant: s.accountant, bank: s.bankFees, otherCosts: s.otherAnnual,
      age: age
    };
  };
  C.deal = function (deal, state, today, T, mkts) {
    var s = state.settings;
    if (!deal || !(num(deal.price) > 0)) return null;
    var D = C.dealDefaults(deal, s, T, state, today);
    var g = function (k) { return pick(deal[k], num(D[k])); };
    var price = num(deal.price);
    var r = { D: D }, pf = C.portfolio(state, today, T);
    var entity = deal.entity || 'Owner A', parties = r.parties = C.parties(entity, s, deal.jointShare);
    r.start = d(deal.contractDate) || today; r.contract = deal.contractDate || C.isoDate(today);
    r.rule = C.lossRule(entity, r.contract, deal.newBuild); r.others = pf.others;
    r.changes = r.rule.code === 'ring' && r.start < C.REFORM && today < C.REFORM; // loses its refund part-way
    r.sd = g('sd');
    r.costs = r.sd + g('solicitor') + g('bp') + g('strata') + g('loanFee') + g('valuation') + g('title') + g('depSched') + num(deal.lmi) + num(deal.repairs) + g('other');
    r.allIn = price + r.costs;
    r.lvr = g('lvr'); r.loan = price * r.lvr; r.deposit = price - r.loan; r.cash = r.deposit + r.costs;
    r.rate = g('rate'); r.ioYears = g('ioYears'); r.term = g('term'); r.loanType = deal.loanType || 'IO';
    r.interest = r.loan * r.rate;
    r.repay = r.loanType === 'PI' ? C.pmt(r.rate, r.term, r.loan) : r.interest;
    r.lmiCheck = r.lvr > 0.8 ? 'LVR above 80% — add the LMI figure from your broker' : 'OK';
    var wk = num(deal.rentMain) + num(deal.rentGranny) + num(deal.rentOther);
    r.vacancy = g('vacancy'); r.gross = wk * 52; r.rentNet = r.gross * (1 - r.vacancy);
    r.pmPct = g('pmPct'); r.pm = r.rentNet * r.pmPct;
    r.letting = (num(deal.rentMain) + num(deal.rentGranny)) * num(s.lettingWeeks) / Math.max(0.0001, num(s.tenancyYears, 1));
    r.landValue = g('landValue'); r.existingLand = g('existingLand');
    var ot = r.ot = C.ownerTax(deal.entity || 'Owner A', s, T, deal.jointShare);
    if (deal.state === 'ACT') r.landTax = C.landTax('ACT', ot.scale, r.landValue, T, s);
    else r.landTax = C.landTax(deal.state, ot.scale, r.existingLand + r.landValue, T, s) - C.landTax(deal.state, ot.scale, r.existingLand, T, s);
    r.buildingIns = g('buildingIns'); r.maint = g('maint'); r.capex = g('capex');
    r.holding = num(deal.council) + num(deal.water) + num(deal.landlordIns) + r.buildingIns + r.pm + r.letting + r.landTax + num(deal.strataLevies) + r.maint + r.capex + g('accountant') + g('bank') + g('otherCosts');
    r.fixed = r.holding - r.pm - r.letting - r.landTax;
    r.int1 = r.loan * (r.rate + 0.01); r.int2 = r.loan * (r.rate + 0.02); r.int3 = r.loan * (r.rate + 0.03);
    // depreciation estimate
    var age = D.age, cw = 0, plant = 0;
    if (age !== null && age < 40) cw = 0.025 * (price - r.landValue) * num(s.constructionShare);
    if (age !== null && age <= 2) plant = price * num(s.plantPct);
    r.depAuto = Math.max(0, cw + plant);
    r.dep = pick(deal.depreciation, r.depAuto);
    r.depWorth = deal.built ? (num(deal.built) >= 1987 ? 'Yes' : 'No') : '';
    r.cfBefore = r.rentNet - r.holding - r.repay;
    // the capital expenditure reserve is cash set aside, not a deduction
    r.taxPL = r.rentNet - (r.holding - r.capex) - r.interest - r.dep;
    var taxed = C.addedTax(r.taxPL, r.rule, parties, r.others, null, 0, s, T);
    r.refund = taxed.refund; r.carried = C.carriedLoss(taxed.carry);
    r.refundOld = C.addedTax(r.taxPL, r.rule, parties, r.others, null, 1, s, T).refund;
    r.otherRent = parties.reduce(function (a, p) { var o = r.others[p.id]; return a + (o ? o.free + o.ring : 0); }, 0);
    r.cfAfter = r.cfBefore + r.refund; r.cfAfterM = r.cfAfter / 12; r.cfBeforeM = r.cfBefore / 12;
    var extra = r.loan * 0.02;
    r.cfAfter2M = (r.cfBefore - extra + C.addedTax(r.taxPL - extra, r.rule, parties, r.others, null, 0, s, T).refund) / 12;
    r.cfAfterOldM = (r.cfBefore + r.refundOld) / 12;
    r.grossYield = price ? r.gross / price : 0;
    r.netYield = price ? (r.rentNet - r.holding) / price : 0;
    r.coc = r.cash ? r.cfAfter / r.cash : 0;
    r.breakEven = (r.holding + r.repay) / (52 * (1 - r.vacancy));
    r.coverage = r.holding + r.repay ? r.rentNet / (r.holding + r.repay) : 0;
    var pj = C.projection(deal, r, s, T, num(s.growthMod), state, today);
    r.value10 = pj.years[10].value; r.loan10 = pj.years[10].loanEnd; r.equity10 = pj.years[10].equity;
    var m = (mkts || []).filter(function (x) { return x.name === deal.market; })[0];
    r.marketScore = m ? m.score : null; r.marketGrade = m ? m.grade : '';
    r.checks = [
      { name: 'Gross yield at or above ' + pct(s.minGross) + '?', ok: r.grossYield >= num(s.minGross) },
      { name: 'Net yield at or above ' + pct(s.minNet) + '?', ok: r.netYield >= num(s.minNet) },
      { name: 'LVR at or below ' + pct(s.maxLvr) + '?', ok: r.lvr <= num(s.maxLvr) + 1e-9 },
      { name: 'Rent coverage at or above ' + num(s.minCoverage) + '?', ok: r.coverage >= num(s.minCoverage) },
      { name: 'Affordable at +2% rates after tax (within your $' + Math.round(num(s.topUp)).toLocaleString('en-AU') + ' monthly top-up)?', ok: -r.cfAfter2M <= num(s.topUp) },
      { name: 'Market graded A or B?', ok: r.marketGrade === 'A' || r.marketGrade === 'B' }
    ];
    var fails = r.checks.filter(function (c) { return !c.ok; }).length;
    r.fails = fails;
    r.verdict = fails === 0 ? 'STRONG — all checks pass' : fails === 1 ? 'BORDERLINE — 1 check to review' : 'WEAK — 2 or more checks fail';
    return r;
  };
  function pct(x) { return (Math.round(num(x) * 1000) / 10) + '%'; }

  // ---------- 10-YEAR PROJECTION ----------
  C.projection = function (deal, r, s, T, growth, state, today) {
    var years = [], price = num(deal.price), ot = r.ot;
    var y0 = { year: 0, value: price, land: r.landValue, cfAfter: -r.cash, loanEnd: r.loan, equity: price - r.loan, lvr: price ? r.loan / price : 0, cum: -r.cash, irrCash: -r.cash };
    years.push(y0);
    var carry = null, cwPre = 0, cwPost = 0, capex = r.capex, last = null;
    var loan = r.loan, rent = r.rentNet, fixed = r.fixed, pml = r.pm + r.letting, cum = -r.cash;
    var io = r.loanType === 'PI' ? 0 : Math.min(r.ioYears, r.term), piPay = null;
    var rg = num(s.rentGrowth), ci = num(s.costInflation);
    for (var y = 1; y <= 10; y++) {
      if (y > 1) { rent *= 1 + rg; pml *= 1 + rg; fixed *= 1 + ci; capex *= 1 + ci; }
      var value = price * Math.pow(1 + growth, y), land = r.landValue * Math.pow(1 + growth, y), exist = r.existingLand * Math.pow(1 + growth, y);
      var lt = deal.state === 'ACT' ? C.landTax('ACT', ot.scale, land, T, s) : C.landTax(deal.state, ot.scale, exist + land, T, s) - C.landTax(deal.state, ot.scale, exist, T, s);
      var start = loan, interest = start * r.rate, principal = 0;
      if (y > io && start > 0) {
        if (piPay === null) piPay = C.pmt(r.rate, r.term - io, r.loan);
        principal = Math.min(start, piPay - interest);
      }
      loan = start - principal;
      var cfb = rent - fixed - pml - lt - interest - principal;
      var old = oldShare(C.addYears(r.start, y - 1));
      last = C.addedTax(rent - (fixed - capex) - pml - lt - interest - r.dep, r.rule, r.parties, r.others, carry, old, s, T);
      var tax = last.refund; carry = last.carry; cwPre += r.dep * old; cwPost += r.dep * (1 - old);
      var cfa = cfb + tax; cum += cfa;
      years.push({ year: y, value: value, land: land, rent: rent, fixed: fixed, pml: pml, landTax: lt, loanStart: start, interest: interest, principal: principal, cfBefore: cfb, dep: r.dep, tax: tax, carried: C.carriedLoss(carry), cfAfter: cfa, loanEnd: loan, equity: value - loan, lvr: value ? loan / value : 0, cum: cum, irrCash: cfa });
    }
    var y10 = years[10], sale = {};
    sale.price = y10.value; sale.selling = y10.value * num(s.sellingCosts); sale.loan = y10.loanEnd;
    sale.costBase = price + r.costs - r.dep * 10;
    var mine = {}; Object.keys(carry).forEach(function (k) { mine[k] = Math.max(0, carry[k].w - carry[k].o); });
    sale.tax = C.saleTax({ owner: deal.entity || 'Owner A', share: deal.jointShare, start: r.start, end: C.addYears(r.start, 10), buy: price, sell: sale.price, net: sale.price - sale.selling,
      base: price + r.costs, cwPre: cwPre, cwPost: cwPost, v27: null, newBuild: deal.newBuild, carry: mine, taxable: last.taxable }, s, T);
    sale.gain = sale.tax.gain; sale.cgt = sale.tax.tax;
    sale.cash = sale.price - sale.selling - sale.loan - sale.cgt;
    sale.profit = y10.cum + sale.cash;
    y10.irrCash = y10.cfAfter + sale.cash;
    sale.irr = C.irr(years.map(function (x) { return x.irrCash; }));
    var pos = null; for (var k = 1; k <= 10; k++) if (years[k].cfAfter > 0) { pos = k; break; }
    sale.positiveYear = pos;
    sale.peak = Math.min.apply(null, years.slice(1).map(function (x) { return x.cfAfter; }));
    return { years: years, sale: sale, growth: growth };
  };

  // ---------- DUE DILIGENCE ----------
  C.ddItems = function () { var out = []; (PW.SRC.dd || []).forEach(function (ph) { ph.items.forEach(function (it, i) { out.push({ id: ph.n + '.' + (i + 1), phase: ph.n, it: it }); }); }); return out; };
  C.ddProgress = function (prop, today) {
    var items = C.ddItems(), st = (prop && prop.status) || {}, o = { total: items.length, done: 0, prog: 0, pend: 0, na: 0, open: 0, next: '' };
    items.forEach(function (x) {
      var v = st[x.id] || 'Pending';
      if (v === 'Complete') o.done++; else if (v === 'In progress') o.prog++; else if (v === 'N/A') o.na++; else o.pend++;
      if (x.it.tag === 'MANDATORY' && v !== 'Complete' && v !== 'N/A') { o.open++; if (!o.next) o.next = x.it.what; }
    });
    o.pctDone = o.total - o.na ? o.done / (o.total - o.na) : 0;
    var ex = d(prop && prop.exchange), se = d(prop && prop.settlement);
    o.toExchange = ex ? C.days(today, ex) : null; o.toSettle = se ? C.days(today, se) : null;
    return o;
  };

  // ---------- FINANCE AND BORROWING ----------
  C.finance = function (state, today, T) {
    var s = state.settings, loans = state.loans || [];
    var finWarn = 180;
    function loanCalc(l) {
      var bal = num(l.balance), off = Math.min(num(l.offset), bal), rate = num(l.rate), yrs = num(l.yearsLeft);
      var intAfter = (bal - off) * rate;
      var ded = intAfter * num(l.deductible);
      var pi = C.pmt(rate, yrs, bal);
      var now = l.ioPi === 'IO' ? intAfter : pi;
      var assessed = C.pmt(rate + num(s.serviceBuffer), yrs, pick(l.limit, bal));
      var alerts = [];
      var fe = d(l.fixedEnds), ie = d(l.ioEnds);
      if (l.fixedVar === 'Fixed' && fe && C.days(today, fe) <= finWarn) alerts.push('Fixed rate ends ' + fmtD(fe));
      if (l.ioPi === 'IO' && ie && C.days(today, ie) <= finWarn) alerts.push('IO ends ' + fmtD(ie));
      return { intAfter: intAfter, deductible: ded, now: now, pi: pi, assessed: assessed, alerts: alerts };
    }
    var rows = loans.map(function (l) { return { l: l, c: loanCalc(l) }; });
    var tot = { balance: 0, limit: 0, offset: 0, intAfter: 0, deductible: 0, now: 0, pi: 0, assessed: 0 };
    rows.forEach(function (x) { tot.balance += num(x.l.balance); tot.limit += pick(x.l.limit, num(x.l.balance)); tot.offset += num(x.l.offset); tot.intAfter += x.c.intAfter; tot.deductible += x.c.deductible; tot.now += x.c.now; tot.pi += x.c.pi; tot.assessed += x.c.assessed; });
    return { rows: rows, totals: tot, loanCalc: loanCalc };
  };
  function fmtD(x) { var m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']; return x.getUTCDate() + ' ' + m[x.getUTCMonth()] + ' ' + String(x.getUTCFullYear()).slice(2); }

  C.borrowing = function (state, today, T, pf, deals) {
    var s = state.settings, b = state.borrow || {}, fin = pf.fin;
    var a = num(s.ownerAIncome), bb = num(s.ownerBIncome);
    var net = function (x) { return x > 0 ? x - C.incomeTax(x, T) - x * num(s.medicare) : 0; };
    var o = {};
    o.a = a; o.b = bb; o.afterTax = net(a) + net(bb);
    o.rent = (state.props || []).reduce(function (t, p) { return t + num(p.rent) * 52; }, 0);
    o.rentCounted = o.rent * num(s.rentShare);
    o.living = -num(s.living) * 12; o.debts = -num(s.otherDebts) * 12; o.cards = -num(s.cardLimits) * 0.038 * 12;
    o.loans = -fin.totals.assessed;
    o.spare = o.afterTax + o.rentCounted + o.living + o.debts + o.cards + o.loans;
    o.assessRate = num(s.rate) + num(s.serviceBuffer);
    o.maxBefore = C.pv(o.assessRate, num(s.term), o.spare);
    var di = Math.max(1, Math.min(5, num(b.testDeal, 1)));
    var deal = (state.deals || [])[di - 1], dr = deals[di - 1];
    o.dealIndex = di; o.dealName = deal && deal.address ? deal.address : 'Property ' + di;
    o.dealLoan = dr ? dr.loan : 0; o.dealRent = dr ? dr.gross * num(s.rentShare) : 0;
    o.maxWith = C.pv(o.assessRate, num(s.term), o.spare + o.dealRent);
    o.short = o.dealLoan - o.maxWith;
    o.result = !dr ? 'Enter a price for this deal' : o.short > 0 ? 'Short by $' + Math.round(o.short).toLocaleString('en-AU') : 'Fits, with $' + Math.round(-o.short).toLocaleString('en-AU') + ' to spare';
    var inc = a + bb + o.rent;
    o.dtiNow = inc ? fin.totals.limit / inc : 0;
    o.dtiAfter = inc + (dr ? dr.gross : 0) ? (fin.totals.limit + o.dealLoan) / (inc + (dr ? dr.gross : 0)) : 0;
    o.dtiCheck = o.dtiAfter > num(s.dtiLimit, 6) ? 'Over ' + num(s.dtiLimit, 6) + 'x — fewer lenders, expect tighter terms' : 'Within ' + num(s.dtiLimit, 6) + 'x';
    return o;
  };
  C.stress = function (state, today, T, pf) {
    var s = state.settings, st = state.stress || {}, fin = pf.fin, t = pf.totals;
    var rise = num(st.rise, 0.02), vac = num(st.vacMonths, 4), sw = st.ioSwitch !== false;
    var o = {};
    o.now = t.cfatLaterM * 12; o.later = Math.abs(t.cfatLaterM - t.cfatM) > 0.5;
    o.vacancy = -(t.n ? t.rentM / t.n : 0) * vac;
    var inv = 0, home = 0, extraRep = 0, extra = pf.rows.map(function (r) { return t.rentM ? -o.vacancy * r.rentM / t.rentM : 0; });
    fin.rows.forEach(function (x) {
      var l = x.l, fe = d(l.fixedEnds);
      var exposed = l.fixedVar !== 'Fixed' || (fe && C.days(today, fe) <= 365);
      var base = num(l.balance) - Math.min(num(l.offset), num(l.balance));
      if (exposed) { if (l.purpose === 'Home') home += base * rise; else { inv += base * rise; pf.rows.forEach(function (r, i) { if (r.p.id === l.prop) extra[i] += base * rise * num(l.deductible, 1); }); } }
      if (sw && l.ioPi === 'IO') extraRep += x.c.pi - x.c.now;
    });
    o.extraInt = -inv; o.refund = C.portfolioTax(pf.rows, s, T, false, extra).refund - C.portfolioTax(pf.rows, s, T, false).refund; o.extraRep = -extraRep; o.home = -home;
    o.bad = o.now + o.vacancy + o.extraInt + o.refund + o.extraRep + o.home;
    o.badM = o.bad / 12;
    o.withinTopUp = -o.badM <= num(s.topUp);
    o.cash = fin.totals.offset + num(s.otherSavings);
    o.months = o.badM < 0 ? o.cash / -o.badM : Infinity;
    o.buffer = num(s.bufferMonths) * (t.holdM + t.intM);
    o.bufferOk = o.cash >= o.buffer;
    return o;
  };

  // ---------- RETURNS AND CGT ----------
  C.returns = function (state, today, T, pf) {
    var s = state.settings, log = state.log || [];
    var rows = pf.rows.map(function (r) {
      var p = r.p, pd = d(p.purchaseDate);
      var years = pd ? C.days(pd, today) / 365.25 : 0;
      var improve = 0, logNet = 0;
      log.forEach(function (e) {
        if (e.prop !== p.id) return; var c = C.category(e.cat); if (!c) return;
        if (c.group === 'Capital') improve += num(e.amount);
        logNet += c.type === 'Income' ? num(e.amount) : -num(e.amount);
      });
      var o = { r: r, years: years, improve: improve };
      o.value = num(p.value); o.selling = o.value * num(s.sellingCosts);
      var start = pd || today, cw = num(p.capWorks), preCw = today < C.REFORM || start >= C.REFORM ? 1 : (C.REFORM - start) / (today - start);
      if (start >= C.REFORM) preCw = 0;
      var others = {}; r.parties.forEach(function (q) { var z = pf.others[q.id]; others[q.id] = z ? C.partyYear(q.id, z.free, z.ring, z.carry, s, T).taxable : 0; });
      function sale(end, price, extraLoss) {
        var carry = {}; r.parties.forEach(function (q) { carry[q.id] = (num(p.carriedLoss) + num(extraLoss)) * q.share; });
        return C.saleTax({ owner: p.owner, share: p.share, start: start, end: end, buy: num(p.price), sell: price, net: price * (1 - num(s.sellingCosts)), base: num(p.price) + num(p.purchCosts) + improve,
          cwPre: cw * preCw, cwPost: cw * (1 - preCw), v27: p.value2027, newBuild: p.newBuild, mr: p.mrShare, carry: carry, taxable: others }, s, T);
      }
      o.costBase = num(p.price) + num(p.purchCosts) + improve - cw;
      o.tax = sale(today, o.value, 0); o.gain = o.tax.gain; o.cgt = o.tax.tax;
      o.loan = r.bal;
      o.cashNow = o.value - o.selling - o.cgt - o.loan;
      o.cashIn = num(p.cashIn); o.before = num(p.cfBefore); o.logNet = logNet;
      o.profit = o.cashNow - o.cashIn + o.before + o.logNet;
      o.ret = o.cashIn > 0 && years > 0 && o.cashIn + o.profit > 0 ? Math.pow((o.cashIn + o.profit) / o.cashIn, 1 / years) - 1 : null;
      var g = num(s.growthMod), v5 = o.value * Math.pow(1 + g, 5), sell5 = v5 * num(s.sellingCosts);
      var oldYears = Math.max(0, Math.min(5, (C.REFORM - today) / YEAR));
      o.tax5 = sale(C.addYears(today, 5), v5, r.carryYear * (5 - oldYears)); o.cgt5 = o.tax5.tax;
      o.hold = v5 - sell5 - o.cgt5 - o.loan + 12 * (r.cfatM * oldYears + r.cfatLaterM * (5 - oldYears));
      o.sell = o.cashNow * Math.pow(1 + num(s.altReturn), 5);
      o.diff = o.hold - o.sell;
      o.guide = o.diff >= 0 ? 'Holding looks better — check with your accountant' : 'Selling looks better — check with your accountant';
      return o;
    });
    return rows;
  };

  // ---------- HISTORY ----------
  C.snapshot = function (state, today, T, pf) {
    var t = pf.totals, cash = pf.fin.totals.offset + num(state.settings.otherSavings);
    return { date: C.isoDate(today), n: t.n, value: t.value, loans: t.loans, equity: t.value - t.loans, cash: cash, net: t.value - t.loans + cash, lvr: t.lvr, rent: t.rentM, cfat: t.cfatM };
  };

  // ---------- CASHFLOW LOG / TAX SUMMARY ----------
  C.TAX_COLS = ['Interest', 'Rates & water', 'Insurance', 'PM & letting', 'Repairs', 'Strata', 'Land tax', 'Other deductible'];
  C.taxSummary = function (state, fy, pf) {
    var props = state.props || [];
    var rows = props.map(function (p) {
      var o = { p: p, income: 0, cols: {}, capital: 0, notDed: 0 };
      C.TAX_COLS.forEach(function (k) { o.cols[k] = 0; });
      (state.log || []).forEach(function (e) {
        if (e.prop !== p.id || !e.date) return; var dt = d(e.date); if (!dt || C.fyLabel(dt) !== fy) return;
        var c = C.category(e.cat); if (!c) return;
        if (c.type === 'Income') o.income += num(e.amount);
        else if (c.group === 'Capital') o.capital += num(e.amount);
        else if (c.group === 'Not deductible') o.notDed += num(e.amount);
        else if (o.cols[c.group] !== undefined) o.cols[c.group] += num(e.amount);
      });
      o.deductions = C.TAX_COLS.reduce(function (a, k) { return a + o.cols[k]; }, 0);
      o.netBefore = o.income - o.deductions; o.dep = num(p.dep); o.net = o.netBefore - o.dep;
      return o;
    });
    return rows;
  };

  // ---------- BUY OR RENT ----------
  // Stamp duty for someone buying a home to live in. Concessions checked 19 Dec 2026.
  C.homeDuty = function (state, price, first, newHome, T) {
    var full = C.stampDuty(state, price, T), v = num(price);
    if (!(v > 0)) return 0;
    var home = state === 'QLD' ? (v <= 350000 ? v * 0.01 : full - 7175) : full; // QLD home concession
    if (!first) return state === 'ACT' ? C.actHomeDuty(v) : home;
    switch (state) {
      case 'NSW': return v <= 800000 ? 0 : v < 1000000 ? C.stampDuty(state, 1000000, T) * (v - 800000) / 200000 : full;
      case 'VIC': return v <= 600000 ? 0 : v <= 750000 ? full * (v - 600000) / 150000 : full;
      case 'QLD': return newHome || v <= 700000 ? 0 : v < 800000 ? Math.max(0, home - 1735 * Math.min(10, 80 - Math.floor(v / 10000))) : home;
      case 'WA': return v <= 600000 ? 0 : v <= 800000 ? Math.ceil((v - 600000) / 100) * 16.15 : full;
      case 'SA': return newHome ? 0 : full;
      case 'ACT': return 0;
    }
    return full; // TAS and NT: no first-home duty relief
  };
  // ACT owner-occupier scale, unchanged for 2026-27
  C.actHomeDuty = function (v) {
    return v > 1455000 ? v * 0.0454 : bandTax([{ from: 0, base: 0, rate: 0.0028 }, { from: 260000, base: 728, rate: 0.022 }, { from: 300000, base: 1608, rate: 0.034 }, { from: 500000, base: 8408, rate: 0.0432 }, { from: 750000, base: 19208, rate: 0.059 }, { from: 1000000, base: 33958, rate: 0.064 }], v);
  };
  // Rough lenders mortgage insurance, as a share of the loan
  C.lmiRate = function (lvr) { return lvr <= 0.8 + 1e-9 ? 0 : lvr <= 0.85 + 1e-9 ? 0.012 : lvr <= 0.9 + 1e-9 ? 0.024 : 0.04; };

  // Both people spend the same cash every month; whoever pays less for housing invests the difference.
  // The winner is whoever has more at the end.
  C.buyRent = function (b, T, growthOverride) {
    var years = Math.max(1, Math.min(40, Math.round(num(b.period, 10)))), price = num(b.price), o = { years: years };
    var g = growthOverride === undefined ? num(b.growth) : growthOverride, first = b.buyer === 'first';
    o.dutyAuto = C.homeDuty(b.state, price, first, b.newHome, T); o.duty = pick(b.duty, o.dutyAuto);
    o.deposit = price * num(b.depositPct); o.baseLoan = Math.max(0, price - o.deposit); o.lvr = price ? o.baseLoan / price : 0;
    o.lmiAuto = first && b.scheme && num(b.depositPct) >= 0.05 - 1e-9 ? 0 : o.baseLoan * C.lmiRate(o.lvr); o.lmi = pick(b.lmi, o.lmiAuto);
    o.loan = o.baseLoan + o.lmi;
    o.upfront = o.deposit + o.duty + num(b.buyCosts) - num(b.grant);
    var months = num(b.term, 30) * 12, r = num(b.rate) / 12; o.repay = C.pmt(r, months, o.loan);
    o.running = num(b.council) + num(b.water) + num(b.insurance) + num(b.strata) + price * num(b.maintPct); o.runningM = o.running / 12;
    o.rentM = num(b.rent) * 52 / 12; o.ownM = o.repay + o.runningM;
    var ir = Math.pow(1 + num(b.invReturn), 1 / 12) - 1, bal = o.loan, renter = Math.max(0, o.upfront), buyer = Math.max(0, -o.upfront);
    var t = { rent: 0, interest: 0, running: 0 }; o.rows = [];
    for (var y = 1; y <= years; y++) {
      var rent = o.rentM * Math.pow(1 + num(b.rentInc), y - 1), run = o.runningM * Math.pow(1 + num(b.costInc), y - 1), repaid = 0;
      for (var m = 1; m <= 12; m++) {
        var pay = 0;
        if (bal > 0.005 && (y - 1) * 12 + m <= months) { var it = bal * r; pay = Math.min(o.repay, bal + it); bal -= pay - it; t.interest += it; }
        repaid += pay; var gap = pay + run - rent;
        renter = renter * (1 + ir) + Math.max(0, gap); buyer = buyer * (1 + ir) + Math.max(0, -gap);
        t.rent += rent; t.running += run;
      }
      var value = price * Math.pow(1 + g, y), sell = value * num(b.sellPct);
      o.rows.push({ y: y, value: value, loan: Math.max(0, bal), sell: sell, buy: value - sell - Math.max(0, bal) + buyer, rent: renter, buyerInv: buyer, rentM: rent, ownM: repaid / 12 + run });
    }
    var end = o.rows[years - 1]; o.end = end; o.totals = t; o.buy = end.buy; o.rent = end.rent; o.diff = end.buy - end.rent;
    o.decision = o.diff >= 0 ? 'BUY' : 'RENT';
    var from = null; for (var k = years - 1; k >= 0 && o.rows[k].buy >= o.rows[k].rent; k--) from = k + 1; o.from = from;
    o.grossYield = price ? num(b.rent) * 52 / price : 0;
    if (growthOverride === undefined) { // growth at which buying and renting tie
      var lo = -0.2, hi = 0.3, f = function (x) { return C.buyRent(b, T, x).diff; };
      if (price > 0 && f(lo) < 0 && f(hi) > 0) { for (var n = 0; n < 40; n++) { var mid = (lo + hi) / 2; if (f(mid) < 0) lo = mid; else hi = mid; } o.tie = (lo + hi) / 2; } else o.tie = null;
    }
    return o;
  };
})();
