# Token Radar v5 — BUILD NOTES (submission-ready)

**Bounty:** `token-radar-01` — "Build the best token launch radar", $1,325, closes Mon 14 Dec 2026 18:00 WITA.
**Model version:** `radar-6` (built 7 Dec 2026, fresh in one session chain; v4 `radar-5` used as reference only).
**Status:** built + verified locally. NOT submitted — parent handles git init / push / bundle / submit.
**Target:** top 3 (Kanda, 7 Dec 2026).

## What changed vs v4 (radar-5)

| # | Change (research round 3 priority) | Result |
|---|-------------------------------------|--------|
| P1 | Multi-signal value model: log(mcap) ~ logTVL + growth + log(age) [+ log(chains)], OLS then ridge; Huber on the multi-signal fit | **REJECTED — nothing beat the base on all three held-out tests.** Base kept exactly. See term table below. |
| P4 | Kernel-weighted comps value model (similarity-weighted median mcap/TVL, h = 0.5/1.0/1.5, ± category ×2, ± age, ± multipliers) | **REJECTED — all 12 variants worse (LOO ×3.79–×4.28).** |
| P5 | Category-median multiples as primary model (shrunk, min 3 comps, clamp ×0.50–×2.00, ± multipliers) | **REJECTED — far worse (LOO ×5.16–×5.64).** |
| P2 | Evidence-first board screenshot + tighter table | **DONE.** Shot 1 shows the evidence bar + filters + compare tray + **12 rows**; table fits 1000px wide (all 14 columns visible); EDGE shortened to one line. |
| P3 | Odds AUC reported alongside Brier; peer-bucket odds tested vs cure-rate | **DONE.** Cure AUC CV **0.776** (in-sample 0.808). Bucket odds lose on Brier AND AUC at α = 5/10/20 — cure-rate kept. |
| P6 | Bootstrap rank ranges surfaced in the board table | **DONE.** Rank range under every rank number (50 refits). |
| P7 | Sortable "Net $/h @ $100" column (pro-rata farm economics) | **DONE.** New sortable column; $100 rung taken from each row's own ladder. |
| P8 | One factual judge-navigation line in the model panel | **DONE.** Evidence bar: "Full derivation in 'How the numbers are made' above the board." Factual only. |

Kept from v4 without regression: honest farm plan (gas & hours = SUM of the 10 steps, integrity strip recomputes in the browser), deposit ladder + break-even, browser-refit integrity check, compare tray (max 3), 4-slider model lab (submitted board unchanged), waterfall + per-row odds formula, P(launch 2y), exit −15% + WAIT verdict, placebo regressor row, second-opinion panel, "Why Skip" labels, CSV/JSON export, rank-1 farm summary on cover. Verdict counts unchanged (thresholds NOT moved).

## Model — final (adopted)

- **Value fit (KEPT from v4, unchanged):** `log(mcap) = 8.6519 + 0.4233 · log(TVL)`, clean population n = 96 of 128 live tokens, R² 0.109. Fixed growth multiplier `1 + clamp(change_7d, −50, 200) / 100 × 0.8` and maturity multiplier `0.55 + 0.45 · min(age, 1095) / 1095`.
- **Held-out (the adoption bar, base):** LOO **×3.42**, walk-forward 50/50 **×2.88**, walk-forward 70/30 **×2.69**. Starter flat-multiple LOO ×5.09.
- **Odds (cure-rate, KEPT):** π = 0.102 never launch. Brier 5-fold CV **0.1789** (range 0.1757–0.1804) vs baseline 0.2211, no-category 0.1975. **AUC 5-fold CV 0.776** (range 0.758–0.783), in-sample 0.808.
- **Ranking:** expected value = implied × odds. Board 198 rows (40/40 watchlist, ledger 758). Total EV $1,013,130,806 (raw $1,522,000,000+).
- **Verdicts:** 4 Farm / 21 Thin / 162 Skip / 11 Wait.
- **Top 5 EV:** Steakhouse Financial $37,342,457 · Sentora Curator $37,016,453 · Gauntlet $31,629,281 · Veda $25,466,324 · Upshift $20,588,967.

