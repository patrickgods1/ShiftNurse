# Solver benchmark (M15)

Generated 2026-12-18 by `npm run bench:solvers` on darwin 27.2.0, Apple M1 × 8; OR-Tools 9.15.6755.

Budgets: SA + LNS and hybrid 200,000 annealing iterations (the hybrid adds 8 CP-SAT windows of 3 days × 2 units of deterministic time); CP-SAT 60 units of deterministic time over the whole period. Objective is in points (lower is better); the first slot short on a shift costs 3,000, the second 6,000 more, the third 9,000 more (convex, D10). Each column is its own median over the seeds, so the parts need not add up to the Objective.

## Median over seeds 1–10

| Unit | Solver | Objective | Coverage | Hours | Fairness | Preferences | Cost | Floors short | Most short on one shift | Time (s) |
|---|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| demo | sa-lns | 102,146 | 14,002 | 1,280 | 58,612 | 8,205 | 20,076 | 2 | 1 | 9.7 |
| demo | hybrid | 98,054 | 11,444 | 1,280 | 57,576 | 7,544 | 20,312 | 2 | 1 | 30.7 |
| demo | cp-sat | 351,574 | 251,684 | 6,080 | 62,768 | 10,987 | 20,242 | 13 | 6 | 97.4 |
| synthetic-24 | sa-lns | 5,882 | 1,008 | 0 | 1,742 | 3,100 | 0 | 0 | 0 | 3.8 |
| synthetic-24 | hybrid | 5,449 | 836 | 0 | 1,656 | 2,965 | 0 | 0 | 0 | 28.1 |
| synthetic-24 | cp-sat | 14,994 | 9,592 | 0 | 2,687 | 2,795 | 0 | 0 | 0 | 20.5 |
| small-8 | sa-lns | 13,362 | 12,960 | 0 | 401 | 0 | 0 | 2 | 1 | 2.2 |
| small-8 | hybrid | 13,362 | 12,990 | 0 | 378 | 0 | 0 | 2.5 | 1 | 10.9 |
| small-8 | cp-sat | 13,370 | 13,020 | 0 | 354 | 0 | 0 | 2.5 | 1 | 13.1 |

## Every run

