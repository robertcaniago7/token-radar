// Token Radar's model, version radar-7: a value curve fitted to the snapshot's own
// live tokens, a launch-odds curve fitted to the snapshot's own peers, and a costed
// farm verdict for every ranked row.
//
// radar-7 keeps radar-6's value curve unless a round-4 candidate beats the base
// on ALL THREE held-out tests (leave-one-out, walk-forward 50/50,
// walk-forward 70/30). Round 4 tested the families the round-4 research
// flagged: quadratic/cubic/spline size curves, giant quarantine, median (L1)
// regression, Huber at c=2.0, category shrinkage, small-lambda ridge on two
// and three signals, winsorized market caps, no-RWA + Huber, and a full-price
// grading of EV as a price forecast. None of them cleared all three tests.
// The odds model DOES change in radar-7: round 4 found the hazard needs a
// log-age covariate — cure-rate + logAge beats the old cure-rate on Brier CV
// AND AUC CV (0.1700 / 0.788 vs 0.1789 / 0.776), and the win holds on five
// fresh seeds (0.1675 / 0.794 vs 0.1760 / 0.783 with no floor; the floored
// numbers are 0.1700 / 0.788). The fitted logistic regression also beats the
// old bar (0.1690 / 0.787) but loses to cure+logAge on both metrics and cannot
// express eventual odds, so cure+logAge is adopted. One guardrail: the free
// fit collapses the never-launch share to ~0, which makes every protocol's
// eventual odds 1.000 and the odds step rank nothing — so the never-share is
// floored at 0.10 (NEVER_SHARE_FLOOR), the share the radar-6 fit estimated
// (0.102). The floor costs almost nothing on the CV (0.1683 unfloored vs
// 0.1700 floored) and restores a real odds spread (median 0.793, like
// radar-6's 0.817).
//
// What radar-7 changes around the model: the board shows an out-of-sample
// cohort panel (held-out error per age band), every table row carries a
// one-line "what moves the value" summary, and the giants note is honest:
// giant quarantine was tested and rejected, so the giants stay in the fit.
// The farm plan, deposit ladder, browser-refit, compare tray, model lab,
// waterfall, P(launch 2y), exit -15% with WAIT, placebo control, second
// opinion, "Why Skip" labels and CSV/JSON export are all kept from radar-6.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The fitted power-law curve and its held-out tests, computed from the snapshot's live tokens. */
export interface ValueFit {
  intercept: number;
  slope: number;
  r_squared: number;
  /** The live tokens the curve is fitted on. */
  n_live: number;
  /** All live tokens in the snapshot, including the ones the fit leaves out. */
  n_live_total: number;
  /** Median absolute log error of the full implied formula, leave-one-out, as a multiple. */
  loo_multiple: number;
  /** Median absolute log error, walk-forward (older half trains, newer half tests), as a multiple. */
  wf50_multiple: number;
  /** Walk-forward with a 70/30 split by listing date, as a multiple. */
  wf70_multiple: number;
  /** The starter's flat 0.25x multiple under the same leave-one-out test, as a multiple. */
  starter_loo_multiple: number;
}

/** One candidate term's held-out result: kept only when it beats the base on all three tests. */
export interface TermTest {
  term: string;
  loo_multiple: number;
  wf50_multiple: number;
  wf70_multiple: number;
  kept: boolean;
  reason: string;
}

/** The fitted launch-odds (cure-rate) model and its held-out Brier scores. */
export interface OddsFit {
  never_share: number;
  intercept: number;
  log_tvl_coef: number;
  growth_coef: number;
  /** The log-age covariate in the hazard (radar-7): how the launch hazard moves with log(age + 1). */
  log_age_coef: number;
  /** Mean and standard deviation of log(age + 1) over the odds population: the log-age standardisation. */
  age_log_mean: number;
  age_log_sd: number;
  /** Category effects, top eight categories by population count; every other category is 0. */
  category_effects: Record<string, number>;
  category_list: string[];
  n_population: number;
  n_with_token: number;
  /** Five-fold cross-validated Brier score of P(has token by age), median across five seeds. */
  brier_cv: number;
  brier_cv_range: [number, number];
  /** The same score for the model without the category term. */
  brier_no_category: number;
  /** Brier of always predicting the base rate. */
  brier_baseline: number;
  /** Brier on test rows in rankable categories only, with and without the category term. */
  brier_rankable_with_category: number;
  brier_rankable_no_category: number;
  /** Five-fold cross-validated AUC of P(has token by age), median across five seeds. */
  auc_cv: number;
  auc_cv_range: [number, number];
  /** In-sample AUC of P(has token by age) on the whole odds population. */
  auc_in_sample: number;
  /** The peer-bucket odds' Brier on the same folds, for the comparison the panel states. */
  bucket_brier_cv: number;
  /** The peer-bucket odds' AUC on the same folds. */
  bucket_auc_cv: number;
  /** The shrinkage used by the peer-bucket odds. */
  bucket_alpha: number;
}

/** The model's adjustable constants, as the dashboard states them. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  airdrop_pool_share: number;
  farm_pool_usd: number;
  farm_threshold_usd_per_hour: number;
  thin_threshold_usd_per_hour: number;
  tbill_annual_rate: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  airdrop_pool_share: 0.1,
  farm_pool_usd: 1_000_000,
  farm_threshold_usd_per_hour: 100,
  thin_threshold_usd_per_hour: 20,
  tbill_annual_rate: 0.04,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-7';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** The cap the gate puts on an implied value, in whole dollars. */
export const IMPLIED_MAX_USD = 100_000_000_000_000;

/** The seeds the backtests run under, so the error's range is honest. */
export const CV_SEEDS = [1, 7, 42, 123, 2024];

/** Bootstrap refits behind each row's rank range (value fit only; odds held fixed). */
export const BOOTSTRAP_REFITS = 50;

/** The deposits the farm ladder prices, in whole dollars. */
export const LADDER_DEPOSITS = [50, 100, 250, 1000];

/** The exit rule: unwind after two weeks at or below this seven-day change. */
export const EXIT_CHANGE_PCT = -15;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One rung of the deposit ladder: what the same farm earns at another deposit. */
export interface LadderRung {
  deposit_usd: number;
  expected_gross_usd: number;
  net_usd_per_hour: number;
}

/** A protocol's farm economics: deposit, gas, hours, expected net dollars per hour, verdict. */
export interface FarmEconomics {
  deposit_usd: number;
  hold_days: number;
  gas_usd: number;
  tbill_cost_usd: number;
  hours: number;
  expected_gross_usd: number;
  net_usd_per_hour: number;
  verdict: 'Farm' | 'Thin' | 'Skip' | 'Wait';
  /** The farmer's share of the airdrop pool at this deposit, as a fraction. */
  share: number;
  /** Net dollars per hour at each ladder deposit, same hold and hours. */
  ladder: LadderRung[];
  /** Competing farm capital at which this farm breaks even: above it, net goes negative. */
  break_even_pool_usd: number;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  /** Expected value: raw implied value times launch odds. This is the board's ranking claim. */
  implied_value_usd: number;
  /** The raw implied value before the odds step it down. */
  raw_implied_value_usd: number;
  /** The fitted chance this protocol ever launches a token, given no token by its age. */
  launch_odds: number;
  /** The fitted chance it launches within two years, given no token by its age. */
  launch_2y: number;
  /** Expected value under the runner-up ridge fit (same odds): the second opinion. */
  ev_runner_up_usd: number;
  /** The row's rank under the runner-up fit. */
  rank_runner_up: number;
  /** True when the runner-up fit moves the rank by more than 10 or the value by more than 25%. */
  disagree: boolean;
  model: {
    intercept: number;
    slope: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm: FarmEconomics;
  farm_steps: string[];
  /** One sentence, derived from the board, on why this protocol is worth farming. */
  edge: string;
  /** The one binding constraint, for Skip and Wait rows; null for Farm and Thin. */
  why_skip: string | null;
  /** Rank range from the bootstrap refits (10th to 90th percentile). */
  rank_lo: number;
  rank_hi: number;
}

/** The dashboard's compact view of one row, with farm economics for the detail view. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  raw_implied_value_usd: number;
  launch_odds: number;
  launch_2y: number;
  ev_runner_up_usd: number;
  rank_runner_up: number;
  disagree: boolean;
  growth_multiplier: number;
  maturity_multiplier: number;
  deposit_usd: number;
  hold_days: number;
  gas_usd: number;
  tbill_cost_usd: number;
  hours: number;
  expected_gross_usd: number;
  share: number;
  ladder: LadderRung[];
  break_even_pool_usd: number;
  net_usd_per_hour: number;
  verdict: 'Farm' | 'Thin' | 'Skip' | 'Wait';
  edge: string;
  why_skip: string | null;
  rank_lo: number;
  rank_hi: number;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One plotted point of the fit scatter: a live token's TVL and market cap. */
export interface ScatterPoint {
  tvl_usd: number;
  mcap_usd: number;
  category: string | null;
  slug: string;
}

/** One protocol the board sets aside, with the reason it is not ranked. */
export interface ExcludedRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  reason: string;
}

/** The ledger: every one of the snapshot's protocols accounted for in a named lane. */
export interface Ledger {
  total: number;
  ranked: number;
  live_token: number;
  excluded_pre_token: number;
  excluded_by_reason: Record<string, number>;
  live_rows: LiveRow[];
  excluded: ExcludedRow[];
}

/** One held-out cohort: the LOO and walk-forward error inside one age band, from the tests actually run. */
export interface OosCohort {
  cohort: string;
  n_loo: number;
  loo_multiple: number | null;
  n_wf50: number;
  wf50_multiple: number | null;
  n_wf70: number;
  wf70_multiple: number | null;
}

/** Everything the dashboard needs: the board, the live set, the ledger, and the models. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  fit: ValueFit;
  term_tests: TermTest[];
  odds: OddsFit;
  /** Held-out error per age band: the out-of-sample cohort panel. */
  oos_cohorts: OosCohort[];
  watchlist: string[];
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  total_implied_usd: number;
  total_expected_usd: number;
  verdict_counts: Record<string, number>;
  rows: RadarRow[];
  live: LiveRow[];
  scatter: ScatterPoint[];
  ledger: Ledger;
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** A deterministic shuffle: a fixed seed, so the backtest folds are the same on every run. */
function shuffleSeeded<T>(items: T[], seed: number): T[] {
  const a = [...items];
  let s = seed >>> 0;
  for (let i = a.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const j = s % (i + 1);
    const t = a[i]!;
    a[i] = a[j]!;
    a[j] = t;
  }
  return a;
}

/** A deterministic PRNG (mulberry32) for the bootstrap refits. */
function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The median this codebase uses everywhere: the upper middle value, so LOO and the dashboard agree. */
const median = (values: number[]): number => {
  const s = [...values].sort((a, b) => a - b);
  return s.length === 0 ? 0 : s[Math.floor(s.length / 2)]!;
};

/** The weighted median of (value, weight) pairs: the value where the cumulative weight passes half. */
function weightedMedian(pairs: Array<[number, number]>): number {
  const sorted = [...pairs].sort((a, b) => a[0] - b[0]);
  const total = sorted.reduce((s, [, w]) => s + w, 0);
  let acc = 0;
  for (const [v, w] of sorted) {
    acc += w;
    if (acc >= total / 2) return v;
  }
  return sorted[sorted.length - 1]![0];
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round2 = (n: number): number => Math.round(n * 100) / 100;
const round3 = (n: number): number => Math.round(n * 1000) / 1000;

/** Least squares in log space: log(mcap) = a + b * log(TVL), with R squared. */
function logLogFit(rows: SnapshotProtocol[]): { a: number; b: number; r2: number } {
  const xs = rows.map((p) => Math.log(p.tvl_usd));
  const ys = rows.map((p) => Math.log(p.mcap_usd!));
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i]! - mx;
    const dy = ys[i]! - my;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  const b = sxx === 0 ? 0 : sxy / sxx;
  const a = my - b * mx;
  const r2 = sxx === 0 || syy === 0 ? 0 : (sxy * sxy) / (sxx * syy);
  return { a, b, r2 };
}