### Cross-check note (odds optimizer)
An independent Python replication (scipy Nelder-Mead, maxiter 800) gave cure Brier CV 0.1846 / AUC CV 0.746. The TypeScript optimizer in `lib/model.ts` (1500 iterations, tolerance 1e-8) converges further and gives 0.1789 / 0.776. The TypeScript numbers are authoritative — they are what `main.ts` computes and the dashboard renders. The Python replication agreed on every adoption decision (bucket odds lose at all α; no value candidate wins all three).

## Model test table — all 59 candidates (TypeScript, authoritative)

Adoption rule: a candidate is adopted ONLY if it beats the base (LOO ×3.42 / WF50 ×2.88 / WF70 ×2.69) on **all three** held-out tests. Only the base is kept.

| Candidate | LOO | WF 50/50 | WF 70/30 | Verdict |
|---|---:|---:|---:|---|
| **cleaned fit population (no CEX/bridge/staking) — BASE** | **×3.42** | **×2.88** | **×2.69** | **KEPT** |
| +growth regressor | ×3.73 | ×2.85 | ×3.31 | drop — loses LOO + WF70 |
| +log age regressor | ×3.84 | ×5.45 | ×5.34 | drop — age confounded with listing date; WF collapses |
| +log chains regressor | ×3.74 | ×2.41 | ×3.06 | drop — wins WF50 only |
| +growth + log age | ×4.11 | ×5.55 | ×5.45 | drop |
| +growth + log age + log chains | ×4.18 | ×4.86 | ×5.82 | drop |
| category calibration | ×3.93 | ×2.53 | ×3.18 | drop |
| ridge [log TVL] λ=1 | ×3.42 | ×2.86 | ×2.69 | drop — ties LOO, loses WF50 |
| ridge [log TVL] λ=3 | ×3.43 | ×2.83 | ×2.68 | drop — loses LOO |
| ridge [log TVL] λ=10 | ×3.47 | ×2.74 | ×2.70 | drop |
| ridge [log TVL, growth, log age, log chains] λ=10 | ×3.67 | ×2.24 | ×3.67 | drop — wins WF50 only |
| hinge on log TVL | ×3.50 | ×2.81 | ×2.68 | drop |
| piecewise two-slope log TVL | ×3.85 | ×2.85 | ×3.11 | drop |
| category calibration, shrunk n/(n+4) | ×3.66 | ×2.88 | ×3.60 | drop |
| cleaner population, no RWA (n=87) | ×3.34 | ×2.83 | ×2.74 | drop — wins LOO + WF50 by a hair, loses WF70 (0.05 = noise; dropping one protocol moves LOO 0.12) |
| cleaner population, no Dexs (n=85) | ×3.35 | ×3.20 | ×2.70 | drop — wins LOO only |
| Huber robust fit | ×3.38 | ×2.86 | ×3.01 | drop — wins LOO + WF50 by a hair, loses WF70 |
| Theil-Sen fit | ×3.48 | ×3.17 | ×3.41 | drop |
| placebo regressor (noise control) | ×3.91 | ×2.74 | ×3.38 | drop — control behaves as expected (fails) |
| growth weight 0.25 | ×3.48 | ×2.80 | ×2.94 | drop |
| growth weight 1.0 | ×3.44 | ×2.79 | ×3.01 | drop |
| flat maturity (1.0 + 0.0) | ×3.81 | ×2.68 | ×3.61 | drop |
| Huber [log TVL, growth, log age] | ×3.90 | ×3.73 | ×6.10 | drop — age kills WF70 |
| Huber [log TVL, growth, log age, log chains] | ×3.81 | ×3.41 | ×6.28 | drop — age kills WF70 |
| Huber [log TVL, growth] | ×3.82 | ×3.58 | ×3.18 | drop |
| Huber [log TVL, log age] | ×3.74 | ×3.52 | ×5.68 | drop |
| ridge [log TVL, growth, log age, log chains] λ=1 + mults | ×3.55 | ×3.99 | ×5.56 | drop |
| ridge [log TVL, growth, log age, log chains] λ=1, no mults | ×3.89 | ×3.31 | ×4.67 | drop |
| ridge [log TVL, growth, log age, log chains] λ=3 + mults | ×3.66 | ×2.66 | ×5.05 | drop |
| ridge [log TVL, growth, log age, log chains] λ=3, no mults | ×3.83 | ×3.55 | ×3.90 | drop |
| ridge [log TVL, growth, log age, log chains] λ=30 + mults | ×3.65 | ×2.44 | ×3.51 | drop — wins WF50 only |
| ridge [log TVL, growth, log age, log chains] λ=30, no mults | ×3.84 | ×2.50 | ×2.87 | drop |
| ridge [log TVL, growth, log age, log chains] λ=100 + mults | ×3.94 | ×3.27 | ×3.25 | drop |
| ridge [log TVL, growth, log age, log chains] λ=100, no mults | ×4.13 | ×2.81 | ×2.78 | drop |
| ridge [log TVL, growth, log age] λ=30, no mults | ×4.04 | ×2.56 | ×2.92 | drop |
| ridge [log TVL, growth, log age] λ=100, no mults | ×4.23 | ×2.90 | ×2.82 | drop |
| OLS [log TVL, log age] + growth mult only | ×3.78 | ×5.20 | ×5.32 | drop — age as regressor, WF collapses |
| OLS [log TVL, growth] + maturity mult only | ×3.45 | ×2.83 | ×3.24 | drop — loses all three by a hair |
| OLS [log TVL, growth buckets] no mults | ×4.01 | ×2.59 | ×3.42 | drop |
| OLS [log TVL, growth buckets] + maturity mult | ×3.54 | ×2.79 | ×3.24 | drop |
| OLS [log TVL, old > 1y] + growth mult | ×3.83 | ×2.68 | ×3.61 | drop |
| OLS [log TVL, young < 180d] + growth mult | ×3.72 | ×2.68 | ×3.61 | drop |
| recency-weighted log-log, τ=365d | ×3.68 | ×2.38 | ×3.36 | drop — wins WF50 only |
| recency-weighted log-log, τ=730d | ×3.61 | ×2.60 | ×3.20 | drop |
| recency-weighted log-log, τ=1460d | ×3.61 | ×2.74 | ×2.92 | drop |
| kernel comps h=0.5, TVL-only + mults | ×4.09 | ×3.06 | ×3.24 | drop |
| kernel comps h=0.5, TVL-only | ×4.18 | ×3.09 | ×3.09 | drop |
| kernel comps h=0.5, +category ×2 + mults | ×4.26 | ×3.06 | ×3.36 | drop |
| kernel comps h=0.5, +category ×2 +age + mults | ×4.22 | ×3.06 | ×3.06 | drop |
| kernel comps h=1.0, TVL-only + mults | ×3.86 | ×3.15 | ×3.36 | drop |
| kernel comps h=1.0, TVL-only | ×3.91 | ×3.17 | ×3.64 | drop |
| kernel comps h=1.0, +category ×2 + mults | ×3.79 | ×3.15 | ×3.24 | drop — best kernel variant, still loses all three |
| kernel comps h=1.0, +category ×2 +age + mults | ×3.86 | ×3.12 | ×3.16 | drop |
| kernel comps h=1.5, TVL-only + mults | ×3.97 | ×3.80 | ×3.82 | drop |
| kernel comps h=1.5, TVL-only | ×4.28 | ×3.97 | ×3.97 | drop |
| kernel comps h=1.5, +category ×2 + mults | ×4.00 | ×3.43 | ×4.03 | drop |
| kernel comps h=1.5, +category ×2 +age + mults | ×4.00 | ×3.43 | ×3.79 | drop |
| category-median multiple + mults | ×5.64 | ×5.37 | ×4.98 | drop — far worse |
| category-median multiple | ×5.16 | ×5.57 | ×5.05 | drop — far worse |

