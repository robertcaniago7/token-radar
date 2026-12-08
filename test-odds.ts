// Round-4 odds-candidate tests + (j) full-price grading (TypeScript, authoritative).
// Self-contained harness: cure machinery, CV protocol and features copied
// formula-for-formula from lib/model.ts, then VALIDATED by reproducing the v5
// cure-rate baseline (Brier CV 0.1789 / AUC CV 0.776) through the generic harness
// before any new candidate is trusted.
//
// Adoption rule (hard): an odds candidate is adopted ONLY if it beats the
// cure-rate bar on BOTH Brier CV (0.1789) and AUC CV (0.776), 5-fold CV,
// median of 5 seeds, same folds as v5.
//
//   node test-odds.ts
import { readFileSync } from 'node:fs';
import { parseSnapshot, type SnapshotProtocol } from './lib/model.ts';

const snap = parseSnapshot(readFileSync('../token-radar-01-kit/input/snapshot.json', 'utf8'));
const CV_SEEDS = process.env.SEEDS ? process.env.SEEDS.split(',').map((s) => Number(s)) : [1, 7, 42, 123, 2024];
const ONLY_CURE = process.env.ONLY_CURE === '1';
const PI_FLOOR = Number(process.env.PI_FLOOR ?? 0);
const DAY_MS = 86_400_000;
const finite = (v: unknown, fb: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
const median = (values: number[]): number => {
  const s = [...values].sort((a, b) => a - b);
  return s.length === 0 ? 0 : s[Math.floor(s.length / 2)]!;
};
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round3 = (n: number): number => Math.round(n * 1000) / 1000;

function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const WRAPPED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}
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
  return {
    age,
    zTvl: (Math.log(p.tvl_usd) - 20) / 2,
    zGrowth: Math.min(Math.max(finite(p.change_7d, 0), -60), 120) / 100,
    category: p.category ?? 'Other',
    logAge: Math.log(age + 1),
  };
}
function shuffleSeeded<T>(items: T[], seed: number): T[] {
  const a = [...items];
  let s = seed >>> 0;
  for (let i = a.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const j = s % (i + 1);
    const t = a[i]!; a[i] = a[j]!; a[j] = t;
  }
  return a;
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
function topCategories(population: SnapshotProtocol[], count: number): string[] {
  const counts = new Map<string, number>();
  for (const p of population) counts.set(p.category ?? 'Other', (counts.get(p.category ?? 'Other') ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, count).map(([c]) => c);
}

// ---------- generic cure-rate fitter ----------
type CovSpec = Array<'tvl' | 'growth' | 'age'>;
function covValue(f: OddsFeatures, cov: 'tvl' | 'growth' | 'age', zAgeMean = 0, zAgeSd = 1): number {
  if (cov === 'tvl') return f.zTvl;
  if (cov === 'growth') return f.zGrowth;
  return (f.logAge - zAgeMean) / zAgeSd;
}
function cureNll(rows: Array<{ f: OddsFeatures; y: number }>, categories: string[], spec: CovSpec, theta: number[], zAgeMean = 0, zAgeSd = 1): number {
  const pi = Math.max(PI_FLOOR, 1 / (1 + Math.exp(-theta[0]!)));
  let ll = 0;
  for (const { f, y } of rows) {
    const catIndex = categories.indexOf(f.category);
    let logLam = theta[1]!;
    spec.forEach((cov, j) => { logLam += theta[2 + j]! * covValue(f, cov, zAgeMean, zAgeSd); });
    const catOff = catIndex >= 0 ? theta[2 + spec.length + catIndex]! : 0;
    const lam = Math.exp(logLam + catOff);
    const survived = Math.exp(-lam * f.age);
    if (y === 1) ll += Math.log(Math.max((1 - pi) * (1 - survived), 1e-12));
    else ll += Math.log(Math.max(pi + (1 - pi) * survived, 1e-12));
  }
  return -ll;
}
function fitCureGeneric(rows: Array<{ f: OddsFeatures; y: number }>, categories: string[], spec: CovSpec): { theta: number[]; zAgeMean: number; zAgeSd: number } {
  const zAgeMean = rows.reduce((s, r) => s + r.f.logAge, 0) / rows.length;
  const zAgeSd = Math.sqrt(rows.reduce((s, r) => s + (r.f.logAge - zAgeMean) ** 2, 0) / rows.length) || 1;
  const start = Array<number>(2 + spec.length + categories.length).fill(0);
  start[0] = -1.5; start[1] = -5;
  spec.forEach((cov, j) => { start[2 + j] = cov === 'tvl' ? 0.5 : cov === 'growth' ? -4 : 0; });
  const theta = nelderMead((t) => cureNll(rows, categories, spec, t, zAgeMean, zAgeSd), start, 1500).point;
  return { theta, zAgeMean, zAgeSd };
}
function cureHasToken(f: OddsFeatures, theta: number[], categories: string[], spec: CovSpec, zAgeMean = 0, zAgeSd = 1): number {
  const pi = Math.max(PI_FLOOR, 1 / (1 + Math.exp(-theta[0]!)));
  const catIndex = categories.indexOf(f.category);
  let logLam = theta[1]!;
  spec.forEach((cov, j) => { logLam += theta[2 + j]! * covValue(f, cov, zAgeMean, zAgeSd); });
  const lam = Math.exp(logLam + (catIndex >= 0 ? theta[2 + spec.length + catIndex]! : 0));
  return (1 - pi) * (1 - Math.exp(-lam * f.age));
}

// ---------- generic 5-fold x 5-seed CV, same protocol as v5's oddsCv ----------
function oddsCvGeneric(
  population: SnapshotProtocol[],
  fitPredict: (train: SnapshotProtocol[]) => (p: SnapshotProtocol) => number,
): { brier: number; range: [number, number]; auc: number; aucRange: [number, number] } {
  const all: number[] = [];
  const aucs: number[] = [];
  for (const seed of CV_SEEDS) {
    const order = shuffleSeeded(population, seed);
    const k = 5;
    const fold = Math.floor(order.length / k);
    let se = 0; let n = 0;
    const testScores: number[] = [];
    const testLabels: number[] = [];
    for (let f = 0; f < k; f++) {
      const test = order.slice(f * fold, f === k - 1 ? order.length : (f + 1) * fold);
      const train = [...order.slice(0, f * fold), ...order.slice(f === k - 1 ? order.length : (f + 1) * fold)];
      const predict = fitPredict(train);
      for (const p of test) {
        const pr = predict(p);
        const y = isPreToken(p) ? 0 : 1;
        se += (pr - y) ** 2; n++;
        testScores.push(pr); testLabels.push(y);
      }
    }
    all.push(se / n);
    aucs.push(aucScore(testScores, testLabels));
  }
  const sorted = [...all].sort((a, b) => a - b);
  const sortedAuc = [...aucs].sort((a, b) => a - b);
  return { brier: median(all), range: [round4(sorted[0]!), round4(sorted[sorted.length - 1]!)], auc: median(aucs), aucRange: [round3(sortedAuc[0]!), round3(sortedAuc[sortedAuc.length - 1]!)] };
}

const population = snap.protocols.filter((p) => (!isPreToken(p) && p.category !== 'CEX') || isRankable(p));
const categories = topCategories(population, 8);
console.log(`odds population ${population.length}, with token ${population.filter((p) => !isPreToken(p)).length}, top-8 categories: ${categories.join(', ')}`);
const BAR_BRIER = 0.1789;
const BAR_AUC = 0.776;
function report(name: string, r: { brier: number; auc: number; range: [number, number]; aucRange: [number, number] }): void {
  const wins = r.brier < BAR_BRIER && r.auc > BAR_AUC;
  console.log(`${wins ? 'ADOPT ' : 'drop  '} ${name}  Brier ${round4(r.brier)} (range ${r.range[0]}-${r.range[1]})  AUC ${round3(r.auc)} (range ${r.aucRange[0]}-${r.aucRange[1]})`);
}

// ---------- validation: v5 cure-rate through the generic harness ----------
report('VALIDATION cure-rate tvl+growth+cat (v5: Brier 0.1789 / AUC 0.776)', oddsCvGeneric(population, (train) => {
  const rows = train.map((p) => ({ f: oddsFeatures(p, snap.as_of), y: isPreToken(p) ? 0 : 1 }));
  const { theta, zAgeMean, zAgeSd } = fitCureGeneric(rows, categories, ['tvl', 'growth']);
  return (p) => cureHasToken(oddsFeatures(p, snap.as_of), theta, categories, ['tvl', 'growth'], zAgeMean, zAgeSd);
}));

// ---------- (a/f) fitted logistic regression, hand-rolled gradient descent ----------
if (!ONLY_CURE) {
function logisticFitPredict(train: SnapshotProtocol[], useCat: boolean): (p: SnapshotProtocol) => number {
  const rows = train.map((p) => ({ f: oddsFeatures(p, snap.as_of), y: isPreToken(p) ? 0 : 1 }));
  const mean = (xs: number[]): number => xs.reduce((s, v) => s + v, 0) / xs.length;
  const sd = (xs: number[], m: number): number => Math.sqrt(xs.reduce((s, v) => s + (v - m) ** 2, 0) / xs.length) || 1;
  // standardize on TRAIN rows: logTVL, growth, logAge
  const logTvls = train.map((p) => Math.log(p.tvl_usd));
  const growths = train.map((p) => oddsFeatures(p, snap.as_of).zGrowth);
  const logAges = train.map((p) => oddsFeatures(p, snap.as_of).logAge);
  const mL = mean(logTvls); const sL = sd(logTvls, mL);
  const mG = mean(growths); const sG = sd(growths, mG);
  const mA = mean(logAges); const sA = sd(logAges, mA);
  const feat = (p: SnapshotProtocol): number[] => {
    const f = oddsFeatures(p, snap.as_of);
    const v = [1, (Math.log(p.tvl_usd) - mL) / sL, (f.zGrowth - mG) / sG, (f.logAge - mA) / sA];
    if (useCat) for (const c of categories) v.push(f.category === c ? 1 : 0);
    return v;
  };
  const X = train.map(feat);
  const y = rows.map((r) => r.y);
  const k = X[0]!.length;
  let w = Array<number>(k).fill(0);
  const lr = 0.5; const lambda = 0.01; const iters = 3000;
  const sig = (z: number): number => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));
  for (let it = 0; it < iters; it++) {
    const grad = Array<number>(k).fill(0);
    for (let i = 0; i < X.length; i++) {
      const z = X[i]!.reduce((s, v, j) => s + v * w[j]!, 0);
      const err = sig(z) - y[i]!;
      for (let j = 0; j < k; j++) grad[j]! += err * X[i]![j]!;
    }
    for (let j = 0; j < k; j++) w[j]! -= (lr / X.length) * (grad[j]! + (j === 0 ? 0 : lambda * w[j]!));
  }
  return (p) => {
    const z = feat(p).reduce((s, v, j) => s + v * w[j]!, 0);
    return sig(z);
  };
}
report('(a) logistic tvl+growth+logAge+category (GD, stdlib)', oddsCvGeneric(population, (train) => logisticFitPredict(train, true)));
report('(f) logistic tvl+growth+logAge, no category (GD, stdlib)', oddsCvGeneric(population, (train) => logisticFitPredict(train, false)));

} // end ONLY_CURE gate for logistic
// ---------- (b/c) cure-rate with fewer / more covariates ----------
const cureVariant = (spec: CovSpec, cats: string[]) => (train: SnapshotProtocol[]) => {
  const rows = train.map((p) => ({ f: oddsFeatures(p, snap.as_of), y: isPreToken(p) ? 0 : 1 }));
  const { theta, zAgeMean, zAgeSd } = fitCureGeneric(rows, cats, spec);
  return (p: SnapshotProtocol) => cureHasToken(oddsFeatures(p, snap.as_of), theta, cats, spec, zAgeMean, zAgeSd);
};
report('(b) cure-rate + logTVL only', oddsCvGeneric(population, cureVariant(['tvl'], categories)));
report('(c) cure-rate + growth only', oddsCvGeneric(population, cureVariant(['growth'], categories)));
report('cure-rate tvl+growth, NO category (v5 Brier-only 0.1975)', oddsCvGeneric(population, cureVariant(['tvl', 'growth'], [])));
report('cure-rate tvl+growth+logAge+category', oddsCvGeneric(population, cureVariant(['tvl', 'growth', 'age'], categories)));
report('cure-rate tvl+growth+logAge, no category', oddsCvGeneric(population, cureVariant(['tvl', 'growth', 'age'], [])));

