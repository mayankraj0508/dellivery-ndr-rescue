# Implementation status

The [Singapore web service](https://dellivery-ndr-rescue-5wrv.onrender.com) runs application revision 440932c. Subsequent documentation and CI-only commits skip Render. Check [/healthz](https://dellivery-ndr-rescue-5wrv.onrender.com/healthz) for storage mode. The service is a sandbox. Atlas availability is the main deployment gap.

| Item | State | Evidence and remaining work |
|---|---|---|
| Step 0 | done | [Pack profiling and real probes](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51532593236). See [decisions](decisions.md). |
| M1 discovery | done | [Discovery](discovery.md) documents flow, baselines, unknowns and risk. |
| M2 TMS client | done | npm test covers pagination, 429, random 500s, lost response, conflicting timelines and persisted intent recovery. Real probes demonstrate duplicate-key replay. Single process only. |
| M3 multilingual agent | partial | [Evaluation](eval-report.md) has 273/300 strict matches. All languages run. Address extraction and some abuse and prepaid intent handling remain imperfect. |
| M4 writes and shipment history | partial | [Local HTTP matrix](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51534638020) 20/20 plus duplicate webhook and recovery tests. Desk history covers local events and write evidence, not continuous mirroring of external scans. Live history is temporary. |
| M5 operations | done | npm run test:browser exercises staff login, search, mobile proposal, takeover and reply. Unauthorized HTTP returns 401. Metrics are operational proxies. |
| M6 safety | partial | npm test covers late replies, silent escalation, duplicate confirmation, injection, Sunday limits, rule guards and opt-out. Missed abuse and incomplete address interpretation remain. Human review needed. |
| Evaluation hooks | done | [First live HTTP run](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51535660057) 20/20 across four languages and five reasons. Later dependency audit in that job failed, fixed in 440932c. |
| Gemini | done | Render startup on 40358bd successfully classified a prepaid request using gemini-3.1-flash-lite. Runtime now pins that model. Calls can fail. |
| G1 score and costs | partial | npm run eval -- --download --model with real usage on Render. See [report](eval-report.md). No delivered-shipment ground truth for realized cost. |
| G2 brand policy | done | Configurable tone, available languages and actions. Policy unit test and example defaults in src/agent.ts. |
| Webhook and polling | partial | Webhook registration and poller run at startup. Duplicate callback tested locally. End-to-end webhook delivery and 30-minute SLA were not measured. |
| Render | done | Live build and health check, env variables set privately. Free tier may sleep. |
| MongoDB Atlas | not done | Server selection failed during TLS. Atlas organization denied AI client access. Configure project network access for Render and verify permanent storage, then repeat recovery test. |
| PIN checks and native scripts | partial | Live address and opt-out checks, local Hindi and Tamil language switches and native-script input in the matrix. No independent native-speaker review. |
| Voice | not done | Deferred because core rollout gates remain open. |
| Submission | not done | Applicant submits through challenge portal. |

## Second pass

Reviewed wrong-state confirmation, repeat delivery writes, takeover races, leakage into prompts, stale keys, terminal states, webhook duplication and dashboard claims. Added an independent check for contradictory timeline evidence, a cancelled refusal followed by ok, a wrong date, brand overrides and stale evaluation access. Removed gold-based PIN lookup from replay. Updated the MongoDB driver and Zod after the audit and reran the suite. The credential scan of aa63c22 passed. All nine tests, Chrome and the production audit passed. Hosted STOP checks passed in all four language modes. Wrong-state yes, injection and invalid dates produced no booking. Two concurrent confirmations after a correction yielded one evening booking.

See [build, tests, production audit and browser](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51536609311), [additional policy tests](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51537024422), [hosted safety](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51537024447) and [repeat acceptance](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51536609266).