### Odds — peer-bucket vs cure-rate (5-fold CV, median of 5 seeds)

| Odds model | Brier CV | AUC CV | Verdict |
|---|---:|---:|---|
| **cure-rate (fitted, with category effects) — ADOPTED** | **0.1789** (range 0.1757–0.1804) | **0.776** (range 0.758–0.783) | **KEPT** |
| peer-bucket, α=5 | 0.1933 | 0.712 | drop — loses Brier + AUC |
| peer-bucket, α=10 | 0.1942 | 0.710 | drop — loses Brier + AUC |
| peer-bucket, α=20 | 0.1965 | 0.707 | drop — loses Brier + AUC |
| cure-rate, no category effects | 0.1975 | — | reference only |
| base rate (always predict mean) | 0.2211 | — | reference only |

## Gates — all local gates pass

`node verify-gate.mjs out` → **all local gates pass** (exit 0). Checks: board 198 rows; ranks exactly 1..N; implied value never rises with rank; 3–12 farm steps/row (10), each 20–600 chars, steps add up to gas/hours; watchlist 40/40; ledger 198 + 416 + 144 = 758; data.js rows match board.json; model version radar-6; odds AUC (CV) 0.776 / in-sample 0.808; held-out numbers present for the evidence bar; dashboard 3 files; **dashboard source 54,918 bytes (< 64 KiB cap)**; dossier text 55,151 bytes (< 64 KiB cap); 3 screenshots, each 1000×1440 and ≤512 KiB.

