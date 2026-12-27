# Submission status

Scope is the sandbox at application revision `3029793`. Done means demonstrated for that scope. Partial means a stated check or field outcome is missing. [Evaluation](eval-report.md) separates current tests from recorded runs.

| Area | Status | Evidence and remaining boundary |
|---|---|---|
| M1 · Discovery | Done | [Pilot scope](discovery.md) ties the brief and kick-off to decisions. The pack omits the re-attempt baseline and the denominator for 31% RTO. |
| M2 · TMS integration | Done | [Client](../src/tms.ts) and [tests](../tests/rescue.test.ts) cover 50-row pages, throttling, transient failures and duplicate intake. A 51-event test preserves takeover on the second poll. |
| M3 · Conversation agent | Partial | 300/300 pack and 300/300 development cases passed with rules. The [held evaluation](eval-report.md#scores-by-language) recorded 57/60. English COD, a Hindi payment question and a Hinglish language violation remain unresolved. |
| M4 · Write-back and history | Done | [Service](../src/service.ts) saves the plan before the request. A [recorded restart drill](../scripts/restart.ts) found one booking and zero replay POSTs. [Tests](../tests/rescue.test.ts) cover lost replies and conflicting evidence. A prior sandbox incident produced HTTP 500s on provisioning, address and opt-out requests. Unverified changes need review. |
| M5 · Operations | Done | [Browser test](../scripts/browser.ts) covers login, search, takeover and staff replies. [Metric tests](../tests/rescue.test.ts) distinguish chat creation from first reply, count each chat once and separate pending links. The desk uses a shared credential. |
| M6 · Safety | Done | [STOP and closure tests](../tests/field.test.ts), [negation](../tests/negation.test.ts) and [masked model context](../tests/dialogues.test.ts) passed. The mute is local to the chat even if the TMS rejects opt-out. Cross-shipment suppression needs a production identity system. |
| Engineering and hooks | Done | [Build workflow](../.github/workflows/check.yml), 138 passing tests and Chromium. [Hook tests](../tests/rescue.test.ts) check concurrent confirmations and silence after STOP. [Render health](https://dellivery-ndr-rescue-5wrv.onrender.com/healthz) reported Atlas. |
| G1 · Evaluation and cost | Partial | [Measured usage and arithmetic](eval-report.md#what-a-rescue-costs) give cost per conversation and simulated rescue. Terminal scans and a comparison cohort are missing. |
| G2 · Brand configuration | Done | [Policy test](../tests/policy.test.ts) checks tone, language limits, allowed actions and STOP precedence. |
| Bonus · Webhook and polling | Partial | [Registration and polling](../src/main.ts) plus [duplicate callback test](../tests/rescue.test.ts). Spontaneous webhook completeness and continuous uptime remain unverified. |
| Bonus · PIN serviceability | Done | [Address tests](../tests/address.test.ts) cover conflicting city replies, spatial landmarks and changed PINs. [Field tests](../tests/field.test.ts) separate lookup errors from rejections. |
| Bonus · Native scripts | Partial | [Hindi and Tamil cases](../tests/field.test.ts) pass in the local suite. No independent native-speaker review. |
| Bonus · Voice call | Not done | No dialler, consent flow or voice test. |
| Phone outreach and delivery impact | Not done | The [desk](../web/index.tsx) reports web chats created. No SMS or WhatsApp delivery, verified payment, courier delivery scan or measured RTO reduction. |
