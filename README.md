# Token Radar v6 — model radar-7

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/robertcaniago7/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/robertcaniago7/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Make.fun bounty `token-radar-01` — "Build the best token launch radar" ($1,325, closes Mon 14 Dec 2026 18:00 WITA).

Fresh build in one session chain (v5 `radar-6` used as reference only). See `BUILD_NOTES.md` for the full model test table, gate results, and screenshot evidence.

## Headline numbers

- **Value fit (kept from v4/v5):** log(mcap) = 8.6519 + 0.4233 · log(TVL), n = 96, R² 0.109. Held-out LOO **×3.42** / WF50 **×2.88** / WF70 **×2.69**. 29 round-4 candidates tested on top of the 59 from rounds 1–3 (quadratic/cubic/spline curves, giant quarantine, L1 regression, Huber c=2.0, category shrinkage, small-lambda ridge, winsorized caps, no-RWA + Huber); none beat the base on all three tests — see BUILD_NOTES.md.
- **Odds (cure-rate + log-age hazard, NEW in radar-7):** Brier CV **0.1700**, **AUC CV 0.788** (in-sample 0.812), vs the old cure-rate's 0.1789 / 0.776. The never-share is floored at 0.10 as a structural prior (the free fit collapses it to ~0, which would put every protocol's eventual odds at 1.000). A fitted logistic regression also beats the old bar (0.1690 / 0.787) but loses to cure+logAge on both metrics and cannot express eventual odds.
- **Board:** 198 rows, 40/40 watchlist, ledger 758. Verdicts 4 Farm / 24 Thin / 159 Skip / 11 Wait. Top 1: Steakhouse Financial, EV $38,692,004. Total EV $1,104,614,135.
- **New in v6:** out-of-sample cohort panel (held-out error per age band), a "what moves the value" line on every board row, and an honest giants note (giant quarantine tested and rejected).
- **Gates:** all local gates pass (`node verify-gate.mjs out`). Dashboard source under 64 KiB. Two `main.ts` runs byte-identical. Screenshots 1000×1440, ≤512 KiB each; shot 1 shows the evidence bar + rows.

## Build / verify

```bash
cd ~/workspace/makefun/token-radar-01-v6
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
node shots.mjs out
cp out/screenshots/*.jpg screenshots/
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
node verify-gate.mjs out
```

## Files

- `main.ts` — entrypoint; `lib/model.ts` — model radar-7; `dashboard/` — app.js / app.css / index.html; `vendor/makefun-board.ts` — kit library (byte-identical to starter); `shots.mjs` — screenshots; `verify-gate.mjs` — local gates; `screenshots/` — the 3 shots; `out/` — board.json, data.js, dossier.json, dashboard, screenshots; `BUILD_NOTES.md` — submission-ready notes; `test-value.ts`, `test-odds.ts`, `test-fullprice.ts` — the round-4 test harnesses (TypeScript, authoritative; the value/odds harnesses reproduce the v5 numbers exactly before testing anything new).

Do NOT init git / push / submit from here — the parent handles git, the transcript bundle, and the submit.
