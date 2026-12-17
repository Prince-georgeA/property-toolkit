/* Home page and the Buy-or-rent calculator. */
(function () {
  var PW = window.PW, A = PW.app, C = PW.calc;
  var f = A.field, esc = A.esc;

  A.routes.home = function () {
    var b = C.buyRent(A.S.buyRent), cur = A.S.buyRent.currency;
    var today = A.today(), pf = C.portfolio(A.S, today, A.T), t = pf.totals;
    return '<section class="hero"><h1>Property toolkit</h1><p>Two calculators from your spreadsheets, rebuilt as an app. Everything you type is saved in this browser only.</p></section>' +
      '<div class="tiles">' +
      '<a class="tile" href="#/buy-rent"><span class="tile-ico">⚖️</span><h2>Buy or rent?</h2><p>Compare buying a home with renting and investing the difference.</p>' +
      '<div class="tile-res"><span class="badge ' + (b.decision === 'BUY' ? 'good' : 'info') + '">' + (b.decision === 'BUY' ? 'Buy' : 'Rent') + ' comes out ahead</span> <small>with your current inputs over ' + b.years + ' years</small></div></a>' +
      '<a class="tile" href="#/inv/start"><span class="tile-ico">🏘️</span><h2>Property investment tracker</h2><p>Score markets, analyse deals, track your portfolio, loans, cashflow and tax (Australia).</p>' +
      '<div class="tile-res"><small>' + t.n + ' propert' + (t.n === 1 ? 'y' : 'ies') + ' · equity ' + A.short(t.equity) + ' · after tax ' + A.money(t.cfatM) + '/month</small></div></a>' +
      '</div>' +
      '<div class="note"><b>Your data stays with you.</b> Nothing is sent anywhere. To use the same figures on another device, choose <i>Your data → Download a backup</i>, then <i>Restore a backup</i> on the other device.</div>';
  };

  A.routes['buy-rent'] = function () {
    var B = A.S.buyRent, cur = B.currency || '₹', b = C.buyRent(B);
    var m = function (v) { return A.money(v, { cur: cur }); }, sh = function (v) { return A.short(v, cur); };
    var diff = Math.abs(b.rentBenefit - b.buyBenefit), win = b.decision;
    var by = [], rentS = [], buyS = [], labels = [];
    for (var n = 1; n <= b.years; n++) { var x = n === b.years ? b : C.buyRent(B, n); labels.push(String(n)); rentS.push(x.rentBenefit); buyS.push(x.buyBenefit); }
    var cross = null; for (var i = 0; i < rentS.length; i++) if (buyS[i] >= rentS[i]) { cross = i + 1; break; }
    var cf = function (k, label, o) { o = o || {}; o.cur = cur; return f(label, 'buyRent.' + k, o); };
    var yearly = [];
    for (var y = 0; y < b.years; y++) {
      var r = b.table[y * 12 + 11];
      yearly.push('<tr><td>' + (y + 1) + '</td><td>' + m(r.rent) + '</td><td>' + m(r.cumRent) + '</td><td>' + m(r.emi) + '</td><td>' + m(r.cumInt) + '</td><td>' + m(r.maint) + '</td><td>' + m(r.cumMaint) + '</td><td>' + m(r.save) + '</td><td>' + m(r.cumFV) + '</td></tr>');
    }
    return '<div class="pagehead"><h1>Buy or rent?</h1><p>Should you buy a home, or rent and invest what you would have put into it? Change any white box; results update as you type.</p></div>' +
      '<div class="verdict ' + (win === 'BUY' ? 'good' : 'info') + '"><div><small>Over ' + b.years + ' years, you should</small><strong>' + (win === 'BUY' ? 'BUY' : 'RENT') + '</strong></div><p>' + (win === 'BUY' ? 'Buying' : 'Renting and investing') + ' comes out ahead by <b>' + m(diff) + '</b> (' + sh(diff) + ').' +
      (cross ? ' Buying starts to win if you stay <b>' + cross + '+ years</b>.' : ' Within this period, renting stays ahead every year.') + '</p></div>' +
      '<div class="grid2">' +
      '<div class="card result-card"><h3>🏠 Renting</h3>' + A.stat('Net benefit of renting', m(b.rentBenefit), { cls: A.sign(b.rentBenefit) }) +
      '<dl class="kv"><dt>Total rent paid</dt><dd class="neg">−' + m(b.totalRent) + '</dd><dt>Upfront amount invested, grown</dt><dd class="pos">+' + m(b.fvUpfront) + '</dd><dt>Monthly savings invested, grown</dt><dd class="pos">+' + m(b.fvMonthly) + '</dd></dl></div>' +
      '<div class="card result-card"><h3>🔑 Buying</h3>' + A.stat('Net benefit of buying', m(b.buyBenefit), { cls: A.sign(b.buyBenefit) }) +
      '<dl class="kv"><dt>Value of the property after ' + b.years + ' years</dt><dd class="pos">+' + m(b.propValue) + '</dd><dt>Price + registration</dt><dd class="neg">−' + m(B.price + b.regAmt) + '</dd><dt>Interest (after tax)</dt><dd class="neg">−' + m(b.totalInterest) + '</dd><dt>Maintenance</dt><dd class="neg">−' + m(b.totalMaint) + '</dd></dl></div>' +
      '</div>' +
      '<div class="card"><h3>If you stopped after a given number of years</h3>' + A.lineChart({ labels: labels, series: [{ name: 'Renting + investing', values: rentS, cls: 1 }, { name: 'Buying', values: buyS, cls: 0 }], fmt: sh, title: 'Net benefit by years' }) + '<p class="muted small">Each point runs the whole calculation again for that many years.</p></div>' +
      '<div class="grid2 forms">' +
      '<div class="card"><h3>Basics</h3><div class="fields">' +
      f('Currency', 'buyRent.currency', { kind: 'select', options: [{ v: '₹', l: '₹ Indian rupee' }, { v: '$', l: '$ Dollar' }, { v: '£', l: '£ Pound' }, { v: '€', l: '€ Euro' }] }) +
      f('How many years to compare', 'buyRent.period', { kind: 'num', suffix: 'years' }) + '</div></div>' +
      '<div class="card"><h3>Renting</h3><div class="fields">' +
      cf('rent', 'Monthly rent') + f('HRA tax benefit', 'buyRent.hra', { kind: 'pct', help: 'India’s house rent allowance saving. Set to 0% if it doesn’t apply to you.' }) +
      A.out('Effective monthly rent', m(b.effRent)) + A.out('Yearly rent you’ll pay', m(b.yearlyRent)) +
      f('Rent increase each year', 'buyRent.rentInc', { kind: 'pct' }) + f('Return you can earn investing', 'buyRent.invReturn', { kind: 'pct', help: 'Applied to the upfront amount and to the monthly difference between the EMI and your rent.' }) +
      A.out('Upfront amount you could invest', m(b.upfront)) + A.out('Extra you could invest monthly (first year)', m(Math.max(0, b.effEmi - b.effRent))) + '</div></div>' +
      '<div class="card"><h3>Buying</h3><div class="fields">' +
      cf('price', 'Cost of the property') + f('Registration', 'buyRent.regPct', { kind: 'pct' }) + A.out('Registration amount', m(b.regAmt)) +
      f('Down payment', 'buyRent.downPct', { kind: 'pct' }) + A.out('Down payment amount', m(b.downAmt)) + A.out('Loan amount', m(b.loan)) +
      f('Interest rate on the loan', 'buyRent.rate', { kind: 'pct' }) + f('Loan length', 'buyRent.term', { kind: 'num', suffix: 'years' }) +
      A.out('EMI per month', m(b.emi)) + f('Your tax bracket', 'buyRent.taxBracket', { kind: 'pct', help: 'Simple assumption: interest is cut by your tax rate.' }) +
      A.out('Effective interest rate', A.pct(b.effRate)) + A.out('Effective EMI per month', m(b.effEmi)) + '</div></div>' +
      '<div class="card"><h3>Upkeep and growth</h3><div class="fields">' +
      f('Maintenance per year', 'buyRent.maintPct', { kind: 'pct', help: '% of the property cost. Usually about 0.5%.' }) + A.out('Maintenance per month (first year)', m(b.maintM)) +
      f('Maintenance increase each year', 'buyRent.maintInc', { kind: 'pct' }) + f('Property value growth each year', 'buyRent.growth', { kind: 'pct' }) + '</div></div>' +
      '</div>' +
      '<div class="card"><h3>Rental yield check</h3><p>Rental yield is a year’s rent as a share of what the home is worth. With yearly rent of <b>' + m(B.rent * 12) + '</b> and a rental yield of</p><div class="fields one">' + f('Rental yield', 'buyRent.yieldPct', { kind: 'pct' }) + '</div><p>that rent would let you live in a home worth about <b class="big">' + m(b.affordable) + '</b>. ' +
      (b.affordable < B.price ? 'That’s less than the ' + m(B.price) + ' home you’re thinking of buying, so renting gets you more home for the money.' : 'That’s at least the price of the home you’re thinking of buying.') + '</p></div>' +
      A.section('br-table', 'Year-by-year workings', '<div class="tablewrap" data-scroll="br"><table class="tbl"><thead><tr><th>Year</th><th>Monthly rent</th><th>Total rent</th><th>Effective EMI</th><th>Total interest</th><th>Monthly upkeep</th><th>Total upkeep</th><th>Monthly saving invested</th><th>Savings so far, grown to the final year</th></tr></thead><tbody>' + yearly.join('') + '</tbody></table></div><p class="muted small">Figures are for the last month of each year. Savings are only invested while the EMI is above the rent.</p>') +
      A.section('br-how', 'How this works', '<ol><li>When you rent, you pay monthly rent.</li><li>When you buy, you pay a down payment and registration up front, then interest to the bank, which is like rent.</li><li>So the fair comparison is: if you invested the down payment and the amount the EMI is above your rent, what would it grow to?</li><li>Owning costs maintenance every year.</li><li>The home also grows in value.</li></ol><p><b>Renting</b> = what your investments grow to, minus the rent you paid. <b>Buying</b> = what the home is worth at the end, minus what it cost (price, registration, interest and maintenance).</p><p class="muted">Based on the “Buy or rent” sheet by Ankur Warikoo, who notes he isn’t a financial adviser. Use it to think, not as a final answer.</p>');
  };
})();
