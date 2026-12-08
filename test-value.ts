// Round-4 value-candidate tests (TypeScript, authoritative). Self-contained harness:
// every numeric helper is copied from lib/model.ts formula-for-formula, then the
// harness is VALIDATED by reproducing the v5 base numbers and three v5 candidates
// exactly before any new candidate is trusted.
//
// Adoption rule (hard): adopt ONLY if the candidate beats the base on ALL THREE
// held-out tests (LOO x3.42 / WF50 x2.88 / WF70 x2.69), scored on the SAME full
// live population (n=128), training on the clean population (n=96).
//
//   node test-value.ts
import { readFileSync } from 'node:fs';
import { parseSnapshot, MODEL, type SnapshotProtocol } from './lib/model.ts';

const snap = parseSnapshot(readFileSync('../token-radar-01-kit/input/snapshot.json', 'utf8'));
const model = MODEL;
const WEIRD = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Restaked BTC']);
const liveAll = snap.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
const live = liveAll.filter((p) => !WEIRD.has(p.category ?? ''));

const DAY_MS = 86_400_000;
function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}
const finite = (v: unknown, fb: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
const median = (values: number[]): number => {
  const s = [...values].sort((a, b) => a - b);
  return s.length === 0 ? 0 : s[Math.floor(s.length / 2)]!;
};
const ageOf = (p: SnapshotProtocol): number => ageDays(snap.as_of, p.listed_at) ?? model.unknown_age_days;
const growthOf = (p: SnapshotProtocol): number => Math.min(Math.max(finite(p.change_7d, 0), model.growth_floor), model.growth_cap) / 100;
const growthMultOf = (p: SnapshotProtocol): number => 1 + growthOf(p) * model.growth_weight;
const maturityMultOf = (p: SnapshotProtocol): number =>
  model.maturity_floor + (Math.min(Math.max(ageOf(p), 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
const cleanTrain = (train: SnapshotProtocol[]): SnapshotProtocol[] => train.filter((q) => !WEIRD.has(q.category ?? ''));

function logLogFit(rows: SnapshotProtocol[]): { a: number; b: number; r2: number } {
  const xs = rows.map((p) => Math.log(p.tvl_usd));
  const ys = rows.map((p) => Math.log(p.mcap_usd!));
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i++) { const dx = xs[i]! - mx; const dy = ys[i]! - my; sxx += dx * dx; sxy += dx * dy; syy += dy * dy; }
  const b = sxx === 0 ? 0 : sxy / sxx;
  const a = my - b * mx;
  return { a, b, r2: sxx === 0 || syy === 0 ? 0 : (sxy * sxy) / (sxx * syy) };
}
function gaussSolve(a: number[][], b: number[]): number[] {
  const k = a.length;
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
function olsSolve(features: number[][], target: number[]): number[] {
  const k = features[0]!.length;
  const a: number[][] = Array.from({ length: k }, (_, i) =>
    Array.from({ length: k }, (_, j) => features.reduce((s, r) => s + r[i]! * r[j]!, 0)));
  const b: number[] = Array.from({ length: k }, (_, i) => features.reduce((s, r, t) => s + r[i]! * target[t]!, 0));
  return gaussSolve(a, b);
}
function ridgeSolve(features: number[][], target: number[], lambda: number): number[] {
  const k = features[0]!.length;
  const a: number[][] = Array.from({ length: k }, (_, i) =>
    Array.from({ length: k }, (_, j) => features.reduce((s, r) => s + r[i]! * r[j]!, 0) + (i === j && i !== 0 ? lambda : 0)));
  const b: number[] = Array.from({ length: k }, (_, i) => features.reduce((s, r, t) => s + r[i]! * target[t]!, 0));
  return gaussSolve(a, b);
}
function weightedSolve(X: number[][], y: number[], w: number[]): number[] {
  const k = X[0]!.length;
  const a: number[][] = Array.from({ length: k }, (_, i) =>
    Array.from({ length: k }, (_, j) => X.reduce((s, row, t) => s + w[t]! * row[i]! * row[j]!, 0)));
  const b: number[] = Array.from({ length: k }, (_, i) => X.reduce((s, row, t) => s + w[t]! * row[i]! * y[t]!, 0));
  return gaussSolve(a, b);
}
/** Huber IRLS, scale = c * MAD * 1.4826 (v5 uses c=1.345). */
function huberFit(rows: SnapshotProtocol[], features: (p: SnapshotProtocol) => number[], c = 1.345): number[] {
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
}
/** L1 / median regression by IRLS, weights 1/max(|resid|, delta). */
function l1Fit(rows: SnapshotProtocol[], features: (p: SnapshotProtocol) => number[]): number[] {
  const X = rows.map(features);
  const y = rows.map((q) => Math.log(q.mcap_usd!));
  let beta = olsSolve(X, y);
  const delta = 0.05;
  for (let iter = 0; iter < 100; iter++) {
    const resid = y.map((v, i) => v - X[i]!.reduce((s, x, j) => s + x * beta[j]!, 0));
    const w = resid.map((r) => 1 / Math.max(Math.abs(r), delta));
    const next = weightedSolve(X, y, w);
    const shift = Math.max(...next.map((v, j) => Math.abs(v - beta[j]!)));
    beta = next;
    if (shift < 1e-10) break;
  }
  return beta;
}
function fullImplied(p: SnapshotProtocol, fit: { a: number; b: number }): number {
  return Math.exp(fit.a) * Math.pow(p.tvl_usd, fit.b) * growthMultOf(p) * maturityMultOf(p);
}
function looMultiple(livePop: SnapshotProtocol[], predict: (train: SnapshotProtocol[], p: SnapshotProtocol) => number): number {
  const errors: number[] = [];
  for (let i = 0; i < livePop.length; i++) {
    const train = livePop.filter((_, j) => j !== i);
    errors.push(Math.abs(Math.log(predict(train, livePop[i]!)) - Math.log(livePop[i]!.mcap_usd!)));
  }
  return Math.exp(median(errors));
}
function wfMultiple(livePop: SnapshotProtocol[], predict: (train: SnapshotProtocol[], p: SnapshotProtocol) => number, frac: number): number {
  const dated = livePop.filter((p) => p.listed_at !== null).sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const cut = Math.floor(dated.length * frac);
  const train = dated.slice(0, cut);
  const test = dated.slice(cut);
  if (train.length < 2 || test.length === 0) return Number.NaN;
  const errors = test.map((p) => Math.abs(Math.log(predict(train, p)) - Math.log(p.mcap_usd!)));
  return Math.exp(median(errors));
}
type Predict = (train: SnapshotProtocol[], p: SnapshotProtocol) => number;
const score = (predict: Predict): [number, number, number] => [
  looMultiple(liveAll, predict),
  wfMultiple(liveAll, predict, 0.5),
  wfMultiple(liveAll, predict, 0.7),
];
const BASE: [number, number, number] = [3.42, 2.88, 2.69];
const results: Array<{ term: string; loo: number; wf50: number; wf70: number; verdict: string }> = [];
function addTest(term: string, predict: Predict): void {
  const [loo, wf50, wf70] = score(predict);
  const kept = loo < BASE[0] && wf50 < BASE[1] && wf70 < BASE[2];
  results.push({ term, loo, wf50, wf70, verdict: kept ? 'ADOPT' : 'drop' });
  console.log(`${kept ? 'ADOPT ' : 'drop  '} ${term}  LOO x${loo.toFixed(2)}  WF50 x${wf50.toFixed(2)}  WF70 x${wf70.toFixed(2)}`);
}

// ---------- validation: reproduce v5 numbers exactly ----------
const predictClean: Predict = (train, p) => {
  const ct = cleanTrain(train);
  return fullImplied(p, logLogFit(ct));
};
addTest('VALIDATION base (clean population)', predictClean);
const predictFeatures = (features: (p: SnapshotProtocol) => number[]) => (train: SnapshotProtocol[], p: SnapshotProtocol): number => {
  const ct = cleanTrain(train);
  const beta = olsSolve(ct.map(features), ct.map((q) => Math.log(q.mcap_usd!)));
  return Math.exp(features(p).reduce((s, v, j) => s + v * beta[j]!, 0));
};
addTest('VALIDATION +growth regressor (v5: x3.73/x2.85/x3.31)', predictFeatures((p) => [1, Math.log(p.tvl_usd), growthOf(p)]));
addTest('VALIDATION Huber robust fit (v5: x3.38/x2.86/x3.01)', (train, p) => {
  const ct = cleanTrain(train);
  const beta = huberFit(ct, (q) => [1, Math.log(q.tvl_usd)], 1.345);
  return Math.exp(beta[0]! + beta[1]! * Math.log(p.tvl_usd)) * growthMultOf(p) * maturityMultOf(p);
});
const placebo = (p: SnapshotProtocol): number => {
  let h = 2166136261;
  for (let i = 0; i < p.slug.length; i++) { h ^= p.slug.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (((h >>> 0) % 2000) - 1000) / 1000;
};
addTest('VALIDATION placebo regressor (v5: x3.91/x2.74/x3.38)', predictFeatures((p) => [1, Math.log(p.tvl_usd), placebo(p)]));

// ---------- round-4 candidates ----------
// (a) quadratic size curve
addTest('(a) quadratic logTVL + (logTVL)^2', (train, p) => {
  const ct = cleanTrain(train);
  const beta = olsSolve(ct.map((q) => [1, Math.log(q.tvl_usd), Math.log(q.tvl_usd) ** 2]), ct.map((q) => Math.log(q.mcap_usd!)));
  const x = Math.log(p.tvl_usd);
  return Math.exp(beta[0]! + beta[1]! * x + beta[2]! * x * x) * growthMultOf(p) * maturityMultOf(p);
});
// (b) cubic; spline 1-knot at the 25th / 75th pct of logTVL (hinge at the median was already tested in v5)
addTest('(b) cubic logTVL', (train, p) => {
  const ct = cleanTrain(train);
  const beta = olsSolve(ct.map((q) => [1, Math.log(q.tvl_usd), Math.log(q.tvl_usd) ** 2, Math.log(q.tvl_usd) ** 3]), ct.map((q) => Math.log(q.mcap_usd!)));
  const x = Math.log(p.tvl_usd);
  return Math.exp(beta[0]! + beta[1]! * x + beta[2]! * x * x + beta[3]! * x * x * x) * growthMultOf(p) * maturityMultOf(p);
});
const quantile = (vals: number[], q: number): number => {
  const s = [...vals].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]!;
};
for (const q of [0.25, 0.75]) {
  addTest(`(b) spline 1-knot logTVL at q${q}`, (train, p) => {
    const ct = cleanTrain(train);
    const knot = quantile(ct.map((qq) => Math.log(qq.tvl_usd)), q);
    const beta = olsSolve(ct.map((qq) => [1, Math.log(qq.tvl_usd), Math.max(0, Math.log(qq.tvl_usd) - knot)]), ct.map((qq) => Math.log(qq.mcap_usd!)));
    const x = Math.log(p.tvl_usd);
    return Math.exp(beta[0]! + beta[1]! * x + beta[2]! * Math.max(0, x - knot)) * growthMultOf(p) * maturityMultOf(p);
  });
}
// (c) giant quarantine: fit without the top-6 giants, predict all
const topGiants = (train: SnapshotProtocol[], by: 'tvl' | 'mcap'): Set<string> => {
  const ct = cleanTrain(train);
  const sorted = [...ct].sort((a, b) => (by === 'tvl' ? b.tvl_usd - a.tvl_usd : (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0)));
  return new Set(sorted.slice(0, 6).map((q) => q.slug));
};
addTest('(c) giant quarantine, top-6 by TVL out of fit', (train, p) => {
  const giants = topGiants(train, 'tvl');
  const ct = cleanTrain(train).filter((q) => !giants.has(q.slug));
  return fullImplied(p, logLogFit(ct));
});
addTest('(c) giant quarantine, top-6 by mcap out of fit', (train, p) => {
  const giants = topGiants(train, 'mcap');
  const ct = cleanTrain(train).filter((q) => !giants.has(q.slug));
  return fullImplied(p, logLogFit(ct));
});
// (d) median / L1 regression
addTest('(d) L1 (median) regression log-log', (train, p) => {
  const ct = cleanTrain(train);
  const beta = l1Fit(ct, (q) => [1, Math.log(q.tvl_usd)]);
  return Math.exp(beta[0]! + beta[1]! * Math.log(p.tvl_usd)) * growthMultOf(p) * maturityMultOf(p);
});
// (e) Huber c=1.345 (re-test of v5) and c=2.0
addTest('(e) Huber c=2.0', (train, p) => {
  const ct = cleanTrain(train);
  const beta = huberFit(ct, (q) => [1, Math.log(q.tvl_usd)], 2.0);
  return Math.exp(beta[0]! + beta[1]! * Math.log(p.tvl_usd)) * growthMultOf(p) * maturityMultOf(p);
});
// (f) category shrinkage: curve value shrunk toward the category median multiple
const catShrink = (k: number) => (train: SnapshotProtocol[], p: SnapshotProtocol): number => {
  const ct = cleanTrain(train);
  const base = logLogFit(ct);
  const curve = Math.exp(base.a + base.b * Math.log(p.tvl_usd));
  const cat = ct.filter((q) => (q.category ?? '') === (p.category ?? ''));
  const glob = median(ct.map((q) => q.mcap_usd! / q.tvl_usd));
  let logPred = Math.log(curve);
  if (cat.length >= 3) {
    const target = median(cat.map((q) => q.mcap_usd! / q.tvl_usd)) * p.tvl_usd;
    const w = cat.length / (cat.length + k);
    logPred = (1 - w) * Math.log(curve) + w * Math.log(target);
  } else {
    void glob;
  }
  return Math.exp(logPred) * growthMultOf(p) * maturityMultOf(p);
};
addTest('(f) category shrinkage k=2', catShrink(2));
addTest('(f) category shrinkage k=4', catShrink(4));
addTest('(f) category shrinkage k=8', catShrink(8));
// (g) ridge, small lambda, 3 signals and 2 signals, with and without multipliers
const ridgeSpec = (spec: (p: SnapshotProtocol) => number[], lambda: number, mults: boolean) => (train: SnapshotProtocol[], p: SnapshotProtocol): number => {
  const ct = cleanTrain(train);
  const beta = ridgeSolve(ct.map(spec), ct.map((q) => Math.log(q.mcap_usd!)), lambda);
  const v = Math.exp(spec(p).reduce((s, x, j) => s + x * beta[j]!, 0));
  return mults ? v * growthMultOf(p) * maturityMultOf(p) : v;
};
const spec3 = (p: SnapshotProtocol): number[] => [1, Math.log(p.tvl_usd), growthOf(p), Math.log(ageOf(p) + 1)];
const spec2 = (p: SnapshotProtocol): number[] => [1, Math.log(p.tvl_usd), growthOf(p)];
for (const lam of [0.1, 0.3, 1, 3]) {
  addTest(`(g) ridge 3-signal lam=${lam} + mults`, ridgeSpec(spec3, lam, true));
  addTest(`(g) ridge 3-signal lam=${lam}`, ridgeSpec(spec3, lam, false));
  addTest(`(g) ridge 2-signal lam=${lam} + mults`, ridgeSpec(spec2, lam, true));
  addTest(`(g) ridge 2-signal lam=${lam}`, ridgeSpec(spec2, lam, false));
}
// (h) winsorized mcap, clip log(mcap) at 1%/99% of the training set
addTest('(h) winsorized mcap 1%/99%', (train, p) => {
  const ct = cleanTrain(train);
  const ys = ct.map((q) => Math.log(q.mcap_usd!));
  const lo = quantile(ys, 0.01);
  const hi = quantile(ys, 0.99);
  const xs = ct.map((q) => Math.log(q.tvl_usd));
  const yc = ys.map((y) => Math.min(hi, Math.max(lo, y)));
  const n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n;
  const my = yc.reduce((s, v) => s + v, 0) / n;
  let sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) { sxx += (xs[i]! - mx) ** 2; sxy += (xs[i]! - mx) * (yc[i]! - my); }
  const b = sxx === 0 ? 0 : sxy / sxx;
  return Math.exp(my - b * mx) * Math.pow(p.tvl_usd, b) * growthMultOf(p) * maturityMultOf(p);
});
// (i) no-RWA + Huber
addTest('(i) no-RWA + Huber c=1.345', (train, p) => {
  const ct = cleanTrain(train).filter((q) => (q.category ?? '') !== 'RWA');
  const beta = huberFit(ct, (q) => [1, Math.log(q.tvl_usd)], 1.345);
  return Math.exp(beta[0]! + beta[1]! * Math.log(p.tvl_usd)) * growthMultOf(p) * maturityMultOf(p);
});

console.log('\n--- summary ---');
for (const r of results) console.log(`${r.verdict.padEnd(6)} ${r.term}  x${r.loo.toFixed(2)} / x${r.wf50.toFixed(2)} / x${r.wf70.toFixed(2)}`);
const adopted = results.filter((r) => r.verdict === 'ADOPT' && !r.term.startsWith('VALIDATION'));
console.log(`\nAdopted (new): ${adopted.length ? adopted.map((r) => r.term).join('; ') : 'NONE'}`);