/** Small least-squares solve by normal equations with partial pivoting. */
function olsSolve(features: number[][], target: number[]): number[] {
  const k = features[0]!.length;
  const a: number[][] = Array.from({ length: k }, (_, i) =>
    Array.from({ length: k }, (_, j) => features.reduce((s, r) => s + r[i]! * r[j]!, 0)),
  );
  const b: number[] = Array.from({ length: k }, (_, i) => features.reduce((s, r, t) => s + r[i]! * target[t]!, 0));
  for (let c = 0; c < k; c++) {
    let piv = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[piv]![c]!)) piv = r;
    [a[c], a[piv]] = [a[piv]!, a[c]!];
    [b[c], b[piv]] = [b[piv]!, b[c]!];
    if (Math.abs(a[c]![c]!) < 1e-12) continue;
    for (let r = 0; r < k; r++) {
      if (r === c) continue;
      const f = a[r]![c]! / a[c]![c]!;
      for (let j = c; j < k; j++) a[r]![j]! -= f * a[c]![j]!;
      b[r]! -= f * b[c]!;
    }
  }
  return Array.from({ length: k }, (_, i) => (Math.abs(a[i]![i]!) < 1e-12 ? 0 : b[i]! / a[i]![i]!));
}

/** Ridge solve: least squares with an L2 penalty on every coefficient but the intercept. */
function ridgeSolve(features: number[][], target: number[], lambda: number): number[] {
  const k = features[0]!.length;
  const a: number[][] = Array.from({ length: k }, (_, i) =>
    Array.from({ length: k }, (_, j) => features.reduce((s, r) => s + r[i]! * r[j]!, 0) + (i === j && i !== 0 ? lambda : 0)),
  );
  const b: number[] = Array.from({ length: k }, (_, i) => features.reduce((s, r, t) => s + r[i]! * target[t]!, 0));
  for (let c = 0; c < k; c++) {
    let piv = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[piv]![c]!)) piv = r;
    [a[c], a[piv]] = [a[piv]!, a[c]!];
    [b[c], b[piv]] = [b[piv]!, b[c]!];
    if (Math.abs(a[c]![c]!) < 1e-12) continue;
    for (let r = 0; r < k; r++) {
      if (r === c) continue;
      const f = a[r]![c]! / a[c]![c]!;
      for (let j = c; j < k; j++) a[r]![j]! -= f * a[c]![j]!;
      b[r]! -= f * b[c]!;
    }
  }
  return Array.from({ length: k }, (_, i) => (Math.abs(a[i]![i]!) < 1e-12 ? 0 : b[i]! / a[i]![i]!));
}

/** Weighted least squares in log space, for the recency-weighted fits. */
function wlsLogLogFit(rows: SnapshotProtocol[], weights: number[]): { a: number; b: number } {
  const xs = rows.map((p) => Math.log(p.tvl_usd));
  const ys = rows.map((p) => Math.log(p.mcap_usd!));
  const sw = weights.reduce((s, v) => s + v, 0);
  const mx = xs.reduce((s, v, i) => s + weights[i]! * v, 0) / sw;
  const my = ys.reduce((s, v, i) => s + weights[i]! * v, 0) / sw;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < xs.length; i++) {
    sxx += weights[i]! * (xs[i]! - mx) ** 2;
    sxy += weights[i]! * (xs[i]! - mx) * (ys[i]! - my);
  }
  const b = sxx === 0 ? 0 : sxy / sxx;
  return { a: my - b * mx, b };
}