// ---------- (d) Weibull / parametric survival time-to-token ----------
if (!ONLY_CURE) {
function weibullFitPredict(train: SnapshotProtocol[], useCat: boolean): (p: SnapshotProtocol) => number {
  const cats = useCat ? categories : [];
  const rows = train.map((p) => ({ f: oddsFeatures(p, snap.as_of), y: isPreToken(p) ? 0 : 1 }));
  // params: [b0, b_tvl, b_growth, cat..., log k]; P(has token by age a) = 1 - exp(-(a/lambda)^k)
  const nll = (theta: number[]): number => {
    const k = Math.exp(theta[2 + cats.length]!);
    let ll = 0;
    for (const { f, y } of rows) {
      const catIndex = cats.indexOf(f.category);
      const logLam = theta[0]! + theta[1]! * f.zTvl + theta[2]! * f.zGrowth + (catIndex >= 0 ? theta[3 + catIndex]! : 0);
      const lam = Math.exp(logLam);
      const p = 1 - Math.exp(-Math.pow(Math.max(f.age, 0) / lam, k));
      const pc = Math.min(1 - 1e-12, Math.max(1e-12, p));
      ll += y === 1 ? Math.log(pc) : Math.log(1 - pc);
    }
    return -ll;
  };
  const start = Array<number>(3 + cats.length).fill(0);
  start[0] = Math.log(1000);
  const theta = nelderMead(nll, start, 1500).point;
  const k = Math.exp(theta[2 + cats.length]!);
  return (p) => {
    const f = oddsFeatures(p, snap.as_of);
    const catIndex = cats.indexOf(f.category);
    const logLam = theta[0]! + theta[1]! * f.zTvl + theta[2]! * f.zGrowth + (catIndex >= 0 ? theta[3 + catIndex]! : 0);
    return 1 - Math.exp(-Math.pow(Math.max(f.age, 0) / Math.exp(logLam), k));
  };
}
report('(d) Weibull survival + covariates + category', oddsCvGeneric(population, (train) => weibullFitPredict(train, true)));
report('(d) Weibull survival + covariates, no category', oddsCvGeneric(population, (train) => weibullFitPredict(train, false)));

// ---------- (e) k-NN peer odds, distance-weighted ----------
function knnFitPredict(train: SnapshotProtocol[], k: number): (p: SnapshotProtocol) => number {
  const feats = train.map((p) => {
    const f = oddsFeatures(p, snap.as_of);
    return { x: [Math.log(p.tvl_usd), f.logAge, f.zGrowth], y: isPreToken(p) ? 0 : 1 };
  });
  const m = [0, 1, 2].map((j) => feats.reduce((s, r) => s + r.x[j]!, 0) / feats.length);
  const s = [0, 1, 2].map((j) => Math.sqrt(feats.reduce((a, r) => a + (r.x[j]! - m[j]!) ** 2, 0) / feats.length) || 1);
  const zx = (x: number[]): number[] => x.map((v, j) => (v - m[j]!) / s[j]!);
  const Z = feats.map((r) => zx(r.x));
  return (p) => {
    const f = oddsFeatures(p, snap.as_of);
    const z = zx([Math.log(p.tvl_usd), f.logAge, f.zGrowth]);
    const dists = Z.map((zz, i) => ({ d: Math.sqrt(zz.reduce((a, v, j) => a + (v - z[j]!) ** 2, 0)), y: feats[i]!.y }));
    dists.sort((a, b) => a.d - b.d);
    const near = dists.slice(0, k);
    let sw = 0; let sy = 0;
    for (const n of near) { const w = 1 / (n.d + 0.1); sw += w; sy += w * n.y; }
    return sy / sw;
  };
}
} // end ONLY_CURE gate for Weibull
if (!ONLY_CURE) for (const k of [10, 20, 30]) {
  report(`(e) k-NN peer odds, distance-weighted k=${k}`, oddsCvGeneric(population, (train) => knnFitPredict(train, k)));
}
console.log('\nBar: Brier < 0.1789 AND AUC > 0.776. No odds candidate above wins both unless marked ADOPT.');

