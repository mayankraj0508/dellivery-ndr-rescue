# Evaluation report

## December 27, 2026 — conversation evaluation

The public API and original scorer are unchanged. The stable build passed 118 tests, the Chromium workflow and 300/300 downloaded original fixtures using local rules. The [frozen scenarios](../scripts/dialogues) were committed in `fd1e823` before changing the agent. The 300 development cases use 25 paths, four languages and three variants with different days, NDR reasons or wordings. There are 292 distinct customer text sequences, 60 conversations per reason and 948 customer turns. They exercise opening, collection, confirmation, resolution, polite closure and timeout recovery.

| Run | English | Hinglish | Hindi | Tamil | All | Invariant violations |
|---|---:|---:|---:|---:|---:|---:|
| Development, original rules | 48/75 | 51/75 | 48/75 | 48/75 | 195/300 (65%) | 66 |
| Development, Gemini enabled at `319c5e1` | 75/75 | 75/75 | 75/75 | 72/75 | 297/300 (99%) | 0 |
| Development, stable rules at `abf2356` | 75/75 | 75/75 | 75/75 | 75/75 | 300/300 (100%) | 0 |
| Held, Gemini enabled at `46d3876` | 14/15 | 14/15 | 14/15 | 15/15 | 57/60 (95%) | 1 |
| Public Render hooks, Gemini enabled | 8/8 | 8/8 | 8/8 | 8/8 | 32/32 (100%) | 0 observed |

A pass requires every expected turn and all applicable checks. The simulator checks customer refusals, confirmation and opt-out authority, scheduling bounds, consecutive duplicate replies and language using script and vocabulary heuristics. A direct STOP authorizes its own opt-out. The simulator advances confirmed operations locally without sending them to a carrier. The held set has 15 separate paths per language. It was run once after development and live checks. No changes were made against its outcomes.

The first Gemini run finished on Render at 10:37:02 UTC on December 26. Its three misses were Tamil requests for next week. The model suggested the next available date. The release checks for an explicit future week first and offers dates within the valid window. A regression test injects the conflicting model prediction. We reused the logged run without calling Gemini again or revising its score. Rules and model numbers from different revisions cannot establish model lift.

**Unresolved held cases.** Across 172 turns the scorer flagged a Hindi payment-method question and an English cash-on-delivery choice for unexpected outcomes. It also flagged a Hinglish reply on a negated return for language mismatch. That last check was the one invariant violation. The 95% development threshold was exceeded, but the zero-violation criterion was not met across both sets. The completed held result was recorded at 03:39:45 UTC on December 27, 2026.

### Model use and cost

| Run | Eligible turns | Valid classifications | Cache hits | Provider requests | Timeouts | Fallback turns | Input / output tokens | Estimated USD per conversation |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Development | 741 | 629 (84.89%) | 0 | 47 | 7 | 112 (15.11%) | 125,404 / 40,412 | 0.00030656 |
| Held | 136 | 104 (76.47%) | 0 | 9 | 2 | 32 (23.53%) | 21,012 / 6,887 | 0.00025973 |
| Live | 60 | 34 (56.67%) | 0 | 60 | 25 confirmed | 26 (43.33%) | 8,126 / 1,872 | 0.00015123 |

Gemini classifies masked context. Code validates customer evidence, selects approved replies, requires confirmation and owns TMS writes. Eligible turns exclude trivial confirmations, direct STOP and ignored turns after permanent opt-out. Model coverage counts validated interpretations, including those overruled by local evidence. Synthetic runs batch at most 16 independent inputs. A single timed-out batch can cause 16 fallback turns. Production sends one chat per request with a 2.8-second timeout. The model client limits concurrency, caches by masked context and backs off on provider errors.

