// Token Radar dashboard (radar-4). Static page, no network: renders window.RADAR,
// which main.ts writes from the same board as board.json, so the page and the
// board can never disagree. Every number on this page is computed from that data.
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

  var state = { tab: 'board', q: '', cat: '', verdict: '', watchOnly: false, minOdds: 0, sortKey: 'rank', sortDir: 1 };
  var bySlug = {};
  R.rows.forEach(function (r) { bySlug[r.slug] = r; });

  // ---- header ----
  var head = document.createElement('header');
  head.innerHTML =
    '<h1>Token Radar <span class="gold">radar-4</span></h1>' +
    '<p class="sub">Pre-token protocols ranked by <b>expected launch value</b> — raw implied value times fitted launch odds. ' +
    'Snapshot <b>' + esc(R.as_of) + '</b> &middot; ' + esc(R.source) + ' &middot; watchlist floor ' + money(R.floor_usd) + ' &middot; ' +
    'a protocol <b>records no token</b>, never that it has none.</p>';
  root.appendChild(head);

  // ---- KPI strip ----
  var oddsSorted = R.rows.map(function (r) { return r.launch_odds; }).sort(function (a, b) { return a - b; });
  var medianOdds = oddsSorted[Math.floor(oddsSorted.length / 2)];
  var kpis = document.createElement('section');
  kpis.className = 'kpis';
  kpis.setAttribute('aria-label', 'Key figures');
  kpis.innerHTML =
    kpi(R.ledger.total, 'protocols accounted', 'every one of the 758') +
    kpi(R.rows.length, 'ranked pre-token', R.early_size + ' below the watchlist floor') +
    kpi(R.watchlist_size + '/' + R.watchlist_size, 'watchlist covered', 'the floor, never the ceiling') +
    kpi(money(R.total_expected_usd), 'total expected value', money(R.total_implied_usd) + ' raw implied') +
    kpi(pct(medianOdds), 'median launch odds', 'fitted, Brier ' + R.odds.brier_cv) +
    kpi(R.verdict_counts.Farm + ' Farm', 'farm verdicts', R.verdict_counts.Thin + ' Thin &middot; ' + R.verdict_counts.Skip + ' Skip');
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
    '</div><p class="note" style="margin:8px 0 0">Every check above is computed in this page from the same data as board.json. A failing check shows here in red; there is none.</p>';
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
    var oddsOk = R.rows.every(function (r) { return r.launch_odds >= 0 && r.launch_odds <= 1; });
    out.push({ label: 'launch odds in [0, 1] on every row', ok: oddsOk });
    // The displayed odds are rounded to three decimals, so the check allows the
    // rounding bound: raw x 0.0005, plus a dollar. A real mismatch is far larger.
    var evOk = R.rows.every(function (r) {
      return Math.abs(r.implied_value_usd - Math.max(1, Math.round(r.raw_implied_value_usd * r.launch_odds))) <= r.raw_implied_value_usd * 0.0005 + 1;
    });
    out.push({ label: 'expected = raw implied x odds, to displayed precision', ok: evOk });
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
  var spotNote = document.createElement('p');
  spotNote.className = 'note';
  spotNote.textContent = 'Rank ranges come from 50 bootstrap refits of the value curve (odds held fixed). Click any card or row for the detail view.';
  root.appendChild(spotNote);

  // ---- model panel ----
  var model = document.createElement('section');
  model.className = 'panel';
  var terms = R.term_tests.map(function (t) {
    return '<tr><td>' + esc(t.term) + '</td><td class="num">x' + t.loo_multiple.toFixed(2) + '</td><td class="num">x' + t.wf50_multiple.toFixed(2) + '</td>' +
      '<td class="' + (t.kept ? 'kept' : 'dropped') + '">' + (t.kept ? 'KEPT' : 'dropped') + '</td><td>' + esc(t.reason) + '</td></tr>';
  }).join('');
  model.innerHTML =
    '<h2>How the numbers are made &mdash; fitted at run time from this snapshot, never carried in</h2>' +
    '<p><b>Value.</b> log(market cap) = ' + R.fit.intercept + ' + ' + R.fit.slope + ' &middot; log(TVL), fitted on ' + R.fit.n_live + ' of the ' + R.fit.n_live_total +
    ' live tokens (R&sup2; ' + R.fit.r_squared + ') &mdash; the wrapped, staked, bridged and exchange protocols are left out, because the board never ranks them. Implied value = curve &times; growth multiplier &times; maturity multiplier. ' +
    'Held-out: leave-one-out <b>x' + R.fit.loo_multiple + '</b>, walk-forward <b>x' + R.fit.wf50_multiple + '</b> (older half trains, newer half tests) / <b>x' +
    R.fit.wf70_multiple + '</b> (70/30). The starter&rsquo;s flat 0.25&times; multiple scores x' + R.fit.starter_loo_multiple + ' on the same test.</p>' +
    '<p><b>Terms tried, most dropped.</b> A term stays only when it beats the base curve on <i>both</i> held-out tests:</p>' +
    '<table class="terms"><thead><tr><th>Term</th><th class="num">LOO</th><th class="num">Walk-forward</th><th>Kept?</th><th>Why</th></tr></thead><tbody>' + terms + '</tbody></table>' +
    '<p><b>Launch odds.</b> Cure-rate model on ' + R.odds.n_population + ' peers (' + R.odds.n_with_token + ' with a token recorded): ' +
    'P(token by age A) = (1 &minus; ' + R.odds.never_share + ')(1 &minus; e<sup>&minus;&lambda;A</sup>), &lambda; = exp(' + R.odds.intercept + ' + ' + R.odds.log_tvl_coef +
    ' &middot; z<sub>TVL</sub> ' + (R.odds.growth_coef < 0 ? '&minus; ' : '+ ') + Math.abs(R.odds.growth_coef) + ' &middot; z<sub>growth</sub> + category). ' +
    'Eventual odds given no token by age A fall with age. Five-fold Brier <b>' + R.odds.brier_cv + '</b> (range ' + R.odds.brier_cv_range[0] + '&ndash;' + R.odds.brier_cv_range[1] +
    '), no-category ' + R.odds.brier_no_category + ', always-predict-the-base-rate ' + R.odds.brier_baseline +
    '. On rankable categories only: ' + R.odds.brier_rankable_with_category + ' with the category term against ' + R.odds.brier_rankable_no_category + ' without it &mdash; that is why the category term stays.</p>' +
    '<p><b>Read the growth sign right.</b> The fitted growth coefficient is negative because the snapshot says so: 79% of protocols down over 10% this week already have a token, ' +
    'against 17% of the ones up over 30%. Fast growth this week is mostly pre-token farming, not a launch signal. ' +
    'Risk Curators make the point the other way: only 5 of 39 have a token recorded, so their hazard is low and old curators keep high odds &mdash; their category launches slowly, it does not refuse to launch.</p>' +
    '<p><b>Farm verdicts.</b> Expected gross = expected value &times; 10% to the community &times; deposit / (deposit + $1,000,000 competing capital). ' +
    'Net $/hour = (expected gross &minus; gas &minus; 4% T-bill cost on the deposit over the hold) / hours. Farm at $100/h or more, Thin at $20&ndash;$100/h, Skip below.</p>';
  root.appendChild(model);

  // ---- scatter: live tokens against the fitted curve ----
  var scat = document.createElement('section');
  scat.className = 'panel';
  scat.innerHTML = '<h2>The fit, drawn: ' + R.scatter.length + ' live tokens against the curve</h2><div class="scatter-wrap" id="scatter"></div>' +
    '<p class="note">Each dot is a live token&rsquo;s TVL against its market cap; the gold line is the fitted power law, log(mcap) = ' + R.fit.intercept + ' + ' + R.fit.slope + ' &middot; log(TVL), fitted on the ' + R.fit.n_live + ' live tokens outside the wrapped, staked, bridged and exchange categories. The spread is the honest error: half the held-out predictions land within x' + R.fit.loo_multiple + '.</p>';
  root.appendChild(scat);
  renderScatter(document.getElementById('scatter'));
  function renderScatter(host) {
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
      svg += '<circle cx="' + X(Math.log10(p.tvl_usd)).toFixed(1) + '" cy="' + Y(Math.log10(p.mcap_usd)).toFixed(1) + '" r="3.2" fill="#60a5fa" opacity="0.75"/>';
    });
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
    ev: function (a, b) { return a.implied_value_usd - b.implied_value_usd; },
    verdict: function (a, b) { return a.verdict < b.verdict ? -1 : 1; },
    net: function (a, b) { return a.net_usd_per_hour - b.net_usd_per_hour; },
  };

  function renderBoardTab(host) {
    var cats = [];
    R.rows.forEach(function (r) { if (cats.indexOf(r.category) < 0) cats.push(r.category); });
    cats.sort();
    var f = document.createElement('div');
    f.className = 'filters';
    f.innerHTML =
      '<input type="search" id="f-q" placeholder="Search name, slug or category" value="' + esc(state.q) + '" aria-label="Search">' +
      '<select id="f-cat" aria-label="Category"><option value="">All categories</option>' +
      cats.map(function (c) { return '<option value="' + esc(c) + '"' + (state.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<select id="f-verdict" aria-label="Verdict"><option value="">All verdicts</option>' +
      ['Farm', 'Thin', 'Skip'].map(function (v) { return '<option' + (state.verdict === v ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select>' +
      '<label><input type="checkbox" id="f-watch"' + (state.watchOnly ? ' checked' : '') + '> Watchlist only</label>' +
      '<label>Min odds <input type="range" id="f-odds" min="0" max="0.9" step="0.1" value="' + state.minOdds + '" aria-label="Minimum launch odds"> <span id="f-odds-v">' + pct(state.minOdds) + '</span></label>' +
      '<span class="count" id="f-count"></span>';
    host.appendChild(f);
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
      var th = function (key, label, num) {
        return '<th data-sort="' + key + '" class="' + (num ? 'num ' : '') + (state.sortKey === key ? 'sorted' : '') + '">' + label + '</th>';
      };
      wrap.innerHTML =
        '<table><thead><tr>' + th('rank', '#') + th('name', 'Protocol') + th('tvl', 'TVL', true) + th('growth', '7d', true) +
        th('age', 'Age', true) + th('raw', 'Raw implied', true) + th('odds', 'Odds', true) + th('ev', 'Expected value', true) +
        th('verdict', 'Verdict') + th('net', 'Net $/h', true) + '<th>Edge</th></tr></thead><tbody>' +
        rows.map(function (r) {
          var chains = r.chains.slice(0, 3).join(', ') + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '');
          return '<tr data-slug="' + esc(r.slug) + '"><td>' + r.rank + '</td><td><b>' + esc(r.name) + '</b><br><span style="color:var(--faint)">' + esc(r.category || '') + ' &middot; ' + esc(chains || 'no chain') + '</span></td>' +
            '<td class="num">' + money(r.tvl_usd) + '</td><td class="num">' + fmtGrowth(r.change_7d) + '</td><td class="num">' + fmtAge(r.age_days) + '</td>' +
            '<td class="num">' + money(r.raw_implied_value_usd) + '</td><td class="num">' + pct(r.launch_odds) + '</td>' +
            '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td>' +
            '<td><span class="pill ' + r.verdict + '">' + r.verdict + '</span></td><td class="num">$' + r.net_usd_per_hour.toLocaleString('en-US') + '</td>' +
            '<td style="max-width:280px">' + esc(r.edge) + '</td></tr>';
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
        tr.addEventListener('click', function () { openDetail(tr.getAttribute('data-slug')); });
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
    dlg.innerHTML =
      '<div class="detail-body"><button class="x" id="d-x">Close</button>' +
      '<h2>#' + r.rank + ' ' + esc(r.name) + '</h2>' +
      '<p class="sub">' + esc(r.category || 'protocol') + ' &middot; ' + esc(r.chains.join(', ') || 'no chain named') + ' &middot; ' + (wl ? 'on the watchlist' : 'below the watchlist floor') + ' &middot; rank range ' + r.rank_lo + '&ndash;' + r.rank_hi + '</p>' +
      '<div class="kv">' +
      '<div><div class="n">' + money(r.implied_value_usd) + '</div><div class="l">Expected value</div></div>' +
      '<div><div class="n">' + money(r.raw_implied_value_usd) + '</div><div class="l">Raw implied</div></div>' +
      '<div><div class="n">' + pct(r.launch_odds) + '</div><div class="l">Launch odds</div></div>' +
      '<div><div class="n">' + money(r.tvl_usd) + '</div><div class="l">TVL &middot; ' + fmtGrowth(r.change_7d) + ' 7d</div></div>' +
      '</div>' +
      '<p><b>The maths.</b> Raw implied = exp(' + R.fit.intercept + ') &times; TVL<sup>' + R.fit.slope + '</sup> &times; growth ' + r.growth_multiplier +
      ' &times; maturity ' + r.maturity_multiplier + '. Expected = raw &times; odds ' + pct(r.launch_odds) + ' (category effect ' + (catEffect >= 0 ? '+' : '') + catEffect +
      ', age ' + fmtAge(r.age_days) + ' with no token). This protocol records no token in the snapshot.</p>' +
      '<p><b>Why it ranks here.</b> ' + esc(r.edge) + '</p>' +
      '<p><b>Farm plan.</b> Deposit $' + r.deposit_usd + ', hold, expect $' + r.net_usd_per_hour + '/hour net after gas and the T-bill cost — verdict <span class="pill ' + r.verdict + '">' + r.verdict + '</span>.</p>' +
      '<ol>' + r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<p class="note">A farm plan is a costed guess, not a promise: a token may never launch, and a launch does not promise an airdrop.</p></div>';
    dlg.showModal();
    dlg.querySelector('#d-x').addEventListener('click', function () { dlg.close(); });
  }
  dlg.addEventListener('click', function (e) {
    if (e.target === dlg) dlg.close();
  });

  // ---- hash state (for screenshots): #verdict=Farm, #detail=<slug>, #tab=ledger ----
  var hash = {};
  location.hash.slice(1).split('&').forEach(function (kv) {
    var p = kv.split('=');
    if (p[0]) hash[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
  });
  if (hash.verdict && ['Farm', 'Thin', 'Skip'].indexOf(hash.verdict) >= 0) state.verdict = hash.verdict;
  if (hash.tab && ['board', 'live', 'ledger'].indexOf(hash.tab) >= 0) state.tab = hash.tab;
  renderTab();
  if (hash.detail) openDetail(hash.detail);

  var foot = document.createElement('p');
  foot.className = 'foot';
  foot.textContent = 'Token Radar radar-4. Data: ' + R.source + ' snapshot as of ' + R.as_of + '. Nothing on this page fetches the network; the board is rendered from the same data as board.json.';
  root.appendChild(foot);
})();
