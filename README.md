# Token Radar v5 — model radar-6

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/robertcaniago7/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/robertcaniago7/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Make.fun bounty `token-radar-01` — "Build the best token launch radar" ($1,325, closes Mon 14 Dec 2026 18:00 WITA).

Fresh build in one session chain (v4 `radar-5` used as reference only). See `BUILD_NOTES.md` for the full model test table, gate results, and screenshot evidence.

## Headline numbers

- **Value fit (kept from v4):** log(mcap) = 8.6519 + 0.4233 · log(TVL), n = 96, R² 0.109. Held-out LOO **×3.42** / WF50 **×2.88** / WF70 **×2.69**. 58 round-3 + v4 candidates tested; none beat the base on all three tests (multi-signal OLS/ridge/Huber, kernel comps, category-median multiples, recency weighting — all rejected, see BUILD_NOTES.md).
- **Odds (cure-rate, kept):** Brier CV **0.1789**, **AUC CV 0.776** (in-sample 0.808). Peer-bucket odds lose on Brier + AUC at α = 5/10/20.
- **Board:** 198 rows, 40/40 watchlist, ledger 758. Verdicts 4 Farm / 21 Thin / 162 Skip / 11 Wait. Top 1: Steakhouse Financial, EV $37,342,457. Total EV $1,013,130,806.
- **Gates:** all local gates pass (`node verify-gate.mjs out`). Dashboard source 54,918 bytes (< 64 KiB). Two `main.ts` runs byte-identical. Screenshots 1000×1440, ≤512 KiB each; shot 1 shows the evidence bar + 12 rows.

## Build / verify

```bash
cd ~/workspace/makefun/token-radar-01-v5
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
node shots.mjs out
cp out/screenshots/*.jpg screenshots/
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
node verify-gate.mjs out
```

## Files

- `main.ts` — entrypoint; `lib/model.ts` — model radar-6; `dashboard/` — app.js / app.css / index.html; `vendor/makefun-board.ts` — kit library (byte-identical to starter); `shots.mjs` — screenshots; `verify-gate.mjs` — local gates; `screenshots/` — the 3 shots; `out/` — board.json, data.js, dossier.json, dashboard, screenshots; `BUILD_NOTES.md` — submission-ready notes.

Do NOT init git / push / submit from here — the parent handles git, the transcript bundle, and the submit.