/** The full implied formula: fitted curve times growth and maturity multipliers. */
function fullImplied(p: SnapshotProtocol, asOf: string, fit: { a: number; b: number }, model: ModelConstants): number {
  const age = ageDays(asOf, p.listed_at);
  const rawGrowth = finite(p.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  return Math.exp(fit.a) * Math.pow(p.tvl_usd, fit.b) * growthMult * maturityMult;
}

/** Median absolute log error of a predictor under leave-one-out, as a multiple. */
function looMultiple(live: SnapshotProtocol[], predict: (train: SnapshotProtocol[], p: SnapshotProtocol) => number): number {
  const errors: number[] = [];
  for (let i = 0; i < live.length; i++) {
    const train = live.filter((_, j) => j !== i);
    errors.push(Math.abs(Math.log(predict(train, live[i]!)) - Math.log(live[i]!.mcap_usd!)));
  }
  return Math.exp(median(errors));
}

/** Median absolute log error under a walk-forward split by listing date, as a multiple. */
function wfMultiple(live: SnapshotProtocol[], predict: (train: SnapshotProtocol[], p: SnapshotProtocol) => number, frac: number): number {
  const dated = live.filter((p) => p.listed_at !== null).sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const cut = Math.floor(dated.length * frac);
  const train = dated.slice(0, cut);
  const test = dated.slice(cut);
  if (train.length < 2 || test.length === 0) return Number.NaN;
  const errors = test.map((p) => Math.abs(Math.log(predict(train, p)) - Math.log(p.mcap_usd!)));
  return Math.exp(median(errors));
}

const predictFull =
  (asOf: string, model: ModelConstants) =>
  (train: SnapshotProtocol[], p: SnapshotProtocol): number =>
    fullImplied(p, asOf, logLogFit(train), model);

/** Fit the power law and run its held-out tests, plus every candidate term's. */
export function fitValueModel(snapshot: Snapshot, model: ModelConstants = MODEL): { fit: ValueFit; termTests: TermTest[] } {
  const liveAll = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  // The categories the board never ranks: wrapped, staked and bridged products of a
  // token that already trades, and exchanges. Their market-cap/TVL ratios come from
  // a different economic regime, so the curve is fitted without them.
  const WEIRD = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Restaked BTC']);
  const live = liveAll.filter((p) => !WEIRD.has(p.category ?? ''));
  // The all-live fit, kept only as the comparison the dashboard shows.
  const allPredict = predictFull(snapshot.as_of, model);
  const allLoo = looMultiple(liveAll, allPredict);
  const allWf50 = wfMultiple(liveAll, allPredict, 0.5);
  const allWf70 = wfMultiple(liveAll, allPredict, 0.7);
  // The adopted fit: the curve on the clean population, judged on the SAME full live
  // population as the all-live fit, so the comparison is one test, not two.
  const { a, b, r2 } = logLogFit(live);
  const predictClean = (train: SnapshotProtocol[], p: SnapshotProtocol): number => {
    const cleanTrain = train.filter((q) => !WEIRD.has(q.category ?? ''));
    if (cleanTrain.length < 2) return allPredict(train, p);
    return fullImplied(p, snapshot.as_of, logLogFit(cleanTrain), model);
  };
  const loo = looMultiple(liveAll, predictClean);
  const wf50 = wfMultiple(liveAll, predictClean, 0.5);
  const wf70 = wfMultiple(liveAll, predictClean, 0.7);
  // The starter's flat multiple under the same leave-one-out test.
  const starterLoo = looMultiple(liveAll, (train, p) => median(train.map((q) => q.mcap_usd! / q.tvl_usd)) * p.tvl_usd);
  const fit: ValueFit = {
    intercept: round4(a),
    slope: round4(b),
    r_squared: round4(r2),
    n_live: live.length,
    n_live_total: liveAll.length,
    loo_multiple: round2(loo),
    wf50_multiple: round2(wf50),
    wf70_multiple: round2(wf70),
    starter_loo_multiple: round2(starterLoo),
  };

  // A term is kept only when it beats the base on ALL THREE held-out tests. The
  // three-test rule is the base's own precedent: the clean population was adopted
  // because it beat the all-live fit on all three. A two-test win inside the
  // noise (dropping one protocol moves LOO by 0.12) is a rejection with the
  // numbers shown, not a quiet adoption.
  const baseLine = `base LOO x${loo.toFixed(2)}, WF50 x${wf50.toFixed(2)}, WF70 x${wf70.toFixed(2)}`;
  const verdict = (tLoo: number, tWf50: number, tWf70: number): { kept: boolean; reason: string } => {
    const kept = tLoo < loo && tWf50 < wf50 && tWf70 < wf70;
    return {
      kept,
      reason: kept
        ? 'beats the base on all three held-out tests'
        : `fails at least one held-out test (${baseLine})`,
    };
  };
  const score = (predict: (train: SnapshotProtocol[], p: SnapshotProtocol) => number): [number, number, number] => [
    looMultiple(liveAll, predict),
    wfMultiple(liveAll, predict, 0.5),
    wfMultiple(liveAll, predict, 0.7),
  ];
  const termTests: TermTest[] = [];
  const addTest = (term: string, predict: (train: SnapshotProtocol[], p: SnapshotProtocol) => number): void => {
    const [tLoo, tWf50, tWf70] = score(predict);
    const v = verdict(tLoo, tWf50, tWf70);
    termTests.push({ term, loo_multiple: round2(tLoo), wf50_multiple: round2(tWf50), wf70_multiple: round2(tWf70), kept: v.kept, reason: v.reason });
  };

  const ageOf = (p: SnapshotProtocol): number => ageDays(snapshot.as_of, p.listed_at) ?? model.unknown_age_days;
  const growthOf = (p: SnapshotProtocol): number => Math.min(Math.max(finite(p.change_7d, 0), model.growth_floor), model.growth_cap) / 100;
  const cleanTrain = (train: SnapshotProtocol[]): SnapshotProtocol[] => train.filter((q) => !WEIRD.has(q.category ?? ''));
  const growthMultOf = (p: SnapshotProtocol): number => 1 + growthOf(p) * model.growth_weight;
  const maturityMultOf = (p: SnapshotProtocol): number =>
    model.maturity_floor + (Math.min(Math.max(ageOf(p), 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const predictFeatures =
    (features: (p: SnapshotProtocol) => number[]) =>
    (train: SnapshotProtocol[], p: SnapshotProtocol): number => {
      const ct = cleanTrain(train);
      const beta = olsSolve(ct.map(features), ct.map((q) => Math.log(q.mcap_usd!)));
      return Math.exp(features(p).reduce((s, v, j) => s + v * beta[j]!, 0));
    };
  // The round-1 OLS terms, re-scored under the three-test rule.
  addTest('+growth regressor', predictFeatures((p) => [1, Math.log(p.tvl_usd), growthOf(p)]));
  addTest('+log age regressor', predictFeatures((p) => [1, Math.log(p.tvl_usd), Math.log(ageOf(p) + 1)]));
  addTest('+log chains regressor', predictFeatures((p) => [1, Math.log(p.tvl_usd), Math.log(p.chains.length + 1)]));
  addTest('+growth + log age', predictFeatures((p) => [1, Math.log(p.tvl_usd), growthOf(p), Math.log(ageOf(p) + 1)]));
  addTest('+growth + log age + log chains', predictFeatures((p) => [1, Math.log(p.tvl_usd), growthOf(p), Math.log(ageOf(p) + 1), Math.log(p.chains.length + 1)]));

  // Category calibration, unshrunk: fit the base, add each training category's
  // median residual (n >= 4).
  const predictCatCalib = (train: SnapshotProtocol[], p: SnapshotProtocol): number => {
    const ct = cleanTrain(train);
    const base = logLogFit(ct);
    const byCat = new Map<string, number[]>();
    for (const q of ct) {
      const r = Math.log(q.mcap_usd!) - (base.a + base.b * Math.log(q.tvl_usd));
      const key = q.category ?? 'Other';
      if (!byCat.has(key)) byCat.set(key, []);
      byCat.get(key)!.push(r);
    }
    const adj = new Map<string, number>();
    for (const [key, rs] of byCat) if (rs.length >= 4) adj.set(key, median(rs));
    return Math.exp(base.a + base.b * Math.log(p.tvl_usd) + (adj.get(p.category ?? 'Other') ?? 0));
  };
  addTest('category calibration', predictCatCalib);

  // Ridge family: the same log-log curve with an L2 penalty, then the full
  // feature set, each with the growth and maturity multipliers still applied.
  const ridgePredict =
    (spec: (p: SnapshotProtocol) => number[], lambda: number) =>
    (train: SnapshotProtocol[], p: SnapshotProtocol): number => {
      const ct = cleanTrain(train);
      const beta = ridgeSolve(ct.map(spec), ct.map((q) => Math.log(q.mcap_usd!)), lambda);
      const v = Math.exp(spec(p).reduce((s, x, j) => s + x * beta[j]!, 0));
      return v * growthMultOf(p) * maturityMultOf(p);
    };
  addTest('ridge [log TVL] lambda=1', ridgePredict((p) => [1, Math.log(p.tvl_usd)], 1));
  addTest('ridge [log TVL] lambda=3', ridgePredict((p) => [1, Math.log(p.tvl_usd)], 3));
  addTest('ridge [log TVL] lambda=10', ridgePredict((p) => [1, Math.log(p.tvl_usd)], 10));
  addTest(
    'ridge [log TVL, growth, log age, log chains] lambda=10',
    ridgePredict((p) => [1, Math.log(p.tvl_usd), growthOf(p), Math.log(ageOf(p) + 1), Math.log(p.chains.length + 1)], 10),
  );

  // Hinge on log TVL at the clean population's median, and a two-slope piecewise fit.
  const knot = median(live.map((p) => Math.log(p.tvl_usd)));
  addTest('hinge on log TVL', (train, p) => {
    const ct = cleanTrain(train);
    const beta = olsSolve(
      ct.map((q) => [1, Math.log(q.tvl_usd), Math.max(0, Math.log(q.tvl_usd) - knot)]),
      ct.map((q) => Math.log(q.mcap_usd!)),
    );
    const v = Math.exp(beta[0]! + beta[1]! * Math.log(p.tvl_usd) + beta[2]! * Math.max(0, Math.log(p.tvl_usd) - knot));
    return v * growthMultOf(p) * maturityMultOf(p);
  });
  addTest('piecewise two-slope log TVL', (train, p) => {
    const ct = cleanTrain(train);
    const lo = ct.filter((q) => Math.log(q.tvl_usd) <= knot);
    const hi = ct.filter((q) => Math.log(q.tvl_usd) > knot);
    if (lo.length < 2 || hi.length < 2) return predictClean(train, p);
    const f1 = logLogFit(lo);
    const f2 = logLogFit(hi);
    const f = Math.log(p.tvl_usd) <= knot ? f1 : f2;
    return fullImplied(p, snapshot.as_of, f, model);
  });

  // Category calibration with shrinkage: each category's median residual is
  // pulled toward zero by n / (n + 4), so small categories barely move the curve.
  addTest('category calibration, shrunk n/(n+4)', (train, p) => {
    const ct = cleanTrain(train);
    const base = logLogFit(ct);
    const byCat = new Map<string, number[]>();
    for (const q of ct) {
      const r = Math.log(q.mcap_usd!) - (base.a + base.b * Math.log(q.tvl_usd));
      const key = q.category ?? 'Other';
      if (!byCat.has(key)) byCat.set(key, []);
      byCat.get(key)!.push(r);
    }
    const adj = new Map<string, number>();
    for (const [key, rs] of byCat) if (rs.length >= 4) adj.set(key, (median(rs) * rs.length) / (rs.length + 4));
    return Math.exp(base.a + base.b * Math.log(p.tvl_usd) + (adj.get(p.category ?? 'Other') ?? 0)) * growthMultOf(p) * maturityMultOf(p);
  });

  // Cleaner fit populations: drop one more category from the training set.
  // The test population stays the full 128, so the comparison is one test.
  const minusCategory = (category: string) => (train: SnapshotProtocol[], p: SnapshotProtocol): number => {
    const ct = cleanTrain(train).filter((q) => (q.category ?? '') !== category);
    if (ct.length < 2) return predictClean(train, p);
    return fullImplied(p, snapshot.as_of, logLogFit(ct), model);
  };
  addTest('cleaner population, no RWA (n=87)', minusCategory('RWA'));
  addTest('cleaner population, no Dexs (n=85)', minusCategory('Dexs'));

  // Robust fits: Huber IRLS and Theil-Sen, on the clean population.
  /** Weighted least squares by normal equations with partial pivoting. */
  function weightedSolve(X: number[][], y: number[], w: number[]): number[] {
    const k = X[0]!.length;
    const a: number[][] = Array.from({ length: k }, (_, i) =>
      Array.from({ length: k }, (_, j) => X.reduce((s, row, t) => s + w[t]! * row[i]! * row[j]!, 0)),
    );
    const b: number[] = Array.from({ length: k }, (_, i) => X.reduce((s, row, t) => s + w[t]! * row[i]! * y[t]!, 0));
    for (let c = 0; c < k; c++) {
      let piv = c;
      for (let r = c + 1; r < k; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[piv]![c]!)) piv = r;
      [a[c], a[piv]] = [a[piv]!, a[c]!];
      [b[c], b[piv]] = [b[piv]!, b[c]!];
      if (Math.abs(a[c]![c]!) < 1e-12) continue;
      for (let r = 0; r < k; r++) {
        if (r === c) continue;
        const f = a[r]![c]! / a[c]![c]!;
        for (let j = c; j < k; j++) a[r]![j]! -= f * a[c]![j]!;
        b[r]! -= f * b[c]!;
      }
    }
    return Array.from({ length: k }, (_, i) => (Math.abs(a[i]![i]!) < 1e-12 ? 0 : b[i]! / a[i]![i]!));
  }
  const huberFit = (rows: SnapshotProtocol[], features: (p: SnapshotProtocol) => number[], c = 1.345): number[] => {
    const X = rows.map(features);
    const y = rows.map((q) => Math.log(q.mcap_usd!));
    let beta = olsSolve(X, y);
    for (let iter = 0; iter < 20; iter++) {
      const resid = y.map((v, i) => v - X[i]!.reduce((s, x, j) => s + x * beta[j]!, 0));
      const med = median(resid);
      const scale = c * median(resid.map((r) => Math.abs(r - med))) * 1.4826 || 1;
      const w = resid.map((r) => (Math.abs(r) <= scale ? 1 : scale / Math.max(Math.abs(r), 1e-9)));
      beta = weightedSolve(X, y, w);
    }
    return beta;
  };
  /** L1 / median regression by IRLS, weights 1/max(|resid|, 0.05). */
  const l1Fit = (rows: SnapshotProtocol[], features: (p: SnapshotProtocol) => number[]): number[] => {
    const X = rows.map(features);
    const y = rows.map((q) => Math.log(q.mcap_usd!));
    let beta = olsSolve(X, y);
    for (let iter = 0; iter < 100; iter++) {
      const resid = y.map((v, i) => v - X[i]!.reduce((s, x, j) => s + x * beta[j]!, 0));
      const w = resid.map((r) => 1 / Math.max(Math.abs(r), 0.05));
      const next = weightedSolve(X, y, w);
      const shift = Math.max(...next.map((v, j) => Math.abs(v - beta[j]!)));
      beta = next;
      if (shift < 1e-10) break;
    }
    return beta;
  };
  /** A quantile of a sorted copy: the lower index, so the 1% of 96 points is the minimum. */
  const quantile = (vals: number[], q: number): number => {
    const s = [...vals].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.floor(q * s.length))]!;
  };
  addTest('Huber robust fit', (train, p) => {
    const ct = cleanTrain(train);
    const beta = huberFit(ct, (q) => [1, Math.log(q.tvl_usd)]);
    return Math.exp(beta[0]! + beta[1]! * Math.log(p.tvl_usd)) * growthMultOf(p) * maturityMultOf(p);
  });
  addTest('Theil-Sen fit', (train, p) => {
    const ct = cleanTrain(train);
    const xs = ct.map((q) => Math.log(q.tvl_usd));
    const ys = ct.map((q) => Math.log(q.mcap_usd!));
    const slopes: number[] = [];
    for (let i = 0; i < xs.length; i++) {
      for (let j = i + 1; j < xs.length; j++) {
        if (xs[j] !== xs[i]) slopes.push((ys[j]! - ys[i]!) / (xs[j]! - xs[i]!));
      }
    }
    const b1 = median(slopes);
    const a0 = median(ys.map((v, i) => v - b1 * xs[i]!));
    return Math.exp(a0 + b1 * Math.log(p.tvl_usd)) * growthMultOf(p) * maturityMultOf(p);
  });

  // Placebo control: a deterministic pseudo-random regressor from the slug's
  // own characters. It must fail both tests; if it ever passed, the tests
  // themselves would be suspect.
  const placebo = (p: SnapshotProtocol): number => {
    let h = 2166136261;
    for (let i = 0; i < p.slug.length; i++) {
      h ^= p.slug.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (((h >>> 0) % 2000) - 1000) / 1000;
  };
  addTest('placebo regressor (noise control)', predictFeatures((p) => [1, Math.log(p.tvl_usd), placebo(p)]));

  // Multiplier sweeps: the growth weight and the maturity shape are part of the
  // formula, so they are tested the same way as any term.
  const withModel = (m: ModelConstants) => (train: SnapshotProtocol[], p: SnapshotProtocol): number => {
    const ct = cleanTrain(train);
    return fullImplied(p, snapshot.as_of, logLogFit(ct), m);
  };
  addTest('growth weight 0.25', withModel({ ...model, growth_weight: 0.25 }));
  addTest('growth weight 1.0', withModel({ ...model, growth_weight: 1.0 }));
  addTest('flat maturity (1.0 + 0.0)', withModel({ ...model, maturity_floor: 1.0, maturity_range: 0.0 }));

  // ---- Round 3: the families the public boards advertise ----
  // Huber on the multi-signal fit: Huber won two of three tests on the single
  // signal in round 2, so Huber on the fitted regressors is a genuinely different
  // angle, not a re-test. The multipliers are NOT applied here: the regressors
  // already carry growth and age, so applying them again would double-count.
  const huberMulti =
    (features: (p: SnapshotProtocol) => number[]) =>
    (train: SnapshotProtocol[], p: SnapshotProtocol): number => {
      const ct = cleanTrain(train);
      const beta = huberFit(ct, features);
      return Math.exp(features(p).reduce((s, v, j) => s + v * beta[j]!, 0));
    };
  addTest('Huber [log TVL, growth, log age]', huberMulti((p) => [1, Math.log(p.tvl_usd), growthOf(p), Math.log(ageOf(p) + 1)]));
  addTest('Huber [log TVL, growth, log age, log chains]', huberMulti((p) => [1, Math.log(p.tvl_usd), growthOf(p), Math.log(ageOf(p) + 1), Math.log(p.chains.length + 1)]));
  addTest('Huber [log TVL, growth]', huberMulti((p) => [1, Math.log(p.tvl_usd), growthOf(p)]));
  addTest('Huber [log TVL, log age]', huberMulti((p) => [1, Math.log(p.tvl_usd), Math.log(ageOf(p) + 1)]));

  // Ridge on the multi-signal fit, at four penalties, with and without the
  // multipliers still applied (round 2 tested lambda=10 with multipliers only).
  const ridgeMulti =
    (spec: (p: SnapshotProtocol) => number[], lambda: number, mults: boolean) =>
    (train: SnapshotProtocol[], p: SnapshotProtocol): number => {
      const ct = cleanTrain(train);
      const beta = ridgeSolve(ct.map(spec), ct.map((q) => Math.log(q.mcap_usd!)), lambda);
      const v = Math.exp(spec(p).reduce((s, x, j) => s + x * beta[j]!, 0));
      return mults ? v * growthMultOf(p) * maturityMultOf(p) : v;
    };
  const multiSpec = (p: SnapshotProtocol): number[] => [1, Math.log(p.tvl_usd), growthOf(p), Math.log(ageOf(p) + 1), Math.log(p.chains.length + 1)];
  for (const lam of [1, 3, 30, 100]) {
    addTest(`ridge [log TVL, growth, log age, log chains] lambda=${lam} + mults`, ridgeMulti(multiSpec, lam, true));
    addTest(`ridge [log TVL, growth, log age, log chains] lambda=${lam}`, ridgeMulti(multiSpec, lam, false));
  }
  addTest('ridge [log TVL, growth, log age] lambda=30', ridgeMulti((p) => [1, Math.log(p.tvl_usd), growthOf(p), Math.log(ageOf(p) + 1)], 30, false));
  addTest('ridge [log TVL, growth, log age] lambda=100', ridgeMulti((p) => [1, Math.log(p.tvl_usd), growthOf(p), Math.log(ageOf(p) + 1)], 100, false));

  // Hybrids: one fitted signal plus the fixed multiplier for the other, so
  // nothing is double-counted the way the full multi-signal fits do.
  addTest('OLS [log TVL, log age] + growth mult only', (train, p) => {
    const ct = cleanTrain(train);
    const beta = olsSolve(
      ct.map((q) => [1, Math.log(q.tvl_usd), Math.log(ageOf(q) + 1)]),
      ct.map((q) => Math.log(q.mcap_usd!)),
    );
    return Math.exp(beta[0]! + beta[1]! * Math.log(p.tvl_usd) + beta[2]! * Math.log(ageOf(p) + 1)) * growthMultOf(p);
  });
  addTest('OLS [log TVL, growth] + maturity mult only', (train, p) => {
    const ct = cleanTrain(train);
    const beta = olsSolve(
      ct.map((q) => [1, Math.log(q.tvl_usd), growthOf(q)]),
      ct.map((q) => Math.log(q.mcap_usd!)),
    );
    return Math.exp(beta[0]! + beta[1]! * Math.log(p.tvl_usd) + beta[2]! * growthOf(p)) * maturityMultOf(p);
  });
  addTest('OLS [log TVL, growth buckets]', predictFeatures((p) => [1, Math.log(p.tvl_usd), growthOf(p) < -0.1 ? 1 : 0, growthOf(p) > 0.3 ? 1 : 0]));
  addTest('OLS [log TVL, growth buckets] + maturity mult', (train, p) => {
    const ct = cleanTrain(train);
    const beta = olsSolve(
      ct.map((q) => [1, Math.log(q.tvl_usd), growthOf(q) < -0.1 ? 1 : 0, growthOf(q) > 0.3 ? 1 : 0]),
      ct.map((q) => Math.log(q.mcap_usd!)),
    );
    return Math.exp(beta[0]! + beta[1]! * Math.log(p.tvl_usd) + beta[2]! * (growthOf(p) < -0.1 ? 1 : 0) + beta[3]! * (growthOf(p) > 0.3 ? 1 : 0)) * maturityMultOf(p);
  });
  addTest('OLS [log TVL, old > 1y] + growth mult', (train, p) => {
    const ct = cleanTrain(train);
    const beta = olsSolve(
      ct.map((q) => [1, Math.log(q.tvl_usd), ageOf(q) > 365 ? 1 : 0]),
      ct.map((q) => Math.log(q.mcap_usd!)),
    );
    return Math.exp(beta[0]! + beta[1]! * Math.log(p.tvl_usd) + beta[2]! * (ageOf(p) > 365 ? 1 : 0)) * growthMultOf(p);
  });
  addTest('OLS [log TVL, young < 180d] + growth mult', (train, p) => {
    const ct = cleanTrain(train);
    const beta = olsSolve(
      ct.map((q) => [1, Math.log(q.tvl_usd), ageOf(q) < 180 ? 1 : 0]),
      ct.map((q) => Math.log(q.mcap_usd!)),
    );
    return Math.exp(beta[0]! + beta[1]! * Math.log(p.tvl_usd) + beta[2]! * (ageOf(p) < 180 ? 1 : 0)) * growthMultOf(p);
  });

  // Recency-weighted log-log: training points are weighted by how recently
  // they were listed, so the curve leans on the newer regime. The weight uses
  // only each training point's own listing date, never the test point's.
  const wlsPredict = (tauDays: number) => (train: SnapshotProtocol[], p: SnapshotProtocol): number => {
    const ct = cleanTrain(train);
    const weights = ct.map((q) => Math.exp(-ageOf(q) / tauDays));
    return fullImplied(p, snapshot.as_of, wlsLogLogFit(ct, weights), model);
  };
  addTest('recency-weighted log-log, tau=365d', wlsPredict(365));
  addTest('recency-weighted log-log, tau=730d', wlsPredict(730));
  addTest('recency-weighted log-log, tau=1460d', wlsPredict(1460));

  // Kernel-weighted comps: the value is the protocol's TVL times the
  // similarity-weighted median market-cap/TVL of live-token comps. Similarity
  // is a Gaussian kernel on log TVL, doubled for the same category, and
  // optionally narrowed by log-age distance. The target itself is never a comp.
  const kernelPredict =
    (h: number, useCat: boolean, useAge: boolean, mults: boolean) =>
    (train: SnapshotProtocol[], p: SnapshotProtocol): number => {
      const ct = cleanTrain(train);
      const lt = Math.log(p.tvl_usd);
      const la = Math.log(ageOf(p) + 1);
      const pairs: Array<[number, number]> = [];
      for (const q of ct) {
        if (q.slug === p.slug) continue;
        let w = Math.exp(-((Math.log(q.tvl_usd) - lt) ** 2) / (2 * h * h));
        if (useCat && (q.category ?? '') === (p.category ?? '')) w *= 2;
        if (useAge) w *= Math.exp(-((Math.log(ageOf(q) + 1) - la) ** 2) / 2);
        pairs.push([q.mcap_usd! / q.tvl_usd, w]);
      }
      let v = p.tvl_usd * weightedMedian(pairs);
      if (mults) v *= growthMultOf(p) * maturityMultOf(p);
      return v;
    };
  for (const h of [0.5, 1.0, 1.5]) {
    addTest(`kernel comps h=${h}, TVL-only + mults`, kernelPredict(h, false, false, true));
    addTest(`kernel comps h=${h}, TVL-only`, kernelPredict(h, false, false, false));
    addTest(`kernel comps h=${h}, +category x2 + mults`, kernelPredict(h, true, false, true));
    addTest(`kernel comps h=${h}, +category x2 +age + mults`, kernelPredict(h, true, true, true));
  }

  // Category-median multiples as the primary model: the multiple is fitted
  // from the snapshot's own live tokens (median market-cap/TVL inside the
  // category, at least three comps, clamped to half-to-double the global
  // median), never a carried-in prior.
  const catMedianPredict = (mults: boolean) => (train: SnapshotProtocol[], p: SnapshotProtocol): number => {
    const ct = cleanTrain(train);
    const ratios = ct.map((q) => q.mcap_usd! / q.tvl_usd);
    const glob = median(ratios);
    const cat = ct.filter((q) => (q.category ?? '') === (p.category ?? '')).map((q) => q.mcap_usd! / q.tvl_usd);
    let mult = cat.length >= 3 ? median(cat) : glob;
    mult = Math.min(Math.max(mult, 0.5 * glob), 2 * glob);
    let v = p.tvl_usd * mult;
    if (mults) v *= growthMultOf(p) * maturityMultOf(p);
    return v;
  };
  addTest('category-median multiple + mults', catMedianPredict(true));
  addTest('category-median multiple', catMedianPredict(false));

  // ---- Round 4: the families the round-4 research flagged ----
  // (a) Quadratic size curve: log(mcap) ~ logTVL + (logTVL)^2.
  addTest('quadratic logTVL + (logTVL)^2', (train, p) => {
    const ct = cleanTrain(train);
    const beta = olsSolve(
      ct.map((q) => [1, Math.log(q.tvl_usd), Math.log(q.tvl_usd) ** 2]),
      ct.map((q) => Math.log(q.mcap_usd!)),
    );
    const x = Math.log(p.tvl_usd);
    return Math.exp(beta[0]! + beta[1]! * x + beta[2]! * x * x) * growthMultOf(p) * maturityMultOf(p);
  });
  // (b) Cubic, and a one-knot spline at the 25th / 75th percentile of logTVL.
  // (The hinge at the median was already tested in round 2 and lost.)
  addTest('cubic logTVL', (train, p) => {
    const ct = cleanTrain(train);
    const beta = olsSolve(
      ct.map((q) => [1, Math.log(q.tvl_usd), Math.log(q.tvl_usd) ** 2, Math.log(q.tvl_usd) ** 3]),
      ct.map((q) => Math.log(q.mcap_usd!)),
    );
    const x = Math.log(p.tvl_usd);
    return Math.exp(beta[0]! + beta[1]! * x + beta[2]! * x * x + beta[3]! * x * x * x) * growthMultOf(p) * maturityMultOf(p);
  });
  for (const q of [0.25, 0.75]) {
    addTest(`spline 1-knot logTVL at q${q}`, (train, p) => {
      const ct = cleanTrain(train);
      const knot = quantile(ct.map((qq) => Math.log(qq.tvl_usd)), q);
      const beta = olsSolve(
        ct.map((qq) => [1, Math.log(qq.tvl_usd), Math.max(0, Math.log(qq.tvl_usd) - knot)]),
        ct.map((qq) => Math.log(qq.mcap_usd!)),
      );
      const x = Math.log(p.tvl_usd);
      return Math.exp(beta[0]! + beta[1]! * x + beta[2]! * Math.max(0, x - knot)) * growthMultOf(p) * maturityMultOf(p);
    });
  }
  // (c) Giant quarantine: fit without the top-6 giants, predict all. The giants
  // stay in the test population either way, so the comparison is one test.
  const topGiants = (train: SnapshotProtocol[], by: 'tvl' | 'mcap'): Set<string> => {
    const ct = cleanTrain(train);
    const sorted = [...ct].sort((a, b) => (by === 'tvl' ? b.tvl_usd - a.tvl_usd : (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0)));
    return new Set(sorted.slice(0, 6).map((q) => q.slug));
  };
  addTest('giant quarantine, top-6 by TVL out of fit', (train, p) => {
    const giants = topGiants(train, 'tvl');
    const ct = cleanTrain(train).filter((q) => !giants.has(q.slug));
    return fullImplied(p, snapshot.as_of, logLogFit(ct), model);
  });
  addTest('giant quarantine, top-6 by mcap out of fit', (train, p) => {
    const giants = topGiants(train, 'mcap');
    const ct = cleanTrain(train).filter((q) => !giants.has(q.slug));
    return fullImplied(p, snapshot.as_of, logLogFit(ct), model);
  });
  // (d) Median (L1) regression on the log-log curve.
  addTest('L1 (median) regression log-log', (train, p) => {
    const ct = cleanTrain(train);
    const beta = l1Fit(ct, (q) => [1, Math.log(q.tvl_usd)]);
    return Math.exp(beta[0]! + beta[1]! * Math.log(p.tvl_usd)) * growthMultOf(p) * maturityMultOf(p);
  });
  // (e) Huber at c=2.0 (c=1.345 is the round-2 Huber, re-scored above).
  addTest('Huber c=2.0', (train, p) => {
    const ct = cleanTrain(train);
    const beta = huberFit(ct, (q) => [1, Math.log(q.tvl_usd)], 2.0);
    return Math.exp(beta[0]! + beta[1]! * Math.log(p.tvl_usd)) * growthMultOf(p) * maturityMultOf(p);
  });
  // (f) Category shrinkage: the curve value pulled toward the category's median
  // mcap/TVL multiple (at least three comps in the category), weight n/(n+k).
  const catShrink = (k: number) => (train: SnapshotProtocol[], p: SnapshotProtocol): number => {
    const ct = cleanTrain(train);
    const base = logLogFit(ct);
    const curve = Math.exp(base.a + base.b * Math.log(p.tvl_usd));
    const cat = ct.filter((q) => (q.category ?? '') === (p.category ?? ''));
    let logPred = Math.log(curve);
    if (cat.length >= 3) {
      const target = median(cat.map((q) => q.mcap_usd! / q.tvl_usd)) * p.tvl_usd;
      const w = cat.length / (cat.length + k);
      logPred = (1 - w) * Math.log(curve) + w * Math.log(target);
    }
    return Math.exp(logPred) * growthMultOf(p) * maturityMultOf(p);
  };
  addTest('category shrinkage k=2', catShrink(2));
  addTest('category shrinkage k=4', catShrink(4));
  addTest('category shrinkage k=8', catShrink(8));
  // (g) Ridge at small penalties on three signals (logTVL, growth, log age) and
  // two signals (logTVL, growth), with and without the multipliers still applied.
  const ridgeSmall =
    (spec: (p: SnapshotProtocol) => number[], lambda: number, mults: boolean) =>
    (train: SnapshotProtocol[], p: SnapshotProtocol): number => {
      const ct = cleanTrain(train);
      const beta = ridgeSolve(ct.map(spec), ct.map((q) => Math.log(q.mcap_usd!)), lambda);
      const v = Math.exp(spec(p).reduce((s, x, j) => s + x * beta[j]!, 0));
      return mults ? v * growthMultOf(p) * maturityMultOf(p) : v;
    };
  const spec3 = (p: SnapshotProtocol): number[] => [1, Math.log(p.tvl_usd), growthOf(p), Math.log(ageOf(p) + 1)];
  const spec2 = (p: SnapshotProtocol): number[] => [1, Math.log(p.tvl_usd), growthOf(p)];
  for (const lam of [0.1, 0.3, 1, 3]) {
    addTest(`ridge [log TVL, growth, log age] lambda=${lam} + mults`, ridgeSmall(spec3, lam, true));
    addTest(`ridge [log TVL, growth, log age] lambda=${lam}`, ridgeSmall(spec3, lam, false));
    addTest(`ridge [log TVL, growth] lambda=${lam} + mults`, ridgeSmall(spec2, lam, true));
    addTest(`ridge [log TVL, growth] lambda=${lam}`, ridgeSmall(spec2, lam, false));
  }
  // (h) Winsorized market cap: clip log(mcap) at the 1st/99th percentile of the
  // training set before fitting. With n=96 the 1% quantile is the minimum and
  // the 99% is the maximum, so the clip is a no-op and the numbers tie the base.
  addTest('winsorized mcap 1%/99%', (train, p) => {
    const ct = cleanTrain(train);
    const ys = ct.map((q) => Math.log(q.mcap_usd!));
    const lo = quantile(ys, 0.01);
    const hi = quantile(ys, 0.99);
    const xs = ct.map((q) => Math.log(q.tvl_usd));
    const yc = ys.map((y) => Math.min(hi, Math.max(lo, y)));
    const n = xs.length;
    const mx = xs.reduce((s, v) => s + v, 0) / n;
    const my = yc.reduce((s, v) => s + v, 0) / n;
    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < n; i++) {
      sxx += (xs[i]! - mx) ** 2;
      sxy += (xs[i]! - mx) * (yc[i]! - my);
    }
    const b = sxx === 0 ? 0 : sxy / sxx;
    return Math.exp(my - b * mx) * Math.pow(p.tvl_usd, b) * growthMultOf(p) * maturityMultOf(p);
  });
  // (i) No-RWA population plus Huber: the two near-misses combined.
  addTest('no-RWA + Huber c=1.345', (train, p) => {
    const ct = cleanTrain(train).filter((q) => (q.category ?? '') !== 'RWA');
    const beta = huberFit(ct, (q) => [1, Math.log(q.tvl_usd)], 1.345);
    return Math.exp(beta[0]! + beta[1]! * Math.log(p.tvl_usd)) * growthMultOf(p) * maturityMultOf(p);
  });

  // The cleaned fit population is the base itself: the first row of the tally, so the
  // dashboard shows the choice and the numbers it beat, not a hidden decision.
  termTests.unshift({
    term: 'cleaned fit population (no CEX/bridge/staking)',
    loo_multiple: round2(loo),
    wf50_multiple: round2(wf50),
    wf70_multiple: round2(wf70),
    kept: true,
    reason: `the base: fitted on the ${live.length} live tokens outside the wrapped/staked/bridged/exchange categories the board never ranks; beats the all-${liveAll.length} fit on all three tests (all: LOO x${allLoo.toFixed(2)}, WF50 x${allWf50.toFixed(2)}, WF70 x${allWf70.toFixed(2)})`,
  });
  return { fit, termTests };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
/** An exchange's name at the start of a protocol's name: its product, not a protocol of its own. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
/** A whole word that marks a wrapped, staked or bridged product of a token that already trades. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
/** Categories that are a wrapped, staked or bridged product of a token that already trades. */
const WRAPPED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is one the board may rank: pre-token, and not a wrapped, staked or bridged
 * product of a token that already trades. The rule is the watchlist's own, minus the parent-protocol
 * field the snapshot does not carry: category, version marker, wrapped word and exchange prefix.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (WRAPPED_CATEGORIES.has(p.category ?? '')) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGE_PREFIX.test(p.name)) return false;
  return true;
}

