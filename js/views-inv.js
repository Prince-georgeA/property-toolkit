/* Property investment tracker: every tab of the Master Workbook. */
(function () {
  var PW = window.PW, A = PW.app, C = PW.calc;
  var f = A.field, esc = A.esc, $ = A.money, P = A.pct;
  var ui = { deal: 0, ddProp: 0, logFY: 'this', logProp: '' };

  var NAV = [
    ['Getting started', [['start', 'Start here'], ['settings', 'Settings']]],
    ['Before you buy', [['markets', 'Market watchlist'], ['deals', 'Deal analyser'], ['projection', '10-year projection'], ['dd', 'Due diligence']]],
    ['What you own', [['portfolio', 'Portfolio'], ['finance', 'Finance & borrowing'], ['returns', 'Returns & CGT'], ['history', 'History'], ['log', 'Cashflow log'], ['tax', 'Tax summary']]],
    ['Reference', [['rates', 'Rates & rules']]]
  ];

  // one calculation pass per render
  function ctx() {
    var S = A.S, T = A.T, today = A.today();
    var mk = C.markets(S);
    var pf = C.portfolio(S, today, T);
    var deals = S.deals.map(function (d) { return C.deal(d, S, today, T, mk); });
    return { S: S, T: T, today: today, mk: mk, pf: pf, deals: deals, s: S.settings };
  }
  function shell(page, body) {
    var nav = NAV.map(function (g) {
      return '<div class="navgrp"><span>' + g[0] + '</span>' + g[1].map(function (it) { return '<a href="#/inv/' + it[0] + '" class="' + (page === it[0] ? 'on' : '') + '">' + it[1] + '</a>'; }).join('') + '</div>';
    }).join('');
    var banner = A.S.sample ? '<div class="banner">You’re looking at the workbook’s <b>sample data</b> (made-up people and properties). <button class="btn sm" data-act="clearSample">Clear it and start with my own</button></div>' : '';
    return '<div class="inv"><nav class="side" data-scroll="sidenav">' + nav + '</nav><div class="content">' + banner + body + '</div></div>';
  }
  function head(title, intro) { return '<div class="pagehead"><h1>' + title + '</h1>' + (intro ? '<p>' + intro + '</p>' : '') + '</div>'; }
  function ownerOpts(s) { return C.OWNERS.map(function (o) { var l = o === 'Owner A' ? o + (s.ownerAName ? ' (' + s.ownerAName + ')' : '') : o === 'Owner B' ? o + (s.ownerBName ? ' (' + s.ownerBName + ')' : '') : o; return { v: o, l: l }; }); }
  function propOpts(withHome) { var o = (A.S.props || []).map(function (p) { return { v: p.id, l: p.address || '(no address yet)' }; }); if (withHome) o.unshift({ v: 'home', l: 'Home (own residence)' }); return o; }
  function propName(id) { if (id === 'home') return 'Home (own residence)'; var p = (A.S.props || []).filter(function (x) { return x.id === id; })[0]; return p ? p.address : ''; }
  function badge(text, cls) { return '<span class="badge ' + (cls || '') + '">' + esc(text) + '</span>'; }
  function gradeBadge(g) { return g ? badge(g, g === 'A' || g === 'B' ? 'good' : g === 'C' ? 'warn' : 'bad') : ''; }
  function verdictCls(v) { return /^STRONG/.test(v) ? 'good' : /^BORDERLINE/.test(v) ? 'warn' : 'bad'; }
  function newId() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); }

  // compact editable table
  function cell(path, c) {
    var v = A.get(path), kind = c.kind || 'text';
    if (kind === 'select') return '<select class="cell" data-path="' + path + '" data-kind="select"' + (c.num ? ' data-num="1"' : '') + '>' + (c.blank !== undefined ? '<option value="">' + esc(c.blank) + '</option>' : '') + (c.options || []).map(function (op) { var val = typeof op === 'object' ? op.v : op, l = typeof op === 'object' ? op.l : op; return '<option value="' + esc(val) + '"' + (String(v) === String(val) ? ' selected' : '') + '>' + esc(l) + '</option>'; }).join('') + '</select>';
    var shown = v === null || v === undefined ? '' : kind === 'pct' ? String(+(v * 100).toFixed(4)) : kind === 'money' ? (+v).toLocaleString('en-AU', { maximumFractionDigits: 2 }) : v;
    return '<input class="cell ' + kind + '" type="' + (kind === 'date' ? 'date' : 'text') + '"' + (kind === 'money' || kind === 'num' || kind === 'pct' ? ' inputmode="decimal"' : '') + ' data-path="' + path + '" data-kind="' + kind + '" value="' + esc(shown) + '"' + (c.ph ? ' placeholder="' + esc(c.ph) + '"' : '') + '>';
  }
  function etable(key, path, cols, o) {
    o = o || {};
    var rows = A.get(path) || [];
    var idx = o.filter ? rows.map(function (r, i) { return i; }).filter(function (i) { return o.filter(rows[i]); }) : rows.map(function (r, i) { return i; });
    var h = '<div class="tablewrap" data-scroll="' + key + '"><table class="tbl edit"><thead><tr>' + cols.map(function (c) { return '<th' + (c.calc ? ' class="calc"' : '') + (c.w ? ' style="min-width:' + c.w + 'px"' : '') + '>' + c.l + '</th>'; }).join('') + '<th></th></tr></thead><tbody>' +
      idx.map(function (i) {
        return '<tr>' + cols.map(function (c) { return c.calc ? '<td class="calc">' + c.calc(rows[i], i) + '</td>' : '<td>' + cell(path + '.' + i + '.' + c.k, c) + '</td>'; }).join('') + '<td><button class="x" title="Delete row" data-act="delRow" data-arg="' + path + '.' + i + '">×</button></td></tr>';
      }).join('') + (o.foot || '') + '</tbody></table></div>';
    if (!idx.length) h += '<p class="empty">' + (o.empty || 'Nothing here yet.') + '</p>';
    h += '<button class="btn add" data-act="addRow" data-arg="' + path + '" data-tpl="' + esc(JSON.stringify(o.tpl || {})) + '">+ ' + (o.addLabel || 'Add a row') + '</button>';
    return h;
  }

  // ---------------- START HERE ----------------
  A.routes['inv/start'] = function () {
    var steps = [['settings', 'Settings', 'Do this first: both owners’ incomes, ownership structures, borrowing assumptions and every default.'],
      ['markets', 'Market watchlist', 'Log monthly scores per market; latest score, trend and grade are automatic. Only buy in A or B markets.'],
      ['deals', 'Deal analyser', 'Five deals side by side. Pick the buying entity and the tax refund, land tax and CGT follow it. The verdict is automatic.'],
      ['projection', '10-year projection', 'Year-by-year cashflow, the switch from interest-only to principal & interest, land tax growth, a sale with CGT, and your return (IRR).'],
      ['dd', 'Due diligence', '42 checks for up to 5 purchases, with % done, the next mandatory step and countdowns to exchange and settlement.'],
      ['portfolio', 'Portfolio', 'Every property you own: equity, usable equity, cashflow before and after tax, land tax by owner and state, and alerts.'],
      ['finance', 'Finance & borrowing', 'Every loan split, how much more you could borrow, debt-to-income against APRA’s 6x, a bad-year stress test and a cash buffer check.'],
      ['returns', 'Returns & CGT', 'Cost base, CGT if sold today, real return since purchase, and sell-vs-hold for every property.'],
      ['history', 'History', 'A monthly snapshot of value, loans, equity and net position, with a chart.'],
      ['log', 'Cashflow log', 'Every transaction; tax treatment and financial year fill themselves. Feeds the portfolio, returns and tax summary.'],
      ['tax', 'Tax summary', 'Rental income and deductions per property for any financial year, ready for your accountant.'],
      ['rates', 'Rates & rules', 'Stamp duty, land tax and income tax tables, with quick calculators.']];
    return shell('start', head('Property investment tracker', 'Australian edition. Rates were checked on 19 Dec 2026 in the original workbook.') +
      '<div class="steps">' + steps.map(function (s, i) { return '<a class="step" href="#/inv/' + s[0] + '"><b>' + (i + 1) + '</b><div><h3>' + s[1] + '</h3><p>' + s[2] + '</p></div></a>'; }).join('') + '</div>' +
      '<div class="grid2"><div class="card"><h3>Your monthly routine (30 minutes)</h3><ul><li>Enter last month’s property manager statement and loan interest in the <a href="#/inv/log">Cashflow log</a>.</li><li>Update current values on the <a href="#/inv/portfolio">Portfolio</a> and loan and offset balances on <a href="#/inv/finance">Finance</a>.</li><li>Read the alerts and the stress test; add anything to the action list.</li><li>Save today’s snapshot on <a href="#/inv/history">History</a>.</li></ul></div>' +
      '<div class="card"><h3>How the boxes work</h3><ul class="legendlist"><li><span class="demo in">550,000</span> You type here.</li><li><span class="demo auto">7.3 <i>auto</i></span> An automatic default from Settings. Type over it when you have a real figure; tap <i>↺ auto</i> to go back.</li><li><span class="demo calc">1,980</span> Calculated for you.</li></ul><p class="muted small">Tax, borrowing and CGT figures are planning estimates, not financial, tax or legal advice. Confirm structures and figures with your accountant, broker and solicitor. Every July, check the rates.</p></div></div>');
  };

  // ---------------- SETTINGS ----------------
  A.routes['inv/settings'] = function () {
    var c = ctx(), s = c.s, o = C.owners(s, c.T), sp = function (k) { return 'settings.' + k; };
    var ownerRows = C.OWNERS.map(function (ow) { var t = C.ownerTax(ow, s, c.T); return '<tr><td>' + ow + '</td><td>' + (ow === 'SMSF' ? 'Individual (trustee scale in QLD)' : t.scale) + '</td><td>' + P(t.rate) + '</td><td>' + (ow === 'SMSF' ? 'Yes' : t.losses ? 'Yes, except established homes bought after 12 May 2026 (from 1 Jul 2027)' : 'No: carried forward') + '</td><td>' + (ow === 'SMSF' ? 'One-third' : ow === 'Company' ? 'None' : '50% on growth to 30 Jun 2027, then indexation') + '</td></tr>'; }).join('');
    return shell('settings', head('Settings', 'Your profile and the defaults every page uses. Change a default here and every deal updates.') +
      '<div class="card"><h3>Your profile</h3><div class="fields">' +
      f('Owner A — name', sp('ownerAName'), { kind: 'text', help: 'Label only.' }) + f('Owner A — taxable income before property', sp('ownerAIncome'), { help: 'Salary and other income. Sets the marginal rate for negative-gearing refunds.' }) + A.out('Owner A marginal tax rate', P(o.a), { help: 'Includes Medicare levy.' }) +
      f('Owner B — name (partner)', sp('ownerBName'), { kind: 'text' }) + f('Owner B — taxable income before property', sp('ownerBIncome'), { help: 'Leave at 0 if none.' }) + A.out('Owner B marginal tax rate', P(o.b)) +
      f('Medicare levy', sp('medicare'), { kind: 'pct' }) + f('Most you can top up from pay each month', sp('topUp'), { help: 'A deal fails if its after-tax shortfall at +2% rates is more than this.' }) +
      f('Cash buffer per property', sp('bufferMonths'), { kind: 'num', suffix: 'months', help: 'Months of holding costs to keep in an offset. 3 is the professional minimum.' }) + '</div></div>' +
      '<div class="card"><h3>Ownership structures</h3><div class="fields">' +
      f('Joint ownership — Owner A’s default share', sp('jointShareA'), { kind: 'pct' }) + f('Family trust — tax rate on profits distributed', sp('trustRate'), { kind: 'pct', help: 'At least 30% for most discretionary trusts from 1 July 2028. Losses stay in the trust.' }) +
      f('Company tax rate', sp('companyRate'), { kind: 'pct', help: 'No CGT discount; losses stay in the company.' }) + f('SMSF tax rate', sp('smsfRate'), { kind: 'pct', help: 'Accumulation phase. CGT discount is one-third.' }) + '</div>' +
      '<div class="tablewrap"><table class="tbl"><thead><tr><th>Owner</th><th>Land tax scale</th><th>Tax rate</th><th>Losses cut tax now?</th><th>CGT discount</th></tr></thead><tbody>' + ownerRows + '</tbody></table></div></div>' +
      '<div class="grid2 forms"><div class="card"><h3>Finance defaults</h3><div class="fields">' +
      f('Investor interest rate', sp('rate'), { kind: 'pct', help: 'Estimate for Nov 2026. Use your broker’s figure.' }) + f('Target loan-to-value ratio', sp('lvr'), { kind: 'pct', help: '80% avoids lenders mortgage insurance on most loans.' }) +
      f('Interest-only period', sp('ioYears'), { kind: 'num', suffix: 'years' }) + f('Loan term', sp('term'), { kind: 'num', suffix: 'years' }) + '</div></div>' +
      '<div class="card"><h3>Income defaults</h3><div class="fields">' +
      f('Vacancy allowance', sp('vacancy'), { kind: 'pct', help: '5% ≈ 2.6 weeks a year. Never model 0%.' }) + f('Property management fee', sp('pmFee'), { kind: 'pct', help: 'Typically 7–10% incl. GST.' }) +
      f('Letting fee', sp('lettingWeeks'), { kind: 'num', suffix: 'weeks of rent' }) + f('Average tenancy length', sp('tenancyYears'), { kind: 'num', suffix: 'years' }) + '</div></div>' +
      '<div class="card"><h3>Holding cost defaults</h3><div class="fields">' +
      f('Maintenance & repairs (% of price a year)', sp('maintPct'), { kind: 'pct' }) + f('Capital expenditure reserve (% of price a year)', sp('capexPct'), { kind: 'pct' }) +
      f('Building insurance for houses (a year)', sp('buildingIns'), { help: 'Units and townhouses use $0: strata usually insures the building.' }) + f('Accountant (a year)', sp('accountant')) + f('Bank and loan fees (a year)', sp('bankFees')) + f('Other annual costs', sp('otherAnnual')) +
      f('Include WA metropolitan region improvement tax?', sp('mrit'), { kind: 'yesno', help: 'Perth metro land pays 0.14% of value above $300,000.' }) + '</div></div>' +
      '<div class="card"><h3>Purchase cost defaults</h3><div class="fields">' +
      f('Solicitor / conveyancer', sp('solicitor')) + f('Building & pest inspection', sp('buildingPest')) + f('Strata report — units & townhouses', sp('strataReport')) + f('Loan establishment fee', sp('loanFee')) +
      f('Valuation', sp('valuation')) + f('Title insurance', sp('titleIns')) + f('Depreciation schedule (built 1987 or later)', sp('depSched')) + f('Other purchase costs', sp('otherPurchase')) + '</div></div>' +
      '<div class="card"><h3>Depreciation estimate</h3><div class="fields">' +
      f('Construction cost as share of building value', sp('constructionShare'), { kind: 'pct', help: 'Capital works = 2.5% × (price − land value) × this, for buildings under 40 years old.' }) + f('Plant & equipment for near-new builds (% of price)', sp('plantPct'), { kind: 'pct', help: 'Only for buildings 2 years old or less.' }) + '</div></div>' +
      '<div class="card"><h3>Land value estimate</h3><p class="muted small">Share of the price that is land, used when you don’t enter the council land value.</p><div class="fields">' +
      PW.TYPES.map(function (t) { return f(t, 'settings.landShare.' + t, { kind: 'pct' }); }).join('') + '</div></div>' +
      '<div class="card"><h3>Borrowing capacity and stress test</h3><div class="fields">' +
      f('Household living expenses (a month)', sp('living')) + f('Other debt repayments (a month)', sp('otherDebts'), { help: 'Car and personal loans.' }) + f('Total credit card limits', sp('cardLimits'), { help: 'Lenders count about 3.8% of the limit a month.' }) +
      f('Lender serviceability buffer', sp('serviceBuffer'), { kind: 'pct', help: 'APRA minimum: loan rate + 3 percentage points.' }) + f('Share of rent lenders count', sp('rentShare'), { kind: 'pct' }) +
      f('Debt-to-income limit to watch', sp('dtiLimit'), { kind: 'num', suffix: '× income' }) + f('Other cash savings outside offsets', sp('otherSavings')) + '</div></div>' +
      '<div class="card"><h3>Growth, projection and sale</h3><div class="fields">' +
      f('Capital growth — conservative', sp('growthCons'), { kind: 'pct' }) + f('Capital growth — moderate', sp('growthMod'), { kind: 'pct', help: 'Long-run Australian average is roughly 6–7%; not guaranteed.' }) +
      f('Rent growth', sp('rentGrowth'), { kind: 'pct' }) + f('Holding cost inflation', sp('costInflation'), { kind: 'pct' }) + f('CPI for capital gains indexation', sp('cpi'), { kind: 'pct', help: 'Lifts your cost base for growth after 1 July 2027. The Budget examples use 2.5%.' }) + f('Selling costs (% of sale price)', sp('sellingCosts'), { kind: 'pct' }) +
      f('After-tax return if you sold and invested elsewhere', sp('altReturn'), { kind: 'pct', help: 'Used in sell vs hold on Returns & CGT.' }) + '</div></div>' +
      '<div class="card"><h3>Deal verdict thresholds</h3><div class="fields">' +
      f('Minimum gross yield', sp('minGross'), { kind: 'pct' }) + f('Minimum net yield', sp('minNet'), { kind: 'pct', help: 'After holding costs, before interest.' }) + f('Maximum LVR', sp('maxLvr'), { kind: 'pct' }) +
      f('Minimum rent coverage', sp('minCoverage'), { kind: 'num', help: 'Net rent ÷ costs and repayments. Most 80% LVR deals cover only 0.5–0.6 at 2026 rates.' }) + '</div></div>' +
      '<div class="card"><h3>Alerts and dates</h3><div class="fields">' +
      f('Warn this many days before a lease or insurance date', sp('warnDays'), { kind: 'num', suffix: 'days' }) + A.out('Current financial year', C.fyLabel(c.today)) + '</div></div></div>');
  };

  // ---------------- MARKET WATCHLIST ----------------
  A.routes['inv/markets'] = function () {
    var c = ctx(), mk = c.mk, pill = PW.SRC.pillars;
    var sum = mk.length ? '<div class="tablewrap" data-scroll="mk"><table class="tbl"><thead><tr><th>Market</th><th>State</th><th>Last scored</th>' + [1, 2, 3, 4, 5, 6, 7, 8].map(function (i) { return '<th title="' + esc(pill[i - 1].name) + '">P' + i + '</th>'; }).join('') + '<th>Score</th><th>Previous</th><th>Trend</th><th>Grade</th><th>Months</th><th>What to do</th></tr></thead><tbody>' +
      mk.map(function (m) { return '<tr><td><b>' + esc(m.name) + '</b></td><td>' + esc(m.state) + '</td><td>' + A.date(m.last) + '</td>' + [0, 1, 2, 3, 4, 5, 6, 7].map(function (i) { return '<td>' + (m.p[i] !== undefined ? m.p[i] : '') + '</td>'; }).join('') + '<td><b>' + (m.score === null ? '—' : A.num(m.score, 2)) + '</b></td><td>' + (m.prev === null ? '' : A.num(m.prev, 2)) + '</td><td class="' + (m.change > 0 ? 'pos' : m.change < 0 ? 'neg' : '') + '">' + m.trend + (m.change ? ' ' + (m.change > 0 ? '+' : '') + A.num(m.change, 2) : '') + '</td><td>' + gradeBadge(m.grade) + '</td><td>' + m.months + '</td><td>' + esc(m.action) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="empty">Add the markets you watch below, then score them.</p>';
    var mOpts = (A.S.markets || []).filter(function (m) { return m.name; }).map(function (m) { return m.name; });
    var cols = [{ k: 'date', l: 'Date scored', kind: 'date' }, { k: 'market', l: 'Market', kind: 'select', options: mOpts, blank: 'Pick…', w: 200 }];
    for (var i = 0; i < 8; i++) cols.push({ k: 'p.' + i, l: 'P' + (i + 1), kind: 'num', w: 46 });
    cols.push({ k: '', l: 'Weighted', calc: function (r) { return r.p ? A.num(C.weighted(r.p), 2) : ''; } });
    cols.push({ k: 'notes', l: 'Notes / sources checked', kind: 'text', w: 200 });
    var scoreRows = A.S.scores || [];
    return shell('markets', head('Market watchlist', 'Score each market on 8 pillars every month. The latest score, trend and grade update themselves. Only take A or B markets to the Deal analyser.') +
      '<div class="card"><h3>Market summary</h3>' + sum + '<p class="muted small">Weights: P1–P6 count 10% each; P7 (macro & finance) and P8 (supply & timing) count 20% each. Grades: A ≥ 8.0 · B 6.5–7.9 · C 5.0–6.4 · D below 5.0.</p></div>' +
      '<div class="grid2"><div class="card"><h3>Markets you watch</h3>' + etable('mklist', 'markets', [{ k: 'name', l: 'Market name', kind: 'text', w: 220 }, { k: 'state', l: 'State', kind: 'select', options: PW.STATES, blank: '' }], { tpl: { name: '', state: '' }, addLabel: 'Add a market' }) + '</div>' +
      '<div class="card"><h3>Score history</h3><p class="muted small">Add one row per market per month. Never overwrite old rows — they drive the trend.</p>' +
      '<button class="btn primary" data-act="addScore">+ Score a market today</button></div></div>' +
      '<div class="card">' + etable('scores', 'scores', cols, { tpl: { date: C.isoDate(c.today), market: '', p: [5, 5, 5, 5, 5, 5, 5, 5], notes: '' }, addLabel: 'Add a score row', empty: 'No scores yet.' }) + '</div>' +
      A.section('mk-guide', 'Scoring guide — what each pillar means', '<p><b>9–10</b> exceptional · <b>7–8</b> good · <b>5–6</b> average · <b>3–4</b> below average · <b>1–2</b> poor.</p>' + pill.map(function (p) { return '<h4>P' + p.n + ' ' + esc(p.name) + ' <small>(' + Math.round(p.weight * 100) + '%)</small></h4><p class="small">' + esc(p.guide) + '</p>'; }).join('')));
  };
  A.actions.addScore = function () { (A.S.scores = A.S.scores || []).unshift({ date: C.isoDate(A.today()), market: '', p: [5, 5, 5, 5, 5, 5, 5, 5], notes: '' }); A.save(); A.render(); };

  // ---------------- DEAL ANALYSER ----------------
  function dealLabel(d, i) { return d && d.address ? d.address : 'Property ' + (i + 1); }
  A.routes['inv/deals'] = function () {
    var c = ctx(), S = c.S, s = c.s;
    var tabs = '<div class="tabs">' + S.deals.map(function (d, i) { var r = c.deals[i]; return '<button class="tab' + (ui.deal === i ? ' on' : '') + '" data-act="dealTab" data-arg="' + i + '"><small>' + (i + 1) + '</small> ' + esc(dealLabel(d, i)) + (r ? ' <i class="dot ' + verdictCls(r.verdict) + '"></i>' : '') + '</button>'; }).join('') + '<button class="tab' + (ui.deal === 'cmp' ? ' on' : '') + '" data-act="dealTab" data-arg="cmp">Compare all</button></div>';
    if (ui.deal === 'cmp') return shell('deals', head('Deal analyser', 'Compare up to 5 properties side by side.') + tabs + compare(c));
    var i = ui.deal, d = S.deals[i], r = c.deals[i], p = 'deals.' + i + '.';
    var D = C.dealDefaults(d, s, c.T, S, c.today);
    var mOpts = c.mk.map(function (m) { return { v: m.name, l: m.name + (m.grade ? ' (' + m.grade + ')' : '') }; });
    var res = r ? '<div class="verdict ' + verdictCls(r.verdict) + '"><div><small>Verdict</small><strong>' + r.verdict.split(' — ')[0] + '</strong></div><p>' + esc(r.verdict.split(' — ')[1] || '') + '</p></div>' +
      '<div class="stats">' + A.stat('Cash you need to buy', $(r.cash), { sub: 'Plus your cash buffer' }) + A.stat('After tax, per month', $(r.cfAfterM), { cls: A.sign(r.cfAfterM), sub: r.changes ? 'From 1 July 2027' : '' }) + A.stat('After tax at +2% rates', $(r.cfAfter2M), { cls: A.sign(r.cfAfter2M), sub: 'The number your budget must survive' }) +
      A.stat('Gross yield', P(r.grossYield, 2)) + A.stat('Net yield', P(r.netYield, 2), { sub: 'After holding costs, before interest' }) + A.stat('Equity in 10 years', A.short(r.equity10), { sub: 'Moderate growth' }) + '</div>' +
      '<ul class="checks">' + r.checks.map(function (k) { return '<li class="' + (k.ok ? 'ok' : 'rev') + '">' + (k.ok ? '✓' : '!') + ' ' + esc(k.name) + ' <b>' + (k.ok ? 'PASS' : 'REVIEW') + '</b></li>'; }).join('') + '</ul>'
      : '<div class="empty big">Enter a purchase price to see the results.</div>';
    if (r) res += '<div class="note"><b>' + esc(r.rule.label) + '.</b> ' + esc(r.rule.help) + (r.changes && Math.abs(r.cfAfterOldM - r.cfAfterM) > 0.5 ? ' Until 30 June 2027 this deal is ' + $(r.cfAfterOldM) + ' a month after tax; the figures above use the rules after that.' : '') + '</div>';
    var A1 = '<div class="fields">' + f('Property address', p + 'address', { kind: 'text', wide: true }) + f('State', p + 'state', { kind: 'select', options: PW.STATES, blank: 'Pick…', help: 'Drives stamp duty and land tax.' }) +
      f('Property type', p + 'type', { kind: 'select', options: PW.TYPES }) + f('Year built', p + 'built', { kind: 'num', help: '1987 or later: a depreciation schedule is worth getting.' }) + f('Bedrooms / bathrooms', p + 'beds', { kind: 'text' }) +
      f('Contract date', p + 'contractDate', { kind: 'date', help: 'Blank means today. The contract date, not settlement, decides which tax rules apply.' }) + f('New build, and you’re the first buyer?', p + 'newBuild', { kind: 'yesno', help: 'Must add a dwelling. A knock-down rebuild of one house for one house doesn’t count.' }) +
      f('Buying entity', p + 'entity', { kind: 'select', options: ownerOpts(s), help: 'Changes the tax refund, land tax scale and CGT discount.' }) +
      (d.entity === 'Joint (A & B)' ? f('Owner A’s share', p + 'jointShare', { kind: 'pct', def: s.jointShareA }) : '') +
      f('Market', p + 'market', { kind: 'select', options: mOpts, blank: 'Pick from your watchlist…' }) + (r ? A.out('Market score and grade', (r.marketScore === null ? '—' : A.num(r.marketScore, 2)) + ' ' + gradeBadge(r.marketGrade)) : '') + '</div>';
    var B1 = '<div class="fields">' + f('Purchase price', p + 'price') + f('Stamp duty', p + 'sd', { def: D.sd, help: 'Investor / general rates. Excludes foreign-buyer surcharges.' }) +
      f('Solicitor / conveyancer', p + 'solicitor', { def: D.solicitor }) + f('Building & pest inspection', p + 'bp', { def: D.bp }) + f('Strata report', p + 'strata', { def: D.strata }) +
      f('Loan establishment fee', p + 'loanFee', { def: D.loanFee }) + f('Valuation', p + 'valuation', { def: D.valuation }) + f('Title insurance', p + 'title', { def: D.title }) + f('Depreciation schedule', p + 'depSched', { def: D.depSched }) +
      f('Lenders mortgage insurance', p + 'lmi', { help: 'Only if LVR is above 80%. Ask your broker.' }) + f('Initial repairs / cosmetic work', p + 'repairs') + f('Other purchase costs', p + 'other', { def: D.other }) +
      (r ? A.out('Total purchase costs on top of price', $(r.costs)) + A.out('All-in cost', $(r.allIn)) : '') + '</div>';
    var C1 = '<div class="fields">' + f('Loan-to-value ratio', p + 'lvr', { kind: 'pct', def: D.lvr }) + (r ? A.out('Loan amount', $(r.loan)) + A.out('Deposit', $(r.deposit)) + A.out('Cash you need (deposit + all costs)', $(r.cash)) : '') +
      f('Interest rate', p + 'rate', { kind: 'pct', def: D.rate, help: 'Replace with your broker’s approved rate.' }) + f('Loan type', p + 'loanType', { kind: 'select', options: [{ v: 'IO', l: 'Interest only (IO)' }, { v: 'PI', l: 'Principal & interest (P&I)' }] }) +
      f('Interest-only years', p + 'ioYears', { kind: 'num', def: D.ioYears }) + f('Loan term', p + 'term', { kind: 'num', def: D.term, suffix: 'years' }) +
      (r ? A.out('Year-1 repayments', $(r.repay)) + A.out('Year-1 interest (tax-deductible)', $(r.interest)) + A.out('LMI check', esc(r.lmiCheck)) : '') + '</div>';
    var D1 = '<div class="fields">' + f('Weekly rent — main dwelling', p + 'rentMain', { help: 'Use recently LEASED comparables, not asking rents.' }) + f('Weekly rent — granny flat', p + 'rentGranny') + f('Other weekly income', p + 'rentOther') +
      f('Vacancy allowance', p + 'vacancy', { kind: 'pct', def: D.vacancy }) + (r ? A.out('Annual gross rent', $(r.gross)) + A.out('Annual rent after vacancy', $(r.rentNet)) : '') + '</div>';
    var E1 = '<div class="fields">' + f('Property management fee', p + 'pmPct', { kind: 'pct', def: D.pmPct }) +
      f('Land value', p + 'landValue', { def: D.landValue, help: 'Land tax is on land value, not price. Your council or valuer-general notice gives the real figure.' }) +
      f('Land this owner already holds in this state', p + 'existingLand', { def: D.existingLand, help: 'From your Portfolio. Land tax is on each owner’s combined land in a state (ACT is per property).' }) +
      f('Council rates (a year)', p + 'council') + f('Water — fixed charges (a year)', p + 'water') + f('Landlord insurance (a year)', p + 'landlordIns', { help: 'Flood, fire and cyclone zones can cost $8,000+ a year.' }) +
      f('Building insurance (a year)', p + 'buildingIns', { def: D.buildingIns }) + f('Strata / body corporate levies (a year)', p + 'strataLevies') +
      f('Maintenance & repairs (a year)', p + 'maint', { def: D.maint }) + f('Capital expenditure reserve (a year)', p + 'capex', { def: D.capex }) +
      f('Accountant (a year)', p + 'accountant', { def: D.accountant }) + f('Bank fees (a year)', p + 'bank', { def: D.bank }) + f('Other costs (a year)', p + 'otherCosts', { def: D.otherCosts }) +
      (r ? A.out('Property management fee', $(r.pm)) + A.out('Letting fee allowance', $(r.letting)) + A.out('Land tax this property adds', $(r.landTax)) + A.out('Total holding costs (excl. interest)', $(r.holding), { cls: 'tot' }) : '') + '</div>';
    var rest = r ? '<div class="grid3">' +
      '<div class="card flat"><h4>Interest and stress tests</h4><dl class="kv"><dt>At current rate</dt><dd>' + $(r.interest) + '</dd><dt>At +1%</dt><dd>' + $(r.int1) + '</dd><dt>At +2% (key test)</dt><dd>' + $(r.int2) + '</dd><dt>At +3% (APRA buffer)</dt><dd>' + $(r.int3) + '</dd></dl></div>' +
      '<div class="card flat"><h4>Tax and cashflow (a year)</h4>' + '<div class="fields one">' + f('Depreciation', p + 'depreciation', { def: r.depAuto, help: 'Rough estimate. Replace with your QS schedule figure.' }) + '</div><dl class="kv"><dt>Top tax rate for this owner</dt><dd>' + P(r.ot.rate) + '</dd><dt>Other rental profit already counted for this owner</dt><dd>' + $(r.otherRent) + '</dd><dt>Cashflow before tax</dt><dd class="' + A.sign(r.cfBefore) + '">' + $(r.cfBefore) + '</dd><dt>Rental profit / loss for tax</dt><dd class="' + A.sign(r.taxPL) + '">' + $(r.taxPL) + '</dd><dt>Tax refund (+) or extra tax (−)' + (r.changes ? ' from 1 July 2027' : '') + '</dt><dd class="' + A.sign(r.refund) + '">' + $(r.refund) + '</dd>' + (r.changes ? '<dt>Same, a full year under today’s rules</dt><dd>' + $(r.refundOld) + '</dd>' : '') + (r.carried > 0.5 ? '<dt>Loss carried forward each year</dt><dd>' + $(r.carried) + '</dd>' : '') + '<dt>Cashflow after tax</dt><dd class="' + A.sign(r.cfAfter) + '"><b>' + $(r.cfAfter) + '</b></dd></dl><p class="muted small">Tax is worked out bracket by bracket. The capital expenditure reserve is cash you set aside, so it isn’t deducted.</p></div>' +
      '<div class="card flat"><h4>Key metrics</h4><dl class="kv"><dt>Cashflow before tax / month</dt><dd>' + $(r.cfBeforeM) + '</dd><dt>Cash-on-cash return after tax</dt><dd>' + P(r.coc, 2) + '</dd><dt>Break-even weekly rent before tax</dt><dd>' + $(r.breakEven) + '</dd><dt>Rent coverage</dt><dd>' + A.num(r.coverage, 2) + '</dd><dt>Value in 10 years</dt><dd>' + $(r.value10) + '</dd><dt>Loan in 10 years</dt><dd>' + $(r.loan10) + '</dd><dt>Equity in 10 years</dt><dd>' + $(r.equity10) + '</dd></dl><a class="btn sm" href="#/inv/projection" data-act="toProj" data-arg="' + i + '">See every year →</a></div></div>' : '';
    return shell('deals', head('Deal analyser', 'Fill in the white boxes. Boxes marked <i>auto</i> come from Settings — type over them when you have a real quote.') + tabs +
      '<div class="dealgrid"><div class="dealform">' +
      A.section('dA', 'A · Property details', A1, { open: true }) + A.section('dB', 'B · Purchase costs', B1, { open: true, aside: r ? $(r.costs) : '' }) + A.section('dC', 'C · Finance', C1, { open: true, aside: r ? $(r.loan) + ' loan' : '' }) +
      A.section('dD', 'D · Rental income', D1, { open: true, aside: r ? $(r.rentNet) + '/yr' : '' }) + A.section('dE', 'E · Holding costs', E1, { aside: r ? $(r.holding) + '/yr' : '' }) +
      '<div class="rowbtns"><button class="btn sm" data-act="clearDeal" data-arg="' + i + '">Clear this deal</button></div>' +
      '</div><aside class="dealres">' + res + '</aside></div>' + rest);
  };
  function compare(c) {
    var rows = [['Property', function (d, r, i) { return '<b>' + esc(dealLabel(d, i)) + '</b>'; }], ['State', function (d) { return esc(d.state); }], ['Buying entity', function (d) { return esc(d.entity); }],
      ['Loss rules', function (d, r) { return r ? esc(r.rule.label) : ''; }], ['Purchase price', function (d, r) { return r ? $(d.price) : ''; }], ['Cash you need to buy', function (d, r) { return r ? $(r.cash) : ''; }], ['Gross yield', function (d, r) { return r ? P(r.grossYield, 2) : ''; }],
      ['Net yield', function (d, r) { return r ? P(r.netYield, 2) : ''; }], ['Cashflow before tax / month', function (d, r) { return r ? $(r.cfBeforeM) : ''; }], ['Cashflow after tax / month', function (d, r) { return r ? '<b>' + $(r.cfAfterM) + '</b>' : ''; }],
      ['After tax at +2% rates / month', function (d, r) { return r ? $(r.cfAfter2M) : ''; }], ['Cash-on-cash return (after tax)', function (d, r) { return r ? P(r.coc, 2) : ''; }], ['Equity after 10 years', function (d, r) { return r ? $(r.equity10) : ''; }],
      ['Market grade', function (d, r) { return r ? gradeBadge(r.marketGrade) : ''; }], ['Rank by after-tax cashflow', function (d, r, i) { if (!r) return ''; var better = c.deals.filter(function (x) { return x && x.cfAfterM > r.cfAfterM; }).length; return '#' + (better + 1); }],
      ['Verdict', function (d, r) { return r ? badge(r.verdict, verdictCls(r.verdict)) : ''; }]];
    return '<div class="card"><div class="tablewrap" data-scroll="cmp"><table class="tbl cmp"><tbody>' + rows.map(function (row) { return '<tr><th>' + row[0] + '</th>' + A.S.deals.map(function (d, i) { return '<td>' + row[1](d, c.deals[i], i) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div></div>';
  }
  A.actions.dealTab = function (a) { ui.deal = a === 'cmp' ? 'cmp' : +a; A.render(); };
  A.actions.clearDeal = function (a) { A.ask('Clear every box for this deal?', 'Clear deal', function () { A.S.deals[+a] = PW.blankDeal(); A.save(); A.render(); }); };
  A.actions.toProj = function (a) { A.S.proj.deal = +a + 1; A.save(); A.go('inv/projection'); };

  // how a capital gain was taxed, line by line
  function cgtRows(t) {
    if (!(t.gain > 0)) return '<dt>How it’s taxed</dt><dd>No gain, so no tax</dd>';
    return '<dt>How it’s taxed</dt><dd>' + esc(t.method) + '</dd>' + (t.v27 !== null && !t.discountChosen ? '<dt>Value at 1 July 2027 (' + (t.valued ? 'your valuation' : 'proposed ATO formula') + ')</dt><dd>' + $(t.v27) + '</dd>' : '') +
      (t.pre > 0 && !t.discountChosen ? '<dt>Gain before 1 July 2027</dt><dd>' + $(t.pre) + '</dd>' : '') + ((t.pre > 0 || t.post > 0 || t.index) && !t.discountChosen ? '<dt>Gain after that, above inflation</dt><dd>' + $(t.post) + '</dd>' : '') +
      (t.lossUsed > 0.5 ? '<dt>Carried-forward losses used</dt><dd>−' + $(t.lossUsed) + '</dd>' : '') + '<dt>Amount taxed</dt><dd>' + $(t.taxed) + '</dd>' + (t.topUp > 0.5 ? '<dt>Includes top-up to the 30% minimum</dt><dd>' + $(t.topUp) + '</dd>' : '');
  }

  // ---------------- 10-YEAR PROJECTION ----------------
  A.routes['inv/projection'] = function () {
    var c = ctx(), S = c.S, s = c.s, pr = S.proj;
    var di = Math.max(1, Math.min(5, +pr.deal || 1)), deal = S.deals[di - 1], r = c.deals[di - 1];
    var g = pr.scenario === 'Conservative' ? s.growthCons : pr.scenario === 'Custom' ? C.num(pr.custom) : s.growthMod;
    var picker = '<div class="card"><div class="fields">' + f('Property', 'proj.deal', { kind: 'select', options: S.deals.map(function (d, i) { return { v: i + 1, l: (i + 1) + ' · ' + dealLabel(d, i) }; }) }) +
      f('Growth scenario', 'proj.scenario', { kind: 'select', options: [{ v: 'Conservative', l: 'Conservative (' + P(s.growthCons) + ')' }, { v: 'Moderate', l: 'Moderate (' + P(s.growthMod) + ')' }, { v: 'Custom', l: 'Custom' }] }) +
      (pr.scenario === 'Custom' ? f('Custom growth', 'proj.custom', { kind: 'pct' }) : '') + A.out('Rent growth / cost inflation', P(s.rentGrowth) + ' / ' + P(s.costInflation)) + '</div></div>';
    if (!r) return shell('projection', head('10-year projection') + picker + '<p class="empty big">This deal has no purchase price yet. Add one in the <a href="#/inv/deals">Deal analyser</a>.</p>');
    var pj = C.projection(deal, r, s, c.T, g, S, c.today), y = pj.years, sl = pj.sale;
    var labels = y.map(function (x) { return x.year === 0 ? 'Buy' : 'Yr ' + x.year; });
    var cols = [['Year', function (x) { return x.year; }], ['Property value', function (x) { return $(x.value); }], ['Rent after vacancy', function (x) { return x.year ? $(x.rent) : ''; }], ['Fixed costs', function (x) { return x.year ? $(x.fixed) : ''; }], ['PM & letting', function (x) { return x.year ? $(x.pml) : ''; }], ['Land tax', function (x) { return x.year ? $(x.landTax) : ''; }], ['Interest', function (x) { return x.year ? $(x.interest) : ''; }], ['Principal', function (x) { return x.year ? $(x.principal) : ''; }], ['Cashflow before tax', function (x) { return x.year ? '<span class="' + A.sign(x.cfBefore) + '">' + $(x.cfBefore) + '</span>' : ''; }], ['Tax refund (+) / tax (−)', function (x) { return x.year ? $(x.tax) : ''; }], ['Losses carried forward', function (x) { return x.year && x.carried > 0.5 ? $(x.carried) : ''; }], ['Cashflow after tax', function (x) { return '<b class="' + A.sign(x.cfAfter) + '">' + $(x.cfAfter) + '</b>'; }], ['Loan at end', function (x) { return $(x.loanEnd); }], ['Equity', function (x) { return $(x.equity); }], ['LVR', function (x) { return P(x.lvr); }], ['Cumulative after-tax cash', function (x) { return $(x.cum); }]];
    return shell('projection', head('10-year projection', 'Year by year for one deal: interest-only then principal & interest, rents and costs growing at your Settings rates, and a sale at the end of year 10 with selling costs and CGT. Estimates, not forecasts.') + picker +
      '<div class="note"><b>' + esc(r.rule.label) + '.</b> ' + esc(r.rule.help) + '</div>' +
      '<div class="stats big4">' + A.stat('Your return a year (IRR, after tax)', sl.irr === null ? '—' : P(sl.irr, 2), { cls: A.sign(sl.irr) }) + A.stat('Total after-tax profit', $(sl.profit), { cls: A.sign(sl.profit) }) + A.stat('Cash from sale after loan and tax', $(sl.cash)) +
      A.stat('Worst year’s top-up', $(sl.peak), { cls: A.sign(sl.peak), sub: sl.positiveYear ? 'Cashflow turns positive in year ' + sl.positiveYear : 'Cashflow not positive within 10 years' }) + '</div>' +
      '<div class="card"><h3>Value, loan and equity</h3>' + A.lineChart({ labels: labels, series: [{ name: 'Property value', values: y.map(function (x) { return x.value; }), cls: 0 }, { name: 'Loan', values: y.map(function (x) { return x.loanEnd; }), cls: 3 }, { name: 'Equity', values: y.map(function (x) { return x.equity; }), cls: 1 }], fmt: function (v) { return A.short(v); } }) + '</div>' +
      '<div class="card"><h3>Year by year</h3><div class="tablewrap" data-scroll="proj"><table class="tbl"><thead><tr>' + cols.map(function (k) { return '<th>' + k[0] + '</th>'; }).join('') + '</tr></thead><tbody>' + y.map(function (x) { return '<tr>' + cols.map(function (k) { return '<td>' + k[1](x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div></div>' +
      '<div class="card"><h3>Sale at the end of year 10</h3><dl class="kv wide"><dt>Sale price</dt><dd>' + $(sl.price) + '</dd><dt>Selling costs</dt><dd class="neg">−' + $(sl.selling) + '</dd><dt>Loan repaid</dt><dd class="neg">−' + $(sl.loan) + '</dd><dt>Cost base (price + purchase costs − depreciation claimed)</dt><dd>' + $(sl.costBase) + '</dd><dt>Capital gain</dt><dd>' + $(sl.gain) + '</dd>' + cgtRows(sl.tax) + '<dt>Capital gains tax</dt><dd class="neg">−' + $(sl.cgt) + '</dd><dt><b>Cash from sale after loan and tax</b></dt><dd><b>' + $(sl.cash) + '</b></dd></dl></div>');
  };

  // ---------------- DUE DILIGENCE ----------------
  A.routes['inv/dd'] = function () {
    var c = ctx(), S = c.S, i = ui.ddProp, dd = S.dd[i] = S.dd[i] || { status: {}, notes: {} };
    var prog = S.deals.map(function (d, k) { return C.ddProgress(S.dd[k], c.today); });
    var pr = prog[i], d = S.deals[i], r = c.deals[i];
    var tabs = '<div class="tabs">' + S.deals.map(function (dl, k) { return '<button class="tab' + (k === i ? ' on' : '') + '" data-act="ddTab" data-arg="' + k + '"><small>' + (k + 1) + '</small> ' + esc(dealLabel(dl, k)) + ' <em>' + Math.round(prog[k].pctDone * 100) + '%</em></button>'; }).join('') + '</div>';
    var p = 'dd.' + i + '.';
    var items = PW.SRC.dd.map(function (ph) {
      var list = ph.items.map(function (it, j) {
        var id = ph.n + '.' + (j + 1), st = dd.status[id] || 'Pending';
        return '<li class="dd ' + st.replace(/[^A-Za-z]/g, '').toLowerCase() + '"><div class="dd-top"><span class="tag ' + it.tag.toLowerCase() + '">' + it.tag.toLowerCase() + '</span><select data-path="' + p + 'status.' + id + '" data-kind="select">' + PW.DD_STATUS.map(function (o) { return '<option' + (o === st ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></div>' +
          '<p class="what">' + esc(it.what) + '</p><details data-key="dd-' + id + '"' + (A.isOpen('dd-' + id) ? ' open' : '') + '><summary>Why it matters · where</summary><p>' + esc(it.why) + '</p><p class="muted"><b>Where / how:</b> ' + esc(it.where) + '</p></details>' +
          '<input class="cell note" type="text" placeholder="Notes or reason for N/A" data-path="' + p + 'notes.' + id + '" data-kind="text" value="' + esc(dd.notes[id] || '') + '"></li>';
      }).join('');
      var done = ph.items.filter(function (it, j) { var v = dd.status[ph.n + '.' + (j + 1)]; return v === 'Complete' || v === 'N/A'; }).length;
      return A.section('ddph' + ph.n, 'Phase ' + ph.n + ' · ' + esc(ph.title.charAt(0) + ph.title.slice(1).toLowerCase()), '<ul class="ddlist">' + list + '</ul>', { open: ph.n === 1, aside: done + ' of ' + ph.items.length });
    }).join('');
    return shell('dd', head('Due diligence', 'Track up to 5 purchases from offer to settlement. Never exchange contracts while mandatory items are still open.') + tabs +
      '<div class="stats">' + A.stat('Done', Math.round(pr.pctDone * 100) + '%', { sub: pr.done + ' complete · ' + pr.prog + ' in progress · ' + pr.na + ' N/A' }) + A.stat('Mandatory items still open', pr.open, { cls: pr.open ? 'neg' : 'pos' }) +
      A.stat('Days to exchange', pr.toExchange === null ? '—' : pr.toExchange) + A.stat('Days to settlement', pr.toSettle === null ? '—' : pr.toSettle) + '</div>' +
      (pr.next ? '<div class="note"><b>Next mandatory step:</b> ' + esc(pr.next) + '</div>' : '<div class="note good">All mandatory items are complete or marked N/A.</div>') +
      A.section('dd-details', 'Property details and team', '<div class="fields">' + A.out('Address', esc(dealLabel(d, i))) + A.out('Price', r ? $(d.price) : '—') + A.out('Market grade', r ? gradeBadge(r.marketGrade) || '—' : '—') +
        f('Offer accepted', p + 'offer', { kind: 'date' }) + f('Building & pest condition ends', p + 'bpEnds', { kind: 'date' }) + f('Finance condition ends', p + 'finEnds', { kind: 'date' }) + f('Target exchange date', p + 'exchange', { kind: 'date' }) + f('Target settlement date', p + 'settlement', { kind: 'date' }) +
        ['Solicitor / conveyancer', 'Mortgage broker', 'Building inspector', 'Property manager', 'Accountant', 'Quantity surveyor'].map(function (t, k) { return f(t, p + 'team' + k, { kind: 'text' }); }).join('') + '</div>') + items);
  };
  A.actions.ddTab = function (a) { ui.ddProp = +a; A.render(); };

  // ---------------- PORTFOLIO ----------------
  A.routes['inv/portfolio'] = function () {
    var c = ctx(), pf = c.pf, t = pf.totals, s = c.s;
    var cards = pf.rows.map(function (r, i) {
      var p = 'props.' + i + '.', pp = r.p, hasLoans = (A.S.loans || []).some(function (l) { return l.prop === pp.id; });
      var body = '<div class="stats sm">' + A.stat('Equity', $(r.equity)) + A.stat('Usable equity @80%', $(r.usable)) + A.stat('LVR', P(r.lvr)) + A.stat('Gross yield', P(r.gy, 2)) + A.stat('Before tax / month', $(r.cfM), { cls: A.sign(r.cfM) }) + A.stat('After tax / month', $(r.cfatM), { cls: A.sign(r.cfatM) }) + '</div>' +
        '<div class="fields">' + f('Address', p + 'address', { kind: 'text', wide: true }) + f('State', p + 'state', { kind: 'select', options: PW.STATES, blank: 'Pick…' }) + f('Type', p + 'type', { kind: 'select', options: PW.TYPES }) +
        f('Owner', p + 'owner', { kind: 'select', options: ownerOpts(s) }) + (pp.owner === 'Joint (A & B)' ? f('Owner A’s share', p + 'share', { kind: 'pct', def: s.jointShareA }) : '') +
        f('Purchase date', p + 'purchaseDate', { kind: 'date' }) + f('Purchase price', p + 'price') + f('Current value — update monthly', p + 'value') + f('Council land value', p + 'councilLand', { def: r.land, help: 'Optional. Otherwise estimated from the type.' }) +
        (hasLoans ? A.out('Loan balance (from Finance)', $(r.bal)) + A.out('Offset balance (from Finance)', $(r.off)) : f('Loan balance', p + 'loanBalance', { help: 'Only if this property has no loans on Finance.' }) + f('Interest rate', p + 'rate', { kind: 'pct' })) +
        f('Loan type', p + 'loanType', { kind: 'select', options: ['IO', 'PI'] }) + f('IO ends', p + 'ioEnds', { kind: 'date' }) +
        f('Weekly rent', p + 'rent') + f('Lease ends', p + 'leaseEnds', { kind: 'date' }) + f('Insurance renews', p + 'insRenews', { kind: 'date' }) +
        f('Holding costs estimate (a year)', p + 'holding', { help: 'Excluding interest, land tax and any capital expenditure reserve. Switches to real figures once the Cashflow log has a year of entries.' }) + f('Depreciation (a year, from QS)', p + 'dep') + (r.rule.code === 'full' ? '' : f('Rental losses carried forward so far', p + 'carriedLoss', { help: 'From your tax return. Leave blank if none.' })) + '</div>' +
        '<p class="muted small"><b>' + esc(r.rule.label) + '.</b> ' + esc(r.rule.help) + (Math.abs(r.cfatLaterM - r.cfatM) > 0.5 ? ' After tax from 1 July 2027: <b>' + $(r.cfatLaterM) + ' a month</b>.' : '') + '</p>' +
        '<dl class="kv cols"><dt>Rent / month</dt><dd>' + $(r.rentM) + '</dd><dt>Deductible interest / month (after offset)</dt><dd>' + $(r.intM) + '</dd><dt>Land tax (a year, by owner & state)</dt><dd>' + $(r.landTax) + '</dd><dt>Holding costs incl. land tax / month</dt><dd>' + $(r.holdM) + ' <small class="muted">(' + r.holdingSource + ')</small></dd><dt>Tax rate on this rent (average across brackets)</dt><dd>' + P(r.taxRate) + '</dd><dt>Growth since purchase</dt><dd>' + P(r.growth) + '</dd><dt>Rent received this FY (log)</dt><dd>' + $(r.rentRecv) + '</dd><dt>Rent expected this FY</dt><dd>' + $(r.rentExp) + '</dd><dt>Rent gap</dt><dd class="' + A.sign(r.gap) + '">' + $(r.gap) + '</dd></dl>' +
        '<div class="rowbtns"><button class="btn sm danger" data-act="delProp" data-arg="' + i + '">Remove this property</button></div>';
      var sum = '<span class="pname">' + esc(pp.address || '(new property)') + '</span><span class="pmeta">' + $(pp.value) + ' · equity ' + A.short(r.equity) + ' · <span class="' + A.sign(r.cfatM) + '">' + $(r.cfatM) + '/mo after tax</span></span>' + (r.alerts.length ? '<span class="alerts">' + r.alerts.map(function (a) { return badge('⚠ ' + a, 'warn'); }).join(' ') + '</span>' : '');
      return '<details class="prop" data-key="prop-' + pp.id + '"' + (A.isOpen('prop-' + pp.id) ? ' open' : '') + '><summary>' + sum + '</summary><div class="sec-body">' + body + '</div></details>';
    }).join('');
    var ask = pf.rows.filter(function (r) { return r.askContract; }).length;
    var dates = pf.rows.map(function (r, i) {
      var p = 'props.' + i + '.', pp = r.p;
      return '<h4>' + esc(pp.address || '(new property)') + ' ' + (r.askContract ? badge('Add contract date', 'warn') : '') + '</h4><div class="fields">' +
        f('Contract date', p + 'contractDate', { kind: 'date', help: pp.contractDate ? '' : pp.purchaseDate ? 'Blank: using the purchase date, ' + A.date(pp.purchaseDate) + '.' : 'Blank, and no purchase date yet.' }) +
        f('New build, and you were the first buyer?', p + 'newBuild', { kind: 'yesno' }) + '</div><p class="muted small">' + esc(r.rule.label) + '.</p>';
    }).join('');
    var lt = pf.byState.filter(function (x) { return x.n; });
    var actCols = [{ k: 'action', l: 'Action', kind: 'text', w: 240 }, { k: 'prop', l: 'Property', kind: 'select', options: propOpts(), blank: '', w: 160 }, { k: 'raised', l: 'Raised', kind: 'date' }, { k: 'due', l: 'Due', kind: 'date' },
      { l: 'Days left', calc: function (a) { var dd = C.parseDate(a.due); return dd ? C.days(c.today, dd) : ''; } }, { k: 'status', l: 'Status', kind: 'select', options: ['Pending', 'In progress', 'Done'] }, { k: 'notes', l: 'Notes', kind: 'text', w: 160 }];
    return shell('portfolio', head('Portfolio', 'Everything you own. Each month update the current value, weekly rent and any changed dates. Loans and offsets come from Finance & borrowing.') +
      '<div class="stats">' + A.stat('Properties', t.n) + A.stat('Total value', A.short(t.value)) + A.stat('Investment loans', A.short(t.loans)) + A.stat('Total equity', A.short(t.equity)) + A.stat('Average LVR', P(t.lvr)) + A.stat('Usable equity for next deposit', A.short(t.usable)) +
      A.stat('Rent / month', $(t.rentM)) + A.stat('Cashflow before tax / month', $(t.cfM), { cls: A.sign(t.cfM) }) + A.stat('Cashflow after tax / month', $(t.cfatM), { cls: A.sign(t.cfatM), sub: Math.abs(t.cfatLaterM - t.cfatM) > 0.5 ? $(t.cfatLaterM) + ' from 1 July 2027' : '' }) + A.stat('Land tax this year', $(t.landTax)) + A.stat('Rent gap this FY', $(t.gap), { cls: A.sign(t.gap), sub: 'Received − expected' }) + A.stat('Properties with alerts', t.alerts, { cls: t.alerts ? 'warn' : '' }) + '</div>' +
      '<div class="card"><h3>Property register</h3><p class="muted small">Tap a property to open it.</p>' + (cards || '<p class="empty">No properties yet.</p>') + '<button class="btn add" data-act="addProp">+ Add a property</button></div>' +
      (pf.rows.length ? '<div class="card"><h3>Contract dates and tax rules</h3><p class="muted small">Use the date you signed (or exchanged), not settlement. It’s on the front pages of your contract, or ask your conveyancer. An established home signed for by 7:30pm AEST on 12 May 2026 keeps negative gearing, even if it settled later.</p>' +
        (ask ? '<div class="note"><b>' + ask + (ask === 1 ? ' property needs' : ' properties need') + ' a contract date.</b> Until you add it, the app assumes the newer, stricter rules.</div>' : '') + dates + '</div>' : '') +
      '<div class="grid2"><div class="card"><h3>Land tax by state</h3>' + (lt.length ? '<table class="tbl"><thead><tr><th>State</th><th>Properties</th><th>Land value</th><th>Land tax a year</th></tr></thead><tbody>' + lt.map(function (x) { return '<tr><td>' + x.state + '</td><td>' + x.n + '</td><td>' + $(x.land) + '</td><td>' + $(x.tax) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="empty">No properties yet.</p>') + '<p class="muted small">Each owner’s land in a state is added together (ACT is per property). Joint holdings count as a separate owner — a simplification.</p></div>' +
      '<div class="card"><h3>Action list</h3>' + etable('actions', 'actions', actCols, { tpl: { action: '', prop: '', raised: C.isoDate(c.today), due: '', status: 'Pending', notes: '' }, addLabel: 'Add an action' }) + '</div></div>');
  };
  A.actions.addProp = function () {
    var id = newId(); (A.S.props = A.S.props || []).push({ id: id, address: '', state: '', type: 'House', owner: 'Owner A', share: null, purchaseDate: '', contractDate: '', newBuild: false, value2027: null, carriedLoss: null, price: null, value: null, councilLand: null, loanBalance: null, rate: null, loanType: 'IO', ioEnds: '', rent: null, leaseEnds: '', insRenews: '', holding: null, dep: null, purchCosts: null, capWorks: null, mrShare: null, cashIn: null, cfBefore: null });
    A.setOpen('prop-' + id, true); A.save(); A.render();
  };
  A.actions.delProp = function (a) { var p = A.S.props[+a]; A.ask('Remove ' + (p.address || 'this property') + '? Its log entries and loans stay, but will no longer be linked.', 'Remove', function () { A.S.props.splice(+a, 1); A.save(); A.render(); }); };

  // ---------------- FINANCE & BORROWING ----------------
  A.routes['inv/finance'] = function () {
    var c = ctx(), pf = c.pf, fin = pf.fin, s = c.s, S = c.S;
    var loanCards = fin.rows.map(function (x, i) {
      var l = x.l, k = x.c, p = 'loans.' + i + '.';
      var sum = '<span class="pname">' + esc(l.lender || '(new loan)') + '</span><span class="pmeta">' + esc(propName(l.prop)) + ' · ' + $(l.balance) + ' at ' + P(l.rate, 2) + ' ' + (l.ioPi || '') + '</span>' + (k.alerts.length ? '<span class="alerts">' + k.alerts.map(function (a) { return badge('⚠ ' + a, 'warn'); }).join(' ') + '</span>' : '<span class="alerts">' + badge('✓ OK', 'good') + '</span>');
      return '<details class="prop" data-key="loan-' + i + '"' + (A.isOpen('loan-' + i) ? ' open' : '') + '><summary>' + sum + '</summary><div class="sec-body"><div class="fields">' +
        f('Lender / split', p + 'lender', { kind: 'text' }) + f('Property (security)', p + 'prop', { kind: 'select', options: propOpts(true), blank: 'Pick…' }) + f('Purpose', p + 'purpose', { kind: 'select', options: ['Investment', 'Home', 'Other'] }) + f('Deductible share', p + 'deductible', { kind: 'pct' }) +
        f('Balance', p + 'balance') + f('Limit', p + 'limit') + f('Offset balance', p + 'offset') + f('Interest rate', p + 'rate', { kind: 'pct' }) + f('IO or P&I', p + 'ioPi', { kind: 'select', options: ['IO', 'PI'] }) + f('Fixed or variable', p + 'fixedVar', { kind: 'select', options: ['Variable', 'Fixed'] }) +
        f('Fixed rate ends', p + 'fixedEnds', { kind: 'date' }) + f('IO ends', p + 'ioEnds', { kind: 'date' }) + f('Years left on loan', p + 'yearsLeft', { kind: 'num' }) + '</div>' +
        '<dl class="kv cols"><dt>Interest after offset (a year)</dt><dd>' + $(k.intAfter) + '</dd><dt>Deductible interest (a year)</dt><dd>' + $(k.deductible) + '</dd><dt>Repayment now (a year)</dt><dd>' + $(k.now) + '</dd><dt>Repayment if P&I (a year)</dt><dd>' + $(k.pi) + '</dd><dt>Lender’s assessed repayment (a year)</dt><dd>' + $(k.assessed) + '</dd></dl>' +
        '<div class="rowbtns"><button class="btn sm danger" data-act="delRow" data-arg="loans.' + i + '">Remove this loan</button></div></div></details>';
    }).join('');
    var t = fin.totals, b = C.borrowing(S, c.today, c.T, pf, c.deals), x = C.stress(S, c.today, c.T, pf);
    var dOpts = S.deals.map(function (d, i) { return { v: i + 1, l: (i + 1) + ' · ' + dealLabel(d, i) }; });
    return shell('finance', head('Finance & borrowing', 'Every loan split (include your home loan), how much more you could borrow, and whether you’d get through a bad year. Estimates only — every lender’s calculator is different.') +
      '<div class="stats">' + A.stat('Total balances', A.short(t.balance)) + A.stat('Offsets', A.short(t.offset)) + A.stat('Interest after offset', $(t.intAfter) + '/yr') + A.stat('Deductible interest', $(t.deductible) + '/yr') + A.stat('Repayments now', $(t.now) + '/yr') + A.stat('If all were P&I', $(t.pi) + '/yr') + '</div>' +
      '<div class="card"><h3>Loan register</h3>' + (loanCards || '<p class="empty">No loans yet.</p>') + '<button class="btn add" data-act="addLoan">+ Add a loan split</button><p class="muted small">Alerts show when a fixed rate or interest-only period ends within 180 days.</p></div>' +
      '<div class="grid2">' +
      '<div class="card"><h3>How much more can you borrow?</h3><p class="muted small">Like a lender: income after tax + ' + P(s.rentShare) + ' of rent − living costs − every debt repaid at the loan rate + ' + P(s.serviceBuffer) + '.</p><dl class="kv"><dt>Owner A income</dt><dd>' + $(b.a) + '</dd><dt>Owner B income</dt><dd>' + $(b.b) + '</dd><dt>Income after tax and Medicare</dt><dd>' + $(b.afterTax) + '</dd><dt>Rent now (gross, a year)</dt><dd>' + $(b.rent) + '</dd><dt>Rent the lender counts</dt><dd>' + $(b.rentCounted) + '</dd><dt>Living expenses</dt><dd class="neg">' + $(b.living) + '</dd><dt>Other debts</dt><dd class="neg">' + $(b.debts) + '</dd><dt>Credit cards (3.8% of limits a month)</dt><dd class="neg">' + $(b.cards) + '</dd><dt>All current loans at rate + buffer</dt><dd class="neg">' + $(b.loans) + '</dd><dt><b>Spare income for a new loan</b></dt><dd class="' + A.sign(b.spare) + '"><b>' + $(b.spare) + '</b></dd><dt>New loan assessed at</dt><dd>' + P(b.assessRate, 2) + '</dd><dt>Max new loan — before the new property’s rent</dt><dd>' + $(b.maxBefore) + '</dd></dl>' +
      '<h4>Test a deal</h4><div class="fields one">' + f('Deal from the Deal analyser', 'borrow.testDeal', { kind: 'select', options: dOpts }) + '</div><dl class="kv"><dt>Loan the deal needs</dt><dd>' + $(b.dealLoan) + '</dd><dt>Its rent the lender counts</dt><dd>' + $(b.dealRent) + '</dd><dt>Max new loan — including its rent</dt><dd>' + $(b.maxWith) + '</dd></dl>' +
      '<div class="verdict sm ' + (b.short > 0 ? 'bad' : 'good') + '"><p><b>' + esc(b.result) + '</b></p></div><dl class="kv"><dt>Debt-to-income now</dt><dd>' + A.num(b.dtiNow, 2) + '×</dd><dt>Debt-to-income after this deal</dt><dd>' + A.num(b.dtiAfter, 2) + '×</dd></dl><p class="' + (b.dtiAfter > s.dtiLimit ? 'neg' : 'pos') + '">' + esc(b.dtiCheck) + '</p><p class="muted small">Not modelled: lender benchmark living costs (HEM), negative-gearing add-backs, different rent shading by lender, self-employed income rules. A first check before you call your broker.</p></div>' +
      '<div class="card"><h3>Portfolio stress test — a bad year, all at once</h3><div class="fields">' + f('Rate rise', 'stress.rise', { kind: 'pct', help: 'Variable loans, and fixed loans ending within 12 months.' }) + f('Property-months vacant', 'stress.vacMonths', { kind: 'num' }) + f('Interest-only loans switch to P&I?', 'stress.ioSwitch', { kind: 'yesno' }) + '</div>' +
      '<dl class="kv"><dt>Cashflow after tax (a year' + (x.later ? ', 1 July 2027 rules' : '') + ')</dt><dd class="' + A.sign(x.now) + '">' + $(x.now) + '</dd><dt>Rent lost to vacancy</dt><dd class="neg">' + $(x.vacancy) + '</dd><dt>Extra interest on investment loans</dt><dd class="neg">' + $(x.extraInt) + '</dd><dt>Tax saved on those two</dt><dd class="pos">+' + $(x.refund) + '</dd><dt>Extra repayments if IO loans switch to P&I</dt><dd class="neg">' + $(x.extraRep) + '</dd><dt>Extra interest on your home loan</dt><dd class="neg">' + $(x.home) + '</dd><dt><b>Cashflow after tax in the bad year</b></dt><dd class="neg"><b>' + $(x.bad) + '</b></dd><dt>Per month</dt><dd>' + $(x.badM) + '</dd></dl>' +
      '<div class="verdict sm ' + (x.withinTopUp ? 'good' : 'bad') + '"><p><b>' + (x.withinTopUp ? 'Within' : 'Over') + ' your ' + $(s.topUp) + ' monthly top-up limit</b></p></div>' +
      '<dl class="kv"><dt>Cash available (offsets + other savings)</dt><dd>' + $(x.cash) + '</dd><dt>Months your cash lasts in the bad year</dt><dd>' + (isFinite(x.months) ? A.num(x.months, 1) : 'Cashflow stays positive') + '</dd><dt>Buffer you should hold</dt><dd>' + $(x.buffer) + '</dd></dl><p class="' + (x.bufferOk ? 'pos' : 'neg') + '"><b>' + (x.bufferOk ? 'OK — buffer covered' : 'Short by ' + $(x.buffer - x.cash)) + '</b></p></div></div>');
  };
  A.actions.addLoan = function () { var n = (A.S.loans = A.S.loans || []).push({ lender: '', prop: '', purpose: 'Investment', deductible: 1, balance: null, limit: null, offset: 0, rate: A.S.settings.rate, ioPi: 'IO', fixedVar: 'Variable', fixedEnds: '', ioEnds: '', yearsLeft: A.S.settings.term }); A.setOpen('loan-' + (n - 1), true); A.save(); A.render(); };

  // ---------------- RETURNS AND CGT ----------------
  A.routes['inv/returns'] = function () {
    var c = ctx(), rows = C.returns(c.S, c.today, c.T, c.pf);
    var tot = { cgt: 0, cash: 0, profit: 0, hold: 0, sell: 0 };
    var cards = rows.map(function (o) {
      var i = c.S.props.indexOf(o.r.p), p = 'props.' + i + '.';
      tot.cgt += o.cgt; tot.cash += o.cashNow; tot.profit += o.profit; tot.hold += o.hold; tot.sell += o.sell;
      return '<div class="card"><h3>' + esc(o.r.p.address || '(no address)') + ' <small class="muted">' + esc(o.r.p.owner) + ' · bought ' + A.date(o.r.p.purchaseDate) + ' · held ' + A.num(o.years, 1) + ' years</small></h3>' +
        '<div class="stats sm">' + A.stat('CGT if sold today', $(o.cgt)) + A.stat('Cash in hand if sold today', $(o.cashNow)) + A.stat('Total profit so far', $(o.profit), { cls: A.sign(o.profit) }) + A.stat('Return a year (approx.)', o.ret === null ? '—' : P(o.ret, 2), { cls: A.sign(o.ret) }) + '</div>' +
        '<div class="grid2 flat"><div><div class="fields">' + f('Purchase costs', p + 'purchCosts') + f('Capital works claimed to date', p + 'capWorks', { help: 'From your accountant.' }) + f('Main residence exempt share', p + 'mrShare', { kind: 'pct', help: 'e.g. from the 6-year absence rule.' }) + (o.r.p.owner === 'Company' || o.r.p.owner === 'SMSF' ? '' : f('Valuation at 1 July 2027', p + 'value2027', { help: 'Blank uses the proposed ATO formula: one steady growth rate. In a falling market a valuation can give a very different split.' })) +
        f('Cash you put in at purchase', p + 'cashIn') + f('Net cashflow before you started the log', p + 'cfBefore') + '</div></div>' +
        '<div><dl class="kv"><dt>Purchase price</dt><dd>' + $(o.r.p.price) + '</dd><dt>Capital improvements (from log)</dt><dd>' + $(o.improve) + '</dd><dt>Cost base</dt><dd>' + $(o.costBase) + '</dd><dt>Value now</dt><dd>' + $(o.value) + '</dd><dt>Selling costs</dt><dd>' + $(o.selling) + '</dd><dt>Capital gain</dt><dd>' + $(o.gain) + '</dd>' + cgtRows(o.tax) + '<dt>CGT if sold in 5 years</dt><dd>' + $(o.cgt5) + '</dd><dt>Loan</dt><dd>' + $(o.loan) + '</dd><dt>Net cashflow in the log</dt><dd>' + $(o.logNet) + '</dd></dl></div></div>' +
        '<div class="holdsell"><div><small>Hold 5 more years: cash at the end</small><b>' + $(o.hold) + '</b></div><div><small>Sell now and invest elsewhere for 5 years</small><b>' + $(o.sell) + '</b></div><div class="' + (o.diff >= 0 ? 'pos' : 'neg') + '"><small>' + esc(o.guide) + '</small><b>' + (o.diff >= 0 ? 'Holding' : 'Selling') + ' better by ' + $(Math.abs(o.diff)) + '</b></div></div></div>';
    }).join('');
    return shell('returns', head('Returns & CGT', 'What each property has really earned, the tax if you sold today, and sell vs hold. Log interest payments too (category “Loan interest”) or profit will look better than it is.') +
      (rows.length ? '<div class="stats">' + A.stat('CGT if all sold today', $(tot.cgt)) + A.stat('Cash in hand if all sold', $(tot.cash)) + A.stat('Total profit so far', $(tot.profit), { cls: A.sign(tot.profit) }) + A.stat('Holding better by (5 years)', $(tot.hold - tot.sell), { cls: A.sign(tot.hold - tot.sell) }) + '</div>' + cards : '<p class="empty big">Add properties on the <a href="#/inv/portfolio">Portfolio</a> page first.</p>') +
      '<p class="muted small">Rules used: for individuals and trusts, growth up to 30 June 2027 gets the 50% discount; growth after that is taxed above inflation, at 30% or more. First buyers of new builds can choose the 50% discount instead. SMSFs get one-third, companies none. All need 12 months’ ownership. The gain is stacked on your income and taxed bracket by bracket. Capital works deductions reduce the cost base. A main residence exemption share cuts the taxable gain. Sell vs hold assumes moderate growth, today’s cashflow under each year’s tax rules, and your alternative return from Settings — a rough guide to start a conversation with your accountant, not advice.</p>');
  };

  // ---------------- HISTORY ----------------
  A.routes['inv/history'] = function () {
    var c = ctx(), sn = C.snapshot(c.S, c.today, c.T, c.pf), h = (c.S.history || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var rows = c.S.history || [];
    var chart = h.length ? A.lineChart({ labels: h.map(function (x) { return A.date(x.date).replace(/^\d+ /, ''); }), series: [{ name: 'Portfolio value', values: h.map(function (x) { return x.value; }), cls: 0 }, { name: 'Loans', values: h.map(function (x) { return x.loans; }), cls: 3 }, { name: 'Net position', values: h.map(function (x) { return C.num(x.value) - C.num(x.loans) + C.num(x.cash); }), cls: 1 }], fmt: function (v) { return A.short(v); } }) : '';
    var prevNet = {};
    h.forEach(function (x, k) { prevNet[x.date] = k ? C.num(h[k - 1].value) - C.num(h[k - 1].loans) + C.num(h[k - 1].cash) : null; });
    var cols = [{ k: 'date', l: 'Date', kind: 'date' }, { k: 'n', l: 'Properties', kind: 'num', w: 60 }, { k: 'value', l: 'Portfolio value', kind: 'money', w: 110 }, { k: 'loans', l: 'Investment loans', kind: 'money', w: 110 },
      { l: 'Equity', calc: function (x) { return $(C.num(x.value) - C.num(x.loans)); } }, { k: 'cash', l: 'Offsets + cash', kind: 'money', w: 90 }, { l: 'Net position', calc: function (x) { return $(C.num(x.value) - C.num(x.loans) + C.num(x.cash)); } },
      { l: 'LVR', calc: function (x) { return x.value ? P(x.loans / x.value) : ''; } }, { k: 'rent', l: 'Rent / month', kind: 'money', w: 80 }, { k: 'cfat', l: 'After tax / month', kind: 'money', w: 80 },
      { l: 'Change in net position', calc: function (x) { var pn = prevNet[x.date]; if (pn === null || pn === undefined) return ''; var v = C.num(x.value) - C.num(x.loans) + C.num(x.cash) - pn; return '<span class="' + A.sign(v) + '">' + $(v) + '</span>'; } }, { k: 'notes', l: 'Notes', kind: 'text', w: 100 }];
    return shell('history', head('History', 'Your portfolio month by month. On your monthly review date, update values and balances, then save today’s snapshot.') +
      '<div class="card"><h3>Today’s snapshot</h3><div class="stats sm">' + A.stat('Properties', sn.n) + A.stat('Portfolio value', A.short(sn.value)) + A.stat('Investment loans', A.short(sn.loans)) + A.stat('Equity', A.short(sn.equity)) + A.stat('Offsets + cash', A.short(sn.cash)) + A.stat('Net position', A.short(sn.net)) + A.stat('LVR', P(sn.lvr)) + A.stat('Rent / month', $(sn.rent)) + A.stat('After tax / month', $(sn.cfat), { cls: A.sign(sn.cfat) }) + '</div>' +
      '<button class="btn primary" data-act="snapshot">Save today’s snapshot to the log</button></div>' +
      (chart ? '<div class="card"><h3>Over time</h3>' + chart + '</div>' : '') +
      '<div class="card"><h3>Monthly log</h3>' + etable('hist', 'history', cols, { tpl: { date: C.isoDate(c.today), n: null, value: null, loans: null, cash: null, rent: null, cfat: null, notes: '' }, addLabel: 'Add a row by hand' }) + '</div>');
  };
  A.actions.snapshot = function () {
    var c = ctx(), sn = C.snapshot(c.S, c.today, c.T, c.pf), h = (A.S.history = A.S.history || []);
    var ex = h.filter(function (x) { return x.date === sn.date; })[0];
    var row = { date: sn.date, n: sn.n, value: sn.value, loans: sn.loans, cash: sn.cash, rent: Math.round(sn.rent * 100) / 100, cfat: Math.round(sn.cfat * 100) / 100, notes: '' };
    function done() { h.sort(function (a, b) { return a.date < b.date ? -1 : 1; }); A.save(); A.render(); A.flash('Snapshot saved'); }
    if (ex) A.ask('There is already a snapshot for today. Replace it?', 'Replace', function () { Object.assign(ex, row); done(); });
    else { h.push(row); done(); }
  };

  // ---------------- CASHFLOW LOG ----------------
  A.routes['inv/log'] = function () {
    var c = ctx(), log = c.S.log || [], fyNow = C.fyLabel(c.today);
    var fys = {}; log.forEach(function (e) { var dt = C.parseDate(e.date); if (dt) fys[C.fyLabel(dt)] = 1; }); fys[fyNow] = 1;
    var inc = 0, exp = 0, used = 0;
    log.forEach(function (e) { var dt = C.parseDate(e.date), k = C.category(e.cat); if (!dt || C.fyLabel(dt) !== fyNow || !k) return; used++; if (k.type === 'Income') inc += C.num(e.amount); else exp += C.num(e.amount); });
    var fySel = ui.logFY === 'this' ? fyNow : ui.logFY;
    var filt = function (e) { var dt = C.parseDate(e.date); if (fySel !== 'all' && (!dt || C.fyLabel(dt) !== fySel) && e.date) return false; if (ui.logProp && e.prop !== ui.logProp) return false; return true; };
    var cats = PW.CATEGORIES.map(function (k) { return k.name; });
    var cols = [{ k: 'date', l: 'Date', kind: 'date' }, { k: 'prop', l: 'Property', kind: 'select', options: propOpts(), blank: 'Pick…', w: 170 }, { k: 'cat', l: 'Category', kind: 'select', options: cats, blank: 'Pick…', w: 170 }, { k: 'amount', l: 'Amount ($)', kind: 'money', w: 80 },
      { k: 'desc', l: 'Description', kind: 'text', w: 160 }, { k: 'party', l: 'Paid to / from', kind: 'text', w: 110 }, { k: 'ref', l: 'Invoice / ref', kind: 'text', w: 80 },
      { l: 'Type', calc: function (e) { var k = C.category(e.cat); return k ? badge(k.type, k.type === 'Income' ? 'good' : '') : ''; } }, { l: 'Tax treatment', calc: function (e) { var k = C.category(e.cat); return k ? '<small>' + esc(k.group) + ' — ' + esc(k.treatment) + '</small>' : ''; } },
      { l: 'FY', calc: function (e) { var dt = C.parseDate(e.date); return dt ? C.fyLabel(dt) : ''; } }];
    var fyOpts = Object.keys(fys).sort().reverse();
    return shell('log', head('Cashflow log', 'One row per transaction. Enter amounts as positive numbers; the type, tax treatment and financial year fill themselves. Keep the invoices: maintenance is deductible now, improvements are depreciated.') +
      '<div class="stats">' + A.stat('Income this FY (' + fyNow + ')', $(inc), { cls: 'pos' }) + A.stat('Expenses this FY', $(exp)) + A.stat('Entries this FY', used) + '</div>' +
      '<div class="card"><div class="filters"><label>Financial year <select data-act-change="logFY">' + '<option value="this"' + (ui.logFY === 'this' ? ' selected' : '') + '>This year (' + fyNow + ')</option>' + fyOpts.filter(function (y) { return y !== fyNow; }).map(function (y) { return '<option' + (ui.logFY === y ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '<option value="all"' + (ui.logFY === 'all' ? ' selected' : '') + '>All years</option></select></label>' +
      '<label>Property <select data-act-change="logProp"><option value="">All properties</option>' + propOpts().map(function (o) { return '<option value="' + esc(o.v) + '"' + (ui.logProp === o.v ? ' selected' : '') + '>' + esc(o.l) + '</option>'; }).join('') + '</select></label></div>' +
      etable('log', 'log', cols, { filter: filt, tpl: { date: C.isoDate(c.today), prop: ui.logProp || '', cat: '', amount: null, desc: '', party: '', ref: '' }, addLabel: 'Add a transaction', empty: 'No transactions for this filter.' }) + '</div>');
  };
  document.addEventListener('change', function (e) {
    var k = e.target.getAttribute && e.target.getAttribute('data-act-change'); if (!k) return;
    if (k === 'logFY') ui.logFY = e.target.value; if (k === 'logProp') ui.logProp = e.target.value; if (k === 'taxFY') { A.S.taxFY = e.target.value; A.save(); }
    A.render();
  });

  // ---------------- TAX SUMMARY ----------------
  A.routes['inv/tax'] = function () {
    var c = ctx(), fyNow = C.fyLabel(c.today), fy = c.S.taxFY || fyNow;
    var fys = {}; (c.S.log || []).forEach(function (e) { var dt = C.parseDate(e.date); if (dt) fys[C.fyLabel(dt)] = 1; }); fys[fyNow] = 1; fys[fy] = 1;
    var rows = C.taxSummary(c.S, fy, c.pf), cols = C.TAX_COLS;
    var T = { income: 0, cols: {}, deductions: 0, netBefore: 0, dep: 0, net: 0, capital: 0, notDed: 0 }; cols.forEach(function (k) { T.cols[k] = 0; });
    rows.forEach(function (o) { T.income += o.income; cols.forEach(function (k) { T.cols[k] += o.cols[k]; }); T.deductions += o.deductions; T.netBefore += o.netBefore; T.dep += o.dep; T.net += o.net; T.capital += o.capital; T.notDed += o.notDed; });
    var tr = function (name, o, b) { return '<tr' + (b ? ' class="tot"' : '') + '><td>' + name + '</td><td>' + $(o.income) + '</td>' + cols.map(function (k) { return '<td>' + $(o.cols[k]) + '</td>'; }).join('') + '<td>' + $(o.deductions) + '</td><td>' + $(o.netBefore) + '</td><td>' + $(o.dep) + '</td><td class="' + A.sign(o.net) + '"><b>' + $(o.net) + '</b></td><td>' + $(o.capital) + '</td><td>' + $(o.notDed) + '</td></tr>'; };
    return shell('tax', head('Tax summary', 'Rental schedule figures for your accountant, by property and financial year. Totals come from the Cashflow log; depreciation from the Portfolio (your QS schedule). A working summary, not a tax return.') +
      '<div class="card"><div class="filters"><label>Financial year <select data-act-change="taxFY">' + Object.keys(fys).sort().reverse().map(function (y) { return '<option' + (y === fy ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select></label><button class="btn sm" onclick="window.print()">Print</button></div>' +
      '<div class="tablewrap" data-scroll="tax"><table class="tbl"><thead><tr><th>Property</th><th>Rent & other income</th>' + cols.map(function (k) { return '<th>' + k + '</th>'; }).join('') + '<th>Total deductions</th><th>Net before depreciation</th><th>Depreciation (QS)</th><th>Net rental profit / loss</th><th>Capital items (not deducted)</th><th>Not deductible</th></tr></thead><tbody>' +
      rows.map(function (o) { return tr(esc(o.p.address), o); }).join('') + tr('Total', T, true) + '</tbody></table></div>' +
      '<p class="muted small">Reminders: interest is deductible only on the investment part of a loan · repairs right after purchase are capital, not deductions · travel to residential rentals is not deductible · borrowing costs over $100 are spread over 5 years · keep every invoice for 5 years.</p></div>');
  };

  // ---------------- RATES AND RULES ----------------
  A.routes['inv/rates'] = function () {
    var c = ctx(), T = c.T, q = A.S.ratesCalc = A.S.ratesCalc || { state: 'NSW', price: 800000, owner: 'Individual', land: 1200000 };
    var duty = C.stampDuty(q.state, C.num(q.price), T), land = q.state === 'ACT' ? C.landTax('ACT', q.owner, C.num(q.land), T, c.s) : C.landTax(q.state, q.owner, C.num(q.land), T, c.s);
    var tbl = function (rows) { var by = {}; rows.forEach(function (r) { var k = r.state + (r.type && r.type !== 'All' ? ' · ' + r.type : ''); (by[k] = by[k] || []).push(r); }); return Object.keys(by).map(function (k) { return '<div class="ratebox"><h4>' + k + '</h4><table class="tbl mini"><thead><tr><th>From</th><th>Base</th><th>Rate</th></tr></thead><tbody>' + by[k].map(function (r) { return '<tr><td>' + $(r.from) + '</td><td>' + $(r.base) + '</td><td>' + P(r.rate, 4) + '</td></tr>'; }).join('') + '</tbody></table>' + (by[k][0].note ? '<small class="muted">' + esc(by[k][0].note) + '</small>' : '') + '</div>'; }).join(''); };
    return shell('rates', head('Rates & rules', 'The tables every automatic tax figure uses: tax = base + rate × (value − from), using the highest “from” at or below the value. Checked against official state and ATO sources on 19 Dec 2026. States change these every 1 July.') +
      '<div class="grid2"><div class="card"><h3>Stamp duty calculator</h3><div class="fields">' + f('State', 'ratesCalc.state', { kind: 'select', options: PW.STATES }) + f('Price', 'ratesCalc.price') + '</div><div class="bigout">' + $(duty) + '</div><p class="muted small">Investor / general rates. Excludes foreign-buyer surcharges and first-home concessions.</p></div>' +
      '<div class="card"><h3>Land tax calculator</h3><div class="fields">' + f('Owner type', 'ratesCalc.owner', { kind: 'select', options: ['Individual', 'Trust', 'Company'] }) + f('Combined land value in ' + esc(q.state), 'ratesCalc.land') + '</div><div class="bigout">' + $(land) + ' <small>a year</small></div><p class="muted small">Uses the state you picked on the left. WA includes the metro improvement tax if it’s switched on in Settings.</p></div></div>' +
      A.section('r-duty', 'Stamp duty (transfer duty) — investor / general rates', '<div class="rategrid">' + tbl(T.duty) + '</div><p class="muted small">NT below $525,000: duty = 0.06571441 × V² + 15 × V, where V = value ÷ 1,000.</p>') +
      A.section('r-land', 'Land tax — by owner type', '<div class="rategrid">' + tbl(T.land) + '</div><p class="muted small">Individual covers owners A, B, joint owners and SMSFs, except that Queensland taxes SMSFs on the trust scale. Where a state has no trust or company scale, individual rates are used.</p>') +
      A.section('r-inc', 'Income tax 2026-27 — resident individuals', '<table class="tbl mini"><thead><tr><th>Income over</th><th>Marginal rate</th></tr></thead><tbody>' + T.income.map(function (r) { return '<tr><td>' + $(r.from) + '</td><td>' + P(r.rate) + '</td></tr>'; }).join('') + '</tbody></table><p class="muted small">Medicare levy (Settings) is added on top. Low-income phase-ins not modelled.</p>') +
      A.section('r-src', 'Sources', '<ul class="small"><li>NSW: revenue.nsw.gov.au</li><li>VIC: sro.vic.gov.au</li><li>QLD: qro.qld.gov.au</li><li>WA: wa.gov.au (Dept of Treasury and Finance)</li><li>SA: revenuesa.sa.gov.au</li><li>TAS: sro.tas.gov.au</li><li>ACT: legislation.act.gov.au (DI2026-155; Land Tax Determination 2026)</li><li>NT: treasury.nt.gov.au</li><li>Income tax: ato.gov.au</li></ul><p class="muted small">Not covered: foreign surcharges, first-home concessions, absentee owners. To update the tables, edit <code>js/tables.js</code>.</p>'));
  };

  A.routes.inv = A.routes['inv/start'];
})();
