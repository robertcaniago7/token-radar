# Token Radar — radar-4

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/robertcaniago7/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/robertcaniago7/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Pre-token protocols, ranked by expected launch value** — raw implied value times the
fitted probability of ever launching a token. Built for the [make.fun bounty
"Build the best token launch radar"](https://make.fun/bounty/token-radar-01).

## The result in one line

198 pre-token protocols ranked from one sealed DefiLlama snapshot (as of 2026-11-14,
758 protocols at a $50M TVL floor, 40 on the watchlist). Every protocol in the snapshot
is accounted for: 198 ranked, 416 with a token recorded, 144 pre-token but set aside
(wrapped, staked or bridged products of a token that already trades). The watchlist is
covered 40/40 — it is the floor, never the ceiling: 158 of the ranked rows sit below it.

## How the numbers are made

Everything is fitted at run time from the snapshot itself, in `main.ts` → `lib/model.ts`.
Nothing about the model is carried in.

**Value model.** `log(market cap) = 8.6519 + 0.4233 · log(TVL)`, fitted on 96 of the 128
live tokens in the snapshot (R² 0.109) — the 32 wrapped, staked, bridged and exchange
protocols are left out of the fit, because the board never ranks those categories:
their market-cap/TVL ratios come from a different economic regime, and the cleaned
fit beats the all-128 fit on all three held-out tests (all-128: LOO ×3.49, walk-forward
×3.06 / ×2.91). Implied value = the curve × a growth multiplier
(weight 0.5, seven-day growth clamped to −60%..+120%) × a maturity multiplier
(0.6 + 0.4 · age/1095 days, unknown age treated as 365 days). Two held-out tests:
leave-one-out **×3.42**, walk-forward **×2.88** (older half trains, newer half tests)
and **×2.69** (70/30). The starter's flat 0.25× multiple scores ×5.09 on the same
leave-one-out test.

**Terms tried, most dropped.** A term stays only when it beats the base curve on *both*
held-out tests. +growth regressor (LOO ×3.73), +log age (×3.84), +log chains (×3.74),
+growth+age (×4.11), +growth+age+chains (×4.18) and category calibration (×3.93)
all fail at least one test. They are reported in the dashboard so the rejection is
visible, not hidden.

**Launch odds.** A cure-rate model fitted on the snapshot's own peers (600 protocols:
402 with a token recorded, 198 rankable pre-token): P(token by age A) =
(1 − 0.102)(1 − e^(−λA)), λ = exp(−5.53 + 0.47 · z_TVL − 4.05 · z_growth + category
effect). The eight largest categories get their own effect; the rest share "Other".
Five-fold Brier **0.179** (range 0.176–0.180 across seeds), against 0.198 without
the category term and 0.221 for always predicting the base rate. On rankable
categories only: 0.206 with the category term against 0.225 without it — that is why
the term stays. A plain logistic regression scores 0.192 but is rejected: it makes
odds *rise* with age, the wrong direction — a protocol that has waited longer should
not look more likely to launch tomorrow.

**The growth sign reads backwards on purpose.** The fitted growth coefficient is
negative because the snapshot says so: 79% of protocols down over 10% this week
already have a token, against 17% of the ones up over 30%. Fast growth this week is
mostly pre-token farming, not a launch signal. Risk Curators make the point the other
way: only 5 of 39 have a token recorded, so their hazard is low and old curators keep
high odds — their category launches slowly, it does not refuse to launch.

**Expected value.** Rank = raw implied value × eventual launch odds. Rank ranges come
from 50 bootstrap refits of the value curve (odds held fixed).

**Farm plans.** Ten costed steps per row, derived from the protocol's own record
(category, chains, TVL, age). Expected gross = expected value × 10% to the community
× deposit / (deposit + $1,000,000 competing capital). Net $/hour = (expected gross −
gas − the 4% T-bill cost of the deposit over the hold) / hours. Farm at $100/h or
more, Thin at $20–$100/h, Skip below.

## What is in the dashboard

- **Board** — all 198 rows, sortable, with search, category, verdict, watchlist-only
  and minimum-odds filters. Click any row for its detail view: the maths, why it
  ranks there, and its ten-step farm plan.
- **Integrity strip** — the page checks itself against the brief live: watchlist
  40/40, ranks exactly 1..198, expected value never rising with rank, ten farm steps
  on every row, 758 protocols accounted for, odds in [0, 1], expected = raw × odds.
- **Live token** — the 24 largest protocols with a token already trading, the fit
  population, by market cap.
- **Ledger** — all 758 protocols in one of three lanes, with the reason each set-aside
  protocol was excluded.
- **The fit, drawn** — the 128 live tokens against the fitted curve, log-log.

A protocol is described as one that *records no token* in the snapshot, never as one
that *has* no token: the snapshot is a record, and the radar is only as honest as it.

## Reproduce it

```sh
node main.ts --input input/snapshot.json
# or, outside the grader's container:
MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
```

Node 22, standard library only. `main.ts` writes `board.json`, `data.js`,
`dashboard/`, `screenshots/` and `dossier.json` to the output directory.

```sh
node verify-gate.mjs out
```

checks the output against the bounty gates locally: board shape and order,
watchlist coverage, farm steps, screenshot sizes, dashboard size and the dossier.
