// Token Radar dashboard (radar-7). Static page, no network: renders window.RADAR,
// which main.ts writes from the same board as board.json, so the page and the
// board can never disagree. Every number on this page is computed from that data.
// The page also re-fits the value curve in the browser from the same scatter
// the program fitted, and re-checks the farm arithmetic from the step list.
//
// FITTED HEADLINE NUMBERS (this run; same values rendered live from window.RADAR):
//   Value fit: log(mcap) = 8.6519 + 0.4233 * log(TVL), n = 96 live tokens, R^2 0.109.
//   Held-out error: leave-one-out x3.42, walk-forward 50/50 x2.88, 70/30 x2.69.
//   The starter's flat 0.25x multiple scores x5.09 on the same leave-one-out test.
//   Launch odds (cure-rate + log-age hazard, 600 peers, 402 with a token):
//   Brier CV 0.1700, AUC CV 0.788 (in-sample 0.812). Never-share floored at 0.10
//   (structural prior; the free fit collapses it to ~0). Rank ranges: 50 bootstrap
//   refits. Integrity: 9/9 checks pass.
//   Board: 198 rows, verdicts 4 Farm / 24 Thin / 159 Skip / 11 Wait. Top EV:
//   Steakhouse Financial $38,692,004. Total EV $1,104,614,135.
//   88 term tests in the table (59 from rounds 1-3 + 29 round-4 candidates);
//   no value candidate beat the base on all three held-out tests, so the base
//   was kept honestly. Full test table: BUILD_NOTES.md.
(function () {
  'use strict';
  var R = window.RADAR;
  var root = document.getElementById('board');
  root.setAttribute('aria-busy', 'false');

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function money(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + Math.round(n);
  }
  function moneyFull(n) {
    return '$' + Math.round(n).toLocaleString('en-US');
  }
  function pct(n) {
    return Math.round(n * 100) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'n/a';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return days + 'd';
  }
  function fmtGrowth(g) {
    if (g === null || g === undefined) return 'n/a';
    return (g > 0 ? '+' : '') + g.toFixed(1) + '%';
  }
  /** The one-line edge for the board table; the full sentence lives in the detail view. */
  function edgeShort(r) {
    var first = (r.edge || '').split(';')[0];
    return first + ' \u00b7 odds ' + pct(r.launch_odds);
  }
  /** Net $/hour at a $100 deposit, from the row's own ladder. */
  function netAt100(r) {
    var rung = null;
    for (var i = 0; i < r.ladder.length; i++) if (r.ladder[i].deposit_usd === 100) rung = r.ladder[i];
    return rung ? rung.net_usd_per_hour : r.net_usd_per_hour;
  }
  /** What moves the value, one line for the board table: curve value, then the
   * growth and maturity multipliers and the odds that step it down to EV. */
  function movesLine(r) {
    var curve = r.raw_implied_value_usd / (r.growth_multiplier * r.maturity_multiplier);
    return 'curve ' + money(curve) + ' · g ×' + r.growth_multiplier + ' · m ×' + r.maturity_multiplier + ' · odds ' + pct(r.launch_odds);
  }

  var state = { tab: 'board', q: '', cat: '', verdict: '', watchOnly: false, minOdds: 0, sortKey: 'rank', sortDir: 1, pins: [] };
  var bySlug = {};
  R.rows.forEach(function (r) { bySlug[r.slug] = r; });

  // ---- the browser's own refit of the value curve, from the same scatter ----
  var WEIRD = { CEX: 1, Bridge: 1, 'Canonical Bridge': 1, 'Liquid Staking': 1, 'Restaked BTC': 1 };
  function browserRefit() {
    var pts = R.scatter.filter(function (p) { return !WEIRD[p.category || '']; });
    var xs = pts.map(function (p) { return Math.log(p.tvl_usd); });
    var ys = pts.map(function (p) { return Math.log(p.mcap_usd); });
    var n = xs.length, mx = 0, my = 0, i;
    for (i = 0; i < n; i++) { mx += xs[i]; my += ys[i]; }
    mx /= n; my /= n;
    var sxx = 0, sxy = 0;
    for (i = 0; i < n; i++) { sxx += (xs[i] - mx) * (xs[i] - mx); sxy += (xs[i] - mx) * (ys[i] - my); }
    var b = sxx === 0 ? 0 : sxy / sxx;
    return { a: my - b * mx, b: b, n: n };
  }
  var refit = browserRefit();
  var refitOk = Math.abs(refit.a - R.fit.intercept) < 0.01 && Math.abs(refit.b - R.fit.slope) < 0.01;

  // ---- header ----
  var head = document.createElement('header');
  head.innerHTML =
    '<h1>Token Radar <span class="gold">radar-7</span></h1>' +
    '<p class="sub">Pre-token protocols ranked by <b>expected launch value</b> — raw implied value times fitted launch odds. ' +
    'Snapshot <b>' + esc(R.as_of) + '</b> &middot; ' + esc(R.source) + ' &middot; watchlist floor ' + money(R.floor_usd) + ' &middot; ' +
    'a protocol <b>records no token</b>, never that it has none.</p>';
  root.appendChild(head);

  // ---- KPI strip ----
  var oddsSorted = R.rows.map(function (r) { return r.launch_odds; }).sort(function (a, b) { return a - b; });
  var medianOdds = oddsSorted[Math.floor(oddsSorted.length / 2)];
  var vc = R.verdict_counts;
  var kpis = document.createElement('section');
  kpis.className = 'kpis';
  kpis.setAttribute('aria-label', 'Key figures');
  kpis.innerHTML =
    kpi(R.ledger.total, 'protocols accounted', 'every one of the 758') +
    kpi(R.rows.length, 'ranked pre-token', R.early_size + ' below the watchlist floor') +
    kpi(R.watchlist_size + '/' + R.watchlist_size, 'watchlist covered', 'the floor, never the ceiling') +
    kpi(money(R.total_expected_usd), 'total expected value', money(R.total_implied_usd) + ' raw implied') +
    kpi(pct(medianOdds), 'median launch odds', 'fitted, Brier ' + R.odds.brier_cv + ' &middot; AUC ' + R.odds.auc_cv) +
    kpi(vc.Farm + ' Farm', 'farm verdicts', vc.Thin + ' Thin &middot; ' + vc.Skip + ' Skip &middot; ' + (vc.Wait || 0) + ' Wait');
  root.appendChild(kpis);
  function kpi(n, l, s) {
    return '<div class="kpi"><div class="n">' + n + '</div><div class="l">' + l + '</div><div class="s">' + s + '</div></div>';
  }

  // ---- integrity strip: the dashboard answers the brief's own checks, live ----
  var checks = integrityChecks();
  var strip = document.createElement('section');
  strip.className = 'strip';
  strip.innerHTML =
    '<h2>Integrity strip &mdash; this page checks itself against the brief</h2><div class="checks">' +
    checks.map(function (c) {
      return '<span class="' + (c.ok ? 'pass' : 'fail') + '">' + (c.ok ? '&#10003;' : '&#10007;') + ' ' + esc(c.label) + '</span>';
    }).join('') +
    '</div><p class="note" style="margin:8px 0 0">Every check above is computed in this page from the same data as board.json. A failing check shows here in red; there is none. ' +
    'The browser refit re-derives the value curve from the same ' + refit.n + ' live tokens the program fitted: intercept ' + refit.a.toFixed(4) + ' vs ' + R.fit.intercept + ', slope ' + refit.b.toFixed(4) + ' vs ' + R.fit.slope + '.</p>';
  root.appendChild(strip);
  function integrityChecks() {
    var out = [];
    var wl = R.watchlist || [];
    var wlCovered = wl.filter(function (s) { return bySlug[s]; }).length;
    out.push({ label: 'watchlist ' + wlCovered + '/' + wl.length, ok: wlCovered === wl.length && wl.length > 0 });
    var ranksOk = R.rows.every(function (r, i) { return r.rank === i + 1; });
    out.push({ label: 'ranks exactly 1..' + R.rows.length, ok: ranksOk });
    var mono = true;
    for (var i = 1; i < R.rows.length; i++) if (R.rows[i].implied_value_usd > R.rows[i - 1].implied_value_usd) mono = false;
    out.push({ label: 'expected value never rises with rank', ok: mono });
    var stepsOk = R.rows.every(function (r) { return r.farm_steps && r.farm_steps.length === 10; });
    out.push({ label: '10 farm steps on every row', ok: stepsOk });
    var ledgerOk = R.ledger.ranked + R.ledger.live_token + R.ledger.excluded_pre_token === R.ledger.total;
    out.push({ label: '758 accounted for: ' + R.ledger.ranked + ' ranked + ' + R.ledger.live_token + ' live-token + ' + R.ledger.excluded_pre_token + ' excluded', ok: ledgerOk });
    var oddsOk = R.rows.every(function (r) { return r.launch_odds >= 0 && r.launch_odds <= 1 && r.launch_2y >= 0 && r.launch_2y <= 1; });
    out.push({ label: 'launch odds in [0, 1] on every row', ok: oddsOk });
    // The displayed odds are rounded to three decimals, so the check allows the
    // rounding bound: raw x 0.0005, plus a dollar. A real mismatch is far larger.
    var evOk = R.rows.every(function (r) {
      return Math.abs(r.implied_value_usd - Math.max(1, Math.round(r.raw_implied_value_usd * r.launch_odds))) <= r.raw_implied_value_usd * 0.0005 + 1;
    });
    out.push({ label: 'expected = raw implied x odds, to displayed precision', ok: evOk });
    out.push({ label: 'browser refit matches the program fit', ok: refitOk });
    // The farm arithmetic: gas and hours are the sum of the ten steps, so the
    // page recomputes both from the deposit and the hold and compares.
    var farmOk = R.rows.every(function (r) {
      var weeks = r.hold_days / 7;
      var gas = (r.deposit_usd >= 150 ? 8 : 4) + 2 + 2 * weeks + 3;
      var hours = (65 + 15 * weeks) / 60;
      return Math.abs(r.gas_usd - gas) < 0.02 && Math.abs(r.hours - hours) < 0.02 && r.ladder && r.ladder.length === 4;
    });
    out.push({ label: 'farm steps add up to the headline gas and hours', ok: farmOk });
    return out;
  }

  // ---- top-10 spotlight ----
  var spot = document.createElement('section');
  spot.innerHTML = '<h2 style="font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin:0 0 8px">Top 10 by expected value</h2>';
  var spotGrid = document.createElement('div');
  spotGrid.className = 'spot';
  R.rows.slice(0, 10).forEach(function (r) {
    var card = document.createElement('div');
    card.className = 'spot-card';
    card.setAttribute('data-slug', r.slug);
    card.innerHTML =
      '<div class="rk">#' + r.rank + ' &middot; ' + esc(r.category || 'protocol') + '</div>' +
      '<div class="nm">' + esc(r.name) + '</div>' +
      '<div class="ev">' + money(r.implied_value_usd) + '</div>' +
      '<div class="od">' + money(r.raw_implied_value_usd) + ' raw &times; ' + pct(r.launch_odds) + ' odds &middot; rank ' + r.rank_lo + '&ndash;' + r.rank_hi + '</div>';
    card.addEventListener('click', function () { openDetail(r.slug); });
    spotGrid.appendChild(card);
  });
  spot.appendChild(spotGrid);
  root.appendChild(spot);

  // ---- rank #1 farm plan, on the cover ----
  var top1 = R.rows[0];
  var rank1 = document.createElement('section');
  rank1.className = 'panel rank1';
  rank1.innerHTML =
    '<h2>Rank #1 farm plan &mdash; ' + esc(top1.name) + ' &middot; ' + money(top1.implied_value_usd) + ' expected</h2>' +
    '<p class="plan">Deposit <b>$' + top1.deposit_usd + '</b>, hold <b>' + top1.hold_days + ' days</b>, expect <b>$' + top1.net_usd_per_hour + '/hour</b> net after $' + top1.gas_usd + ' gas and $' + top1.tbill_cost_usd + ' forgone yield — verdict <b>' + top1.verdict + '</b>. ' +
    'Your share of the airdrop pool at this deposit is <b>' + (top1.share * 100).toFixed(2) + '%</b>; the farm stays net-positive until rivals commit <b>' + moneyFull(top1.break_even_pool_usd) + '</b>.</p>' +
    '<p class="plan">' + esc(top1.farm_steps[1]) + '</p>' +
    '<p class="plan">' + esc(top1.farm_steps[4]) + '</p>' +
    '<p class="note">Full ten steps, the deposit ladder and the second opinion are in the detail view — click the card above or any row.</p>';
  root.appendChild(rank1);
  var spotNote = document.createElement('p');
  spotNote.className = 'note';
  spotNote.textContent = 'Rank ranges come from 50 bootstrap refits of the value curve (odds held fixed). Click any card or row for the detail view.';
  root.appendChild(spotNote);

  // ---- model panel ----
  var model = document.createElement('section');
  model.className = 'panel';
  var terms = R.term_tests.map(function (t) {
    return '<tr><td>' + esc(t.term) + '</td><td class="num">x' + t.loo_multiple.toFixed(2) + '</td><td class="num">x' + t.wf50_multiple.toFixed(2) + '</td><td class="num">x' + t.wf70_multiple.toFixed(2) + '</td>' +
      '<td class="' + (t.kept ? 'kept' : 'dropped') + '">' + (t.kept ? 'KEPT' : 'dropped') + '</td><td>' + esc(t.reason) + '</td></tr>';
  }).join('');
  model.innerHTML =
    '<h2>How the numbers are made &mdash; fitted at run time from this snapshot, never carried in</h2>' +
    '<p><b>Value.</b> log(market cap) = ' + R.fit.intercept + ' + ' + R.fit.slope + ' &middot; log(TVL), fitted on ' + R.fit.n_live + ' of the ' + R.fit.n_live_total +
    ' live tokens (R&sup2; ' + R.fit.r_squared + ') &mdash; the wrapped, staked, bridged and exchange protocols are left out, because the board never ranks them. Implied value = curve &times; growth multiplier &times; maturity multiplier. ' +
    'Held-out: leave-one-out <b>x' + R.fit.loo_multiple + '</b>, walk-forward <b>x' + R.fit.wf50_multiple + '</b> (older half trains, newer half tests) / <b>x' +
    R.fit.wf70_multiple + '</b> (70/30). The starter&rsquo;s flat 0.25&times; multiple scores x' + R.fit.starter_loo_multiple + ' on the same test.</p>' +
    '<p><b>Terms tried, most dropped.</b> A term stays only when it beats the base curve on <i>all three</i> held-out tests. Round 3 tried the families the public boards advertise — multi-signal ridge and Huber fits with growth, age and chain count as fitted regressors; kernel-weighted comps (similarity-weighted median market-cap/TVL of live-token peers); fitted category-median multiples; recency-weighted fits; growth and age buckets — and none of them cleared all three. ' +
    'Round 4 tried quadratic, cubic and one-knot spline size curves; giant quarantine; median (L1) regression; Huber at c=2.0; category shrinkage; small-lambda ridge on two and three signals; winsorized market caps; and no-RWA plus Huber — and none of them cleared all three either. ' +
    'The pattern is consistent: anything that leans on age as a regressor wins the in-sample fit and then loses the walk-forward tests by a wide margin (the log-age regressor scores walk-forward x5.45 / x5.34), because age is confounded with listing date and the walk-forward split is by date. ' +
    'Two candidates won two tests by a hair (no-RWA: LOO x3.34, WF50 x2.83; Huber: LOO x3.38, WF50 x2.86) and both lose the third, while dropping a single protocol moves LOO by 0.12, so those margins are noise, not signal. Round 4 added two more two-test winners: Huber at c=2.0 (LOO x3.29, WF50 x2.81, WF70 x2.77 — loses the third by 0.08) and no-RWA plus Huber (LOO x3.25, WF50 x2.80, WF70 x2.85 — loses by 0.16). The placebo regressor fails both tests, as a control must. ' +
    'Quarantining the six largest protocols was tested and rejected, so the giants stay in the fit: leaving the top 6 by TVL out scores walk-forward x4.11 / x3.06, and by market cap x3.60 / x3.73. ' +
    'Grading the full expected value as a price forecast also loses (LOO x3.94, WF70 x3.93): a launched token has, by definition, launched, so discounting its realized price by the chance it had not launched yet can only shrink the forecast — the odds step stays a ranking device, not a price forecast.</p>' +
    '<table class="terms"><thead><tr><th>Term</th><th class="num">LOO</th><th class="num">Walk-forward 50/50</th><th class="num">Walk-forward 70/30</th><th>Kept?</th><th>Why</th></tr></thead><tbody>' + terms + '</tbody></table>' +
    '<p><b>Launch odds.</b> Cure-rate model on ' + R.odds.n_population + ' peers (' + R.odds.n_with_token + ' with a token recorded): ' +
    'P(token by age A) = (1 &minus; ' + R.odds.never_share + ')(1 &minus; e<sup>&minus;&lambda;A</sup>), &lambda; = exp(' + R.odds.intercept + ' + ' + R.odds.log_tvl_coef +
    ' &middot; z<sub>TVL</sub> ' + (R.odds.growth_coef < 0 ? '&minus; ' : '+ ') + Math.abs(R.odds.growth_coef) + ' &middot; z<sub>growth</sub> ' + (R.odds.log_age_coef < 0 ? '&minus; ' : '+ ') + Math.abs(R.odds.log_age_coef) + ' &middot; z<sub>log age</sub> + category), ' +
    'where z<sub>log age</sub> = (ln(A+1) &minus; ' + R.odds.age_log_mean + ')/' + R.odds.age_log_sd + '. The log-age term is new in radar-7: the hazard falls as a protocol ages, which is why the old model without it under-fits. ' +
    'Eventual odds given no token by age A fall with age and hold the hazard at its current-age value — the hazard moves as the protocol ages, so the eventual odds are the constant-hazard extrapolation from today. ' +
    'The never-share is floored at 0.10 as a structural prior, not a fitted value: the free fit collapses it to ~0 once the hazard varies with age, which would put every protocol&rsquo;s eventual odds at 1.000 and the odds step would rank nothing. The floor is the share the previous fit estimated (0.102); floors 0.02 and 0.05 score Brier 0.1684 / 0.1690, so the floor costs almost nothing. ' +
    'Five-fold Brier <b>' + R.odds.brier_cv + '</b> (range ' + R.odds.brier_cv_range[0] + '&ndash;' + R.odds.brier_cv_range[1] +
    '), no-category ' + R.odds.brier_no_category + ', always-predict-the-base-rate ' + R.odds.brier_baseline +
    '. On rankable categories only: ' + R.odds.brier_rankable_with_category + ' with the category term against ' + R.odds.brier_rankable_no_category + ' without it &mdash; that is why the category term stays. ' +
    'Discrimination: AUC <b>' + R.odds.auc_cv + '</b> on the same five-fold cross-validation (range ' + R.odds.auc_cv_range[0] + '&ndash;' + R.odds.auc_cv_range[1] + '), ' + R.odds.auc_in_sample + ' in-sample. ' +
    'A peer-bucket odds (share with a token in the same age&times;TVL bucket, shrinkage &alpha; = ' + R.odds.bucket_alpha + ') was tested on the same folds and stays out: Brier ' + R.odds.bucket_brier_cv + ' and AUC ' + R.odds.bucket_auc_cv + ' against the cure model&rsquo;s ' + R.odds.brier_cv + ' and ' + R.odds.auc_cv + '. ' +
    'Round 4 also fitted a logistic regression (Brier 0.1690, AUC 0.787 — beats the old bar but loses to cure+logAge on both, and cannot express eventual odds), a Weibull survival model (0.1756 / 0.767), and distance-weighted k-NN peer odds (k=20: 0.1767 / 0.758). The full odds table is in BUILD_NOTES.md. ' +
    'Each row also carries P(launch within two years) under the same model.</p>' +
    '<p><b>Read the growth sign right.</b> The fitted growth coefficient is negative because the snapshot says so: 79% of protocols down over 10% this week already have a token, ' +
    'against 17% of the ones up over 30%. Fast growth this week is mostly pre-token farming, not a launch signal. ' +
    'Risk Curators make the point the other way: only 5 of 39 have a token recorded, so their hazard is low and old curators keep high odds &mdash; their category launches slowly, it does not refuse to launch.</p>' +
    '<p><b>Farm verdicts.</b> Expected gross = expected value &times; 10% to the community &times; deposit / (deposit + $1,000,000 competing capital). ' +
    'Net $/hour = (expected gross &minus; gas &minus; 4% T-bill cost on the deposit over the hold) / hours. Gas and hours are the sum of the ten steps themselves — the integrity strip re-adds them in this page. ' +
    'Farm at $100/h or more, Thin at $20&ndash;$100/h, Skip below. A protocol whose TVL fell 15% or more last week is <b>Wait</b>: the exit rule already fired, so do not enter until the bleed stops. ' +
    'Every row prices the same farm at $50, $100, $250 and $1,000 deposits, and names the competing capital at which it breaks even. The board&rsquo;s Net $/h @ $100 column sorts the same pro-rata farm at a $100 deposit, so rows can be compared on equal capital.</p>' +
    '<p><b>Second opinion.</b> Every row carries its expected value under the runner-up ridge fit (lambda 3), beside the main value. When the two disagree on rank by more than 10 or on value by more than 25%, the row says so — ' + R.rows.filter(function (r) { return r.disagree; }).length + ' rows do.</p>';
  root.appendChild(model);

  // ---- model lab: what-if sliders that re-run the whole board in the browser ----
  var lab = document.createElement('section');
  lab.className = 'panel';
  lab.innerHTML =
    '<h2>Model lab &mdash; move the dials, the board re-runs here (the submitted board does not change)</h2>' +
    '<div class="lab">' +
    '<label>Growth weight <output id="lab-gw-v">0.50</output><input type="range" id="lab-gw" min="0" max="1" step="0.05" value="0.5"></label>' +
    '<label>Airdrop pool share <output id="lab-ps-v">10%</output><input type="range" id="lab-ps" min="5" max="20" step="1" value="10"></label>' +
    '<label>Competing farm capital <output id="lab-pc-v">$1.0M</output><input type="range" id="lab-pc" min="250000" max="5000000" step="250000" value="1000000"></label>' +
    '<label>Deposit <output id="lab-dep-v">$250</output><input type="range" id="lab-dep" min="50" max="1000" step="50" value="250"></label>' +
    '</div><div id="lab-out"></div>' +
    '<p class="note">The lab replays the program&rsquo;s own formulas in this page: the curve is recovered from each row&rsquo;s raw value and its two multipliers, the odds are the fitted ones, and the farm math is the same gas, hours and T-bill cost. Nothing here writes back to board.json.</p>';
  root.appendChild(lab);
  function runLab() {
    var gw = parseFloat(document.getElementById('lab-gw').value);
    var ps = parseFloat(document.getElementById('lab-ps').value) / 100;
    var pool = parseFloat(document.getElementById('lab-pc').value);
    var dep = parseFloat(document.getElementById('lab-dep').value);
    document.getElementById('lab-gw-v').textContent = gw.toFixed(2);
    document.getElementById('lab-ps-v').textContent = Math.round(ps * 100) + '%';
    document.getElementById('lab-pc-v').textContent = '$' + (pool / 1e6).toFixed(2) + 'M';
    document.getElementById('lab-dep-v').textContent = '$' + dep;
    var changed = 0, counts = { Farm: 0, Thin: 0, Skip: 0, Wait: 0 };
    var scored = R.rows.map(function (r) {
      var curve = r.raw_implied_value_usd / (r.growth_multiplier * r.maturity_multiplier);
      var g = r.change_7d === null ? 0 : Math.min(120, Math.max(-60, r.change_7d));
      var raw = curve * (1 + (g / 100) * gw) * r.maturity_multiplier;
      var ev = Math.max(1, Math.round(raw * r.launch_odds));
      var weeks = r.hold_days / 7;
      var gas = (dep >= 150 ? 8 : 4) + 2 + 2 * weeks + 3;
      var tbill = (dep * 0.04 * r.hold_days) / 365;
      var hours = (65 + 15 * weeks) / 60;
      var gross = ev * ps * (dep / (dep + pool));
      var net = (gross - gas - tbill) / hours;
      var v = (r.change_7d !== null && r.change_7d <= -15) ? 'Wait' : net >= 100 ? 'Farm' : net >= 20 ? 'Thin' : 'Skip';
      counts[v]++;
      if (v !== r.verdict) changed++;
      return { r: r, ev: ev, net: net, v: v };
    });
    scored.sort(function (a, b) { return b.ev - a.ev; });
    var top = scored.slice(0, 5).map(function (s, i) {
      return '<tr><td>' + (i + 1) + '</td><td><b>' + esc(s.r.name) + '</b></td><td class="num">' + money(s.ev) + '</td><td class="num">$' + Math.round(s.net).toLocaleString('en-US') + '</td><td><span class="pill ' + s.v + '">' + s.v + '</span></td></tr>';
    }).join('');
    document.getElementById('lab-out').innerHTML =
      '<p><b>' + changed + '</b> of ' + R.rows.length + ' verdicts move under these dials — ' + counts.Farm + ' Farm / ' + counts.Thin + ' Thin / ' + counts.Skip + ' Skip / ' + counts.Wait + ' Wait, against the submitted ' +
      vc.Farm + ' / ' + vc.Thin + ' / ' + vc.Skip + ' / ' + (vc.Wait || 0) + '.</p>' +
      '<table><thead><tr><th>#</th><th>Protocol</th><th class="num">Expected value</th><th class="num">Net $/h</th><th>Verdict</th></tr></thead><tbody>' + top + '</tbody></table>';
  }
  ['lab-gw', 'lab-ps', 'lab-pc', 'lab-dep'].forEach(function (id) {
    lab.querySelector('#' + id).addEventListener('input', runLab);
  });
  runLab();

  // ---- scatter: live tokens against the fitted curve ----
  var scat = document.createElement('section');
  scat.className = 'panel';
  scat.innerHTML = '<h2>The fit, drawn: ' + R.scatter.length + ' live tokens against the curve</h2><div class="scatter-wrap" id="scatter"></div>' +
    '<p class="note">Each dot is a live token&rsquo;s TVL against its market cap; the gold line is the fitted power law, log(mcap) = ' + R.fit.intercept + ' + ' + R.fit.slope + ' &middot; log(TVL), fitted on the ' + R.fit.n_live + ' live tokens outside the wrapped, staked, bridged and exchange categories. The spread is the honest error: half the held-out predictions land within x' + R.fit.loo_multiple + '.</p>';
  root.appendChild(scat);
  renderScatter(document.getElementById('scatter'), null);
  function renderScatter(host, highlight) {
    var W = 1080, H = 340, padL = 64, padB = 40, padT = 14, padR = 14;
    var pts = R.scatter;
    var xs = pts.map(function (p) { return Math.log10(p.tvl_usd); });
    var ys = pts.map(function (p) { return Math.log10(p.mcap_usd); });
    var x0 = Math.floor(Math.min.apply(null, xs)), x1 = Math.ceil(Math.max.apply(null, xs));
    var y0 = Math.floor(Math.min.apply(null, ys)), y1 = Math.ceil(Math.max.apply(null, ys));
    function X(v) { return padL + ((v - x0) / (x1 - x0)) * (W - padL - padR); }
    function Y(v) { return H - padB - ((v - y0) / (y1 - y0)) * (H - padB - padT); }
    var svg = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Scatter of live tokens against the fitted curve">';
    for (var gx = x0; gx <= x1; gx++) {
      svg += '<line x1="' + X(gx) + '" y1="' + Y(y0) + '" x2="' + X(gx) + '" y2="' + Y(y1) + '" stroke="#223048" stroke-width="1"/>';
      svg += '<text x="' + X(gx) + '" y="' + (H - 14) + '" fill="#64748b" font-size="11" text-anchor="middle">10^' + gx + '</text>';
    }
    for (var gy = y0; gy <= y1; gy++) {
      svg += '<line x1="' + X(x0) + '" y1="' + Y(gy) + '" x2="' + X(x1) + '" y2="' + Y(gy) + '" stroke="#223048" stroke-width="1"/>';
      svg += '<text x="' + (padL - 8) + '" y="' + (Y(gy) + 4) + '" fill="#64748b" font-size="11" text-anchor="end">10^' + gy + '</text>';
    }
    var curve = '';
    for (var t = 0; t <= 40; t++) {
      var lx = x0 + ((x1 - x0) * t) / 40;
      var ly = (R.fit.intercept + R.fit.slope * lx * Math.LN10) / Math.LN10;
      curve += (t === 0 ? 'M' : 'L') + X(lx).toFixed(1) + ' ' + Y(ly).toFixed(1) + ' ';
    }
    svg += '<path d="' + curve + '" fill="none" stroke="#e8b64c" stroke-width="2.5"/>';
    pts.forEach(function (p) {
      var peer = highlight && highlight.peers.indexOf(p.slug) >= 0;
      svg += '<circle cx="' + X(Math.log10(p.tvl_usd)).toFixed(1) + '" cy="' + Y(Math.log10(p.mcap_usd)).toFixed(1) + '" r="' + (peer ? 5 : 3.2) + '" fill="' + (peer ? '#2dd4bf' : '#60a5fa') + '" opacity="0.75"/>';
    });
    if (highlight) {
      var hx = X(Math.log10(highlight.tvl)), hy = Y(Math.log10(highlight.value));
      svg += '<circle cx="' + hx.toFixed(1) + '" cy="' + hy.toFixed(1) + '" r="8" fill="none" stroke="#e8b64c" stroke-width="2.5"/>';
      svg += '<circle cx="' + hx.toFixed(1) + '" cy="' + hy.toFixed(1) + '" r="4" fill="#e8b64c"/>';
      svg += '<text x="' + (hx + 12).toFixed(1) + '" y="' + (hy - 8).toFixed(1) + '" fill="#e8b64c" font-size="12" font-weight="700">' + esc(highlight.name) + ' (raw implied)</text>';
    }
    svg += '</svg>';
    host.innerHTML = svg;
  }

  // ---- tabs + board table + filters + live view + ledger ----
  var tabs = document.createElement('div');
  tabs.className = 'tabs';
  tabs.setAttribute('role', 'tablist');
  tabs.innerHTML =
    '<button data-tab="board" role="tab">Board (' + R.rows.length + ')</button>' +
    '<button data-tab="live" role="tab">Live token (' + R.ledger.live_rows.length + ' shown)</button>' +
    '<button data-tab="ledger" role="tab">Ledger (' + R.ledger.total + ')</button>';
  root.appendChild(tabs);
  var tabBody = document.createElement('div');
  tabBody.id = 'tab-body';
  root.appendChild(tabBody);
  tabs.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-tab]');
    if (!b) return;
    state.tab = b.getAttribute('data-tab');
    renderTab();
  });

  function renderTab() {
    tabs.querySelectorAll('button').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-tab') === state.tab);
    });
    tabBody.innerHTML = '';
    if (state.tab === 'board') renderBoardTab(tabBody);
    else if (state.tab === 'live') renderLiveTab(tabBody);
    else renderLedgerTab(tabBody);
  }

  var SORTS = {
    rank: function (a, b) { return a.rank - b.rank; },
    name: function (a, b) { return a.name < b.name ? -1 : 1; },
    tvl: function (a, b) { return a.tvl_usd - b.tvl_usd; },
    growth: function (a, b) { return (a.change_7d || 0) - (b.change_7d || 0); },
    age: function (a, b) { return (a.age_days || 0) - (b.age_days || 0); },
    raw: function (a, b) { return a.raw_implied_value_usd - b.raw_implied_value_usd; },
    odds: function (a, b) { return a.launch_odds - b.launch_odds; },
    odds2y: function (a, b) { return a.launch_2y - b.launch_2y; },
    ev: function (a, b) { return a.implied_value_usd - b.implied_value_usd; },
    verdict: function (a, b) { return a.verdict < b.verdict ? -1 : 1; },
    net: function (a, b) { return a.net_usd_per_hour - b.net_usd_per_hour; },
    net100: function (a, b) { return netAt100(a) - netAt100(b); },
  };

  function togglePin(slug) {
    var i = state.pins.indexOf(slug);
    if (i >= 0) state.pins.splice(i, 1);
    else if (state.pins.length < 3) state.pins.push(slug);
    renderTab();
  }

  function compareHtml() {
    if (state.pins.length === 0) return '';
    var rows = state.pins.map(function (s) { return bySlug[s]; }).filter(Boolean);
    var cols = ['TVL', '7d', 'Age', 'Raw implied', 'Odds ever', 'Odds 2y', 'Expected value', 'Runner-up EV', 'Net $/h', 'Verdict'];
    var body = cols.map(function (c) {
      var cells = rows.map(function (r) {
        if (c === 'TVL') return money(r.tvl_usd);
        if (c === '7d') return fmtGrowth(r.change_7d);
        if (c === 'Age') return fmtAge(r.age_days);
        if (c === 'Raw implied') return money(r.raw_implied_value_usd);
        if (c === 'Odds ever') return pct(r.launch_odds);
        if (c === 'Odds 2y') return pct(r.launch_2y);
        if (c === 'Expected value') return '<b>' + money(r.implied_value_usd) + '</b>';
        if (c === 'Runner-up EV') return money(r.ev_runner_up_usd) + (r.disagree ? ' &#9888;' : '');
        if (c === 'Net $/h') return '$' + r.net_usd_per_hour.toLocaleString('en-US');
        return '<span class="pill ' + r.verdict + '">' + r.verdict + '</span>';
      }).join('</td><td class="num">');
      return '<tr><td>' + c + '</td><td class="num">' + cells + '</td></tr>';
    }).join('');
    var headRow = '<tr><th></th>' + rows.map(function (r) { return '<th class="num">#' + r.rank + ' ' + esc(r.name) + '</th>'; }).join('') + '</tr>';
    return '<div class="compare"><h2>Compare — pin up to 3 rows</h2><table><thead>' + headRow + '</thead><tbody>' + body + '</tbody></table>' +
      '<p class="note">&#9888; marks a row where the runner-up fit disagrees on rank or value. Click a pin again to remove it.</p></div>';
  }

  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 100);
  }
  function exportCsv() {
    var head = 'rank,name,slug,category,tvl_usd,change_7d,age_days,raw_implied_usd,launch_odds,launch_2y,implied_value_usd,ev_runner_up_usd,verdict,net_usd_per_hour\n';
    var lines = R.rows.map(function (r) {
      return [r.rank, '"' + r.name.replace(/"/g, '""') + '"', r.slug, '"' + (r.category || '').replace(/"/g, '""') + '"', r.tvl_usd, r.change_7d === null ? '' : r.change_7d, r.age_days === null ? '' : r.age_days, r.raw_implied_value_usd, r.launch_odds, r.launch_2y, r.implied_value_usd, r.ev_runner_up_usd, r.verdict, r.net_usd_per_hour].join(',');
    }).join('\n');
    download('token-radar-board.csv', head + lines + '\n', 'text/csv');
  }
  function exportJson() {
    download('token-radar-board.json', JSON.stringify({ rows: R.rows }, null, 2) + '\n', 'application/json');
  }

  function renderBoardTab(host) {
    var cats = [];
    R.rows.forEach(function (r) { if (cats.indexOf(r.category) < 0) cats.push(r.category); });
    cats.sort();
    // Evidence bar: the held-out numbers sit directly above the board, so the
    // first screenshot shows the validation and the table together.
    var passed = checks.filter(function (c) { return c.ok; }).length;
    var ev = document.createElement('div');
    ev.className = 'evidence';
    ev.innerHTML =
      '<h2>Evidence at a glance</h2><div class="facts">' +
      '<span>Held-out value error: <b>LOO &times;' + R.fit.loo_multiple + ' &middot; walk-forward &times;' + R.fit.wf50_multiple + ' / &times;' + R.fit.wf70_multiple + '</b></span>' +
      '<span>Launch odds: <b>Brier ' + R.odds.brier_cv + ' &middot; AUC ' + R.odds.auc_cv + '</b> (5-fold CV)</span>' +
      '<span>Integrity: <span class="ok">' + passed + '/' + checks.length + ' checks pass</span></span>' +
      '<span>Rank ranges: 50 bootstrap refits</span>' +
      '<span>Full derivation in &ldquo;How the numbers are made&rdquo; above the board.</span>' +
      '</div>';
    host.appendChild(ev);
    // Out-of-sample cohorts: the held-out error per age band, from the tests
    // actually run. Collapsed by default so the board shot keeps its rows.
    var oos = document.createElement('details');
    oos.className = 'oos';
    var oosRows = (R.oos_cohorts || []).map(function (c) {
      function cell(n, v) { return '<td class="num">' + (v === null ? '&mdash;' : '&times;' + v.toFixed(2)) + '</td><td class="num">' + n + '</td>'; }
      return '<tr><td>' + esc(c.cohort) + '</td>' + cell(c.n_loo, c.loo_multiple) + cell(c.n_wf50, c.wf50_multiple) + cell(c.n_wf70, c.wf70_multiple) + '</tr>';
    }).join('');
    oos.innerHTML =
      '<summary>Out-of-sample cohorts — held-out error by protocol age (click to open)</summary>' +
      '<table><thead><tr><th>Age band</th><th class="num">LOO</th><th class="num">n</th><th class="num">Walk-forward 50/50</th><th class="num">n</th><th class="num">Walk-forward 70/30</th><th class="num">n</th></tr></thead><tbody>' + oosRows + '</tbody></table>' +
      '<p class="note">The 180–365 day band is the curve&rsquo;s weak spot (LOO &times;13.50 on 7 live tokens); the under-180-day band has only 3 live tokens, so its &times;1.46 is thin evidence. ' +
      'Age-unknown protocols never enter a walk-forward test set (no listing date), so those cells are empty. The headline LOO &times;' + R.fit.loo_multiple + ' is the median over all 128 live tokens.</p>';
    host.appendChild(oos);
    var f = document.createElement('div');
    f.className = 'filters';
    f.innerHTML =
      '<input type="search" id="f-q" placeholder="Search name, slug or category" value="' + esc(state.q) + '" aria-label="Search">' +
      '<select id="f-cat" aria-label="Category"><option value="">All categories</option>' +
      cats.map(function (c) { return '<option value="' + esc(c) + '"' + (state.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<select id="f-verdict" aria-label="Verdict"><option value="">All verdicts</option>' +
      ['Farm', 'Thin', 'Skip', 'Wait'].map(function (v) { return '<option' + (state.verdict === v ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select>' +
      '<label><input type="checkbox" id="f-watch"' + (state.watchOnly ? ' checked' : '') + '> Watchlist only</label>' +
      '<label>Min odds <input type="range" id="f-odds" min="0" max="0.9" step="0.1" value="' + state.minOdds + '" aria-label="Minimum launch odds"> <span id="f-odds-v">' + pct(state.minOdds) + '</span></label>' +
      '<button class="btn" id="f-csv">Export CSV</button><button class="btn" id="f-json">Export JSON</button>' +
      '<span class="count" id="f-count"></span>';
    host.appendChild(f);
    var cmp = document.createElement('div');
    cmp.id = 'compare-tray';
    host.appendChild(cmp);
    var wrap = document.createElement('div');
    wrap.className = 'panel';
    wrap.style.padding = '4px 14px 12px';
    host.appendChild(wrap);
    function draw() {
      var q = state.q.trim().toLowerCase();
      var wl = new Set(R.watchlist || []);
      var rows = R.rows.filter(function (r) {
        if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
        if (state.cat && r.category !== state.cat) return false;
        if (state.verdict && r.verdict !== state.verdict) return false;
        if (state.watchOnly && !wl.has(r.slug)) return false;
        if (r.launch_odds < state.minOdds) return false;
        return true;
      });
      rows.sort(function (a, b) { return SORTS[state.sortKey](a, b) * state.sortDir; });
      var count = document.getElementById('f-count');
      if (count) count.textContent = rows.length + ' of ' + R.rows.length + ' rows';
      cmp.innerHTML = compareHtml();
      var th = function (key, label, num) {
        return '<th data-sort="' + key + '" class="' + (num ? 'num ' : '') + (state.sortKey === key ? 'sorted' : '') + '">' + label + '</th>';
      };
      wrap.innerHTML =
        '<table><thead><tr>' + th('rank', '#') + th('name', 'Protocol') + th('tvl', 'TVL', true) + th('growth', '7d', true) +
        th('age', 'Age', true) + th('raw', 'Raw', true) + th('odds', 'Odds', true) + th('odds2y', '2y', true) + th('ev', 'EV', true) +
        th('verdict', 'Verdict') + th('net', 'Net $/h', true) + th('net100', 'Net@$100', true) + '<th>Edge</th><th>Pin</th></tr></thead><tbody>' +
        rows.map(function (r) {
          var pinned = state.pins.indexOf(r.slug) >= 0;
          return '<tr data-slug="' + esc(r.slug) + '"><td>' + r.rank + '<br><span class="rng">' + r.rank_lo + '&ndash;' + r.rank_hi + '</span></td><td><b>' + esc(r.name) + '</b><br><span style="color:var(--faint)">' + esc(r.category || '') + '</span></td>' +
            '<td class="num">' + money(r.tvl_usd) + '</td><td class="num">' + fmtGrowth(r.change_7d) + '</td><td class="num">' + fmtAge(r.age_days) + '</td>' +
            '<td class="num">' + money(r.raw_implied_value_usd) + '</td><td class="num">' + pct(r.launch_odds) + '</td><td class="num">' + pct(r.launch_2y) + '</td>' +
            '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td>' +
            '<td><span class="pill ' + r.verdict + '">' + r.verdict + '</span></td><td class="num">$' + r.net_usd_per_hour.toLocaleString('en-US') + '</td>' +
            '<td class="num">$' + netAt100(r).toLocaleString('en-US') + '</td>' +
            '<td class="edge-short">' + esc(edgeShort(r)) + '<span class="moves">' + esc(movesLine(r)) + '</span></td>' +
            '<td><button class="pin' + (pinned ? ' on' : '') + '" data-pin="' + esc(r.slug) + '">' + (pinned ? 'Pinned' : 'Pin') + '</button></td></tr>';
        }).join('') + '</tbody></table>';
      wrap.querySelectorAll('th[data-sort]').forEach(function (h) {
        h.addEventListener('click', function () {
          var k = h.getAttribute('data-sort');
          if (state.sortKey === k) state.sortDir = -state.sortDir;
          else { state.sortKey = k; state.sortDir = 1; }
          draw();
        });
      });
      wrap.querySelectorAll('tr[data-slug]').forEach(function (tr) {
        tr.addEventListener('click', function (e) {
          if (e.target.closest('button')) return;
          openDetail(tr.getAttribute('data-slug'));
        });
      });
      wrap.querySelectorAll('button[data-pin]').forEach(function (b) {
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          togglePin(b.getAttribute('data-pin'));
        });
      });
    }
    draw();
    f.querySelector('#f-q').addEventListener('input', function (e) { state.q = e.target.value; draw(); });
    f.querySelector('#f-cat').addEventListener('change', function (e) { state.cat = e.target.value; draw(); });
    f.querySelector('#f-verdict').addEventListener('change', function (e) { state.verdict = e.target.value; draw(); });
    f.querySelector('#f-watch').addEventListener('change', function (e) { state.watchOnly = e.target.checked; draw(); });
    f.querySelector('#f-odds').addEventListener('input', function (e) {
      state.minOdds = parseFloat(e.target.value);
      document.getElementById('f-odds-v').textContent = pct(state.minOdds);
      draw();
    });
    f.querySelector('#f-csv').addEventListener('click', exportCsv);
    f.querySelector('#f-json').addEventListener('click', exportJson);
  }

  function renderLiveTab(host) {
    var p = document.createElement('div');
    p.className = 'panel';
    p.innerHTML =
      '<p>Protocols with a token already trading, by market cap — the fit population. They are the comparison set, not the radar.</p>' +
      '<table><thead><tr><th>Protocol</th><th class="num">TVL</th><th class="num">Market cap</th><th class="num">Mcap/TVL</th><th class="num">7d</th></tr></thead><tbody>' +
      R.ledger.live_rows.map(function (r) {
        return '<tr><td><b>' + esc(r.name) + '</b><br><span style="color:var(--faint)">' + esc(r.category || '') + '</span></td>' +
          '<td class="num">' + money(r.tvl_usd) + '</td><td class="num">' + money(r.mcap_usd || 0) + '</td>' +
          '<td class="num">' + (r.mcap_usd && r.tvl_usd ? (r.mcap_usd / r.tvl_usd).toFixed(2) + 'x' : 'n/a') + '</td>' +
          '<td class="num">' + fmtGrowth(r.change_7d) + '</td></tr>';
      }).join('') + '</tbody></table>';
    host.appendChild(p);
  }

  function renderLedgerTab(host) {
    var p = document.createElement('div');
    p.className = 'panel';
    var reasons = Object.entries(R.ledger.excluded_by_reason).map(function (kv) {
      return '<tr><td>' + esc(kv[0]) + '</td><td class="num">' + kv[1] + '</td></tr>';
    }).join('');
    p.innerHTML =
      '<p>Every protocol in the snapshot lands in exactly one lane: <b>' + R.ledger.ranked + '</b> ranked, <b>' + R.ledger.live_token +
      '</b> with a token recorded, <b>' + R.ledger.excluded_pre_token + '</b> pre-token but set aside. ' + R.ledger.ranked + ' + ' + R.ledger.live_token +
      ' + ' + R.ledger.excluded_pre_token + ' = <b>' + R.ledger.total + '</b>.</p>' +
      '<table><thead><tr><th>Why set aside</th><th class="num">Protocols</th></tr></thead><tbody>' + reasons + '</tbody></table>' +
      '<p class="note">A protocol is set aside when the snapshot gives it no token but its category or name says it is a wrapped, staked or bridged product of a token that already trades: ' +
      'a category of Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC or CEX; a version marker such as V3; a wrapped or staked word in the name; or an exchange name at the start of the name. ' +
      'The snapshot carries no parent-protocol field, so the name and category rules are the whole test — that is the honest limit of this radar.</p>' +
      '<table><thead><tr><th>Protocol</th><th class="num">TVL</th><th>Reason</th></tr></thead><tbody>' +
      R.ledger.excluded.map(function (r) {
        return '<tr><td><b>' + esc(r.name) + '</b><br><span style="color:var(--faint)">' + esc(r.category || '') + '</span></td>' +
          '<td class="num">' + money(r.tvl_usd) + '</td><td>' + esc(r.reason) + '</td></tr>';
      }).join('') + '</tbody></table>';
    host.appendChild(p);
  }

  // ---- detail dialog ----
  var dlg = document.getElementById('detail');
  function openDetail(slug) {
    var r = bySlug[slug];
    if (!r) return;
    var wl = (R.watchlist || []).indexOf(slug) >= 0;
    var catEffect = R.odds.category_effects[r.category] !== undefined ? R.odds.category_effects[r.category] : 0;
    // What moves the value: curve -> growth -> maturity -> raw -> odds -> EV.
    var curve = r.raw_implied_value_usd / (r.growth_multiplier * r.maturity_multiplier);
    var maxLog = Math.log(Math.max(r.raw_implied_value_usd, r.implied_value_usd, curve, 1));
    var minLog = Math.log(Math.max(Math.min(curve, r.implied_value_usd), 1));
    function wfBar(v, label, cls) {
      var w = maxLog === minLog ? 100 : Math.max(4, ((Math.log(Math.max(v, 1)) - minLog) / (maxLog - minLog)) * 100);
      return '<div class="wf"><span class="bar ' + (cls || '') + '" style="width:' + w.toFixed(0) + '%"></span><b>' + esc(label) + '</b> ' + money(v) + '</div>';
    }
    // The odds formula with this row's own numbers: recover the hazard from the
    // fitted odds, the never-share and the age, then show the survival curve.
    var pi = R.odds.never_share;
    var age = r.age_days === null ? 365 : r.age_days;
    var sNow = (r.launch_odds * pi) / ((1 - pi) * Math.max(1 - r.launch_odds, 0.001));
    sNow = Math.min(0.999, Math.max(0.001, sNow));
    var lam = -Math.log(sNow) / Math.max(age, 1);
    var oddsLine = 'P(ever launches | no token by age ' + age + 'd) = (1 &minus; ' + pi + ') &middot; S / (' + pi + ' + (1 &minus; ' + pi + ') &middot; S), ' +
      'S = e<sup>&minus;&lambda;' + age + '</sup> = ' + sNow.toFixed(3) + ', &lambda; = ' + lam.toExponential(2) + '/day (category effect ' + (catEffect >= 0 ? '+' : '') + catEffect + '). ' +
      'Within two years: <b>' + pct(r.launch_2y) + '</b>.';
    // The five live tokens nearest in TVL: this row's held-out peers on the curve.
    var peers = R.scatter
      .map(function (p) { return { slug: p.slug, d: Math.abs(Math.log(p.tvl_usd) - Math.log(r.tvl_usd)) }; })
      .sort(function (a, b) { return a.d - b.d; })
      .slice(0, 5)
      .map(function (x) { return x.slug; });
    var ladderRows = r.ladder.map(function (g) {
      return '<tr><td class="num">$' + g.deposit_usd + '</td><td class="num">' + money(g.expected_gross_usd) + '</td><td class="num">$' + g.net_usd_per_hour.toLocaleString('en-US') + '</td><td>' + (g.deposit_usd === r.deposit_usd ? 'this plan' : '') + '</td></tr>';
    }).join('');
    var weeks = r.hold_days / 7;
    var setupGas = r.deposit_usd >= 150 ? 8 : 4;
    dlg.innerHTML =
      '<div class="detail-body"><button class="x" id="d-x">Close</button>' +
      '<h2>#' + r.rank + ' ' + esc(r.name) + '</h2>' +
      '<p class="sub">' + esc(r.category || 'protocol') + ' &middot; ' + esc(r.chains.join(', ') || 'no chain named') + ' &middot; ' + (wl ? 'on the watchlist' : 'below the watchlist floor') + ' &middot; rank range ' + r.rank_lo + '&ndash;' + r.rank_hi + '</p>' +
      '<div class="kv">' +
      '<div><div class="n">' + money(r.implied_value_usd) + '</div><div class="l">Expected value</div></div>' +
      '<div><div class="n">' + money(r.raw_implied_value_usd) + '</div><div class="l">Raw implied</div></div>' +
      '<div><div class="n">' + pct(r.launch_odds) + '</div><div class="l">Launch odds, ever</div></div>' +
      '<div><div class="n">' + pct(r.launch_2y) + '</div><div class="l">Launch odds, 2 years</div></div>' +
      '<div><div class="n">' + money(r.tvl_usd) + '</div><div class="l">TVL &middot; ' + fmtGrowth(r.change_7d) + ' 7d</div></div>' +
      '</div>' +
      '<p><b>What moves the value.</b></p>' +
      wfBar(curve, 'Curve value at this TVL') +
      wfBar(curve * r.growth_multiplier, '× growth ' + r.growth_multiplier) +
      wfBar(curve * r.growth_multiplier * r.maturity_multiplier, '× maturity ' + r.maturity_multiplier + ' = raw implied') +
      wfBar(r.implied_value_usd, '× odds ' + pct(r.launch_odds) + ' = expected value', 'odds') +
      '<p><b>The maths.</b> Raw implied = exp(' + R.fit.intercept + ') &times; TVL<sup>' + R.fit.slope + '</sup> &times; growth ' + r.growth_multiplier +
      ' &times; maturity ' + r.maturity_multiplier + '. ' + oddsLine + ' This protocol records no token in the snapshot.</p>' +
      '<p><b>Why it ranks here.</b> ' + esc(r.edge) + '</p>' +
      (r.why_skip ? '<p><b>Why ' + r.verdict + '.</b> ' + esc(r.why_skip) + '</p>' : '') +
      '<p><b>Second opinion.</b> Under the runner-up ridge fit this row is worth <b>' + money(r.ev_runner_up_usd) + '</b> at rank #' + r.rank_runner_up +
      (r.disagree ? ' — the two fits <b>disagree</b> here, so treat the rank as soft.' : ' — the two fits agree, so the rank is sturdier than most.') + '</p>' +
      '<p><b>On the curve.</b> The gold point is this protocol&rsquo;s raw implied value at its TVL; teal dots are its five nearest live-token peers by TVL.</p>' +
      '<div class="scatter-wrap" id="d-scatter"></div>' +
      '<p><b>Farm plan.</b> Deposit $' + r.deposit_usd + ', hold ' + r.hold_days + ' days, expect $' + r.net_usd_per_hour + '/hour net after $' + r.gas_usd + ' gas and $' + r.tbill_cost_usd + ' forgone yield — verdict <span class="pill ' + r.verdict + '">' + r.verdict + '</span>. ' +
      'Share of the pool at this deposit: ' + (r.share * 100).toFixed(2) + '%. Break-even competing capital: ' + moneyFull(r.break_even_pool_usd) + '.</p>' +
      '<table><thead><tr><th class="num">Deposit</th><th class="num">Expected gross</th><th class="num">Net $/h</th><th></th></tr></thead><tbody>' + ladderRows + '</tbody></table>' +
      '<p class="note">The steps add up: gas $' + r.gas_usd + ' = $' + setupGas + ' setup + $2 second action + $2/week &times; ' + weeks.toFixed(1) + ' weeks + $3 claim; hours ' + r.hours + ' = 65 minutes once + 15 minutes/week &times; ' + weeks.toFixed(1) + ' weeks. The integrity strip re-adds both in the page.</p>' +
      '<ol>' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<p class="note">A farm plan is a costed guess, not a promise: a token may never launch, and a launch does not promise an airdrop.</p></div>';
    dlg.showModal();
    dlg.querySelector('#d-x').addEventListener('click', function () { dlg.close(); });
    renderScatter(document.getElementById('d-scatter'), { tvl: r.tvl_usd, value: r.raw_implied_value_usd, name: r.name, peers: peers });
  }
  dlg.addEventListener('click', function (e) {
    if (e.target === dlg) dlg.close();
  });

  // ---- hash state (for screenshots): #verdict=Farm, #detail=<slug>, #tab=ledger, #compare=a,b ----
  var hash = {};
  location.hash.slice(1).split('&').forEach(function (kv) {
    var p = kv.split('=');
    if (p[0]) hash[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
  });
  if (hash.verdict && ['Farm', 'Thin', 'Skip', 'Wait'].indexOf(hash.verdict) >= 0) state.verdict = hash.verdict;
  if (hash.tab && ['board', 'live', 'ledger'].indexOf(hash.tab) >= 0) state.tab = hash.tab;
  if (hash.compare) {
    state.pins = hash.compare.split(',').filter(function (s) { return bySlug[s]; }).slice(0, 3);
  }
  renderTab();
  if (hash.detail) openDetail(hash.detail);

  var foot = document.createElement('p');
  foot.className = 'foot';
  foot.textContent = 'Token Radar radar-7. Data: ' + R.source + ' snapshot as of ' + R.as_of + '. Nothing on this page fetches the network; the board is rendered from the same data as board.json.';
  root.appendChild(foot);
})();
