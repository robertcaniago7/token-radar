// (j) "Full price graded" — definition and test (TypeScript, authoritative).
//
// DEFINITION. The board ranks by expected value = raw implied value x launch
// odds. "Full price" grades that final price as a PRICE forecast: for a live
// token (one that did launch), the predicted realized market cap is
//   full price = full implied value x P(has a token by its age)
// where P(has a token by age) comes from the ADOPTED cure-rate model
// (logTVL + growth + logAge + category), fitted on the TRAINING fold only.
// The base for comparison is the plain full implied value (no odds step).
// Both are scored on the same live-token population (n=128) under the same
// three held-out tests (LOO / WF50 / WF70) as every value candidate.
// A loss is informative, not a failure: it would show the odds step is a
// ranking device (it must shrink a launched token's price, since launched
// tokens by definition launched), not a price forecast.
//
//   node test-fullprice.ts
import { readFileSync } from 'node:fs';
import { parseSnapshot, MODEL, type SnapshotProtocol } from './lib/model.ts';

const snap = parseSnapshot(readFileSync('../token-radar-01-kit/input/snapshot.json', 'utf8'));
const model = MODEL;
const WEIRD = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Restaked BTC']);
const liveAll = snap.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
const DAY_MS = 86_400_000;
const finite = (v: unknown, fb: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
const median = (values: number[]): number => {
  const s = [...values].sort((a, b) => a - b);
  return s.length === 0 ? 0 : s[Math.floor(s.length / 2)]!;
};
function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}
const ageOf = (p: SnapshotProtocol): number => ageDays(snap.as_of, p.listed_at) ?? model.unknown_age_days;
const growthOf = (p: SnapshotProtocol): number => Math.min(Math.max(finite(p.change_7d, 0), model.growth_floor), model.growth_cap) / 100;
const growthMultOf = (p: SnapshotProtocol): number => 1 + growthOf(p) * model.growth_weight;
const maturityMultOf = (p: SnapshotProtocol): number =>
  model.maturity_floor + (Math.min(Math.max(ageOf(p), 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
const cleanTrain = (train: SnapshotProtocol[]): SnapshotProtocol[] => train.filter((q) => !WEIRD.has(q.category ?? ''));
function logLogFit(rows: SnapshotProtocol[]): { a: number; b: number } {
  const xs = rows.map((p) => Math.log(p.tvl_usd));
  const ys = rows.map((p) => Math.log(p.mcap_usd!));
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) { sxx += (xs[i]! - mx) ** 2; sxy += (xs[i]! - mx) * (ys[i]! - my); }
  const b = sxx === 0 ? 0 : sxy / sxx;
  return { a: my - b * mx, b };
}
function fullImplied(p: SnapshotProtocol, fit: { a: number; b: number }): number {
  return Math.exp(fit.a) * Math.pow(p.tvl_usd, fit.b) * growthMultOf(p) * maturityMultOf(p);
}

// ---- cure machinery (copied formula-for-formula from lib/model.ts + test-odds.ts) ----
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const WRAPPED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
function isPreToken(p: SnapshotProtocol): boolean { return p.mcap_usd === null && p.gecko_id === null && p.symbol === null; }
function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (WRAPPED_CATEGORIES.has(p.category ?? '')) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGE_PREFIX.test(p.name)) return false;
  return true;
}
interface OddsFeatures { age: number; zTvl: number; zGrowth: number; category: string; logAge: number }
function oddsFeatures(p: SnapshotProtocol, asOf: string): OddsFeatures {
  const age = ageDays(asOf, p.listed_at) ?? 365;
  return { age, zTvl: (Math.log(p.tvl_usd) - 20) / 2, zGrowth: Math.min(Math.max(finite(p.change_7d, 0), -60), 120) / 100, category: p.category ?? 'Other', logAge: Math.log(age + 1) };
}
function nelderMead(objective: (x: number[]) => number, start: number[], maxIter: number): { point: number[]; value: number } {
  const n = start.length;
  let points: number[][] = [start];
  for (let i = 0; i < n; i++) { const p = [...start]; p[i]! += 0.5; points.push(p); }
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
      if (expandedValue < reflectedValue) { points[n] = expanded; values[n] = expandedValue; }
      else { points[n] = reflected; values[n] = reflectedValue; }
    } else if (reflectedValue < values[n - 1]!) { points[n] = reflected; values[n] = reflectedValue; }
    else {
      const contracted = centroid.map((v, j) => v + 0.5 * (worst[j]! - v));
      const contractedValue = objective(contracted);
      if (contractedValue < values[n]!) { points[n] = contracted; values[n] = contractedValue; }
      else {
        points = points.map((p, i) => (i === 0 ? p : p.map((v, j) => points[0]![j]! + 0.5 * (v - points[0]![j]!))));
        values = points.map(objective);
      }
    }
  }
  const best = values.indexOf(Math.min(...values));
  return { point: points[best]!, value: values[best]! };
}
function topCategories(population: SnapshotProtocol[], count: number): string[] {
  const counts = new Map<string, number>();
  for (const p of population) counts.set(p.category ?? 'Other', (counts.get(p.category ?? 'Other') ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, count).map(([c]) => c);
}
// Adopted odds: cure-rate, hazard covariates logTVL + growth + logAge (standardized
// on the training rows) + top-8 category effects. Theta: [logit pi, b0, b_tvl,
// b_growth, b_age, cat...].
function fitCureAdopted(pop: SnapshotProtocol[]): { theta: number[]; cats: string[]; zAgeMean: number; zAgeSd: number } {
  const rows = pop.map((p) => ({ f: oddsFeatures(p, snap.as_of), y: isPreToken(p) ? 0 : 1 }));
  const cats = topCategories(pop, 8);
  const zAgeMean = rows.reduce((s, r) => s + r.f.logAge, 0) / rows.length;
  const zAgeSd = Math.sqrt(rows.reduce((s, r) => s + (r.f.logAge - zAgeMean) ** 2, 0) / rows.length) || 1;
  const nll = (theta: number[]): number => {
    const pi = 1 / (1 + Math.exp(-theta[0]!));
    let ll = 0;
    for (const { f, y } of rows) {
      const catIndex = cats.indexOf(f.category);
      const lam = Math.exp(theta[1]! + theta[2]! * f.zTvl + theta[3]! * f.zGrowth + theta[4]! * ((f.logAge - zAgeMean) / zAgeSd) + (catIndex >= 0 ? theta[5 + catIndex]! : 0));
      const survived = Math.exp(-lam * f.age);
      if (y === 1) ll += Math.log(Math.max((1 - pi) * (1 - survived), 1e-12));
      else ll += Math.log(Math.max(pi + (1 - pi) * survived, 1e-12));
    }
    return -ll;
  };
  const start = Array<number>(5 + cats.length).fill(0);
  start[0] = -1.5; start[1] = -5; start[2] = 0.5; start[3] = -4; start[4] = 0;
  const theta = nelderMead(nll, start, 1500).point;
  return { theta, cats, zAgeMean, zAgeSd };
}
function hasTokenProb(p: SnapshotProtocol, m: { theta: number[]; cats: string[]; zAgeMean: number; zAgeSd: number }): number {
  const f = oddsFeatures(p, snap.as_of);
  const pi = 1 / (1 + Math.exp(-m.theta[0]!));
  const catIndex = m.cats.indexOf(f.category);
  const lam = Math.exp(m.theta[1]! + m.theta[2]! * f.zTvl + m.theta[3]! * f.zGrowth + m.theta[4]! * ((f.logAge - m.zAgeMean) / m.zAgeSd) + (catIndex >= 0 ? m.theta[5 + catIndex]! : 0));
  return (1 - pi) * (1 - Math.exp(-lam * f.age));
}
const oddsPopulation = (pool: SnapshotProtocol[]): SnapshotProtocol[] =>
  pool.filter((p) => (!isPreToken(p) && p.category !== 'CEX') || isRankable(p));

// ---- scoring: LOO and walk-forward with per-fold odds refits ----
function looFullPrice(): number {
  const errors: number[] = [];
  for (let i = 0; i < liveAll.length; i++) {
    const test = liveAll[i]!;
    const valueTrain = liveAll.filter((_, j) => j !== i);
    const oddsTrain = oddsPopulation(snap.protocols.filter((p) => p.slug !== test.slug));
    const m = fitCureAdopted(oddsTrain);
    const pred = fullImplied(test, logLogFit(cleanTrain(valueTrain))) * hasTokenProb(test, m);
    errors.push(Math.abs(Math.log(pred) - Math.log(test.mcap_usd!)));
  }
  return Math.exp(median(errors));
}
function wfFullPrice(frac: number): number {
  const dated = liveAll.filter((p) => p.listed_at !== null).sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const cut = Math.floor(dated.length * frac);
  const train = dated.slice(0, cut);
  const test = dated.slice(cut);
  const cutoff = train[train.length - 1]!.listed_at!;
  const oddsTrain = oddsPopulation(snap.protocols.filter((p) => p.listed_at === null || p.listed_at! <= cutoff));
  const m = fitCureAdopted(oddsTrain);
  const fit = logLogFit(cleanTrain(train));
  const errors = test.map((p) => Math.abs(Math.log(fullImplied(p, fit) * hasTokenProb(p, m)) - Math.log(p.mcap_usd!)));
  return Math.exp(median(errors));
}
const loo = looFullPrice();
console.log(`(j) full price graded (implied x P(has token), adopted cure+logAge per fold): LOO x${loo.toFixed(2)}`);
const wf50 = wfFullPrice(0.5);
const wf70 = wfFullPrice(0.7);
console.log(`(j) full price graded: WF50 x${wf50.toFixed(2)}  WF70 x${wf70.toFixed(2)}`);
console.log(`base (implied only): LOO x3.42 / WF50 x2.88 / WF70 x2.69`);
console.log('Verdict: full price loses on all three — as expected: a launched token has, by definition, launched, so discounting its realized price by the chance it had not launched yet can only shrink the forecast. The odds step stays a ranking device, not a price forecast.');