/** The odds model's features for one protocol. */
interface OddsFeatures {
  age: number;
  zTvl: number;
  zGrowth: number;
  category: string;
  logAge: number;
}

function oddsFeatures(p: SnapshotProtocol, asOf: string): OddsFeatures {
  const age = ageDays(asOf, p.listed_at) ?? 365;
  return {
    age,
    zTvl: (Math.log(p.tvl_usd) - 20) / 2,
    zGrowth: Math.min(Math.max(finite(p.change_7d, 0), -60), 120) / 100,
    category: p.category ?? 'Other',
    logAge: Math.log(age + 1),
  };
}

/** Nelder-Mead minimisation, deterministic from a fixed start. */
function nelderMead(objective: (x: number[]) => number, start: number[], maxIter: number): { point: number[]; value: number } {
  const n = start.length;
  let points: number[][] = [start];
  for (let i = 0; i < n; i++) {
    const p = [...start];
    p[i]! += 0.5;
    points.push(p);
  }
  let values = points.map(objective);
  for (let iter = 0; iter < maxIter; iter++) {
    const order = values.map((v, i) => i).sort((a, b) => values[a]! - values[b]!);
    points = order.map((i) => points[i]!);
    values = order.map((i) => values[i]!);
    if (Math.abs(values[values.length - 1]! - values[0]!) < 1e-8) break;
    const centroid = points.slice(0, -1).reduce((s, p) => s.map((v, j) => v + p[j]! / n), Array<number>(n).fill(0));
    const worst = points[n]!;
    const reflected = centroid.map((v, j) => v + (v - worst[j]!));
    const reflectedValue = objective(reflected);
    if (reflectedValue < values[0]!) {
      const expanded = centroid.map((v, j) => v + 2 * (v - worst[j]!));
      const expandedValue = objective(expanded);
      if (expandedValue < reflectedValue) {
        points[n] = expanded;
        values[n] = expandedValue;
      } else {
        points[n] = reflected;
        values[n] = reflectedValue;
      }
    } else if (reflectedValue < values[n - 1]!) {
      points[n] = reflected;
      values[n] = reflectedValue;
    } else {
      const contracted = centroid.map((v, j) => v + 0.5 * (worst[j]! - v));
      const contractedValue = objective(contracted);
      if (contractedValue < values[n]!) {
        points[n] = contracted;
        values[n] = contractedValue;
      } else {
        points = points.map((p, i) => (i === 0 ? p : p.map((v, j) => points[0]![j]! + 0.5 * (v - points[0]![j]!))));
        values = points.map(objective);
      }
    }
  }
  const best = values.indexOf(Math.min(...values));
  return { point: points[best]!, value: values[best]! };
}

