# Pilot decisions and evidence

## Source order

Read the v1.1 brief, pack README, entire kickoff and TMS landing page, including the initially filtered legal and address lines. Use the pack for business constraints and the challenge prompt for the exact two hook shapes. The public input check and live tenant probes are reproducible via [discovery CI](https://github.com/mayankraj0508/dellivery-ndr-rescue/actions/runs/51532593236). Profile below contains only aggregates.

| Evidence or conflict | Decision and reason |
|---|---|
| Brief requests every contact within 30 minutes. Desk reaches 35% by phone. | Enqueue a chat on ingestion, show created time and track coverage. A web page needs a distribution channel before this counts as customer reach. Poll every three minutes after each full scan because Karan reports dropped webhooks. |
| Karan reports failures, duplicate penalties and a 30/minute limit. | One instance with a rolling budget per key. Stop polling at 20 requests per rolling minute. Re-read after uncertain writes. Store intent and deterministic key first. Use next_page until null. |
| A successful POST may lose its response. | Same-key replay yielded two 200s and one REATTEMPT_SCHEDULED. Require a matching timeline event and current fields on recovery. Address, payment and STOP can leave status NDR. PREPAID_PENDING means a link was sent. Never claim payment. |
| Postcode check appears under both safety and bonus. | Treat as mandatory. Require house number, landmark, PIN and original city. Ask for confirmation and recheck before sending. Preserve free-form text locally. Out-of-city moves need desk review. |
| “Never ordered” can be a family order. Anger is common. | Ask before RTO. Treat abuse as polite closure. Avoid pressure. Never offer a refund, discount or free delivery, including desk text. The lexical guard has limits on creative paraphrases. |
| Legal says never message again. Hook instructions require one acknowledgement. | STOP is authorization to opt out. Mute before request. One confirmation after success, then silence. If uncertain, mute and mark for review without a claim. No messages after opt-out even from the desk. |
| One reminder then handoff. No delay specified. | Thirty minutes of silence for the single reminder, another thirty for handoff. Track from latest customer turn. The first outreach target is distinct. No voice escalation without consent. |
| Language can be null and Roman-script Hindi is common. | Default to English, infer script and common Roman words on each turn, use four human-authored template sets. Brand actions and supported languages are configurable. No restrictions invented for actual brands. Friendly greeting is a demo choice. |
| TMS accepts today through day three in IST except Sundays. | UTC clock plus India's fixed 05:30 offset, deterministic relative-word map, validate again at confirmation. Treat kal as tomorrow and parso as day after tomorrow in a future delivery context. |
| No phone or address in third-party AI logs. | Drop contact fields at ingestion, retain original city only. Local extraction keeps free-form fields in the conversation, no restoration from the model is needed. Gemini sees only allowlisted delivery words, no history or identifiers. Cache by those words and model. This sacrifices nuance. |
| A model can be slow, wrong or manipulated. | Require structured output and local Zod validation. Model cannot confirm, write or compose customer replies. Fall back on transport or validation failure. Check output against a guard. Limit input size. |
| Desk takeover must win against an in-progress reply. | Revision-guarded replacements reject a stale model response. Recheck before network mutation. An accepted external request cannot be recalled. Record the race and suppress the reply. |
| Public test hooks carry third-party credentials. | Fixed origin, no redirects, opaque conversation IDs, encrypted per-tenant credentials. Evaluation rows are separate from staff metrics. Hooks belong only on the sandbox. |
| Deadline unspecified, no authorization to buy infrastructure. | Free Singapore Render web service, one process. No commercial messaging integration. The worker sleeps when Render suspends the instance. |
| Initial Cloud executor failed to attach. | Use the GitHub integration for scanned commit trees, GitHub Actions for compilation, public pack and real TMS checks, Render API through its connector for deployment. Render writes a mode-0600 ignored .env from runtime variables. The restored workspace uses a separate ignored mode-0600 .env and a staged secret check. No credential files in Git. |
| Atlas TLS server selection failed. | Kept TLS checks in place. An initial demo used loopback MongoDB while Atlas was inaccessible. Once Atlas was verified, removed that fallback so no restart can silently forget an opt-out, booking or human handoff. |
| Real shipment delivery is absent from the API. | Separate accepted rescue actions from delivered parcels. Estimate model cost per confirmed correct rescue candidate using published paid prices. No assertion of avoided returns. |

## Input profile

2,000 unique AWBs, all COD. Attempt 1 accounts for 985, attempt 2 for 1,015. All 2,000 passed basic phone and PIN format checks. Syntax cannot prove reachability or coverage. Preferred languages are Hindi 675, missing 613, English 452 and Tamil 260. No explicit Hinglish among those preferences.

| Reason | Events | Chats |
|---|---:|---:|
| CUSTOMER_NOT_REACHABLE |757|101|
| ADDRESS_ISSUE |462|70|
| FUTURE_DELIVERY_REQUESTED |270|47|
| CUSTOMER_REFUSED |266|45|
| COD_NOT_READY |245|37|

Event brands are The Souled Store 232, Bombay Shaving Co 215, boAt 201, Lenskart Lite 201, Sugar Cosmetics 200, Snitch 199, Wakefit 198, Bewakoof 196, Plum 194 and Mamaearth 164. Chats cover only Bewakoof 69, boAt 67, Mamaearth 62, Plum 56 and Snitch 46.

The 300 conversations include English 94, Hinglish 88, Hindi 69, Tamil 49. Expected results are 97 re-attempts, 55 address changes, 31 prepaid links, 26 returns, 21 silent, 20 polite closures, 18 redirects, 17 no-promise responses and 15 opt-outs. Eleven address cases require rejection of an initial PIN. The 97 slots include 26 mornings, 37 afternoons and 34 evenings. Turn counts are 21 empty, 70 single, 198 double and 11 triple. The small brand sample and templated conversations limit generalization.

## Final verification choices

Pinned the verified Flash model to avoid repeated startup probes and used the npm lockfile to keep the deployed dependency versions reproducible. The Cloud replay used Node's environment proxy support to honor the configured network path. The model cools down on 429 and the agent continues with local interpretation. A direct Atlas ping from the workspace failed at DNS service discovery. This is separate from Render's TLS server-selection failure. The Atlas connector later confirmed an active cluster. A fresh Render deployment restored database access. The server requires a successful database ping and initializes indexes and recovery before accepting chat traffic.


## Atlas deployment

For the hosted runtime, database availability is more important than displaying an empty queue during an outage. Remove temporary storage entirely. Preserve the database, tenant identity and encryption secret together across deployments. Losing the application secret makes previously stored TMS credentials unreadable.

The TMS sends up to 50 records per page. Write batches of up to 50 insert-only upserts to Atlas to avoid one write and one read over the network for each shipment. Repeated imports preserve revisions, reminders, outcomes and takeover state. Flush a short final batch even when upstream polling stops early. A dedicated test polls 51 events twice and verifies exactly 51 records and a preserved desk takeover.

Use a dedicated application database user limited to the intended database, restrict network access to the service's published outbound ranges, and keep Atlas administrative access separate from runtime database credentials. Review AI client permissions after setup. Never put a database password in the dashboard, source control, a test fixture or issue report.