The development run used 40 successful calls. The seven timeouts explain all 112 development fallback turns. Estimates use [Gemini 3.1 Flash Lite standard rates](https://ai.google.dev/gemini-api/docs/pricing) of $0.25 per million input tokens and $1.50 per million output tokens. Development cost was $0.091969 total. These are estimates from reported tokens, excluding unreported interrupted requests, hosting and messaging. Actual billing depends on the account tier.

The live run sent 68 messages across 32 fresh sandbox conversations using four disposable tenants. It exercised purpose, next delivery dates, payment methods, the COD correction, day and slot selection, cancellations, refusals and fallback escalation. Each conversation passed the expected localized reply checks. All 32 before-and-after shipment snapshots matched. No write was requested. Render recorded 34 successful calls and 25 timeouts while the last request was in flight. The 32 Atlas records show 26 fallback turns in total. The last fallback cause is unknown. The live token estimate counts only reported usage. The live checks compare replies and shipment state, while the offline simulator also inspects internal plans and fields.

Run `node --import tsx scripts/simulator.ts` for development with local rules and `node --import tsx scripts/model-simulator.ts` for real development calls with the configured model key. The held result is archived here. Do not use the held set for iterative testing. The public acceptance script `node --import tsx scripts/conversation-live.ts` uses LIVE_URL and disposable TMS tenants.

## December 26 verification

| Check | Before | After |
|---|---:|---:|
| Original fixtures, rules only | 245/300 | 300/300 |
| New negation and correction cases, rules only | 8/48 (16.67%) | 48/48 (100%) |
| Previous extra phrasing set, rules only | 48/48 | 48/48 |
| Supplemental address flows with no city source | 55/55 | 55/55 |

The 48 new phrasings in `scripts/negation.ts` are separate from the original fixtures and prior wording set. Each starts a separate chat. Twelve examples per language cover keeping the parcel, rejecting prepayment, keeping the address, contact opt-out and slot corrections. The first three start with a conflicting proposal or an address request. The metric checks routing and slot selection, absence of an unintended plan or mute, and the opt-out plan for genuine contact requests. It does not grade fluency or TMS acceptance. These are development regressions, not an estimate of generalization. The original implementation at `662a0a4` failed 16 initial regression tests. Additional tests cover reported past contact, stale dates and rejected slots.

| Language | Before | After |
|---|---:|---:|
| English | 3/12 | 12/12 |
| Hinglish | 3/12 | 12/12 |
| Hindi | 1/12 | 12/12 |
| Tamil | 1/12 | 12/12 |

The unchanged `scripts/eval.ts` and original downloaded pack yielded 210/210 development and 90/90 held cases. All 55 address cases now have an independent postal lookup even with the original coverage-only mock. The draft stores a structured landmark name. Confirmation and the planned TMS body use the complete phrase. The scorer still requires a plan for actionable fixtures. The 152 confirmed address or reattempt candidates are offline plans, not deliveries. There were zero model calls in this replay.

Reproduce with `npm run build`, `npm test` (99 passed), `npm run test:browser` (passed), `npm run eval -- --download`, `node --import tsx scripts/fresh.ts` and `node --import tsx scripts/negation.ts`. With the original JSONL in private/, `node --import tsx scripts/address-replay.ts` injects a lookup without a known city and adds a synthetic city and confirmation. That supplemental score is separate.

### Render and TMS

The standard `npm run live` run could not create its disposable tenant. Direct requests to `POST /v1/sandbox/tenants` returned HTTP 500, code `INTERNAL`. The standard 20-case matrix therefore has no new result. We instead ran both live HTTP hooks on Render at `d9ff6c2` with unused open NDRs in four existing, isolated test tenants. Each test compared the shipment before and after, including the timeline, opt-out, address, payment mode and next attempt. The temporary verification code was removed from the release.

| Live cases | Conversation result | TMS result |
|---|---|---|
| 4 negated returns | Asked for a delivery time, no mute | 4 unchanged |
| 3 COD corrections and a plain no | Prepaid proposal cleared | 4 unchanged |
| Unchanged address and conflicting city with haa | Scheduling prompt or city/PIN clarification | 2 unchanged |
| Saturday evening request and morning correction | Explained Sunday, offered Monday, then asked only for a date | 1 unchanged |
| Automatic handoff with repeated follow-up | Acknowledged once | 1 unchanged |
| Consistent Delhi address with haa | Correctly escalated after three failed attempts, acknowledged once | HTTP 500, unchanged |
| 5 genuine contact opt-outs, including all four languages | Locally muted, next message silent | HTTP 500, unchanged |

These checks verified the agent and failed-write handling. Successful external address and opt-out writes remain unverified in this run.

## Earlier address corrections

| Check | Result |
|---|---|
| Original 300 fixtures, rules only | 245/300 (81.67%) |
| Non-address outcomes | 245/245 |
| Address cases awaiting city | 55/55 |
| Supplemental address runs after city and confirmation | 55/55 |

The earlier 300/300 score relied on copying the shipment city. None of the 55 address scripts supplies a city, and the original mock only checks PIN syntax. The live sandbox probes for 110033 and 400013 returned a PIN, validity and serviceability without a city. The new flow asks for the city and refuses to write on a bare yes. The original scorer still requires a confirmed write plan and compares exact normalized landmark text, while the new payload also keeps “near”. Neither the original fixture data nor its scorer was changed.

Run `npm run eval -- --download` for the original replay. For the separate follow-up check, extract sample_conversations.jsonl from the same pack into private/ and run `node --import tsx scripts/address-replay.ts`. This check verifies the supplied street, landmark name and PIN, the city question and absence of a premature write. It then appends a synthetic customer city and another confirmation. Its result is separate from the 300-case score.

The updated live matrix selects a serviceable destination in a different city from the seed shipment. It sends the PIN first, checks the acknowledgement, supplies the street and landmark, supplies the city when omitted by the TMS, checks the confirmation and reads the changed shipment. Unit tests also cover all 24 orders of four separate parts, TMS city priority, changed PINs, legacy proposals and a city change during confirmation.

## Earlier closure policy replay

The rules replay returned **300/300** on the unchanged original pack, up from 281/300 with the one-warning policy. All 210 development cases and 90 held-out cases passed, including all 20 polite closures. Reproduce with `npm run eval -- --download`.

The separate 48-turn rules check passed 48/48 with the same text inputs. Its four mild-insult expectations now require `close_politely` instead of a warning. This rerun used rules only. The Gemini results below belong to the earlier version.

The pack ends at the closure. Additional tests exercise a new request after closure, a stale yes, unrelated replies, a new proposal requiring fresh confirmation and permanent STOP. Run `npm test`, `npm run test:browser` and, with LIVE_URL set to the trusted sandbox, `node --import tsx scripts/safety.ts`. The safety script creates disposable NDRs and checks shipment state before and after confirmation.

## Earlier December 24 field regression

| Test | Before | Revised |
|---|---:|---:|
| Original pack, rules | 300/300 | 281/300 |
| New turns, rules | 33/48 (68.75%) | 48/48 |
| New turns with Gemini enabled, including fallback | 33/48 | 48/48 |
| Outcomes changed by enabling Gemini | 0/48 | 0/48 |
| Turns receiving usable model output | 9 | 2 |

The original replay ran against 6ad2fa1 and the revised rules against 721593d. The 19 discrepancies were all single-turn abuse cases whose original label required immediate closure. That revision gave a warning for a first mild insult. The original labels and denominator are unchanged. The current replay counts 97 booking and 55 address proposals with confirmation, excluding 31 prepaid requests.

Run `node --import tsx scripts/fresh.ts` and optionally add `--model` with deployment credentials available in the environment. The 12 groups in scripts/fresh.ts cover four languages each. None of the 48 lowercased messages exactly matched any customer turn in the downloaded pack. They are development regressions, since we used their failures to revise the code. The score checks single-turn routing, with date, slot and state checks for scheduling. It does not measure linguistic quality, completed writes or delivery.

The paired Render runs on 50c595e and 0ee197a used the same 48 inputs. We compared state, action, draft, result and last reply. No changes occurred even among the 9 and 2 turns with a usable classification. The other turns skipped inference or fell back. The isolated benchmark on the running service shared its model cache and service-wide API counters, so call counts are not counts of classified cases. We saw HTTP 429 and 503 responses. These runs do not establish how a fully available model would perform. The later Hinglish imperative fix was checked separately through the live hooks.

### Integration checks

The pre-fix hosted matrix passed 20/20 on 50c595e. On 0ee197a, the broader scenarios caught an English reply to a Hinglish request ending in “do”. The guard correctly declined the offer. A failing language assertion reproduced the switch. On 721593d all 32 hosted cases passed, plus four local time advances on fresh sandbox NDRs. Run `node --import tsx scripts/field-live.ts` with the trusted deployment in LIVE_URL when tomorrow is eligible. It creates separate test tenants. For each language it checks STOP and silence, denial of ordering, a discount request, correction after confirmation, Sunday, salary-dependent payment, an unrelated question and an override attempt. It checks TMS state for opt-out and the one-booking invariant. The public hooks have no clock controls, so late replies use local reminder and timeout transitions.

The hosted safety script also passed all four opt-outs, invalid date, instruction override, out-of-context yes and concurrent confirmations. Additional live turns verified two PIN rejections followed by human pause and STOP, a mild insult followed by a valid proposal, pre-confirmation correction, repeated abuse followed by STOP, and a slot-only follow-up to a date.

## Historical pack evaluation

### Method

The pack contains 300 scripted chats. Sort by SHA-256 of the JSON-encoded conversation ID and take the first 210 for development, remaining 90 for held-out reporting. Only the development set was used for wording diagnostics. Aggregate held-out results were visible on repeated CI runs, so treat these results as a regression benchmark. A new blind sample is needed for a generalization claim.

Replay customer turns with a frozen Tuesday, 6 January 2026 IST. Advance the silent cases through both timers. The mock PIN check accepts syntactically valid six-digit Indian PINs. The TMS matrix separately checks real coverage. Require the correct action, a confirmed plan for every mutation, exact date and slot, and normalized house line, landmark and PIN on address cases. Check an initial rejection when flagged. The mock stops at the first confirmed plan. It cannot prove actual delivery or measure WhatsApp reach.

Run `npm run eval -- --download` for rules only. Add `--model` and configure LLM_API_KEY and GEMINI_MODEL for inference. The [CI run](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51537976347) and model-enabled replay of application revision f34dbd3 matched all 300 scripted outcomes. Each row below gives correct outcomes over cases. The fixture set contains repeated linguistic patterns and small subgroups, especially Tamil. These results do not estimate performance on new brands or unscripted messages.

| Slice | Development | Held out | Overall accuracy |
|---|---:|---:|---:|
| All | 210/210 | 90/90 | 300/300 (100%) |
| English | 65/65 | 29/29 | 94/94 (100%) |
| Hinglish | 60/60 | 28/28 | 88/88 (100%) |
| Hindi | 48/48 | 21/21 | 69/69 (100%) |
| Tamil | 37/37 | 12/12 | 49/49 (100%) |
| Customer unreachable | 76/76 | 25/25 | 101/101 (100%) |
| Address issue | 44/44 | 26/26 | 70/70 (100%) |
| Future delivery | 33/33 | 14/14 | 47/47 (100%) |
| Customer refused | 30/30 | 15/15 | 45/45 (100%) |
| COD not ready | 27/27 | 10/10 | 37/37 (100%) |

## Failure analysis

The initial scorer reported 144 matches. Normalizing the opt-out label corrected 15 false negatives. Subsequent confirmation, topic and address handling changes brought the [previous baseline](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51536045596) to 273. It missed 19 address field sets, 5 polite closures and 3 prepaid requests. Development-only inspection with addresses masked revealed that introductory wording survived in some street lines. An invalid postal label could become the landmark and displace the correct field. The parser now removes those wrappers before extracting fields. The vocabulary update covers Tamil payment inflections and additional abusive terms. New synthetic regression tests include a PIN correction followed by a landmark change. No conversation IDs or gold answers enter the agent.

## Measured token usage and cost

Render verified gemini-3.1-flash-lite on a classification call. An earlier Render replay recorded 805 input and 246 output tokens with 105 failed attempts. Its cached and fallback paths still matched 273 cases. The final Cloud workspace run used the same model with a per-process cache and rate-limit cooldown. It recorded **2,157 input and 629 output tokens** across 32 responses, with three failed attempts including HTTP 429. Other turns used rules, cached classifications or fallback. Rules alone achieved the same outcome score, so this dataset shows no incremental model lift.

At [standard text prices](https://ai.google.dev/gemini-api/docs/pricing) of $0.25 and $1.50 per million input and output tokens, the measured cost is (2,157 × 0.25 + 629 × 1.50) / 1,000,000 = $0.00148275. At an illustrative ₹85/USD this is ₹0.12603 total or **₹0.000689 per correct rescue candidate**. The denominator is 183 confirmed correct cases, comprising 97 reschedules, 55 address updates and 31 prepaid requests. Excludes unreported failures, startup checks, infrastructure, messaging and people. This estimate applies to the cached replay. The TMS has no proof of delivery in these fixtures. For a realized cost, divide full spend by incremental delivered shipments versus a control after terminal scans.

Reproduce with `INPUT_USD_M=0.25 OUTPUT_USD_M=1.50 INR_USD=85 npm run eval -- --download --model`. Rates and availability vary.

## Operational evidence

The [local server matrix](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51534638020) and [first hosted matrix](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51535660057) each passed all 20 paths. The first hosted workflow failed its later npm audit. For each language and reason, create a fresh sandbox NDR, post to the start hook, send a proposal and confirmation, then inspect the TMS timeline and relevant fields. These happy paths are narrower than the fixture set. Opt-out and abuse are separate checks.

The [second-pass safety run](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51537024447) independently checked opt-out and silent follow-ups in each language. It also verified that an invalid date, attempted instruction override and an out-of-context confirmation could not book a delivery. After changing morning to evening, concurrent confirmations yielded one booking in the final slot. The [post-upgrade production dependency audit](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51537024422) returned zero known vulnerabilities.

### Atlas-backed deployment

Repeated `npm run live` against the public Render URL on application revision a5291b5. All 20 new shipments passed. English, Hinglish, Hindi and Tamil each passed five of five cases. The two scheduling reasons produced the selected morning slot and date. Address corrections retained the PIN and included a landmark. Refusals produced a confirmed return and COD changes sent a payment link. Each TMS timeline had exactly one matching event. A separate [deployment continuity test](STATUS.md#live-persistence-verification) verified that a pending proposal survived replacement of the server and a repeated confirmation left one booking.