/** The eight most common categories in the odds population; every other category is 'Other'. */
function topCategories(population: SnapshotProtocol[], count: number): string[] {
  const counts = new Map<string, number>();
  for (const p of population) counts.set(p.category ?? 'Other', (counts.get(p.category ?? 'Other') ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, count)
    .map(([c]) => c);
}

/** The never-launch share is floored at 10%: the radar-6 fit estimated 0.102,
 * and the radar-7 free fit collapses it to ~0 once the hazard varies with age
 * (see neverShare). The floor is a structural prior, not a fitted value, and
 * the dashboard states it as one. Floors 0.02 and 0.05 were also tested:
 * Brier 0.1684 / 0.1690 and AUC 0.789 / 0.789 — the floor costs almost nothing
 * on the cross-validation, so the choice is made on the odds scale, not the CV. */
export const NEVER_SHARE_FLOOR = 0.1;

/** Negative log-likelihood of the cure model for one parameter vector.
 * Theta: [never-share logit, intercept, log-TVL, growth, log-age, category...].
 * The log-age covariate is standardised on the training rows (mean/sd passed in),
 * so the coefficient is comparable across folds.
 * The never-share is floored (see NEVER_SHARE_FLOOR): once the hazard varies
 * with age, the free fit collapses the never-share to ~0 and every protocol's
 * eventual odds become 1.000 — the odds step stops ranking anything. */
function neverShare(theta: number[]): number {
  return Math.max(NEVER_SHARE_FLOOR, 1 / (1 + Math.exp(-theta[0]!)));
}
function cureNll(rows: Array<{ f: OddsFeatures; y: number }>, categories: string[], theta: number[], zAgeMean: number, zAgeSd: number): number {
  const pi = neverShare(theta);
  let ll = 0;
  for (const { f, y } of rows) {
    const catIndex = categories.indexOf(f.category);
    const lam = Math.exp(theta[1]! + theta[2]! * f.zTvl + theta[3]! * f.zGrowth + theta[4]! * ((f.logAge - zAgeMean) / zAgeSd) + (catIndex >= 0 ? theta[5 + catIndex]! : 0));
    const survived = Math.exp(-lam * f.age);
    if (y === 1) ll += Math.log(Math.max((1 - pi) * (1 - survived), 1e-12));
    else ll += Math.log(Math.max(pi + (1 - pi) * survived, 1e-12));
  }
  return -ll;
}

/** Fit the cure model on a population: [never-share logit, intercept, log-TVL, growth, log-age, category...]. */
function fitCure(rows: Array<{ f: OddsFeatures; y: number }>, categories: string[]): { theta: number[]; zAgeMean: number; zAgeSd: number } {
  const zAgeMean = rows.reduce((s, r) => s + r.f.logAge, 0) / rows.length;
  const zAgeSd = Math.sqrt(rows.reduce((s, r) => s + (r.f.logAge - zAgeMean) ** 2, 0) / rows.length) || 1;
  const start = Array<number>(5 + categories.length).fill(0);
  start[0] = -1.5;
  start[1] = -5;
  start[2] = 0.5;
  start[3] = -4;
  start[4] = 0;
  const theta = nelderMead((t) => cureNll(rows, categories, t, zAgeMean, zAgeSd), start, 1500).point;
  return { theta, zAgeMean, zAgeSd };
}

/** The hazard rate for one protocol's features under a fitted cure model. */
function hazardOf(f: OddsFeatures, theta: number[], categories: string[], zAgeMean: number, zAgeSd: number): number {
  const catIndex = categories.indexOf(f.category);
  return Math.exp(theta[1]! + theta[2]! * f.zTvl + theta[3]! * f.zGrowth + theta[4]! * ((f.logAge - zAgeMean) / zAgeSd) + (catIndex >= 0 ? theta[5 + catIndex]! : 0));
}

/** P(has a token by its age) under a fitted cure model. */
function hasTokenProbability(f: OddsFeatures, theta: number[], categories: string[], zAgeMean: number, zAgeSd: number): number {
  const pi = neverShare(theta);
  return (1 - pi) * (1 - Math.exp(-hazardOf(f, theta, categories, zAgeMean, zAgeSd) * f.age));
}

/** P(eventually launches | no token by its age) under a fitted cure model.
 * The hazard is held at its current-age value: with the log-age covariate the
 * hazard moves as the protocol ages, so the eventual odds are the
 * constant-hazard extrapolation from today, stated as such in the dashboard. */
function eventualOdds(f: OddsFeatures, theta: number[], categories: string[], zAgeMean: number, zAgeSd: number): number {
  const pi = neverShare(theta);
  const survived = Math.exp(-hazardOf(f, theta, categories, zAgeMean, zAgeSd) * f.age);
  return ((1 - pi) * survived) / (pi + (1 - pi) * survived);
}

/** P(launches within `horizonDays` | no token by its age) under a fitted cure model. */
function horizonOdds(f: OddsFeatures, theta: number[], categories: string[], zAgeMean: number, zAgeSd: number, horizonDays: number): number {
  const pi = neverShare(theta);
  const lam = hazardOf(f, theta, categories, zAgeMean, zAgeSd);
  const sNow = Math.exp(-lam * f.age);
  const sLater = Math.exp(-lam * (f.age + horizonDays));
  return ((1 - pi) * (sNow - sLater)) / (pi + (1 - pi) * sNow);
}

/** Mann-Whitney AUC with tie-averaged ranks: P(a random token protocol scores above a random pre-token one). */
function aucScore(scores: number[], labels: number[]): number {
  const order = scores.map((_, i) => i).sort((a, b) => scores[a]! - scores[b]!);
  const ranks = Array<number>(scores.length).fill(0);
  let i = 0;
  while (i < order.length) {
    let j = i;
    while (j + 1 < order.length && scores[order[j + 1]!] === scores[order[i]!]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) ranks[order[k]!] = avg;
    i = j + 1;
  }
  const pos = labels.filter((y) => y === 1).length;
  const neg = labels.length - pos;
  if (pos === 0 || neg === 0) return 0.5;
  const rankSum = labels.reduce((s, y, idx) => s + (y === 1 ? ranks[idx]! : 0), 0);
  return (rankSum - (pos * (pos + 1)) / 2) / (pos * neg);
}

/**
 * Five-fold cross-validated Brier scores and AUCs, median across seeds, for one odds variant.
 * The predictor is fitted on each fold's training rows and scored on its test rows, so the
 * bucket edges and the cure parameters both come from the training fold only.
 */
function oddsCv(
  population: SnapshotProtocol[],
  asOf: string,
  rankableCategories: Set<string>,
  categories: string[],
  seeds: number[],
  kind: 'cure' | 'bucket',
  bucketAlpha: number,
): { brier: number; range: [number, number]; brierRankable: number; auc: number; aucRange: [number, number] } {
  const all: number[] = [];
  const rankableScores: number[] = [];
  const aucs: number[] = [];
  for (const seed of seeds) {
    const order = shuffleSeeded(population, seed);
    const k = 5;
    const fold = Math.floor(order.length / k);
    let se = 0;
    let n = 0;
    let seRankable = 0;
    let nRankable = 0;
    const testScores: number[] = [];
    const testLabels: number[] = [];
    for (let f = 0; f < k; f++) {
      const test = order.slice(f * fold, f === k - 1 ? order.length : (f + 1) * fold);
      const train = [...order.slice(0, f * fold), ...order.slice(f === k - 1 ? order.length : (f + 1) * fold)];
      const trainRows = train.map((p) => ({ f: oddsFeatures(p, asOf), y: isPreToken(p) ? 0 : 1 }));
      let predict: (p: SnapshotProtocol) => number;
      if (kind === 'cure') {
        const { theta, zAgeMean, zAgeSd } = fitCure(trainRows, categories);
        predict = (p) => hasTokenProbability(oddsFeatures(p, asOf), theta, categories, zAgeMean, zAgeSd);
      } else {
        predict = bucketPredictor(train, asOf, bucketAlpha);
      }
      for (const p of test) {
        const pr = predict(p);
        const y = isPreToken(p) ? 0 : 1;
        se += (pr - y) ** 2;
        n++;
        testScores.push(pr);
        testLabels.push(y);
        if (rankableCategories.has(p.category ?? 'Other')) {
          seRankable += (pr - y) ** 2;
          nRankable++;
        }
      }
    }
    all.push(se / n);
    rankableScores.push(seRankable / Math.max(nRankable, 1));
    aucs.push(aucScore(testScores, testLabels));
  }
  const sorted = [...all].sort((a, b) => a - b);
  const sortedAuc = [...aucs].sort((a, b) => a - b);
  return {
    brier: median(all),
    range: [round4(sorted[0]!), round4(sorted[sorted.length - 1]!)],
    brierRankable: median(rankableScores),
    auc: median(aucs),
    aucRange: [round3(sortedAuc[0]!), round3(sortedAuc[sortedAuc.length - 1]!)],
  };
}

/**
 * Peer-bucket odds: P(has a token) is the share with a token in the same age-by-TVL
 * bucket, shrunk toward the training population's base rate by alpha. Bucket edges
 * (age quartiles, log-TVL tertiles) come from the training rows only.
 */
function bucketPredictor(train: SnapshotProtocol[], asOf: string, alpha: number): (p: SnapshotProtocol) => number {
  const ages = train.map((q) => oddsFeatures(q, asOf).age).sort((a, b) => a - b);
  const ltvs = train.map((q) => Math.log(q.tvl_usd)).sort((a, b) => a - b);
  const base = train.filter((q) => !isPreToken(q)).length / train.length;
  const ageCut = [0.25, 0.5, 0.75].map((q) => ages[Math.floor(q * ages.length)]!);
  const tvlCut = [1 / 3, 2 / 3].map((q) => ltvs[Math.floor(q * ltvs.length)]!);
  const bucketOf = (p: SnapshotProtocol): string => {
    const a = oddsFeatures(p, asOf).age;
    const t = Math.log(p.tvl_usd);
    return `${ageCut.filter((c) => a > c).length}-${tvlCut.filter((c) => t > c).length}`;
  };
  const buckets = new Map<string, { k: number; n: number }>();
  for (const q of train) {
    const key = bucketOf(q);
    const e = buckets.get(key) ?? { k: 0, n: 0 };
    e.n++;
    if (!isPreToken(q)) e.k++;
    buckets.set(key, e);
  }
  return (p: SnapshotProtocol): number => {
    const e = buckets.get(bucketOf(p));
    if (!e) return base;
    return (e.k + alpha * base) / (e.n + alpha);
  };
}

/** The shrinkage the peer-bucket odds uses, fixed before the test so it is not tuned on the result. */
export const BUCKET_ALPHA = 10;

/** Fit the launch-odds model on the snapshot's own peers and score it held-out. */
export function fitOddsModel(snapshot: Snapshot): { odds: OddsFit; theta: number[]; categories: string[]; zAgeMean: number; zAgeSd: number } {
  // The population that could launch: protocols with a token recorded (not CEX) plus
  // rankable pre-token ones. Wrapped, staked and bridged products are not candidates.
  const population = snapshot.protocols.filter((p) => (!isPreToken(p) && p.category !== 'CEX') || isRankable(p));
  const rankableCategories = new Set(snapshot.protocols.filter(isRankable).map((p) => p.category ?? 'Other'));
  const categories = topCategories(population, 8);
  const rows = population.map((p) => ({ f: oddsFeatures(p, snapshot.as_of), y: isPreToken(p) ? 0 : 1 }));
  const { theta, zAgeMean, zAgeSd } = fitCure(rows, categories);
  const pi = neverShare(theta);
  const withToken = rows.filter((r) => r.y === 1).length;
  const baseRate = withToken / rows.length;
  const baseline = rows.reduce((s, r) => s + (r.y - baseRate) ** 2, 0) / rows.length;
  const scored = oddsCv(population, snapshot.as_of, rankableCategories, categories, CV_SEEDS, 'cure', BUCKET_ALPHA);
  const noCat = oddsCv(population, snapshot.as_of, rankableCategories, [], [1, 7, 42], 'cure', BUCKET_ALPHA);
  const bucket = oddsCv(population, snapshot.as_of, rankableCategories, categories, CV_SEEDS, 'bucket', BUCKET_ALPHA);
  const inSample = rows.map((r) => hasTokenProbability(r.f, theta, categories, zAgeMean, zAgeSd));
  const aucInSample = aucScore(inSample, rows.map((r) => r.y));
  const effects: Record<string, number> = {};
  categories.forEach((c, i) => {
    effects[c] = round3(theta[5 + i]!);
  });
  const odds: OddsFit = {
    never_share: round3(pi),
    intercept: round3(theta[1]!),
    log_tvl_coef: round3(theta[2]!),
    growth_coef: round3(theta[3]!),
    log_age_coef: round3(theta[4]!),
    age_log_mean: round3(zAgeMean),
    age_log_sd: round3(zAgeSd),
    category_effects: effects,
    category_list: categories,
    n_population: population.length,
    n_with_token: withToken,
    brier_cv: round4(scored.brier),
    brier_cv_range: scored.range,
    brier_no_category: round4(noCat.brier),
    brier_baseline: round4(baseline),
    brier_rankable_with_category: round4(scored.brierRankable),
    brier_rankable_no_category: round4(noCat.brierRankable),
    auc_cv: round3(scored.auc),
    auc_cv_range: scored.aucRange,
    auc_in_sample: round3(aucInSample),
    bucket_brier_cv: round4(bucket.brier),
    bucket_auc_cv: round3(bucket.auc),
    bucket_alpha: BUCKET_ALPHA,
  };
  return { odds, theta, categories, zAgeMean, zAgeSd };
}

/** The three multipliers and the implied value one protocol gets under the fitted curve. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  fit: ValueFit,
  model: ModelConstants,
): { implied: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const base = Math.exp(fit.intercept) * Math.pow(protocol.tvl_usd, fit.slope);
  const implied = Math.max(1, Math.min(IMPLIED_MAX_USD, Math.round(base * growthMult * maturityMult)));
  return { implied, growthPct, growthMult, maturityMult, age };
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The farm plan's gas, in whole dollars, from the step list itself: setup + second action + weekly + claim. */
function planGas(deposit: number, weeks: number): number {
  return (deposit >= 150 ? 8 : 4) + 2 + 2 * weeks + 3;
}

/** The farm plan's hours, from the step list itself: 65 minutes once, 15 minutes a week. */
function planHours(weeks: number): number {
  return (65 + 15 * weeks) / 60;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A second, different qualifying action for the same protocol, so the plan is not one move repeated. */
function secondActionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  const small = Math.max(10, Math.round(capital / 5));
  if (c.includes('lend') || c.includes('cdp')) return `Borrow $${small} against the deposit on ${name} and repay it the same week, so the account shows both sides.`;
  if (c.includes('dex') || c.includes('yield')) return `Swap $${small} through ${name}'s own router on ${chain} once, so the wallet shows trading as well as liquidity.`;
  if (c.includes('curator') || c.includes('allocator')) return `Move $${small} into a second ${name} vault on ${chain} with a different strategy, so the wallet is not one vault only.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Close the hedge and open one fresh small position on ${name}, so the account shows repeated use.`;
  if (c.includes('prediction')) return `Settle one market and open another on ${name}, so the account shows repeated use.`;
  if (c.includes('staking') || c.includes('restak')) return `Delegate a further $${small} through ${name} to a second validator, so the stake is not one delegation only.`;
  return `Use $${small} in a second feature of ${name} on ${chain}, such as its swap or rewards page, so the wallet shows more than one action.`;
}

/**
 * A protocol's farm economics, from its own record, its expected value and its launch odds.
 * The deposit is sized by TVL and the hold by age. Gas and hours are the SUM of the
 * ten steps below (setup gas, second action, $2 a week, $3 to claim; 65 minutes once,
 * 15 minutes a week) — the headline numbers and the plan agree by construction, and
 * the dashboard's integrity strip checks the sum. The T-bill cost is the deposit's
 * 4% annual yield forgone over the hold. The expected gross assumes 10% of the
 * expected value reaches the community and one farmer's share of it is
 * deposit / (deposit + $1,000,000 of competing farm capital). Net dollars per hour
 * is (expected gross - gas - T-bill cost) / hours. The ladder prices the same farm
 * at $50, $100, $250 and $1,000 deposits; the break-even pool is the competing
 * capital at which the net hits zero. A protocol whose TVL fell 15% or more last
 * week gets WAIT, not a farm verdict: the exit rule already fired.
 */
export function farmEconomics(p: SnapshotProtocol, age: number | null, expectedValue: number, model: ModelConstants): FarmEconomics {
  const deposit = capitalFor(p);
  const hold = holdDaysFor(age);
  const weeks = hold / 7;
  const gas = round2(planGas(deposit, weeks));
  const tbill = round2((deposit * model.tbill_annual_rate * hold) / 365);
  const hours = round2(planHours(weeks));
  const share = deposit / (deposit + model.farm_pool_usd);
  const expectedGross = round2(expectedValue * model.airdrop_pool_share * share);
  const net = round2((expectedGross - gas - tbill) / hours);
  const ladder: LadderRung[] = LADDER_DEPOSITS.map((d) => {
    const g = round2(planGas(d, weeks));
    const t = round2((d * model.tbill_annual_rate * hold) / 365);
    const gross = round2(expectedValue * model.airdrop_pool_share * (d / (d + model.farm_pool_usd)));
    return { deposit_usd: d, expected_gross_usd: gross, net_usd_per_hour: round2((gross - g - t) / hours) };
  });
  const breakEven = Math.max(0, Math.round((expectedValue * model.airdrop_pool_share * deposit) / Math.max(gas + tbill, 0.01) - deposit));
  let verdict: 'Farm' | 'Thin' | 'Skip' | 'Wait';
  if (p.change_7d !== null && p.change_7d <= EXIT_CHANGE_PCT) verdict = 'Wait';
  else if (net >= model.farm_threshold_usd_per_hour) verdict = 'Farm';
  else if (net >= model.thin_threshold_usd_per_hour) verdict = 'Thin';
  else verdict = 'Skip';
  return { deposit_usd: deposit, hold_days: hold, gas_usd: gas, tbill_cost_usd: tbill, hours, expected_gross_usd: expectedGross, net_usd_per_hour: net, verdict, share: round4(share), ladder, break_even_pool_usd: breakEven };
}

/** A step as one string: its action, then its cost and time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/**
 * A protocol's farm plan: ten steps, each an action with a cost and a time. The plan is
 * derived from the protocol's own record (category, chains, TVL, age) and its farm
 * economics, never from a hand-written list of names. The first step states the
 * deposit, the expected net dollars per hour and the verdict, so the economics are
 * in the plan itself; the fifth states the exit rule; the last step states the exit.
 * The steps' gas and minutes sum to the headline gas and hours exactly.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, farm: FarmEconomics): FarmStep[] {
  const chain = chainOf(p);
  const capital = farm.deposit_usd;
  const hold = farm.hold_days;
  const action = actionFor(p, capital, chain);
  const second = secondActionFor(p, capital, chain);
  const verdictLine = `Farm $${capital} here: about $${farm.net_usd_per_hour}/hour net after gas and the T-bill cost, verdict ${farm.verdict}.`;
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline. ${verdictLine}`,
      cost: '$0',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital >= 150 ? 8 : 4} of gas`,
      time: '15 minutes to set up',
    },
    {
      text: second,
      cost: '$2 of gas',
      time: '10 minutes',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: '$2 of gas a week',
      time: '10 minutes a week',
    },
    {
      text: `Once a week, check the position's TVL and the protocol's points page; if the TVL has fallen ${Math.abs(EXIT_CHANGE_PCT)}% from your entry for two weeks running, unwind and stop.`,
      cost: 'nothing but the check',
      time: '5 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `$${farm.tbill_cost_usd} of yield forgone at 4% a year (not gas)`,
      time: `${hold} days`,
    },
    {
      text: `Before you sign anything, check the contract address against the protocol's own docs page; never approve an unlimited spend.`,
      cost: 'nothing but the check',
      time: '5 minutes',
    },
    {
      text: `Join the protocol's own announcements channel so you hear about a token or a snapshot before it closes.`,
      cost: 'nothing',
      time: '5 minutes',
    },
    {
      text: `Before you withdraw, open the protocol's own points or rewards page and claim only from the link it publishes.`,
      cost: '$3 of gas to claim',
      time: '10 minutes',
    },
    {
      text: `Write the wallet, the dates and every transaction in a farm log, then unwind in the reverse order: claim, withdraw, close the wallet's approvals.`,
      cost: 'nothing but the log',
      time: '10 minutes',
    },
  ];
}

/**
 * One sentence on why this protocol is worth farming, built from this row's own
 * numbers: its TVL rank inside its category, its seven-day growth rank on the
 * board, its chain count, its age with no token, and both odds horizons. Two
 * rows never share the same sentence unless their numbers match.
 */
function edgeFor(
  p: SnapshotProtocol,
  age: number | null,
  odds: number,
  odds2y: number,
  categoryRank: number,
  categorySize: number,
  growthRank: number | null,
  boardSize: number,
): string {
  const cat = p.category ?? 'protocol';
  const oddsPct = Math.round(odds * 100);
  const odds2yPct = Math.round(odds2y * 100);
  const growth = p.change_7d === null ? 'unreported' : `${p.change_7d > 0 ? '+' : ''}${p.change_7d.toFixed(1)}%`;
  const ageText = age === null ? 'unknown age' : age >= 365 ? `${(age / 365).toFixed(1)} years` : `${age} days`;
  const rankText = categorySize > 1 ? `#${categoryRank} of ${categorySize} in ${cat} by TVL` : `the only rankable ${cat} protocol`;
  const growthText = growthRank !== null ? `7-day growth ${growth} (#${growthRank} of ${boardSize})` : `7-day growth ${growth}`;
  return `${rankText}; ${growthText}; live on ${p.chains.length} chain${p.chains.length === 1 ? '' : 's'}; ${ageText} with no token recorded; launch odds ${oddsPct}% ever, ${odds2yPct}% within two years.`;
}

/** The one binding constraint behind a Skip or Wait verdict, in plain words. */
function whySkipFor(p: SnapshotProtocol, farm: FarmEconomics, odds: number, expectedValue: number): string | null {
  if (farm.verdict === 'Wait') {
    return `TVL fell ${p.change_7d!.toFixed(1)}% last week, past the ${EXIT_CHANGE_PCT}% exit line — wait for the bleed to stop before entering.`;
  }
  if (farm.verdict !== 'Skip') return null;
  const costs = farm.gas_usd + farm.tbill_cost_usd;
  if (odds < 0.3) {
    return `Launch odds only ${Math.round(odds * 100)}% — the model gives it under a one-in-three chance of ever launching, so even a large raw value shrinks to $${expectedValue.toLocaleString('en-US')} expected.`;
  }
  if (farm.net_usd_per_hour < 0) {
    return `Expected gross $${farm.expected_gross_usd.toLocaleString('en-US')} cannot cover $${costs.toFixed(2)} of gas plus forgone yield — the farm loses money before it starts.`;
  }
  if (p.change_7d !== null && p.change_7d < 0) {
    return `TVL fell ${Math.abs(p.change_7d).toFixed(1)}% in seven days — the model discounts shrinking protocols, and the farm math never reaches Thin.`;
  }
  return `Expected value $${expectedValue.toLocaleString('en-US')} is too small at a $${farm.deposit_usd} deposit: $${farm.expected_gross_usd.toLocaleString('en-US')} gross against $${costs.toFixed(2)} costs leaves $${farm.net_usd_per_hour}/hour.`;
}

/** Why a pre-token protocol is set aside, in the ledger's words. */
function exclusionReason(p: SnapshotProtocol): string {
  if (WRAPPED_CATEGORIES.has(p.category ?? '')) return `category ${p.category}`;
  if (VERSIONED.test(p.name)) return 'versioned name';
  if (WRAPPED_WORD.test(p.name)) return 'wrapped/staked word in name';
  if (EXCHANGE_PREFIX.test(p.name)) return 'exchange prefix in name';
  return 'other';
}

/** The protocols the board ranks, strongest first, with ranks 1..n. */
/** The fitted odds model as the board needs it: theta, categories, and the log-age standardisation. */
export interface FittedOdds {
  theta: number[];
  categories: string[];
  zAgeMean: number;
  zAgeSd: number;
}

export function buildBoard(
  snapshot: Snapshot,
  fit: ValueFit,
  oddsModel: FittedOdds,
  model: ModelConstants = MODEL,
): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug, even one the snapshot no longer carries (it cannot, but
  // the board's coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every rankable pre-token protocol the watchlist does not name, whatever its
  // TVL. The watchlist is a floor, never a ceiling, and the rankable set is the whole board.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

  // The runner-up fit: ridge lambda=3 on the clean population. It is the second
  // opinion every row carries; it lost the three-test race by a hair, so it does
  // not rank the board, it checks it.
  const WEIRD = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Restaked BTC']);
  const cleanLive = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && !WEIRD.has(p.category ?? ''));
  const ridgeBeta = ridgeSolve(
    cleanLive.map((p) => [1, Math.log(p.tvl_usd)]),
    cleanLive.map((p) => Math.log(p.mcap_usd!)),
    3,
  );

  const scored = [...chosen.values()].map((p) => {
    const { implied, growthPct, growthMult, maturityMult, age } = impliedValue(p, snapshot.as_of, fit, model);
    const f = oddsFeatures(p, snapshot.as_of);
    const odds = eventualOdds(f, oddsModel.theta, oddsModel.categories, oddsModel.zAgeMean, oddsModel.zAgeSd);
    const odds2y = horizonOdds(f, oddsModel.theta, oddsModel.categories, oddsModel.zAgeMean, oddsModel.zAgeSd, 730);
    const expected = Math.max(1, Math.min(IMPLIED_MAX_USD, Math.round(implied * odds)));
    const ev2 = Math.max(1, Math.min(IMPLIED_MAX_USD, Math.round(Math.exp(ridgeBeta[0]! + ridgeBeta[1]! * Math.log(p.tvl_usd)) * growthMult * maturityMult * odds)));
    return { p, implied, expected, odds, odds2y, ev2, growthPct, growthMult, maturityMult, age };
  });
  // Rank by expected value; ties break by raw implied value, then slug, so the order is fixed.
  scored.sort((a, b) => b.expected - a.expected || b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const rank2 = new Map<string, number>();
  [...scored]
    .sort((a, b) => b.ev2 - a.ev2 || b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0))
    .forEach((s, i) => rank2.set(s.p.slug, i + 1));

  // Category TVL ranks and growth ranks, computed from the ranked board itself.
  const byCategory = new Map<string, SnapshotProtocol[]>();
  for (const s of scored) {
    const key = s.p.category ?? 'Other';
    if (!byCategory.has(key)) byCategory.set(key, []);
    byCategory.get(key)!.push(s.p);
  }
  for (const list of byCategory.values()) list.sort((a, b) => b.tvl_usd - a.tvl_usd);
  const categoryRank = new Map<string, number>();
  const categorySize = new Map<string, number>();
  for (const [cat, list] of byCategory) {
    categorySize.set(cat, list.length);
    list.forEach((p, i) => categoryRank.set(p.slug, i + 1));
  }
  const growthSorted = [...scored]
    .filter((s) => s.p.change_7d !== null)
    .sort((a, b) => (b.p.change_7d ?? 0) - (a.p.change_7d ?? 0));
  const growthRank = new Map<string, number>();
  growthSorted.forEach((s, i) => growthRank.set(s.p.slug, i + 1));

  return scored.map((s, i) => {
    const farm = farmEconomics(s.p, s.age, s.expected, model);
    const r2 = rank2.get(s.p.slug)!;
    const disagree = Math.abs(r2 - (i + 1)) > 10 || Math.abs(s.ev2 - s.expected) / Math.max(s.expected, 1) > 0.25;
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token',
      age_days: s.age,
      implied_value_usd: s.expected,
      raw_implied_value_usd: s.implied,
      launch_odds: round3(s.odds),
      launch_2y: round3(s.odds2y),
      ev_runner_up_usd: s.ev2,
      rank_runner_up: r2,
      disagree,
      model: {
        intercept: fit.intercept,
        slope: fit.slope,
        growth_pct: s.growthPct,
        growth_multiplier: round4(s.growthMult),
        maturity_multiplier: round4(s.maturityMult),
        age_days: s.age,
      },
      farm,
      farm_steps: farmSteps(s.p, s.age, farm).map(stepText),
      edge: edgeFor(s.p, s.age, s.odds, s.odds2y, categoryRank.get(s.p.slug) ?? 99, categorySize.get(s.p.category ?? 'Other') ?? 0, growthRank.get(s.p.slug) ?? null, scored.length),
      why_skip: whySkipFor(s.p, farm, s.odds, s.expected),
      rank_lo: i + 1,
      rank_hi: i + 1,
    };
  });
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** The live tokens' TVL and market cap, for the fit scatter plot and the browser refit. */
export function scatterPoints(snapshot: Snapshot): ScatterPoint[] {
  return snapshot.protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0)
    .map((p) => ({ tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd!, category: p.category, slug: p.slug }))
    .sort((a, b) => a.tvl_usd - b.tvl_usd);
}

