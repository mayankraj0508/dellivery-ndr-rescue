# Dellivery NDR Rescue architecture

One Node service on Render serves the React chat, operations console and two evaluation endpoints. MongoDB Atlas holds conversation state. The transport management system (TMS) owns shipment state. This is a sandbox with web chat only.

## From failed attempt to confirmed change

```mermaid
flowchart LR
  T[TMS sandbox] -->|Webhook or open NDR pages| S[Express and Service]
  C[Customer web chat] -->|Message| S
  E[Evaluation hooks] -->|Separate tenant| S
  S -->|Turn| A[Agent rules]
  A -->|Masked context| G[Optional Gemini]
  G -->|Validated classification| A
  A -->|Reply or action plan| S
  S -->|Approved reply| C
  S <-->|Revision and history| D[(MongoDB)]
  S -->|Saved plan| W[TMS client]
  W -->|Idempotent POST or shipment read| T
  W -->|Result or uncertainty| S
  S -->|Timeline and metrics| O[Ops console]
  O -->|Takeover or staff reply| S
```

1. **Ingest.** [Startup](src/main.ts) registers a webhook when a public origin is configured. [Service.sync](src/service.ts) also reads open NDRs in pages of 50 and uses insert-only upserts. The next poll starts three minutes after the scan ends. A duplicate event cannot reset a chat.
2. **Understand.** [HTTP routes](src/http.ts) call the same turn handler. [Context](src/context.ts) includes the pending action, offered dates, field presence and up to six masked turns. [Gemini](src/nlu.ts) returns structured suggestions. A missing or invalid answer falls back to local rules. Free-form addresses stay in local processing.
3. **Decide.** [Agent rules](src/agent.ts) ask for missing details, check PIN coverage and validate dates in India time. A correction replaces the proposal. An affirmative reply must follow a valid proposal. STOP authorises opt-out directly and mutes the chat before the request.
4. **Persist and write.** The service saves the plan in state `writing` before calling the [TMS client](src/tms.ts). An ordinary success must match the shipment identifier and expected fields. After an uncertain response or restart, the client reads shipment fields and timeline before retrying. Conflicting evidence or exhausted retries lead to desk review.
5. **Operate.** The [desk](web/index.tsx) shows chat history, system events and metrics. A late reply can resume a timeout. A human takeover blocks automated replies. A payment link remains pending in reporting. No courier delivery is inferred.

## Data model

| Record | Identity and contents | Why it exists |
|---|---|---|
| `conversations` | One document per tenant, NDR and attempt. `_id` derives from those inputs. `n` holds selected shipment fields. `key` holds an encrypted tenant credential. `eval` separates test traffic. | Deduplicate intake and use the right sandbox tenant. |
| Embedded dialogue | `events` records time, author and text. `state`, `lang`, `draft`, `action`, `pause`, `muted` and timestamps track the conversation. | Reconstruct the proposal, timers and desk timeline. Customer views omit system events. |
| Embedded write | `plan` holds action, payload and deterministic request ID. `rev` guards concurrent saves. `result` and `closed` record the outcome and time. | Recover interrupted work and discard stale agent replies after takeover. |
| `registry` | A derived identifier for the tenant and callback URL after successful registration. | Avoid registering the same callback on each startup. |
| External shipment | TMS fields and timeline, read by shipment identifier. | Verify re-attempt, address, payment mode, return or opt-out. The dashboard reads local records. |

## Trade-offs and boundaries

- **Retry safety.** The idempotency key covers shipment, NDR, attempt, action and sorted payload. A different slot creates a new request. Dispatch must review corrections after booking. Takeover cannot retract a request already accepted externally.
- **One process.** Per-chat queues and per-key request budgets live in memory. Background reads stop at 20 requests per rolling minute and the total limit is 30. Multiple replicas would need shared coordination.
- **Privacy and access.** The desk credential is shared and a chat link grants access to its conversation. Use synthetic data. Local messages can contain personal details even with masked model input. Production needs individual access controls, retention rules and a consented delivery channel.
- **Availability.** Startup requires MongoDB. Hosting sleep can delay reminders and polling. Webhook delivery alone cannot guarantee the 30-minute outreach target.

## Evaluation boundary

With `ENABLE_EVAL_HOOKS=true`, both routes accept JSON. The [README](README.md#evaluation-hooks) provides curl examples.

| Method and path | Request fields | Response fields |
|---|---|---|
| `POST /api/eval/conversations` | `awb`, `tms_api_key` | `conversation_id`, `messages` |
| `POST /api/eval/conversations/{conversation_id}/messages` | `text` | `messages` |

Each message has a `text` field. Silent turns return an empty array. The desk tenant key is rejected at creation. Test rows are excluded from the desk. [Integration tests](tests/rescue.test.ts) cover the hooks, concurrency and recovery. [Design decisions](docs/decisions.md) explain the alternatives.
