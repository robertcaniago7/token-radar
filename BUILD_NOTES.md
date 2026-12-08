# Token Radar v6 — BUILD NOTES (submission-ready)

**Bounty:** `token-radar-01` — "Build the best token launch radar", $1,325, closes Mon 14 Dec 2026 18:00 WITA.
**Model version:** `radar-7` (built 8 Dec 2026, fresh in one session chain; v5 `radar-6` used as reference only).
**Status:** built + verified locally. NOT submitted — parent handles git init / push / bundle / submit.
**Target:** top 3 (Kanda, 7 Dec 2026).
**Builder session:** `7e6edbec-50c7-4cad-ab8a-1290454d4aa7` (needed for the transcript bundle).

## What changed vs v5 (radar-6)

| # | Change (research round 4 priority) | Result |
|---|-------------------------------------|--------|
| M1 | Odds: cure-rate + log-age hazard covariate (round-4 research: rival #1 claims AUC .84/.80; our cure-rate was 0.776) | **ADOPTED — beats the old cure-rate on Brier CV AND AUC CV: 0.1700 / 0.788 vs 0.1789 / 0.776.** See the odds section below, including the never-share floor. |
| M2 | Value: 29 new round-4 candidates (quadratic/cubic/spline curves, giant quarantine, L1, Huber c=2.0, category shrinkage, small-lambda ridge, winsorized caps, no-RWA + Huber, full-price grading) | **ALL REJECTED — none beats the base on all three held-out tests.** Base kept exactly. See the value table below. |
| P1 | Out-of-sample cohort panel on the board (held-out error per age band, fold-out) | **DONE.** `<details>` panel above the board table, numbers computed at run time from the tests actually run. The 180–365 day band is the curve's weak spot (LOO ×13.50, n=7) — shown honestly, not hidden. |
| P2 | "What moves the value" per board row | **DONE.** One line under each row's Edge: curve value · growth multiplier · maturity multiplier · odds. (Example rank 1: curve $56.7M · g ×0.989 · m ×0.7984 · odds 87%.) |
| P3 | Giants note | **DONE, honestly.** Giant quarantine was tested and rejected (walk-forward ×4.11 / ×3.06 by TVL, ×3.60 / ×3.73 by mcap), so the dashboard says the giants stay in the fit — no "giants quarantined" claim anywhere. |

Kept from v5 without regression: evidence bar above the fold in shot 1, rank ranges bootstrap, Net@$100 column, model lab (4 sliders), waterfall + per-row odds formula, integrity strip (browser-refit), compare tray, farm plan + ladder, 198 rows, ledger 758, verdict thresholds NOT moved.

## Model — final (adopted)

- **Value fit (KEPT from v4/v5, unchanged):** `log(mcap) = 8.6519 + 0.4233 · log(TVL)`, clean population n = 96 of 128 live tokens, R² 0.109. Fixed growth multiplier `1 + clamp(change_7d, −50, 200) / 100 × 0.8` and maturity multiplier `0.55 + 0.45 · min(age, 1095) / 1095`.
- **Held-out (the adoption bar, base):** LOO **×3.42**, walk-forward 50/50 **×2.88**, walk-forward 70/30 **×2.69**. Starter flat-multiple LOO ×5.09.
- **Odds (cure-rate + log-age, NEW in radar-7):** hazard λ = exp(−5.747 + 0.346·z_TVL − 4.130·z_growth − 0.672·z_logAge + category), z_logAge = (ln(age+1) − 6.202)/0.978. Never-share π = 0.10 (floored, see below). Brier 5-fold CV **0.1700** (range 0.1666–0.1706) vs baseline 0.2211, no-category 0.1913. **AUC 5-fold CV 0.788** (range 0.787–0.796), in-sample 0.812.
- **Ranking:** expected value = implied × odds. Board 198 rows (40/40 watchlist, ledger 758). Total EV $1,104,614,135 (raw $1,521,920,150).
- **Verdicts:** 4 Farm / 24 Thin / 159 Skip / 11 Wait (thresholds unchanged; Thin +3 vs v5 is the new odds model's doing, not a threshold move).
- **Top 5 EV:** Steakhouse Financial $38,692,004 · Sentora Curator $37,549,020 · Gauntlet $32,260,231 · Veda $27,591,898 · Upshift $21,095,483.

### The never-share floor (the one judgement call — stated, not hidden)

The free cure+logAge fit collapses the never-share to ~0 (θ₀ ≈ −5.0 → π ≈ 0.007, and the optimizer keeps pushing it down). With π ≈ 0, every protocol's eventual odds become 1.000 and the odds step ranks nothing: the board would rank by raw implied value alone and the Odds column would read 100% on all 198 rows. The CV win is real (it is about P(has token by age), which still discriminates), but the ranking device breaks.

So the never-share is floored at **0.10** (`NEVER_SHARE_FLOOR` in `lib/model.ts`), as a structural prior, and the dashboard states it as one. The anchor is not arbitrary: the radar-6 fit estimated π = 0.102. Floors 0.02 and 0.05 were also tested — Brier 0.1684 / 0.1690 and AUC 0.789 / 0.789 — so the floor costs almost nothing on the cross-validation (0.1683 unfloored vs 0.1700 floored); the choice is made on the odds scale, not the CV. The 0.10 floor restores a real odds spread (min 0, p10 0.529, median 0.793, p90 0.890, max 0.900 — close to radar-6's median 0.817 and max 0.898). Eventual odds hold the hazard at its current-age value: with the log-age covariate the hazard moves as the protocol ages, so the eventual odds are the constant-hazard extrapolation from today — the dashboard says so.

### Cross-check note (harness validation)

Both round-4 harnesses reproduce the v5 numbers exactly before testing anything new: the value harness reproduces the base (×3.42/×2.88/×2.69), +growth (×3.73/×2.85/×3.31), Huber (×3.38/×2.86/×3.01) and placebo (×3.91/×2.74/×3.38); the odds harness reproduces the cure-rate baseline (Brier 0.1789 / AUC 0.776). The harnesses are `test-value.ts`, `test-odds.ts`, `test-fullprice.ts` in this directory (TypeScript, authoritative; Python was not needed — the TypeScript numbers are what `main.ts` computes and the dashboard renders).

## Model test table — round-4 value candidates (TypeScript, authoritative)

Adoption rule: a candidate is adopted ONLY if it beats the base (LOO ×3.42 / WF50 ×2.88 / WF70 ×2.69) on **all three** held-out tests. Only the base is kept. The 59 candidates from rounds 1–3 are still in `lib/model.ts`'s term table (88 rows total in the dashboard); only the 29 new ones are listed here.

| Candidate | LOO | WF 50/50 | WF 70/30 | Verdict |
|---|---:|---:|---:|---|
| **cleaned fit population (no CEX/bridge/staking) — BASE** | **×3.42** | **×2.88** | **×2.69** | **KEPT** |
| (a) quadratic logTVL + (logTVL)² | ×3.69 | ×2.70 | ×2.80 | drop — wins WF50 only |
| (b) cubic logTVL | ×3.83 | ×3.07 | ×3.43 | drop |
| (b) spline 1-knot logTVL at q0.25 | ×3.44 | ×2.90 | ×3.17 | drop |
| (b) spline 1-knot logTVL at q0.75 | ×3.62 | ×2.66 | ×3.02 | drop — wins WF50 only |
| (c) giant quarantine, top-6 by TVL out of fit | ×3.47 | ×4.11 | ×3.06 | drop — walk-forward collapses |
| (c) giant quarantine, top-6 by mcap out of fit | ×3.50 | ×3.60 | ×3.73 | drop |
| (d) L1 (median) regression log-log | ×3.70 | ×2.71 | ×3.33 | drop — wins WF50 only |
| (e) Huber c=2.0 | ×3.29 | ×2.81 | ×2.77 | drop — wins LOO + WF50, loses WF70 by 0.08 |
| (f) category shrinkage k=2 | ×4.23 | ×3.59 | ×3.63 | drop |
| (f) category shrinkage k=4 | ×4.04 | ×3.47 | ×3.46 | drop |
| (f) category shrinkage k=8 | ×3.77 | ×2.88 | ×3.40 | drop |
| (g) ridge 3-signal λ=0.1 + mults | ×3.39 | ×3.52 | ×6.77 | drop — age kills WF70 |
| (g) ridge 3-signal λ=0.1 | ×4.19 | ×4.79 | ×4.97 | drop |
| (g) ridge 3-signal λ=0.3 + mults | ×3.44 | ×3.04 | ×6.57 | drop — age kills WF70 |
| (g) ridge 3-signal λ=0.3 | ×4.17 | ×3.71 | ×4.74 | drop |
| (g) ridge 3-signal λ=1 + mults | ×3.42 | ×3.61 | ×5.52 | drop — ties LOO, age kills WF70 |
| (g) ridge 3-signal λ=1 | ×3.85 | ×3.01 | ×4.24 | drop |
| (g) ridge 3-signal λ=3 + mults | ×3.43 | ×2.62 | ×4.71 | drop — wins WF50 only |
| (g) ridge 3-signal λ=3 | ×3.97 | ×3.64 | ×3.71 | drop |
| (g) ridge 2-signal λ=0.1 + mults | ×3.44 | ×2.77 | ×3.37 | drop — wins WF50 only |
| (g) ridge 2-signal λ=0.1 | ×3.79 | ×2.72 | ×3.76 | drop |
| (g) ridge 2-signal λ=0.3 + mults | ×3.45 | ×2.61 | ×3.43 | drop — wins WF50 only |
| (g) ridge 2-signal λ=0.3 | ×3.88 | ×2.55 | ×4.05 | drop |
| (g) ridge 2-signal λ=1 + mults | ×3.36 | ×2.88 | ×2.99 | drop — wins LOO, ties WF50, loses WF70 |
| (g) ridge 2-signal λ=1 | ×3.82 | ×2.53 | ×3.54 | drop |
| (g) ridge 2-signal λ=3 + mults | ×3.39 | ×2.84 | ×2.79 | drop — wins all but WF70 by 0.10 |
| (g) ridge 2-signal λ=3 | ×3.68 | ×2.49 | ×3.30 | drop |
| (h) winsorized mcap 1%/99% | ×3.42 | ×2.88 | ×2.69 | drop — ties the base exactly: with n=96 the 1% quantile is the minimum and the 99% is the maximum, so the clip is a no-op |
| (i) no-RWA + Huber c=1.345 | ×3.25 | ×2.80 | ×2.85 | drop — wins LOO + WF50, loses WF70 by 0.16 |
| (j) full price graded (implied × P(has token), adopted cure+logAge per fold) | ×3.94 | ×2.88 | ×3.93 | drop — ties WF50, loses the rest; the odds step is a ranking device, not a price forecast (see below) |

### (j) "Full price graded" — definition

The board ranks by expected value = raw implied value × launch odds. "Full price" grades that final price as a PRICE forecast: for a live token (one that did launch), the predicted realized market cap is `full price = full implied value × P(has a token by its age)`, where P comes from the ADOPTED cure+logAge model fitted on the training fold only (LOO: the odds population is all protocols except the test point; walk-forward: protocols listed no later than the train/test cutoff). Both predictors are scored on the same 128 live tokens under the same three tests. Result: LOO ×3.94, WF50 ×2.88 (tie), WF70 ×3.93 — the full price loses. That is the expected outcome, not a failure: a launched token has, by definition, launched, so discounting its realized price by the chance it had not launched yet can only shrink the forecast.

### Placebo / noise control (round 4)

The round-4 harness re-ran the v5 placebo regressor (slug-hash noise) and reproduced ×3.91 / ×2.74 / ×3.38 exactly — the control fails as it must, so the tests themselves are sound.

## Odds — round-4 candidates (5-fold CV, median of 5 seeds [1, 7, 42, 123, 2024])

Adoption rule: an odds candidate is adopted ONLY if it beats the cure-rate bar on BOTH Brier CV (0.1789) and AUC CV (0.776).

| Odds model | Brier CV | AUC CV | Verdict |
|---|---:|---:|---|
| **cure-rate + logAge + category, π floored at 0.10 — ADOPTED** | **0.1700** (range 0.1666–0.1706) | **0.788** (range 0.787–0.796) | **KEPT** |
| cure-rate (old, tvl+growth+category) — v5 bar | 0.1789 (range 0.1757–0.1804) | 0.776 (range 0.758–0.783) | superseded |
| cure-rate + logAge + category, NO π floor | 0.1683 (range 0.1656–0.1696) | 0.789 (range 0.788–0.796) | wins CV but REJECTED as the ranking model: π collapses to ~0, every eventual odds becomes 1.000 (see the floor note above) |
| cure-rate + logAge + category, π floor 0.02 | 0.1684 (range 0.1656–0.1695) | 0.789 (range 0.788–0.796) | wins CV; not chosen — odds spread too narrow (median 0.958, only 18/198 below 0.9) |
| cure-rate + logAge + category, π floor 0.05 | 0.1690 (range 0.1656–0.1694) | 0.789 (range 0.788–0.797) | wins CV; not chosen — median 0.897, less close to radar-6's odds scale than the 0.10 floor |
| (a) logistic tvl+growth+logAge+category (hand-rolled GD, stdlib) | 0.1690 (range 0.1658–0.1698) | 0.787 (range 0.786–0.795) | drop — beats the old bar on both, but loses to cure+logAge on both and cannot express eventual odds |
| (f) logistic tvl+growth+logAge, no category | 0.1920 (range 0.1908–0.1930) | 0.726 (range 0.719–0.727) | drop |
| (b) cure-rate + logTVL only | 0.1804 (range 0.1775–0.1827) | 0.770 (range 0.760–0.779) | drop |
| (c) cure-rate + growth only | 0.1815 (range 0.1772–0.1832) | 0.766 (range 0.755–0.780) | drop |
| cure-rate tvl+growth, NO category | 0.1968 (range 0.1957–0.1984) | 0.702 (range 0.695–0.713) | drop |
| cure-rate tvl+growth+logAge, no category | 0.1910 (range 0.1900–0.1922) | 0.729 (range 0.722–0.730) | drop |
| (d) Weibull survival + covariates + category | 0.1756 (range 0.1723–0.1768) | 0.767 (range 0.764–0.776) | drop — wins Brier, loses AUC |
| (d) Weibull survival + covariates, no category | 0.1994 (range 0.1993–0.2010) | 0.696 (range 0.692–0.701) | drop |
| (e) k-NN peer odds, distance-weighted k=10 | 0.1788 (range 0.1782–0.1870) | 0.755 (range 0.737–0.760) | drop — wins Brier by 0.0001, loses AUC |
| (e) k-NN peer odds, distance-weighted k=20 | 0.1767 (range 0.1761–0.1826) | 0.758 (range 0.744–0.761) | drop — wins Brier, loses AUC |
| (e) k-NN peer odds, distance-weighted k=30 | 0.1774 (range 0.1756–0.1823) | 0.758 (range 0.743–0.763) | drop — wins Brier, loses AUC |
| peer-bucket, α=10 (v5) | 0.1942 | 0.710 | drop — loses Brier + AUC |
| base rate (always predict mean) | 0.2211 | — | reference only |

### Robustness: the logAge win on five FRESH seeds [3, 11, 99, 555, 7777]

| Odds model | Brier CV | AUC CV |
|---|---:|---:|
| cure-rate (old) | 0.1760 (range 0.1743–0.1780) | 0.783 (range 0.782–0.787) |
| cure-rate + logAge + category, no floor | 0.1675 (range 0.1657–0.1681) | 0.794 (range 0.791–0.797) |

The win is not seed-specific: it holds on seeds the model was never tuned against, with non-overlapping ranges on both metrics.

## Out-of-sample cohorts (dashboard panel, computed at run time)

| Age band | LOO (n) | WF 50/50 (n) | WF 70/30 (n) |
|---|---:|---:|---:|
| under 180 days | ×1.46 (3) | ×1.37 (3) | ×1.78 (3) |
| 180–365 days | ×13.50 (7) | ×12.24 (7) | ×16.25 (7) |
| over 365 days | ×3.02 (85) | ×2.61 (38) | ×2.69 (19) |
| age unknown | ×7.74 (33) | — (0) | — (0) |

The 180–365 day band is the curve's weak spot; the under-180-day band has only 3 live tokens, so its ×1.46 is thin evidence. Age-unknown protocols never enter a walk-forward test set (no listing date), so those cells are empty by construction. Headline LOO ×3.42 is the median over all 128 live tokens.

## Gates — all local gates pass

`node verify-gate.mjs out` → **all local gates pass** (exit 0). Checks: board 198 rows; ranks exactly 1..N; implied value never rises with rank; 3–12 farm steps/row (10), each 20–600 chars, steps add up to gas/hours; watchlist 40/40; ledger 198 + 416 + 144 = 758; data.js rows match board.json; model version radar-7; odds AUC (CV) 0.788 / in-sample 0.812; held-out numbers present for the evidence bar; dashboard 3 files; **dashboard source 60,561 bytes (< 64 KiB cap)**; dossier text 60,771 bytes (< 64 KiB cap); 3 screenshots, each 1000×1440 and ≤512 KiB.

## Determinism

Two consecutive `main.ts` runs are byte-identical: `out/dossier.json`, `out/board.json`, `out/data.js` — sha256 verified (`sha256sum` diff empty).

## Screenshots (all 1000×1440, ≤512 KiB)

| Shot | Size | What it shows (visually checked) |
|---|---|---|
| `board.jpg` | 145,263 bytes (142 KiB) | **Evidence bar at top** (LOO ×3.42 · WF ×2.88/×2.69, Brier 0.17 · AUC 0.788, 9/9 checks pass) + the collapsed OOS cohort panel header + filters + compare tray + **6 board rows** (ranks 1–6) with rank ranges, Net $/h and Net@$100 columns, one-line EDGE plus the "what moves the value" line, Pin column — all 14 columns fit inside 1000px. Rows are taller than v5 because every row now carries the moves line. |
| `detail.jpg` | 168,832 bytes (165 KiB) | Rank-1 detail dialog: Steakhouse Financial $38.7M EV, waterfall (curve → growth → maturity → odds), the maths paragraph with the floored π = 0.1 in the odds formula, "Why it ranks here", second opinion ($37.9M runner-up), scatter with gold point + teal peers, farm plan + $50/$100/$250/$1000 ladder. |
| `filtered.jpg` | 163,268 bytes (159 KiB) | Model lab sliders + fit scatter + evidence bar + verdict filter set to **Farm** + all 4 Farm rows (Steakhouse, Sentora, Gauntlet, Veda). |

## Deliverables (exact paths)

- `~/workspace/makefun/token-radar-01-v6/main.ts` — entrypoint (Node 22+, stdlib only; reads the sealed kit snapshot)
- `~/workspace/makefun/token-radar-01-v6/lib/model.ts` — model radar-7 (value fit kept, odds cure+logAge with the π floor, OOS cohorts, 88 term tests)
- `~/workspace/makefun/token-radar-01-v6/dashboard/index.html` (501 B) — dashboard shell
- `~/workspace/makefun/token-radar-01-v6/dashboard/app.js` (51,284 B) — dashboard logic + all model evidence rendered for the judge
- `~/workspace/makefun/token-radar-01-v6/dashboard/app.css` (8,776 B) — dashboard styles incl. evidence bar, rank ranges, moves line, OOS panel
- `~/workspace/makefun/token-radar-01-v6/vendor/makefun-board.ts` — vendored kit library (byte-identical to kit starter, prescribed content)
- `~/workspace/makefun/token-radar-01-v6/shots.mjs` — screenshot script (1000×1440, evidence-first framing)
- `~/workspace/makefun/token-radar-01-v6/verify-gate.mjs` — local gate checks incl. JPEG dimensions + dashboard/dossier size caps
- `~/workspace/makefun/token-radar-01-v6/test-value.ts` — round-4 value harness (validates against v5, then tests 29 candidates + full-price grading setup)
- `~/workspace/makefun/token-radar-01-v6/test-odds.ts` — round-4 odds harness (validates against v5, then tests logistic / cure variants / Weibull / k-NN + π floors + fresh-seed robustness)
- `~/workspace/makefun/token-radar-01-v6/test-fullprice.ts` — the (j) full-price grading test (definition + per-fold cure refits)
- `~/workspace/makefun/token-radar-01-v6/screenshots/board.jpg` — 145,263 B, 1000×1440
- `~/workspace/makefun/token-radar-01-v6/screenshots/detail.jpg` — 168,832 B, 1000×1440
- `~/workspace/makefun/token-radar-01-v6/screenshots/filtered.jpg` — 163,268 B, 1000×1440
- `~/workspace/makefun/token-radar-01-v6/out/board.json` — 602,683 B, 198 rows
- `~/workspace/makefun/token-radar-01-v6/out/data.js` — 631,774 B
- `~/workspace/makefun/token-radar-01-v6/out/dossier.json` — 699,151 B (schema makefun/dossier/v1, cover 0, 3 images, text 60,771 B)
- `~/workspace/makefun/token-radar-01-v6/out/dashboard/` — the 3 dashboard files as shipped
- `~/workspace/makefun/token-radar-01-v6/out/screenshots/` — copies of the 3 shots
- `~/workspace/makefun/token-radar-01-v6/BUILD_NOTES.md` — this file
- `~/workspace/makefun/token-radar-01-v6/README.md` — build + verify commands

## Rebuild (for the parent / submitter)

```bash
cd ~/workspace/makefun/token-radar-01-v6
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json   # writes board.json, data.js, dashboard; exits 1 on first run (no screenshots yet)
node shots.mjs out                                                                        # renders 3 shots into out/screenshots/
cp out/screenshots/*.jpg screenshots/
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json   # full run, writes dossier.json
node verify-gate.mjs out                                                                  # all local gates must pass
```

Do NOT init git / push / submit from here — the parent handles git, the transcript bundle, and the submit (repo `robertcaniago7/token-radar`, `--repo-url`, NOT `--source`). Quota: 5/10 submits used (v1–v5); 5 left, max 5/day. Submit v6 by ~10–11 Dec so it can be graded before the 14 Dec 18:00 WITA deadline. The LAST submit before the deadline is the final entry.
