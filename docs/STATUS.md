# Implementation status

## December 27, 2026 — dashboard metrics

The dashboard counts each non-evaluation chat once, even when the same customer sends several messages. The stored shipment record has no stable customer ID for joining separate chats. Search and state filters affect the list only.

- **Rescue actions** keeps the existing count of confirmed redeliveries and address changes divided by all web chats.
- **Rescued after reply** shows the percentage and count of those rescues among chats with at least one customer message. Open chats, returns and pending payments with replies count toward the denominator only. Agent messages, reminders and desk replies do not count as customer replies.
- **Median resolution from chat creation** keeps the original timer and rounds to whole minutes. **Median resolution from first customer reply** starts at the first customer message and rounds to seconds. Both end at resolution and exclude payment links awaiting payment. The second median requires a customer reply at or before resolution.
- A dash means no eligible observations. With no replies the rescue count reads 0 of 0. Both new metrics are computed when the desk loads, with no data migration or conversation changes.

## December 27 — conversation release checkpoints

1. **Stable build.** Preserved the in-progress fixes on top of `319c5e1`. Tests cover retaining the payment request across a purpose question, selecting the second offered date, correcting a pending date, switching languages and treating an explicit future week as outside the booking window. The development replay no longer launches on deployment. Render emits aggregate model counters without prompts or identifiers. Local checks passed the build, 118 tests, Chromium and 300/300 original fixtures. The local rules simulator passed 300/300 across 948 turns, with zero invariant violations. Render deployed `abf2356` with Atlas. [Build and verify](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/52050909798) passed. The public acceptance run passed 32/32 across 68 turns (8/8 in each language). All 32 sandbox shipments remained unchanged.
2. **Gemini development run complete.** Reused the completed Render results at `319c5e1` (December 26, 10:37:02 UTC). Of 300 conversations, 297 passed. English, Hinglish and Hindi each scored 75/75, Tamil 72/75. Across 948 turns there were zero invariant violations. Of 741 eligible turns, 629 received validated model results and 112 used fallback rules. Seven of 47 batched requests timed out, accounting for all 112 fallbacks. There were 40 successful calls, zero cache hits and no other failures. The three Tamil misses involved the model suggesting the next available date despite an explicit future week. The stable build fixes that ordering and passed the regression with the conflicting prediction. It scored 300/300 on the rules simulator. The measured Gemini score remains 297/300.
3. **Held evaluation finished once.** At 03:39:45 UTC on December 27, Render revision `46d3876` reported 57/60 (95%) across 172 turns. English, Hinglish and Hindi each passed 14/15, Tamil 15/15. Remaining misses were an English COD outcome, a Hindi payment-method question and a Hinglish language mismatch on a negated return. The last was the only invariant violation. The zero-violation target was missed. No tuning or reruns are permitted against these results. A unique MongoDB record in evaluation_runs guards the run. Of 136 eligible turns, 104 received a validated answer and 32 fell back after two batch timeouts. The untouched held file has SHA-256 `adc79d34bba7d206a10157d29b4d603987f8fe28e69639705bd37cb5224be17b`.
4. **Release and documentation.** Removed the temporary held runner. The application source matches the tested stable build `abf2356`. The [evaluation report](eval-report.md) records per-language scores, usage, cost assumptions and the remaining held failures. No further replays are scheduled.

## December 26, 2026 — intent corrections and TMS incident

The agent now distinguishes stopping communication from declining a shipment change. A request to keep a parcel, pay on delivery or retain an address clears a conflicting proposal and asks for any missing scheduling details. A plain negative at confirmation discards the proposal. Explicit STOP is permanent in every state. On an automatic review the first follow-up gets one acknowledgement. Desk takeover stays silent. A no-response pause still resumes the conversation.

A Sunday request retains the chosen slot and offers eligible dates. A rejected slot cannot be reused. A booking date that expires while awaiting confirmation is requested again without discarding the slot. The rules run before model fallback. Code still decides all writes, and the HTTP evaluation contract is unchanged.

