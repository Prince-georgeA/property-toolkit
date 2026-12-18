/* Home page and the Buy-or-rent calculator. */
(function () {
  var PW = window.PW, A = PW.app, C = PW.calc;
  var f = A.field, esc = A.esc;

  A.routes.home = function () {
    var b = C.buyRent(A.S.buyRent, A.T);
    var today = A.today(), pf = C.portfolio(A.S, today, A.T), t = pf.totals;
    return '<section class="hero"><h1>Property toolkit</h1><p>Two calculators from your spreadsheets, rebuilt as an app. Everything you type is saved as you go.</p></section>' +
      '<div class="tiles">' +
      '<a class="tile" href="#/buy-rent"><span class="tile-ico">⚖️</span><h2>Buy or rent?</h2><p>Compare buying a home in Australia with renting and investing the difference.</p>' +
      '<div class="tile-res"><span class="badge ' + (b.decision === 'BUY' ? 'good' : 'info') + '">' + (b.decision === 'BUY' ? 'Buy' : 'Rent') + ' comes out ahead</span> <small>with your current inputs over ' + b.years + ' years</small></div></a>' +
      '<a class="tile" href="#/inv/start"><span class="tile-ico">🏘️</span><h2>Property investment tracker</h2><p>Score markets, analyse deals, track your portfolio, loans, cashflow and tax (Australia).</p>' +
      '<div class="tile-res"><small>' + t.n + ' propert' + (t.n === 1 ? 'y' : 'ies') + ' · equity ' + A.short(t.equity) + ' · after tax ' + A.money(t.cfatM) + '/month</small></div></a>' +
      '</div>' +
      '<div class="note"><b>Your figures follow you.</b> They save in this browser straight away. <a href="#/account">Sign in to save online</a> and they’ll be there on your phone and other computers too, visible only to you.</div>';
  };

  A.routes['buy-rent'] = function () {
    var B = A.S.buyRent, b = C.buyRent(B, A.T), m = function (v) { return A.money(Math.round(v)); }, sh = function (v) { return A.short(v); }, P = A.pct;
    var win = b.decision === 'BUY', gap = Math.abs(b.diff), close = gap < 0.03 * C.num(B.price), end = b.end, first = B.buyer === 'first', yrs = b.years + ' year' + (b.years === 1 ? '' : 's');
    var q = function (k, label, o) { return f(label, 'buyRent.' + k, o); }, labels = b.rows.map(function (r) { return String(r.y); });
    var note = { NSW: first ? 'No duty to $800,000, then a sliding concession to $1 million (estimated).' : '', VIC: first ? 'No duty to $600,000, then a sliding concession to $750,000.' : 'Homes under $550,000 may pay a little less.', QLD: first ? 'New homes: no duty. Established: none to $700,000, part to $800,000. Citizens and permanent residents only.' : 'Home concession included. Citizens and permanent residents only.',
      WA: first ? 'No duty to $600,000, then a lower rate to $800,000.' : '', SA: first ? 'No duty on new homes only. Established homes pay full duty.' : '', TAS: first ? 'The first-home exemption ended on 30 June 2026.' : '', ACT: first ? 'No duty for eligible first-home buyers.' : 'Owner-occupier rate. You may pay nothing under the Home Buyer Concession Scheme, so check if you qualify.', NT: 'Check Territory grants for new homes.' }[B.state] || '';
    var table = b.rows.map(function (r) { return '<tr><td>' + r.y + '</td><td>' + m(r.rentM) + '</td><td>' + m(r.ownM) + '</td><td>' + m(r.value) + '</td><td>' + m(r.loan) + '</td><td>' + m(r.buy) + '</td><td>' + m(r.rent) + '</td><td class="' + A.sign(r.buy - r.rent) + '">' + m(r.buy - r.rent) + '</td></tr>'; }).join('');
    return '<div class="pagehead"><h1>Buy or rent?</h1><p>Two people spend the same cash every month. One buys; the other rents and invests the difference. Who has more at the end?</p></div>' +
      '<div class="verdict ' + (close ? 'warn' : win ? 'good' : 'info') + '"><div><small>After ' + yrs + '</small><strong>' + (close ? 'CLOSE CALL' : win ? 'BUY' : 'RENT') + '</strong></div><p>' + (win ? 'Buying' : 'Renting and investing') + ' leaves you <b>' + m(gap) + '</b> better off.' + (b.from && b.from > 1 ? ' Buying pulls ahead from <b>year ' + b.from + '</b>.' : !win ? ' Renting is ahead at the end of this period.' : '') +
      (b.tie !== null ? ' The two tie if home values grow <b>' + P(b.tie) + '</b> a year; you’ve assumed ' + P(C.num(B.growth)) + '.' : '') + '</p></div>' +
      '<div class="grid2">' +
      '<div class="card result-card"><h3>🔑 Buying</h3>' + A.stat('What you’d have', m(b.buy), { cls: A.sign(b.buy) }) +
      '<dl class="kv"><dt>Home value after ' + yrs + '</dt><dd class="pos">' + m(end.value) + '</dd><dt>Loan still owing</dt><dd class="neg">−' + m(end.loan) + '</dd><dt>Selling costs</dt><dd class="neg">−' + m(end.sell) + '</dd>' + (end.buyerInv > 0.5 ? '<dt>Savings invested when owning cost less than rent</dt><dd class="pos">' + m(end.buyerInv) + '</dd>' : '') + '</dl></div>' +
      '<div class="card result-card"><h3>🏠 Renting</h3>' + A.stat('What you’d have', m(b.rent), { cls: A.sign(b.rent) }) +
      '<dl class="kv"><dt>Invested at the start instead of buying</dt><dd>' + m(Math.max(0, b.upfront)) + '</dd><dt>Plus the monthly difference, with returns</dt><dd class="pos">' + m(b.rent - Math.max(0, b.upfront)) + '</dd><dt>Rent paid along the way</dt><dd>' + m(b.totals.rent) + '</dd></dl></div>' +
      '</div>' +
      '<div class="stats">' + A.stat('Cash needed to buy', m(b.upfront)) + A.stat('Owning, per month now', m(b.ownM), { sub: 'Repayment ' + m(b.repay) + ' + running costs ' + m(b.runningM) }) + A.stat('Renting, per month now', m(b.rentM)) + A.stat('Rent as a share of price', P(b.grossYield, 2), { sub: 'National average 3.99% (Cotality, Nov 2026)' }) + '</div>' +
      '<div class="card"><h3>What you’d have, year by year</h3>' + A.lineChart({ labels: labels, series: [{ name: 'Buying', values: b.rows.map(function (r) { return r.buy; }), cls: 0 }, { name: 'Renting + investing', values: b.rows.map(function (r) { return r.rent; }), cls: 1 }], fmt: sh, title: 'Wealth by year' }) + '</div>' +
      '<div class="grid2 forms">' +
      '<div class="card"><h3>The home</h3><div class="fields">' +
      q('price', 'Home price') + q('state', 'State', { kind: 'select', options: PW.STATES }) + q('buyer', 'Buyer', { kind: 'select', options: [{ v: 'first', l: 'First-home buyer' }, { v: 'home', l: 'Owned a home before' }] }) + q('newHome', 'Newly built home?', { kind: 'yesno' }) +
      q('period', 'How long you’d stay', { kind: 'num', suffix: 'years' }) + q('growth', 'Home value growth a year', { kind: 'pct', help: 'Values can fall for years. Try 0–2% as well.' }) + '</div></div>' +
      '<div class="card"><h3>Cash up front</h3><div class="fields">' +
      q('depositPct', 'Deposit', { kind: 'pct', help: m(b.deposit) }) + q('duty', 'Stamp duty', { def: Math.round(b.dutyAuto), help: note }) + q('buyCosts', 'Conveyancing, inspections and fees') + q('grant', 'First-home grant', { help: 'Usually new homes only. Enter it if you qualify.' }) + '</div></div>' +
      '<div class="card"><h3>The loan</h3><div class="fields">' +
      q('rate', 'Interest rate', { kind: 'pct', help: 'Interest on your own home isn’t tax-deductible.' }) + q('term', 'Loan length', { kind: 'num', suffix: 'years' }) + (first ? q('scheme', 'Using the 5% Deposit Scheme?', { kind: 'yesno', help: 'No LMI if you’re accepted. Check the price cap for your area.' }) : '') +
      q('lmi', 'Lenders mortgage insurance', { def: Math.round(b.lmiAuto), help: 'Added to the loan when the deposit is under 20%. Rough estimate: get a lender’s quote.' }) + A.out('Loan', m(b.loan)) + A.out('Repayment per month', m(b.repay)) + '</div></div>' +
      '<div class="card"><h3>Costs of owning (a year)</h3><div class="fields">' +
      q('council', 'Council rates') + q('water', 'Water and sewer service charges') + q('insurance', 'Home insurance') + q('strata', 'Strata levies', { help: 'Units and most townhouses. Often covers building insurance.' }) + q('maintPct', 'Maintenance (% of price)', { kind: 'pct' }) + q('costInc', 'Cost increase a year', { kind: 'pct' }) + q('sellPct', 'Selling costs (% of sale price)', { kind: 'pct', help: 'Set to 0% if you’d never sell.' }) + '</div></div>' +
      '<div class="card"><h3>Renting instead</h3><div class="fields">' +
      q('rent', 'Weekly rent for a similar home') + q('rentInc', 'Rent increase a year', { kind: 'pct' }) + q('invReturn', 'Investment return a year, after tax and fees', { kind: 'pct', help: 'Be realistic: investment returns are taxed, but your own home’s growth usually isn’t.' }) + '</div></div>' +
      '</div>' +
      A.section('br-table', 'Year-by-year workings', '<div class="tablewrap" data-scroll="br"><table class="tbl"><thead><tr><th>Year</th><th>Rent / month</th><th>Owning / month</th><th>Home value</th><th>Loan owing</th><th>Buyer has</th><th>Renter has</th><th>Buying ahead by</th></tr></thead><tbody>' + table + '</tbody></table></div>') +
      A.section('br-how', 'How this works', '<ol><li>The buyer pays the deposit, stamp duty and fees. The renter invests that same cash on day one.</li><li>Each month, whoever pays less for housing invests the difference.</li><li>At the end, the buyer sells, pays off the loan and keeps the rest. The renter keeps the investments.</li></ol><p><b>Not included:</b> moving costs, renovations, rate changes, and the value of not having to move. Assumes your home is exempt from capital gains tax. Duty concessions were checked on 19 December 2026 and have eligibility rules, so confirm them with your state revenue office.</p><p class="muted">Started from the “Buy or rent” sheet by Ankur Warikoo and rebuilt for Australia. Planning estimates, not financial advice.</p>');
  };
})();
