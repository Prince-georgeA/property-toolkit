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
      case 'SMSF': return { rate: num(s.smsfRate), losses: true, cgt: 1 / 3, scale: 'Individual' };
    }
    return { rate: o.a, losses: true, cgt: 0.5, scale: 'Individual' };
  };
  function taxOnProfit(profit, ot) { return profit < 0 ? (ot.losses ? -profit * ot.rate : 0) : -profit * ot.rate; }
  C.taxOnProfit = taxOnProfit;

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
      if (due(p.leaseEnds)) alerts.push('Lease due');
      if (due(p.insRenews)) alerts.push('Insurance due');
      if (myLoans.some(function (l) { return fin.loanCalc(l).alerts.length; })) alerts.push('Loan date due (see Finance)');
      else if (!myLoans.length && p.loanType === 'IO' && due(p.ioEnds)) alerts.push('IO period ending');
      return { p: p, kind: ot.scale, land: land, bal: bal, off: off, lvr: value ? bal / value : 0, equity: value - bal,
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
      var taxable = r.cfM - num(r.p.dep) / 12;
      r.cfatM = r.cfM + taxOnProfit(taxable, r.ot);
    });
    var t = { n: rows.length, value: 0, price: 0, loans: 0, off: 0, equity: 0, usable: 0, rentM: 0, intM: 0, holdM: 0, cfM: 0, cfatM: 0, landTax: 0, gap: 0, recv: 0, exp: 0, alerts: 0 };
    rows.forEach(function (r) { t.value += num(r.p.value); t.price += num(r.p.price); t.loans += r.bal; t.off += r.off; t.equity += r.equity; t.usable += r.usable; t.rentM += r.rentM; t.intM += r.intM; t.holdM += r.holdM; t.cfM += r.cfM; t.cfatM += r.cfatM; t.landTax += r.landTax; t.gap += r.gap; t.recv += r.rentRecv; t.exp += r.rentExp; if (r.alerts.length) t.alerts++; });
    t.lvr = t.value ? t.loans / t.value : 0;
    var byState = ['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'].map(function (st) {
      var rs = rows.filter(function (r) { return r.p.state === st; });
      return { state: st, n: rs.length, land: rs.reduce(function (a, r) { return a + r.land; }, 0), tax: rs.reduce(function (a, r) { return a + r.landTax; }, 0) };
    });
    return { rows: rows, totals: t, groups: groups, byState: byState, fin: fin };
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
    var r = { D: D };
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
    r.taxPL = r.rentNet - r.holding - r.interest - r.dep;
    r.refund = taxOnProfit(r.taxPL, ot);
    r.cfAfter = r.cfBefore + r.refund; r.cfAfterM = r.cfAfter / 12; r.cfBeforeM = r.cfBefore / 12;
    var extra = r.loan * 0.02;
    r.cfAfter2M = (r.cfBefore - extra + taxOnProfit(r.taxPL - extra, ot)) / 12;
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
    var loan = r.loan, rent = r.rentNet, fixed = r.fixed, pml = r.pm + r.letting, cum = -r.cash;
    var io = r.loanType === 'PI' ? 0 : Math.min(r.ioYears, r.term), piPay = null;
    var rg = num(s.rentGrowth), ci = num(s.costInflation);
    for (var y = 1; y <= 10; y++) {
      if (y > 1) { rent *= 1 + rg; pml *= 1 + rg; fixed *= 1 + ci; }
      var value = price * Math.pow(1 + growth, y), land = r.landValue * Math.pow(1 + growth, y), exist = r.existingLand * Math.pow(1 + growth, y);
      var lt = deal.state === 'ACT' ? C.landTax('ACT', ot.scale, land, T, s) : C.landTax(deal.state, ot.scale, exist + land, T, s) - C.landTax(deal.state, ot.scale, exist, T, s);
      var start = loan, interest = start * r.rate, principal = 0;
      if (y > io && start > 0) {
        if (piPay === null) piPay = C.pmt(r.rate, r.term - io, r.loan);
        principal = Math.min(start, piPay - interest);
      }
      loan = start - principal;
      var cfb = rent - fixed - pml - lt - interest - principal;
      var tax = taxOnProfit(rent - fixed - pml - lt - interest - r.dep, ot);
      var cfa = cfb + tax; cum += cfa;
      years.push({ year: y, value: value, land: land, rent: rent, fixed: fixed, pml: pml, landTax: lt, loanStart: start, interest: interest, principal: principal, cfBefore: cfb, dep: r.dep, tax: tax, cfAfter: cfa, loanEnd: loan, equity: value - loan, lvr: value ? loan / value : 0, cum: cum, irrCash: cfa });
    }
    var y10 = years[10], sale = {};
    sale.price = y10.value; sale.selling = y10.value * num(s.sellingCosts); sale.loan = y10.loanEnd;
    sale.costBase = price + r.costs - r.dep * 10;
    sale.gain = sale.price - sale.selling - sale.costBase;
    sale.cgt = sale.gain > 0 ? sale.gain * (1 - ot.cgt) * ot.rate : 0;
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
    o.now = t.cfatM * 12;
    o.vacancy = -(t.n ? t.rentM / t.n : 0) * vac;
    var inv = 0, home = 0, extraRep = 0;
    fin.rows.forEach(function (x) {
      var l = x.l, fe = d(l.fixedEnds);
      var exposed = l.fixedVar !== 'Fixed' || (fe && C.days(today, fe) <= 365);
      var base = num(l.balance) - Math.min(num(l.offset), num(l.balance));
      if (exposed) { if (l.purpose === 'Home') home += base * rise; else inv += base * rise; }
      if (sw && l.ioPi === 'IO') extraRep += x.c.pi - x.c.now;
    });
    o.extraInt = -inv; o.refund = (-o.vacancy + inv) * C.owners(s, T).a; o.extraRep = -extraRep; o.home = -home;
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
      o.costBase = num(p.price) + num(p.purchCosts) + improve - num(p.capWorks);
      o.value = num(p.value); o.selling = o.value * num(s.sellingCosts);
      o.gain = (o.value - o.selling - o.costBase) * (1 - num(p.mrShare));
      o.disc = years >= 1 ? r.ot.cgt : 0; o.rate = r.ot.rate;
      o.cgt = o.gain > 0 ? o.gain * (1 - o.disc) * o.rate : 0;
      o.loan = r.bal;
      o.cashNow = o.value - o.selling - o.cgt - o.loan;
      o.cashIn = num(p.cashIn); o.before = num(p.cfBefore); o.logNet = logNet;
      o.profit = o.cashNow - o.cashIn + o.before + o.logNet;
      o.ret = o.cashIn > 0 && years > 0 && o.cashIn + o.profit > 0 ? Math.pow((o.cashIn + o.profit) / o.cashIn, 1 / years) - 1 : null;
      var g = num(s.growthMod), v5 = o.value * Math.pow(1 + g, 5), sell5 = v5 * num(s.sellingCosts);
      var gain5 = (v5 - sell5 - o.costBase) * (1 - num(p.mrShare));
      var cgt5 = gain5 > 0 ? gain5 * (1 - r.ot.cgt) * o.rate : 0;
      o.hold = v5 - sell5 - cgt5 - o.loan + r.cfatM * 12 * 5;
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
  C.buyRent = function (b, periodOverride) {
    var years = periodOverride || Math.max(1, Math.round(num(b.period, 20)));
    var o = {};
    o.effRent = num(b.rent) * (1 - num(b.hra));
    o.yearlyRent = o.effRent * 12;
    o.regAmt = num(b.price) * num(b.regPct);
    o.downAmt = num(b.price) * num(b.downPct);
    o.upfront = o.regAmt + o.downAmt;
    o.loan = num(b.price) - o.downAmt;
    o.emi = C.pmt(num(b.rate) / 12, num(b.term) * 12, o.loan);
    o.effRate = num(b.rate) * (1 - num(b.taxBracket));
    o.effEmi = C.pmt(o.effRate / 12, num(b.term) * 12, o.loan);
    o.maintM = num(b.price) * num(b.maintPct) / 12;
    var months = years * 12, loanMonths = num(b.term) * 12, bal = o.loan, r = o.effRate / 12, ir = num(b.invReturn) / 12;
    var cumRent = 0, cumInt = 0, cumMaint = 0, cumFV = 0, table = [];
    for (var m = 1; m <= months; m++) {
      var yr = Math.floor((m - 1) / 12);
      var rent = o.effRent * Math.pow(1 + num(b.rentInc), yr);
      var maint = o.maintM * Math.pow(1 + num(b.maintInc), yr);
      var emi = m <= loanMonths ? o.effEmi : 0;
      var interest = m <= loanMonths ? bal * r : 0;
      bal = m <= loanMonths ? bal - (emi - interest) : 0;
      var save = Math.max(0, emi - rent);
      var fv = save * Math.pow(1 + ir, months - m);
      cumRent += rent; cumInt += interest; cumMaint += maint; cumFV += fv;
      table.push({ m: m, rent: rent, cumRent: cumRent, emi: emi, interest: interest, cumInt: cumInt, maint: maint, cumMaint: cumMaint, save: save, fv: fv, cumFV: cumFV });
    }
    o.years = years; o.table = table;
    o.totalRent = cumRent;
    o.fvUpfront = o.upfront * Math.pow(1 + num(b.invReturn), years);
    o.fvMonthly = cumFV;
    o.rentBenefit = o.fvUpfront + o.fvMonthly - o.totalRent;
    o.totalInterest = cumInt; o.totalMaint = cumMaint;
    o.totalCost = num(b.price) + o.regAmt + cumInt + cumMaint;
    o.propValue = num(b.price) * Math.pow(1 + num(b.growth), years);
    o.buyBenefit = o.propValue - o.totalCost;
    o.decision = o.rentBenefit > o.buyBenefit ? 'RENT' : 'BUY';
    o.affordable = num(b.yieldPct) ? num(b.rent) * 12 / num(b.yieldPct) : 0;
    return o;
  };
})();
