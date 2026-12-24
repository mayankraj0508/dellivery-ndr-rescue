# Dellivery NDR Rescue

[Open the Render desk](https://dellivery-ndr-rescue-5wrv.onrender.com) · [Storage health](https://dellivery-ndr-rescue-5wrv.onrender.com/healthz) · [Evidence and gaps](docs/STATUS.md) · [Evaluation](docs/eval-report.md)

A single TypeScript service for a failed-delivery pilot. The customer chooses a new slot, corrects an address, requests online payment or confirms a return. The desk can inspect the attempt and take over. Only deterministic code writes to the TMS.

**Sandbox only.** The hosted service uses Atlas. Startup requires a working database connection. The health check reads the configured database. Do not use real customers. See the Atlas recovery steps below.

## Try the desk

Use the private OPS_TOKEN from the service's Render Environment tab. Do not share it with customers. Open a row and choose **Open chat**. The link grants access to one conversation. Use another tab to watch the timeline and take over. Render's free instance may take a minute to wake. A new tenant starts with 2,000 shipments. Loading is incremental.

## Architecture

```mermaid
flowchart LR
  T[TMS] -->|Webhook or open pages| S[Express and Service]
  S <--> M[(MongoDB)]
  C[React chat] <-->|Opaque link| S
  O[React desk] <-->|Bearer token| S
  E[Evaluation hooks] --> S
  S --> A[Confirmation state machine]
  A <-->|Approved words and structured output| G[Gemini Flash]
  A -->|Persist intent| M
  M -->|Recover| S
  S -->|Idempotent POST and timeline check| T
```

The client uses a separate rolling request budget per key. An ambiguous response leads to a shipment read before retry. The same key covers the AWB, NDR, attempt, action and canonical payload. A failed verification goes to the desk. Active writes can finish externally after takeover, but stale agent text cannot replace a newer desk revision.

## Setup

Use Node 22.14 or newer, npm, a reachable MongoDB database and a sandbox TMS tenant. For local development copy .env.example to .env, restrict access to the file and generate independent random values for the three application secrets. Keep the same APP_SECRET across restarts. Without TMS_API_KEY the server can create a sandbox tenant on first boot and reuse its encrypted key from a desk row.

```sh
npm ci
npm run build
npm start
```

Open http://localhost:3000. To run tests, start an isolated MongoDB on localhost port 27017. Browser checks also need Google Chrome. CI provisions MongoDB 7 and uses the runner's Chrome.

```sh
npm test
npm run test:browser
npm run eval -- --download
npm run eval -- --download --model
npm run live -- --local
node --import tsx scripts/restart.ts
LIVE_URL=https://dellivery-ndr-rescue-5wrv.onrender.com npm run live
npm audit --omit=dev
```

The live matrices and restart test create disposable sandbox tenants and perform real sandbox writes. Use only a trusted destination for LIVE_URL. Each group is paced to share the 30/minute limit with the app.

The restart test ends a child process immediately after the server accepts a reschedule. The parent recovers the persisted intent against the same local MongoDB and verifies that there is one booking and no additional POST. Run it only against the sandbox.

## Configuration

| Name | Purpose |
|---|---|
| MONGODB_URI | Connection string including database name. TLS verification stays on. |
| APP_SECRET | Stable, high-entropy root for tenant key encryption and IDs. |
| OPS_TOKEN | Shared pilot desk credential. Stored in session storage by the UI. |
| WEBHOOK_TOKEN | Secret URL segment for the sandbox callback. Never share request paths. |
| TMS_API_KEY | Optional dedicated desk sandbox key. Separate from evaluation keys. |
| LLM_API_KEY, GEMINI_MODEL | Gemini API key and chosen model. Verified gemini-3.1-flash-lite. When unset the model name is discovered and tested if a key is present. |
| ENABLE_EVAL_HOOKS | Only the literal true enables both endpoints. Disable outside sandbox. |
| BRAND_POLICIES | Optional JSON map from exact brand name to tone (friendly or formal), languages (en, hinglish, hi, ta) and actions (reattempt, address, payment-mode, rto). STOP always wins. |
| PORT, RENDER_EXTERNAL_URL | Render supplies the listening port and public callback origin. |
| RENDER_API_KEY, RENDER_OWNER_ID | Deployment credentials for the optional API helper. App requests do not need these. |
| RUN_MODEL_REPLAY | Optional one-off startup benchmark on Render. Keep disabled during normal operation. |
| LIVE_URL, INPUT_USD_M, OUTPUT_USD_M, INR_USD | Trusted test destination and optional model price assumptions. |

## Evaluation contract

Both endpoints use POST with JSON. The first takes `{"awb":"<awb>","tms_api_key":"<sandbox key>"}` at `/api/eval/conversations`. It returns `{"conversation_id":"<id>","messages":[{"text":"…"}]}`. Send `{"text":"…"}` to `/api/eval/conversations/<id>/messages`. The response is `{"messages":[{"text":"…"}]}` after processing and any write. An empty array is appropriate after opt-out. Use a new tenant key, separate from the desk. No keys in query strings.

## Deployment and storage recovery

Render API configuration uses a free Singapore Node web service on main, health path /healthz, build command `npm install --include=dev && npm run build` and start command `npm start`. This service was created through Render's connector. The optional `npm run deploy` helper targets a new installation and requires successful Atlas and model checks. It has not been used to create this deployment.

For Atlas, copy the current service's **Connect → Outbound** ranges from Render into the Atlas project IP access list with the minimum relevant scope. Check database user privileges and cluster availability. Do not disable TLS or allow all hosts. Redeploy and check for the Atlas connection log and storage **configured**. Confirm persistence with a restart. Disable hooks before considering any non-sandbox use.

## Tools and limits

Node.js built-ins, TypeScript, Express, MongoDB Node driver, mongodb-memory-server (earlier sandbox fallback, since removed), Zod, React, React DOM, dotenv, fflate, tsx, esbuild, TypeScript declaration packages, Playwright Core, Chrome, npm, Node test runner, Python standard library, curl, unzip, GitHub Actions, GitHub connector, Render API and connector, MongoDB Atlas connector, Google Gemini REST, Dellivery sandbox and Codex. Other Flash candidates were probed during discovery. No other participant repository was used.

The desk token is shared. Customer links are bearer capabilities. This is a web simulator with no WhatsApp delivery provider, SMS, payment processor or voice calls. One service process owns rate budgets and serialization. Free hosting can sleep and delay polling. Backup and restore drills, production identity, PII retention controls, abuse throttling, and actual delivery conversion require additional work. See [discovery](docs/discovery.md), [decisions](docs/decisions.md) and [operator walkthrough](docs/walkthrough.md).