| Unit | Solver | Seed | Objective | Floors short | Most short on one shift | Gap | Windows improved | Time (s) |
|---|---|--:|--:|--:|--:|--:|--:|--:|
| demo | sa-lns | 1 | 97,548 | 1 | 1 | — | — | 9.6 |
| demo | sa-lns | 2 | 95,913 | 1 | 1 | — | — | 10.1 |
| demo | sa-lns | 3 | 99,408 | 2 | 1 | — | — | 9.8 |
| demo | sa-lns | 4 | 107,489 | 5 | 1 | — | — | 9.8 |
| demo | sa-lns | 5 | 110,648 | 6 | 1 | — | — | 9.6 |
| demo | sa-lns | 6 | 104,883 | 3 | 1 | — | — | 9.6 |
| demo | sa-lns | 7 | 99,166 | 2 | 1 | — | — | 9.9 |
| demo | sa-lns | 8 | 99,102 | 2 | 1 | — | — | 9.9 |
| demo | sa-lns | 9 | 111,065 | 5 | 1 | — | — | 9.5 |
| demo | sa-lns | 10 | 105,261 | 2 | 1 | — | — | 9.4 |
| demo | hybrid | 1 | 94,958 | 1 | 1 | — | 8/8 | 23.9 |
| demo | hybrid | 2 | 96,408 | 1 | 1 | — | 8/8 | 26.6 |
| demo | hybrid | 3 | 97,593 | 2 | 1 | — | 8/8 | 31.3 |
| demo | hybrid | 4 | 104,312 | 4 | 1 | — | 8/8 | 31.4 |
| demo | hybrid | 5 | 94,847 | 1 | 1 | — | 8/8 | 29.2 |
| demo | hybrid | 6 | 101,117 | 2 | 1 | — | 8/8 | 30.1 |
| demo | hybrid | 7 | 109,618 | 5 | 1 | — | 8/8 | 27.0 |
| demo | hybrid | 8 | 98,047 | 2 | 1 | — | 8/8 | 36.7 |
| demo | hybrid | 9 | 98,060 | 2 | 1 | — | 8/8 | 32.6 |
| demo | hybrid | 10 | 98,196 | 2 | 1 | — | 8/8 | 31.9 |
| demo | cp-sat | 1 | 373,368 | 13 | 6 | 81% | — | 56.4 |
| demo | cp-sat | 2 | 339,159 | 13 | 6 | 79% | — | 101.3 |
| demo | cp-sat | 3 | 315,322 | 9 | 8 | 78% | — | 99.4 |
| demo | cp-sat | 4 | 422,933 | 12 | 8 | 83% | — | 78.4 |
| demo | cp-sat | 5 | 346,375 | 13 | 6 | 80% | — | 58.8 |
| demo | cp-sat | 6 | 340,894 | 11 | 6 | 79% | — | 98.9 |
| demo | cp-sat | 7 | 429,952 | 13 | 6 | 84% | — | 97.1 |
| demo | cp-sat | 8 | 488,643 | 12 | 8 | 86% | — | 97.7 |
| demo | cp-sat | 9 | 348,858 | 15 | 6 | 80% | — | 100.5 |
| demo | cp-sat | 10 | 354,289 | 13 | 8 | 80% | — | 79.4 |
| synthetic-24 | sa-lns | 1 | 5,695 | 0 | 0 | — | — | 3.9 |
| synthetic-24 | sa-lns | 2 | 5,944 | 0 | 0 | — | — | 3.8 |
| synthetic-24 | sa-lns | 3 | 5,740 | 0 | 0 | — | — | 3.8 |
| synthetic-24 | sa-lns | 4 | 6,149 | 0 | 0 | — | — | 3.8 |
| synthetic-24 | sa-lns | 5 | 5,832 | 0 | 0 | — | — | 3.8 |
| synthetic-24 | sa-lns | 6 | 5,845 | 0 | 0 | — | — | 3.8 |
| synthetic-24 | sa-lns | 7 | 5,647 | 0 | 0 | — | — | 4.0 |
| synthetic-24 | sa-lns | 8 | 5,918 | 0 | 0 | — | — | 3.8 |
| synthetic-24 | sa-lns | 9 | 6,147 | 0 | 0 | — | — | 3.8 |
| synthetic-24 | sa-lns | 10 | 6,019 | 0 | 0 | — | — | 3.8 |
| synthetic-24 | hybrid | 1 | 5,381 | 0 | 0 | — | 6/8 | 27.3 |
| synthetic-24 | hybrid | 2 | 5,488 | 0 | 0 | — | 7/8 | 27.9 |
| synthetic-24 | hybrid | 3 | 5,413 | 0 | 0 | — | 6/8 | 28.0 |
| synthetic-24 | hybrid | 4 | 5,446 | 0 | 0 | — | 7/8 | 28.3 |
| synthetic-24 | hybrid | 5 | 5,491 | 0 | 0 | — | 7/8 | 28.4 |
| synthetic-24 | hybrid | 6 | 5,395 | 0 | 0 | — | 5/8 | 28.6 |
| synthetic-24 | hybrid | 7 | 5,507 | 0 | 0 | — | 4/8 | 28.2 |
| synthetic-24 | hybrid | 8 | 5,409 | 0 | 0 | — | 8/8 | 26.8 |
| synthetic-24 | hybrid | 9 | 5,452 | 0 | 0 | — | 7/8 | 27.1 |
| synthetic-24 | hybrid | 10 | 5,506 | 0 | 0 | — | 7/8 | 28.7 |
| synthetic-24 | cp-sat | 1 | 13,644 | 0 | 0 | 74% | — | 20.1 |
| synthetic-24 | cp-sat | 2 | 12,177 | 0 | 0 | 66% | — | 31.6 |
| synthetic-24 | cp-sat | 3 | 15,084 | 0 | 0 | 72% | — | 27.3 |
| synthetic-24 | cp-sat | 4 | 12,552 | 0 | 0 | 67% | — | 20.1 |
| synthetic-24 | cp-sat | 5 | 14,956 | 0 | 0 | 76% | — | 17.8 |
| synthetic-24 | cp-sat | 6 | 15,080 | 0 | 0 | 73% | — | 20.9 |
| synthetic-24 | cp-sat | 7 | 15,044 | 0 | 0 | 76% | — | 18.3 |
| synthetic-24 | cp-sat | 8 | 15,085 | 0 | 0 | 73% | — | 25.8 |
| synthetic-24 | cp-sat | 9 | 14,947 | 0 | 0 | 76% | — | 18.3 |
| synthetic-24 | cp-sat | 10 | 15,032 | 0 | 0 | 73% | — | 24.2 |
| small-8 | sa-lns | 1 | 13,361 | 2 | 1 | — | — | 2.2 |
| small-8 | sa-lns | 2 | 13,363 | 1 | 1 | — | — | 2.2 |
| small-8 | sa-lns | 3 | 13,375 | 1 | 1 | — | — | 2.2 |
| small-8 | sa-lns | 4 | 13,361 | 4 | 1 | — | — | 2.2 |
| small-8 | sa-lns | 5 | 13,361 | 2 | 1 | — | — | 2.2 |
| small-8 | sa-lns | 6 | 13,373 | 2 | 1 | — | — | 2.2 |
| small-8 | sa-lns | 7 | 13,361 | 3 | 1 | — | — | 2.2 |
| small-8 | sa-lns | 8 | 13,361 | 2 | 1 | — | — | 2.2 |
| small-8 | sa-lns | 9 | 13,373 | 2 | 1 | — | — | 2.2 |
| small-8 | sa-lns | 10 | 13,417 | 2 | 1 | — | — | 2.2 |
| small-8 | hybrid | 1 | 13,361 | 3 | 1 | — | 0/8 | 9.7 |
| small-8 | hybrid | 2 | 13,361 | 2 | 1 | — | 0/8 | 14.2 |
| small-8 | hybrid | 3 | 13,361 | 2 | 1 | — | 0/8 | 11.8 |
| small-8 | hybrid | 4 | 13,365 | 3 | 1 | — | 2/8 | 9.6 |
| small-8 | hybrid | 5 | 13,365 | 2 | 1 | — | 2/8 | 10.1 |
| small-8 | hybrid | 6 | 13,361 | 3 | 1 | — | 0/8 | 38.8 |
| small-8 | hybrid | 7 | 13,374 | 3 | 1 | — | 1/8 | 12.2 |
| small-8 | hybrid | 8 | 13,363 | 2 | 1 | — | 2/8 | 8.6 |
| small-8 | hybrid | 9 | 13,363 | 2 | 1 | — | 1/8 | 8.8 |
| small-8 | hybrid | 10 | 13,361 | 3 | 1 | — | 2/8 | 14.2 |
| small-8 | cp-sat | 1 | 13,374 | 2 | 1 | 55% | — | 12.1 |
| small-8 | cp-sat | 2 | 13,374 | 2 | 1 | 55% | — | 12.9 |
| small-8 | cp-sat | 3 | 13,361 | 3 | 1 | 55% | — | 13.6 |
| small-8 | cp-sat | 4 | 13,347 | 4 | 1 | 55% | — | 12.2 |
| small-8 | cp-sat | 5 | 13,361 | 4 | 1 | 55% | — | 13.1 |
| small-8 | cp-sat | 6 | 13,366 | 3 | 1 | 55% | — | 12.3 |
| small-8 | cp-sat | 7 | 13,386 | 2 | 1 | 55% | — | 13.3 |
| small-8 | cp-sat | 8 | 13,472 | 2 | 1 | 55% | — | 14.0 |
| small-8 | cp-sat | 9 | 13,383 | 1 | 1 | 55% | — | 14.0 |
| small-8 | cp-sat | 10 | 13,361 | 4 | 1 | 55% | — | 13.1 |

## Result

Best median per unit: demo → hybrid, synthetic-24 → hybrid, small-8 → sa-lns. SA + LNS beats whole-period CP-SAT on 3 of 3 units, so the fallback order after hybrid is **sa-lns, then cp-sat**: `FALLBACK_ORDER = ['hybrid', 'sa-lns', 'cp-sat']`.