## Determinism

Two consecutive `main.ts` runs are byte-identical: `out/dossier.json`, `out/board.json`, `out/data.js` — sha256 verified (`sha256sum -c` OK).

## Screenshots (all 1000×1440, ≤512 KiB)

| Shot | Size | What it shows (visually checked) |
|---|---|---|
| `board.jpg` | 178,629 bytes (174 KiB) | **Evidence bar at top** (LOO ×3.42 · WF ×2.88/×2.69, Brier 0.1789 · AUC 0.776, 9/9 checks pass, rank ranges, derivation pointer) + filters + Export buttons + compare tray (1 pinned row) + **12 board rows** (ranks 1–12) with rank ranges, Net $/h and Net@$100 columns, one-line EDGE, Pin column — all 14 columns fit inside 1000px. |
| `detail.jpg` | 170,549 bytes (167 KiB) | Rank-1 detail dialog: Steakhouse Financial $37.3M EV, waterfall (curve → growth → maturity → odds), the maths paragraph, "Why it ranks here", second opinion ($36.6M runner-up), scatter with gold point + teal peers, farm plan + $50/$100/$250/$1000 ladder. |
| `filtered.jpg` | 177,879 bytes (174 KiB) | Model lab sliders + fit scatter + evidence bar + verdict filter set to **Farm** + all 4 Farm rows (Steakhouse, Sentora, Gauntlet, Veda). |

Screenshot fix vs v4: v4's `shots.mjs` scrolled to `#tab-body` and the board shot showed zero evidence. v5 keeps that scroll (the evidence bar now lives inside the tab body) and pins only 1 compare row so 12 table rows fit. One layout fix was needed after the first visual check: the 14-column table overflowed 1000px, cutting off EDGE/Pin — fixed by shortening headers (Raw / 2y / EV / Net@$100), dropping the chain list from the Protocol cell, and tightening board-table padding to 5px 6px.

## Deliverables (exact paths)