### Incident evidence

- The non-eval Atlas audit of muted, stopped and opt-out conversations found one false local mute after a negated return. Its TMS record had no opt-out and only a delivery failure. No historical consent or shipment data was changed. This was a chat-based audit with direct reads of affected shipments, not a sweep of unrelated sandbox tenants.
- The Wakefit address chat recorded customer confirmation, an address intent and three uncertain attempts between 09:16:47 and 09:16:49 UTC. Each reconciliation showed only `DELIVERY_FAILED`. A later direct shipment read still showed NDR without the corrected address. The original server logs did not capture an HTTP status, so the precise historical failure is unknown. Review was appropriate. A repeat with a consistent Delhi address returned HTTP 500 three times with no update. New timelines retain status codes without response bodies, tokens or customer details in errors.
- Sandbox provisioning also returned HTTP 500 with code `INTERNAL`. A real contact opt-out remained locally muted even when the external write failed. Do not report a successful external mutation until the shipment confirms it. See the [verification report](eval-report.md#december-26-verification).

## Address corrections

Coverage always comes from the TMS. A successful lookup uses the TMS city first, then the exact PIN in the local postal directory. An unknown city must come from the customer. The agent never inherits the shipment city. A conflict prompts for the correct city or PIN, including at confirmation. A bare yes cannot authorize a mismatched draft. The corrected summary needs a fresh confirmation. The agent retains partial fields and sends the full landmark wording, including “near”, to the TMS.

The directory is a suggestion for address confirmation. It does not establish serviceability or street-level boundaries. The [postal office lookup for 110033](https://api.postalpincode.in/pincode/110033) and the generated index both identify Delhi. No customer data is sent to a third-party geocoder. To rebuild the 6,818-entry snapshot, run `python3 scripts/postal.py > /tmp/postal.json`, review the changes and replace `src/postal.json`. The script requires a single city name across all offices for the exact PIN, matching a postal division and supporting region, state or district. It omits ambiguous entries. Source data can change. Review alternate spellings and localities with the desk if a mismatch persists.

### Postal data attribution

The snapshot combines the raw office table in [india-pincode 2.5.9](https://www.npmjs.com/package/india-pincode/v/2.5.9) by Deepak Kumar (MIT) with [GeoNames cities15000](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The derived index filters Indian places by population, joins names to postal office data and discards ambiguous matches.

<details><summary>MIT license for india-pincode</summary>

Copyright (c) Deepak Kumar

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the “Software”), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

</details>

## December 24 field fixes

The [live sandbox](https://dellivery-ndr-rescue-5wrv.onrender.com) uses Render on main. Application revision 721593d removed the temporary diagnostic startup calls. No additional secret variables are needed. The service retrieves the desk tenant key from an encrypted Atlas document when TMS_API_KEY is absent. The server no longer copies environment secrets to a file.

- No-response assignments resume the saved flow. Older records use assignment and staff events. Explicit desk ownership and other handoffs keep automation paused. STOP remains available after closure.
- Two rejected PINs cause a polite handoff. A failed lookup or unexpected response schema goes straight to review. The deployment tenant returned the following fields from GET /v1/pincodes/{pin}. A separate call through Tms.serves matched each result.

| PIN | valid | serviceable | App |
|---|---|---|---|
| 846003 | true | false | false |
| 560001 | true | false | false |
| 400013 | true | true | true |
| 110033 | true | true | true |
| 400012 | true | true | true |

- Valid date-only replies retain the date and ask for a slot. The confirmation guard checks today through day three in IST, excluding Sundays. After a successful booking, requests for a different slot go to the desk.
- The first abusive message closes the automated conversation politely and clears the pending proposal. A clear new scheduling, address or payment request can reopen an abuse closure, including an older stored one. A bare yes, another insult or unrelated text cannot reopen it. STOP stays permanent. Desk-owned conversations remain paused. See the [evaluation report](eval-report.md) for the earlier closure-policy result.
- Rescue actions count resolved reattempts and address changes divided by all non-evaluation chats. The desk reports link requests as payment pending and labels web openings explicitly.
- The original main workflow [already passed](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51542118401). No failing build was reproducible. Local checks on the application update included 63 passing tests, a TypeScript and web build, Chromium login, timeout label, late mobile proposal, takeover and staff reply, plus the sandbox crash recovery test.

### Abuse closure and reopening

The customer view keeps a new-request field and STOP button after a polite closure. The server checks the stored closure reason and the new text before reopening. It requires fresh confirmation for a new delivery action. The evaluation request and response formats are unchanged.

Pre-deployment verification passed the build, 66 automated tests, the mobile Chromium closure and reopening flow, and all 20 hosted matrix cases on the outgoing deployment. The candidate also passed the safety checks through local HTTP hooks connected to a disposable live TMS sandbox.

### Hosted checks

[Build and verify](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51596283005) passed on 721593d. The public health endpoint first returned HTTP 502 with Render routing value `no-deploy`. A deployment restored routing. On the fixed service, `/healthz` reports `{"ok":true,"storage":"atlas"}` after reading the configured collection. The storage label uses the host of the configured MongoDB URI. There is no temporary fallback.

Two independently created evaluation chats crossed Render process replacements. The first proposal was created on 50c595e and confirmed on 0ee197a. A second was created on 0ee197a and confirmed on 721593d. For each, the original conversation ID accepted yes, a second yes returned no text, and the TMS shipment contained exactly one Friday evening booking for December 25. Render deploy IDs changed from dep-dcmhspbl550s73cccf40 to dep-dcmhv2a9lscs73f8lr8g to dep-dcmi04h7lnhs73d62r20. The sandbox desk tenant also produced eight open test shipments covering all five reasons. These are separate from the evaluation tenants.

## Earlier pilot evidence

The [Singapore web service](https://dellivery-ndr-rescue-5wrv.onrender.com) previously ran application revision a5291b5. Subsequent documentation and CI-only commits skip Render. Check [/healthz](https://dellivery-ndr-rescue-5wrv.onrender.com/healthz) for storage mode. The service is a sandbox. MongoDB Atlas is connected. The startup path has no temporary storage fallback.

| Item | State | Evidence and remaining work |
|---|---|---|
| Step 0 | done | [Pack profiling and real probes](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51532593236). See [decisions](decisions.md). |
| M1 discovery | done | [Discovery](discovery.md) documents flow, baselines, unknowns and risk. |
| M2 TMS client | done | npm test covers pagination, 429, random 500s, lost response, conflicting timelines and persisted intent recovery. Real probes demonstrate duplicate-key replay. Single process only. |
| M3 multilingual agent | done | [Evaluation](eval-report.md) had 300/300 strict matches under the earlier closure policy including 90/90 on the fixed held-out split. Test on fresh conversations before a pilot. |
| M4 writes and shipment history | done | [Local HTTP matrix](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51534638020) 20/20 plus duplicate webhook and recovery tests. Atlas persists each attempt, chat events, confirmations, write intent and TMS results. External courier scans are read during reconciliation. Continuous mirroring of unrelated external scans is outside this pilot. |
| M5 operations | done | npm run test:browser exercises staff login, search, mobile proposal, takeover and reply. Unauthorized HTTP returns 401. A separate authenticated live check confirmed a 40-row page, search by AWB, a multi-event timeline and absence of credential fields. Metrics are operational proxies. |
| M6 safety | done | npm test covers late replies, silent escalation, duplicate confirmation, injection, Sunday limits, rule guards and opt-out. Hosted STOP and duplicate-message checks passed. Persisted a proposal across a live Render deployment and confirmed it once on the new instance. Test coverage is bounded by the cases below. |
| Evaluation hooks | done | [First live HTTP run](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51535660057) 20/20 across four languages and five reasons. Later dependency audit in that job failed, fixed in 440932c. |
| Gemini | done | Render startup on 40358bd successfully classified a prepaid request using gemini-3.1-flash-lite. Runtime now pins that model. Calls can fail. |
| G1 score and costs | partial | npm run eval -- --download --model with real usage from the Cloud workspace. Cost per confirmed rescue candidate is estimated. See [report](eval-report.md). No delivered-shipment ground truth for realized cost. |
| G2 brand policy | done | Configurable tone, available languages and actions. Policy unit test and example defaults in src/agent.ts. |
| Webhook and polling | partial | Atlas contained the webhook registration record. Replaying the same callback twice on Render produced two HTTP 202 responses, one row and unchanged history. Spontaneous delivery by the sandbox and a continuous 30-minute SLA remain unmeasured. |
| Render | done | Live build and health check, env variables set privately. Free tier may sleep. |
| MongoDB Atlas | done | Render startup, live /healthz database read, authenticated desk query, independent Atlas counts and deployment-spanning test below all passed. |
| PIN checks and native scripts | partial | Live address and opt-out checks, local Hindi and Tamil language switches and native-script input in the matrix. No independent native-speaker review. |
| Voice | not done | Deferred because core rollout gates remain open. |
| Submission | not done | Applicant submits through challenge portal. |

## Independent restart verification

Ran `node --import tsx scripts/restart.ts` with a real disposable TMS tenant and local MongoDB. The child exited after the sandbox accepted the write and before recording success. The parent found the writing state, reconciled the timeline, processed a duplicate confirmation, and observed one booking and zero replay POSTs. This checks process recovery with surviving storage. The hosted deployment also passed a separate storage continuity check.

## Live persistence verification

1. On revision 7e811b7, create a fresh NDR in an isolated TMS sandbox and open a real evaluation chat. Propose an evening delivery on an eligible date. Check that the response includes the date. Confirm the pending state through an independent Atlas query.
2. Deploy a5291b5, check the Render deployment ID changed and verify that /healthz reports configured storage.
3. Send an affirmative response on the original conversation ID, then repeat it. The first response confirmed the selected date. The repeat produced no message. Fetch the TMS shipment and check the same date, evening slot and exactly one REATTEMPT_SCHEDULED event.
4. Run the live safety checks on the new service. All four opt-out and silence cases, injection, invalid date, wrong-state confirmation and duplicate confirmations after a correction passed.

The earlier temporary instance was replaced before this test. Events from that temporary instance were not migrated. After polling, the authenticated desk and an independent count of non-evaluation conversations in Atlas both returned 2,000.

On a5291b5, `LIVE_URL=https://dellivery-ndr-rescue-5wrv.onrender.com npm run live` passed 20/20 cases against both hosted hooks. Each check inspected a new sandbox shipment after confirmation. See the [evaluation report](eval-report.md).

## Second pass

Reviewed wrong-state confirmation, repeat delivery writes, takeover races, leakage into prompts, stale keys, terminal states, webhook duplication and dashboard claims. Added an independent check for contradictory timeline evidence, a cancelled refusal followed by ok, a wrong date, brand overrides and stale evaluation access. Removed gold-based PIN lookup from replay. Updated the MongoDB driver and Zod after the audit and reran the suite. The credential scan of aa63c22 passed. All 12 tests, Chrome and the production audit passed in the [earlier application run](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51541373794). Hosted STOP checks passed in all four language modes. Wrong-state yes, injection and invalid dates produced no booking. Two concurrent confirmations after a correction yielded one evening booking.

See [build, tests, production audit and browser](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51536609311), [additional policy tests](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51537024422), [hosted safety](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51537024447) and [repeat acceptance](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51536609266).
