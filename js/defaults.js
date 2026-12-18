/* Default settings, categories and the workbook's own SAMPLE data (illustrative, not real people or properties). */
(function () {
  var PW = (window.PW = window.PW || {});

  PW.STATES = ['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'];
  PW.TYPES = ['House', 'Townhouse', 'Unit', 'Duplex', 'Villa'];
  PW.DD_STATUS = ['Pending', 'In progress', 'Complete', 'N/A'];

  PW.CATEGORIES = [
    ['Rent received', 'Income', 'Income', 'Assessable income'],
    ['Other rental income', 'Income', 'Income', 'Assessable income'],
    ['Loan interest', 'Expense', 'Interest', 'Deductible'],
    ['Council rates', 'Expense', 'Rates & water', 'Deductible'],
    ['Water rates', 'Expense', 'Rates & water', 'Deductible'],
    ['Landlord insurance', 'Expense', 'Insurance', 'Deductible'],
    ['Building insurance', 'Expense', 'Insurance', 'Deductible'],
    ['Property management fees', 'Expense', 'PM & letting', 'Deductible'],
    ['Letting & lease fees', 'Expense', 'PM & letting', 'Deductible'],
    ['Repairs & maintenance', 'Expense', 'Repairs', 'Deductible'],
    ['Strata / body corporate levies', 'Expense', 'Strata', 'Deductible (special levies for capital works may not be)'],
    ['Land tax', 'Expense', 'Land tax', 'Deductible'],
    ['Accountant / tax agent', 'Expense', 'Other deductible', 'Deductible'],
    ['Bank & loan fees', 'Expense', 'Other deductible', 'Deductible'],
    ['Pest, smoke alarm & compliance', 'Expense', 'Other deductible', 'Deductible'],
    ['Advertising for tenants', 'Expense', 'Other deductible', 'Deductible'],
    ['Gardening & cleaning', 'Expense', 'Other deductible', 'Deductible'],
    ['Capital improvement', 'Expense', 'Capital', 'Not deductible now — depreciate or capital works'],
    ['Initial repairs after purchase', 'Expense', 'Capital', 'Capital — adds to cost base'],
    ['Travel to property', 'Expense', 'Not deductible', 'Not deductible for residential rentals (since 1 Jul 2017)'],
    ['Other expense', 'Expense', 'Other deductible', 'Check with your accountant']
  ].map(function (r) { return { name: r[0], type: r[1], group: r[2], treatment: r[3] }; });

  PW.defaultSettings = function () {
    return {
      ownerAName: 'Alex', ownerAIncome: 150000, medicare: 0.02, ownerBName: 'Sam', ownerBIncome: 85000, topUp: 1500, bufferMonths: 3,
      jointShareA: 0.5, trustRate: 0.32, companyRate: 0.30, smsfRate: 0.15,
      rate: 0.073, lvr: 0.80, ioYears: 5, term: 30,
      vacancy: 0.05, pmFee: 0.085, lettingWeeks: 1.5, tenancyYears: 2,
      maintPct: 0.01, capexPct: 0.0035, buildingIns: 650, accountant: 800, bankFees: 200, otherAnnual: 300, mrit: true,
      solicitor: 2200, buildingPest: 750, strataReport: 400, loanFee: 600, valuation: 600, titleIns: 300, depSched: 700, otherPurchase: 500,
      constructionShare: 0.70, plantPct: 0.01,
      living: 4500, otherDebts: 600, cardLimits: 10000, serviceBuffer: 0.03, rentShare: 0.80, dtiLimit: 6, otherSavings: 20000,
      growthCons: 0.04, growthMod: 0.06, rentGrowth: 0.035, costInflation: 0.03, cpi: 0.025, sellingCosts: 0.025, altReturn: 0.05,
      minGross: 0.045, minNet: 0.03, maxLvr: 0.80, minCoverage: 0.5,
      warnDays: 90,
      landShare: { House: 0.5, Townhouse: 0.3, Unit: 0.15, Duplex: 0.45, Villa: 0.35 }
    };
  };

  PW.defaultBuyRent = function () {
    return { state: 'NSW', buyer: 'first', newHome: false, scheme: false, period: 10,
      price: 870000, depositPct: 0.20, duty: null, lmi: null, buyCosts: 3500, grant: 0, rate: 0.065, term: 30,
      council: 2000, water: 900, insurance: 2000, strata: 0, maintPct: 0.01, costInc: 0.03, growth: 0.04, sellPct: 0.025,
      rent: 665, rentInc: 0.035, invReturn: 0.05 };
  };

  function blankDeal() {
    return { address: '', state: '', type: 'House', built: '', beds: '', entity: 'Owner A', jointShare: null, contractDate: '', newBuild: false, market: '', price: null,
      sd: null, solicitor: null, bp: null, strata: null, loanFee: null, valuation: null, title: null, depSched: null, lmi: 0, repairs: 0, other: null,
      lvr: null, rate: null, loanType: 'IO', ioYears: null, term: null,
      rentMain: null, rentGranny: 0, rentOther: 0, vacancy: null, pmPct: null, landValue: null, existingLand: null,
      council: null, water: null, landlordIns: null, buildingIns: null, strataLevies: 0, maint: null, capex: null,
      accountant: null, bank: null, otherCosts: null, depreciation: null };
  }
  PW.blankDeal = blankDeal;
  function deal(o) { var d = blankDeal(); Object.keys(o).forEach(function (k) { d[k] = o[k]; }); return d; }

  PW.blankState = function () {
    var deals = []; for (var i = 0; i < 5; i++) deals.push(blankDeal());
    var dd = []; for (var j = 0; j < 5; j++) dd.push({ status: {}, notes: {} });
    return {
      version: 3, sample: false,
      buyRent: PW.defaultBuyRent(),
      settings: PW.defaultSettings(),
      markets: [], scores: [], deals: deals,
      proj: { deal: 1, scenario: 'Moderate', custom: 0.05 },
      dd: dd, ddHighlight: 1,
      props: [], actions: [], loans: [], borrow: { testDeal: 1 }, stress: { rise: 0.02, vacMonths: 4, ioSwitch: true },
      history: [], log: [], taxFY: ''
    };
  };

  PW.sampleState = function () {
    var s = PW.blankState();
    s.sample = true;
    var SRC = PW.SRC;
    var names = ['SAMPLE — Brisbane outer north', 'SAMPLE — Perth middle ring', 'SAMPLE — Adelaide north', 'SAMPLE — Melbourne south-east', 'SAMPLE — Sydney west'];
    var sts = ['QLD', 'WA', 'SA', 'VIC', 'NSW'];
    s.markets = names.map(function (n, i) { return { name: n, state: sts[i] }; });
    s.scores = SRC.scores.map(function (r) { return { date: r.date, market: r.market, p: r.p.slice(), notes: r.notes }; });
    s.deals[0] = deal({ address: '123 Sample St, Brisbane QLD', state: 'QLD', type: 'House', built: 2008, beds: '4 bed / 2 bath', entity: 'Owner A', market: names[0], price: 550000, repairs: 8000, rentMain: 500, council: 1800, water: 900, landlordIns: 1800, strataLevies: 0 });
    s.deals[1] = deal({ address: '45 Park Rd, Perth WA', state: 'WA', type: 'Unit', built: 2015, beds: '2 bed / 1 bath', entity: 'Joint (A & B)', jointShare: 0.5, market: names[1], price: 380000, repairs: 3000, rentMain: 380, council: 800, water: 600, landlordIns: 1400, strataLevies: 2400 });
    s.deals[2] = deal({ address: '8 River Ave, Adelaide SA', state: 'SA', type: 'House', built: 2010, beds: '3 bed / 2 bath', entity: 'Family trust', market: names[2], price: 450000, repairs: 5000, rentMain: 420, council: 1400, water: 800, landlordIns: 1600, strataLevies: 0 });
    s.props = [
      { id: 'p1', address: '123 Main Street, Brisbane QLD 4000', state: 'QLD', type: 'House', owner: 'Owner A', share: null, purchaseDate: '2022-03-15', contractDate: '2022-02-01', price: 550000, value: 622000, councilLand: null, loanBalance: 440000, rate: 0.073, loanType: 'IO', ioEnds: '2027-03-15', rent: 600, leaseEnds: '2027-03-01', insRenews: '2027-03-15', holding: 9800, dep: 6500, purchCosts: 31000, capWorks: 7000, mrShare: null, cashIn: 141000, cfBefore: -30000 },
      { id: 'p2', address: '45 Park Road, Perth WA 6000', state: 'WA', type: 'House', owner: 'Joint (A & B)', share: 0.5, purchaseDate: '2021-08-10', contractDate: '2021-06-28', price: 480000, value: 561000, councilLand: null, loanBalance: 384000, rate: 0.0725, loanType: 'IO', ioEnds: '2027-02-10', rent: 505, leaseEnds: '2027-02-15', insRenews: '2027-08-10', holding: 8200, dep: 4200, purchCosts: 20000, capWorks: 5000, mrShare: null, cashIn: 116000, cfBefore: -40000 },
      { id: 'p3', address: '8 River Avenue, Adelaide SA 5000', state: 'SA', type: 'House', owner: 'Owner B', share: null, purchaseDate: '2023-01-20', contractDate: '2022-12-05', price: 420000, value: 468000, councilLand: 230000, loanBalance: 336000, rate: 0.0735, loanType: 'PI', ioEnds: '', rent: 440, leaseEnds: '2027-07-20', insRenews: '2027-01-20', holding: 7600, dep: 5100, purchCosts: 27000, capWorks: 4000, mrShare: null, cashIn: 111000, cfBefore: -18000 }
    ];
    s.loans = [
      { lender: 'Home lender', prop: 'home', purpose: 'Home', deductible: 0, balance: 520000, limit: 520000, offset: 35000, rate: 0.064, ioPi: 'PI', fixedVar: 'Variable', fixedEnds: '', ioEnds: '', yearsLeft: 24 },
      { lender: 'Big Bank (split 1)', prop: 'p1', purpose: 'Investment', deductible: 1, balance: 300000, limit: 300000, offset: 10000, rate: 0.073, ioPi: 'IO', fixedVar: 'Variable', fixedEnds: '', ioEnds: '2027-03-15', yearsLeft: 25 },
      { lender: 'Big Bank (split 2)', prop: 'p1', purpose: 'Investment', deductible: 1, balance: 140000, limit: 140000, offset: 0, rate: 0.069, ioPi: 'IO', fixedVar: 'Fixed', fixedEnds: '2027-04-30', ioEnds: '2027-03-15', yearsLeft: 25 },
      { lender: 'Mutual Bank', prop: 'p2', purpose: 'Investment', deductible: 1, balance: 384000, limit: 384000, offset: 0, rate: 0.0725, ioPi: 'IO', fixedVar: 'Variable', fixedEnds: '', ioEnds: '2027-02-10', yearsLeft: 25 },
      { lender: 'Credit Union', prop: 'p3', purpose: 'Investment', deductible: 1, balance: 336000, limit: 336000, offset: 0, rate: 0.0735, ioPi: 'PI', fixedVar: 'Variable', fixedEnds: '', ioEnds: '', yearsLeft: 26 }
    ];
    s.actions = [
      { action: 'Contact PM about lease renewal — get 3 leased comparables first', prop: 'p2', raised: '2026-11-29', due: '2026-12-15', status: 'Pending', notes: 'Lease ends 15 Feb 2027' },
      { action: 'Ask broker about refinancing before IO period ends', prop: 'p2', raised: '2026-11-29', due: '2026-12-20', status: 'Pending', notes: 'IO ends 10 Feb 2027' }
    ];
    s.history = [
      ['2026-06-30', 3, 1618000, 1160000, 52000, 6610, -1130], ['2026-07-31', 3, 1624000, 1160000, 50500, 6610, -1160],
      ['2026-08-31', 3, 1630000, 1160000, 49000, 6650, -1150], ['2026-09-30', 3, 1638000, 1159000, 47800, 6650, -1210],
      ['2026-10-31', 3, 1645000, 1158500, 46200, 6695, -1250]
    ].map(function (r) { return { date: r[0], n: r[1], value: r[2], loans: r[3], cash: r[4], rent: r[5], cfat: r[6], notes: 'SAMPLE' }; });
    var ids = { '123 Main Street, Brisbane QLD 4000': 'p1', '45 Park Road, Perth WA 6000': 'p2', '8 River Avenue, Adelaide SA 5000': 'p3' };
    s.log = SRC.log.map(function (e) { return { date: e.date, prop: ids[e.prop] || '', cat: e.cat, amount: e.amount, desc: e.desc, party: e.party, ref: e.ref }; });
    return s;
  };
})();