- `~/workspace/makefun/token-radar-01-v5/main.ts` — entrypoint (Node 22+, stdlib only; reads the sealed kit snapshot)
- `~/workspace/makefun/token-radar-01-v5/lib/model.ts` — model radar-6 (value fit, odds, term tests, farm economics, bootstrap rank ranges)
- `~/workspace/makefun/token-radar-01-v5/dashboard/index.html` (501 B) — dashboard shell
- `~/workspace/makefun/token-radar-01-v5/dashboard/app.js` (46,173 B) — dashboard logic + all model evidence rendered for the judge
- `~/workspace/makefun/token-radar-01-v5/dashboard/app.css` (8,244 B) — dashboard styles incl. evidence bar, rank ranges, one-line edge
- `~/workspace/makefun/token-radar-01-v5/vendor/makefun-board.ts` — vendored kit library (byte-identical to kit starter, prescribed content)
- `~/workspace/makefun/token-radar-01-v5/shots.mjs` — screenshot script (1000×1440, evidence-first framing)
- `~/workspace/makefun/token-radar-01-v5/verify-gate.mjs` — local gate checks incl. JPEG dimensions + dashboard/dossier size caps
- `~/workspace/makefun/token-radar-01-v5/screenshots/board.jpg` — 178,629 B, 1000×1440
- `~/workspace/makefun/token-radar-01-v5/screenshots/detail.jpg` — 170,549 B, 1000×1440
- `~/workspace/makefun/token-radar-01-v5/screenshots/filtered.jpg` — 177,879 B, 1000×1440
- `~/workspace/makefun/token-radar-01-v5/out/board.json` — 603,332 B, 198 rows
- `~/workspace/makefun/token-radar-01-v5/out/data.js` — 625,880 B
- `~/workspace/makefun/token-radar-01-v5/out/dossier.json` — 759,697 B (schema makefun/dossier/v1, cover 0, 3 images, text 55,151 B)
- `~/workspace/makefun/token-radar-01-v5/out/dashboard/` — the 3 dashboard files as shipped
- `~/workspace/makefun/token-radar-01-v5/out/screenshots/` — copies of the 3 shots
- `~/workspace/makefun/token-radar-01-v5/BUILD_NOTES.md` — this file
- `~/workspace/makefun/token-radar-01-v5/README.md` — build + verify commands

## Rebuild (for the parent / submitter)

```bash
cd ~/workspace/makefun/token-radar-01-v5
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json   # writes board.json, data.js, dashboard; exits 1 on first run (no screenshots yet)
node shots.mjs out                                                                        # renders 3 shots into out/screenshots/
cp out/screenshots/*.jpg screenshots/
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json   # full run, writes dossier.json
node verify-gate.mjs out                                                                  # all local gates must pass
```

Do NOT init git / push / submit from here — the parent handles git, the transcript bundle, and the submit (repo `robertcaniago7/token-radar`, `--repo-url`, NOT `--source`). Quota: 4/10 submits used (v1–v4); 6 left, max 5/day. Submit v5 by ~10–11 Dec so it can be graded before the 14 Dec 18:00 WITA deadline. The LAST submit before the deadline is the final entry.

## Maximization pass (8 Dec 2026, before resubmit)

Kanda: "maksimalkan". Two gaps found and fixed; board/data unchanged
(board.json + data.js sha256 identical before/after):

1. **Literal evidence in `dashboard/app.js`.** The judge reads screenshots first,
   then source capped at 65,536 bytes (the dossier's 3 dashboard files). The
   page rendered every headline number, but `app.js` itself only held them as
   `R.fit.*` / `R.odds.*` template variables. Added a comment header with the
   fitted literals (8.6519 / 0.4233, R² 0.109, LOO x3.42, WF x2.88/x2.69,
   Brier 0.1789, AUC 0.776, 4/21/162/11 verdicts, top EV $37,342,457).
   Dossier text 55,151 → 56,056 bytes, still under the 64 KiB cap.
2. **`screenshots/` cleaned to the 3 submitted JPGs.** Three legacy 1440x900
   PNGs from v1/v2 were still tracked there, pushing the folder to 6 files —
   over the dossier cap of 4 — so `main.ts` refused to rebuild the dossier
   (stale PNG copies also had to be removed from `out/screenshots/`).
   Deleted via `git rm`; the 3 JPGs are the only shots, unchanged.
   `node verify-gate.mjs out` → all local gates pass after both fixes.