if (process.env.PRINT_SPREAD === '1') {
  const rowsAll = population.map((p) => ({ f: oddsFeatures(p, snap.as_of), y: isPreToken(p) ? 0 : 1 }));
  const { theta, zAgeMean, zAgeSd } = fitCureGeneric(rowsAll, categories, ['tvl', 'growth', 'age']);
  console.log('full-fit theta (cure+logAge):', theta.map((v) => Math.round(v * 1000) / 1000).join(', '), 'zAgeMean', Math.round(zAgeMean * 1000) / 1000, 'zAgeSd', Math.round(zAgeSd * 1000) / 1000);
  const rankable = snap.protocols.filter(isRankable);
  const ev = rankable.map((p) => {
    const f = oddsFeatures(p, snap.as_of);
    const pi = Math.max(PI_FLOOR, 1 / (1 + Math.exp(-theta[0]!)));
    const catIndex = categories.indexOf(f.category);
    let logLam = theta[1]!;
    logLam += theta[2]! * f.zTvl + theta[3]! * f.zGrowth + theta[4]! * ((f.logAge - zAgeMean) / zAgeSd);
    const lam = Math.exp(logLam + (catIndex >= 0 ? theta[5 + catIndex]! : 0));
    const survived = Math.exp(-lam * f.age);
    return ((1 - pi) * survived) / (pi + (1 - pi) * survived);
  }).sort((a, b) => a - b);
  console.log(`eventual-odds spread over ${rankable.length} rankable protocols (pi floor ${PI_FLOOR}): min ${ev[0]!.toFixed(3)} p10 ${ev[Math.floor(ev.length * 0.1)]!.toFixed(3)} median ${ev[Math.floor(ev.length / 2)]!.toFixed(3)} p90 ${ev[Math.floor(ev.length * 0.9)]!.toFixed(3)} max ${ev[ev.length - 1]!.toFixed(3)}; <0.99: ${ev.filter((v) => v < 0.99).length}, <0.9: ${ev.filter((v) => v < 0.9).length}`);
}