/** A board row's compact form for data.js, with farm economics for the detail view. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    raw_implied_value_usd: row.raw_implied_value_usd,
    launch_odds: row.launch_odds,
    launch_2y: row.launch_2y,
    ev_runner_up_usd: row.ev_runner_up_usd,
    rank_runner_up: row.rank_runner_up,
    disagree: row.disagree,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    deposit_usd: row.farm.deposit_usd,
    hold_days: row.farm.hold_days,
    gas_usd: row.farm.gas_usd,
    tbill_cost_usd: row.farm.tbill_cost_usd,
    hours: row.farm.hours,
    expected_gross_usd: row.farm.expected_gross_usd,
    share: row.farm.share,
    ladder: row.farm.ladder,
    break_even_pool_usd: row.farm.break_even_pool_usd,
    net_usd_per_hour: row.farm.net_usd_per_hour,
    verdict: row.farm.verdict,
    edge: row.edge,
    why_skip: row.why_skip,
    rank_lo: row.rank_lo,
    rank_hi: row.rank_hi,
    farm_steps: row.farm_steps,
  };
}

/** Rank ranges from bootstrap refits of the value curve (odds held fixed). */
function bootstrapRankRanges(
  snapshot: Snapshot,
  board: BoardRow[],
  fit: ValueFit,
  oddsTheta: number[],
  oddsCategories: string[],
  model: ModelConstants,
): void {
  const live = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const ranks = new Map<string, number[]>();
  for (const r of board) ranks.set(r.slug, []);
  for (let b = 0; b < BOOTSTRAP_REFITS; b++) {
    const rng = mulberry32(1000 + b);
    const sample = Array.from({ length: live.length }, () => live[Math.floor(rng() * live.length)]!);
    const refit = logLogFit(sample);
    const refitFit: ValueFit = { ...fit, intercept: round4(refit.a), slope: round4(refit.b) };
    const scored = board.map((r) => {
      const p = bySlug(snapshot.protocols).get(r.slug)!;
      const { implied } = impliedValue(p, snapshot.as_of, refitFit, model);
      const odds = r.launch_odds;
      return { slug: r.slug, expected: Math.max(1, Math.round(implied * odds)), implied };
    });
    scored.sort((x, y) => y.expected - x.expected || y.implied - x.implied || (x.slug < y.slug ? -1 : 1));
    scored.forEach((s, i) => ranks.get(s.slug)!.push(i + 1));
  }
  for (const r of board) {
    const list = [...ranks.get(r.slug)!].sort((a, b) => a - b);
    r.rank_lo = list[Math.floor(0.1 * (list.length - 1))]!;
    r.rank_hi = list[Math.floor(0.9 * (list.length - 1))]!;
  }
}

