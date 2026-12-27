# Evaluation and cost

**Current code at `3029793`.** The build, 138 automated tests and the Chromium desk flow passed. Local rules matched 300/300 pack fixtures and 300/300 development dialogues. Both sets informed development. **Neither score proves generalisation.** The separate, once-run held set scored **57/60** on an earlier Gemini-enabled build. Its three failures remain open.

## Reproduce the local results

Follow [setup](../README.md#run-locally) through the build. Use a disposable local MongoDB on port 27017 and Chrome, or set `CHROME_BIN` to Chromium. Leave `LLM_API_KEY` unset. From the repository root run the following.

```sh
npm test
npm run test:browser
npm run eval -- --download
node --import tsx scripts/simulator.ts
```

The browser test starts its own server. It checks login, search, reply metrics, a mobile proposal, takeover, staff reply and reopening after abuse. The two scorers report different units.

- [Pack scorer](../scripts/eval.ts) orders conversation IDs by hash and splits 210/90. It freezes 6 January 2026 IST, mocks PIN syntax, advances silent cases through both timers and stops at the first write plan. It checks the action, required plan, date and slot or normalised street, landmark and PIN. It checks an initial PIN rejection where labelled. It does not grade city accuracy or call the TMS. The 90-case slice was visible during tuning.
- [Dialogue simulator](../scripts/simulator.ts) plays whole [development conversations](../scripts/dialogues/dev.json) against the agent. Each turn must match its expected result. It checks refused actions, write authority, false opt-outs, valid dates, duplicate replies and language. The language check uses script and word patterns. It simulates successful writes. The 300 cases include 292 distinct message sequences, 60 cases per NDR reason and 948 customer turns.

## Scores by language

Each cell counts passing conversations. The pack columns are two parts of one set. The other columns use separate synthetic dialogues.

| Language | Pack 210 | Pack 90 | Current rules, dev | Gemini + rules, dev | Gemini + rules, held |
|---|---:|---:|---:|---:|---:|
| English | 65/65 | 29/29 | 75/75 | 75/75 | 14/15 |
| Hinglish | 60/60 | 28/28 | 75/75 | 75/75 | 14/15 |
| Hindi | 48/48 | 21/21 | 75/75 | 75/75 | 14/15 |
| Tamil | 37/37 | 12/12 | 75/75 | 72/75 | 15/15 |
| Total | 210/210 | 90/90 | 300/300 | 297/300 | 57/60 |
| Invariant violations | Unscored | Unscored | 0 | 0 | 1 |

The [generator](../scripts/dialogues/freeze.mjs) and expected turns were committed at `fd1e823`. The development model run at `319c5e1` missed three Tamil next-week requests. A [regression test](../tests/dialogues.test.ts) now checks that a next-available prediction cannot override an explicit future week. Different revisions prevent a controlled comparison of model benefit.

**Held failures.** The [60 cases](../scripts/dialogues/held.json) ran once at `46d3876` across 172 turns. The scorer rejected an English COD outcome and a Hindi payment-method answer. A Hinglish reply to a negated return failed the language check, the one invariant violation. The zero-violation goal remains unmet. This documentation pass did not rerun or tune on the held set.

## Recorded Gemini use

[Model simulator](../scripts/model-simulator.ts) batches up to 16 independent synthetic inputs with a 30-second deadline. [Live classification](../src/nlu.ts) sends one input with a 2.8-second deadline. A validated result can still be overruled. A timeout is a request failure. A fallback is an eligible turn handled without a usable result. These rates overlap.

| Recorded run | Valid results / eligible turns | Fallback turns | Timed-out requests | Input / output tokens |
|---|---:|---:|---:|---:|
| Dev | 629/741 (84.89%) | 112/741 (15.11%) | 7/47 (14.89%) | 125,404 / 40,412 |
| Held | 104/136 (76.47%) | 32/136 (23.53%) | 2/9 (22.22%) | 21,012 / 6,887 |
| Live, 32 chats | 34/60 (56.67%) | 26/60 (43.33%) | At least 25/60 (41.67%) | 8,126 / 1,872 |

No cache hits were recorded. Seven full timed-out batches account for 112 dev fallbacks. The live counters captured 25 timeouts while the last call was in flight. The cause of the last fallback is unknown. The [live check](../scripts/conversation-live.ts) passed 8/8 chats per language across 68 messages. All 32 shipment snapshots stayed unchanged as expected. This check exercised replies without requesting writes.

## What a rescue costs

Use [Gemini 3.1 Flash-Lite standard text rates](https://ai.google.dev/gemini-api/docs/pricing) of $0.25 per million input tokens and $1.50 per million output tokens. Assume ₹85 per US dollar. These are estimates from reported usage, excluding unreported failed calls, hosting, messaging and labour.

| Run | Estimated model spend | Per conversation |
|---|---:|---:|
| Dev | (125,404 × 0.25 + 40,412 × 1.50) / 1,000,000 = $0.091969 | ₹7.817365 / 300 = ₹0.02606 |
| Held | (21,012 × 0.25 + 6,887 × 1.50) / 1,000,000 = $0.0155835 | ₹1.32460 / 60 = ₹0.02208 |
| Live | (8,126 × 0.25 + 1,872 × 1.50) / 1,000,000 = $0.0048395 | ₹0.41136 / 32 = ₹0.01286 |

**Per simulated rescue.** The dev scripts contain 108 confirmed bookings and 12 confirmed address changes. The three failed cases contain neither. ₹7.817365 / (108 + 12) = **₹0.06514** per simulated rescue action. The separate pack replay produced 97 + 55 = 152 plans with zero model calls. Its 31 payment links stay outside the count. Do not mix a cost from one run with another run’s denominator.

**Per rescued shipment in the field.** Divide incremental pilot spend by avoided returns, estimated as treatment shipment count × (matched control RTO rate − treatment RTO rate). A positive reduction and terminal scans are required. Neither is established here. The ₹10 finance question remains open.

## Short run history

- An earlier hosted matrix at `a5291b5` recorded 20/20 sandbox paths across five reasons and four languages. The [matrix](../scripts/live.ts) checks the shipment timeline separately from the agent reply.
- On 26 December sandbox tenant creation returned HTTP 500. A repeated address update and five opt-out checks also saw 500s with unchanged shipments. Local mute persisted. The original disputed address write had no recorded HTTP code, so its exact cause is unknown.
- The Gemini figures above come from the 26–27 December run record. To inspect that frozen evidence in a full checkout, run `git show 7aea49c:docs/eval-report.md`. No new provider requests or live writes were made for this report.
