# Implementation status

The [Singapore web service](https://dellivery-ndr-rescue-5wrv.onrender.com) runs application revision a5291b5. Subsequent documentation and CI-only commits skip Render. Check [/healthz](https://dellivery-ndr-rescue-5wrv.onrender.com/healthz) for storage mode. The service is a sandbox. MongoDB Atlas is connected. The startup path has no temporary storage fallback.

| Item | State | Evidence and remaining work |
|---|---|---|
| Step 0 | done | [Pack profiling and real probes](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51532593236). See [decisions](decisions.md). |
| M1 discovery | done | [Discovery](discovery.md) documents flow, baselines, unknowns and risk. |
| M2 TMS client | done | npm test covers pagination, 429, random 500s, lost response, conflicting timelines and persisted intent recovery. Real probes demonstrate duplicate-key replay. Single process only. |
| M3 multilingual agent | done | [Evaluation](eval-report.md) has 300/300 strict matches including 90/90 on the fixed held-out split. Test on fresh conversations before a pilot. |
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

Reviewed wrong-state confirmation, repeat delivery writes, takeover races, leakage into prompts, stale keys, terminal states, webhook duplication and dashboard claims. Added an independent check for contradictory timeline evidence, a cancelled refusal followed by ok, a wrong date, brand overrides and stale evaluation access. Removed gold-based PIN lookup from replay. Updated the MongoDB driver and Zod after the audit and reran the suite. The credential scan of aa63c22 passed. All 12 tests, Chrome and the production audit passed in the [current application run](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51541373794). Hosted STOP checks passed in all four language modes. Wrong-state yes, injection and invalid dates produced no booking. Two concurrent confirmations after a correction yielded one evening booking.

See [build, tests, production audit and browser](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51536609311), [additional policy tests](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51537024422), [hosted safety](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51537024447) and [repeat acceptance](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51536609266).