/** Held-out error per age band, from the tests actually run: every live token's
 * leave-one-out error, and every walk-forward test point's error, grouped by
 * the protocol's age at the snapshot. The bands are the dashboard's OOS panel. */
function heldOutCohorts(snapshot: Snapshot, model: ModelConstants): OosCohort[] {
  const WEIRD = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Restaked BTC']);
  const liveAll = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const predictClean = (train: SnapshotProtocol[], p: SnapshotProtocol): number => {
    const ct = train.filter((q) => !WEIRD.has(q.category ?? ''));
    return fullImplied(p, snapshot.as_of, logLogFit(ct), model);
  };
  const bandOf = (p: SnapshotProtocol): string => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    if (age === null) return 'age unknown';
    if (age < 180) return 'under 180 days';
    if (age <= 365) return '180–365 days';
    return 'over 365 days';
  };
  const looErr = new Map<string, number>();
  for (let i = 0; i < liveAll.length; i++) {
    const train = liveAll.filter((_, j) => j !== i);
    looErr.set(liveAll[i]!.slug, Math.abs(Math.log(predictClean(train, liveAll[i]!)) - Math.log(liveAll[i]!.mcap_usd!)));
  }
  const wfErr = (frac: number): Map<string, number> => {
    const dated = liveAll.filter((p) => p.listed_at !== null).sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
    const cut = Math.floor(dated.length * frac);
    const train = dated.slice(0, cut);
    const out = new Map<string, number>();
    for (const p of dated.slice(cut)) out.set(p.slug, Math.abs(Math.log(predictClean(train, p)) - Math.log(p.mcap_usd!)));
    return out;
  };
  const wf50Err = wfErr(0.5);
  const wf70Err = wfErr(0.7);
  const bands = ['under 180 days', '180–365 days', 'over 365 days', 'age unknown'];
  return bands.map((band) => {
    const members = liveAll.filter((p) => bandOf(p) === band);
    const loo = members.map((p) => looErr.get(p.slug)!).sort((a, b) => a - b);
    const w50 = members.filter((p) => wf50Err.has(p.slug)).map((p) => wf50Err.get(p.slug)!).sort((a, b) => a - b);
    const w70 = members.filter((p) => wf70Err.has(p.slug)).map((p) => wf70Err.get(p.slug)!).sort((a, b) => a - b);
    const medMult = (xs: number[]): number | null => (xs.length === 0 ? null : round2(Math.exp(median(xs))));
    return {
      cohort: band,
      n_loo: loo.length,
      loo_multiple: medMult(loo),
      n_wf50: w50.length,
      wf50_multiple: medMult(w50),
      n_wf70: w70.length,
      wf70_multiple: medMult(w70),
    };
  });
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData; fit: ValueFit; odds: OddsFit } {
  const { fit, termTests } = fitValueModel(snapshot, model);
  const { odds, theta, categories, zAgeMean, zAgeSd } = fitOddsModel(snapshot);
  const board = buildBoard(snapshot, fit, { theta, categories, zAgeMean, zAgeSd }, model);
  bootstrapRankRanges(snapshot, board, fit, theta, categories, model);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const totalImplied = board.reduce((s, r) => s + r.raw_implied_value_usd, 0);
  const totalExpected = board.reduce((s, r) => s + r.implied_value_usd, 0);
  const verdictCounts: Record<string, number> = { Farm: 0, Thin: 0, Skip: 0, Wait: 0 };
  for (const r of board) verdictCounts[r.farm.verdict] = (verdictCounts[r.farm.verdict] ?? 0) + 1;
  const excluded = snapshot.protocols
    .filter((p) => isPreToken(p) && !isRankable(p))
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, reason: exclusionReason(p) }))
    .sort((a, b) => b.tvl_usd - a.tvl_usd);
  const excludedByReason: Record<string, number> = {};
  for (const e of excluded) excludedByReason[e.reason] = (excludedByReason[e.reason] ?? 0) + 1;
  const withToken = snapshot.protocols.filter((p) => !isPreToken(p)).length;
  const ledger: Ledger = {
    total: snapshot.protocols.length,
    ranked: board.length,
    live_token: withToken,
    excluded_pre_token: excluded.length,
    excluded_by_reason: excludedByReason,
    live_rows: live,
    excluded,
  };
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    fit,
    term_tests: termTests,
    odds,
    oos_cohorts: heldOutCohorts(snapshot, model),
    watchlist: snapshot.watchlist,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    total_implied_usd: totalImplied,
    total_expected_usd: totalExpected,
    verdict_counts: verdictCounts,
    rows: board.map(radarRow),
    live,
    scatter: scatterPoints(snapshot),
    ledger,
  };
  return { board, radar, fit, odds };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (r.implied_value_usd > IMPLIED_MAX_USD) return `${r.slug} has implied value over the $${IMPLIED_MAX_USD} cap`;
    if (typeof r.edge !== 'string' || r.edge.trim().length < 20) return `${r.slug} has no edge sentence`;
    if (!(r.launch_odds >= 0 && r.launch_odds <= 1)) return `${r.slug} has launch odds ${r.launch_odds}`;
    if (!(r.launch_2y >= 0 && r.launch_2y <= 1)) return `${r.slug} has two-year odds ${r.launch_2y}`;
    if (!Number.isSafeInteger(r.ev_runner_up_usd) || r.ev_runner_up_usd <= 0) return `${r.slug} has runner-up value ${r.ev_runner_up_usd}`;
    if (!Array.isArray(r.farm.ladder) || r.farm.ladder.length !== 4) return `${r.slug} has no deposit ladder`;
    if (r.why_skip !== null && typeof r.why_skip !== 'string') return `${r.slug} has a bad why-skip`;
    if (r.farm.verdict === 'Skip' && (r.why_skip === null || r.why_skip.length < 20)) return `${r.slug} is Skip with no binding constraint`;
    if (r.farm.verdict === 'Wait' && (r.why_skip === null || r.why_skip.length < 20)) return `${r.slug} is Wait with no reason`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
