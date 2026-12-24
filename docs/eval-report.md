# Evaluation report

## Method

The pack contains 300 scripted chats. Sort by SHA-256 of the JSON-encoded conversation ID and take the first 210 for development, remaining 90 for held-out reporting. Only the development set was used for wording diagnostics. Aggregate held-out results were visible on repeated CI runs, so treat these results as a regression benchmark. A new blind sample is needed for a generalization claim.

Replay customer turns with a frozen Tuesday, 6 January 2026 IST. Advance the silent cases through both timers. The mock PIN check accepts syntactically valid six-digit Indian PINs. The TMS matrix separately checks real coverage. Require the correct action, a confirmed plan for every mutation, exact date and slot, and normalized house line, landmark and PIN on address cases. Check an initial rejection when flagged. The mock stops at the first confirmed plan. It cannot prove actual delivery or measure WhatsApp reach.

Run `npm run eval -- --download` for rules only. Add `--model` and configure LLM_API_KEY and GEMINI_MODEL for inference. The [CI baseline](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51536045596) and Render model replay of commit 40358bd agree.

| Slice | Development | Held out | Overall |
|---|---:|---:|---:|
| All | 194/210 | 79/90 | 273/300 (91.0%) |
| English | 60/65 | 23/29 | 83/94 (88.3%) |
| Hinglish | 55/60 | 25/28 | 80/88 (90.9%) |
| Hindi | 46/48 | 21/21 | 67/69 (97.1%) |
| Tamil | 33/37 | 10/12 | 43/49 (87.8%) |
| Customer unreachable | 73/76 | 25/25 | 98/101 (97.0%) |
| Address issue | 35/44 | 16/26 | 51/70 (72.9%) |
| Future delivery | 33/33 | 14/14 | 47/47 (100%) |
| Customer refused | 28/30 | 15/15 | 43/45 (95.6%) |
| COD not ready | 25/27 | 9/10 | 34/37 (91.9%) |

The initial scorer reported 144 matches. Normalizing the opt-out action label corrected 15 false negatives. Development review then improved compound confirmations, distinction between conversational frustration and opt-out, non-delivery topics and address structure. Remaining errors comprise 19 inaccurate address field sets, 5 missed polite closures and 3 prepaid requests redirected. Held-out failures comprise 10 address cases and one prepaid request. Collect house line, landmark and PIN separately when parsing confidence is low. Audit before expanding the address path.

## Measured token usage and cost

Render successfully classified a test message using gemini-3.1-flash-lite. The subsequent 300-case model run recorded 12 responses with usage, 805 input and 246 output tokens, and 105 unsuccessful model attempts. Remaining turns were local, cached or skipped. Errors include transport and decoding failures. The aggregate does not separate the causes. This is a fallback-heavy result. There is no measured improvement over rules alone.

At the [Gemini standard text rates](https://ai.google.dev/gemini-api/docs/pricing) of $0.25 and $1.50 per million input and output tokens respectively, measured usage represents $0.00057025. At an illustrative ₹85/USD that is ₹0.04847 in total or **₹0.000301 per correct rescue candidate**. Denominator 161 comprises 97 correct reschedules, 36 address updates and 28 prepaid requests. Excludes failures with no usage response, startup checks, messaging, hosting and people. This is a list-price estimate, not an invoice or a cost per prevented return. Use INPUT_USD_M, OUTPUT_USD_M and INR_USD for sensitivity checks. For finance, divide all costs by incremental delivered shipments compared with control after terminal scans.

## Operational evidence

The [local server matrix](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51534638020) and [first hosted matrix](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51535660057) each passed all 20 paths. The first hosted workflow failed its later npm audit. For each language and reason, create a fresh sandbox NDR, post to the start hook, send a proposal and confirmation, then inspect the TMS timeline and relevant fields. These happy paths are narrower than the fixture set. Opt-out and abuse are separate checks.

The [second-pass safety run](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51537024447) independently checked opt-out and silent follow-ups in each language. It also verified that an invalid date, attempted instruction override and an out-of-context confirmation could not book a delivery. After changing morning to evening, concurrent confirmations yielded one booking in the final slot. The [post-upgrade production dependency audit](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51537024422) returned zero known vulnerabilities.
