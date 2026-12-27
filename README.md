# Dellivery NDR Rescue

India AI Open · Forward Deployed Engineer · [Live rescue desk](https://dellivery-ndr-rescue-5wrv.onrender.com/) · [Health](https://dellivery-ndr-rescue-5wrv.onrender.com/healthz) · [Architecture](ARCHITECTURE.md) · [Status](docs/STATUS.md)

About 18% of cash-on-delivery shipments fail on the first attempt.<br>
The desk reaches about 35% by phone, often too late to prevent a return.<br>
Each return costs the brand ₹150–200 in freight. [Source and pilot goals](docs/discovery.md)

This sandbox opens a web chat for each non-delivery report (NDR). Customers can reschedule, correct an address, request a prepaid link, confirm a return or opt out. The desk can take over. **Web chats created** counts openings. No message reaches a phone.

```mermaid
flowchart LR
  T[TMS sandbox] -->|Webhook and polling| S[Orchestrator]
  S <-->|Messages| C[Web chat]
  S -->|Validated intent| W[Write-back]
  W -->|Checked action and retry key| T
  W -->|Outcome or handoff| O[Ops console]
  O -->|Take over| S
  S <-->|Draft and history| D[(MongoDB)]
  S <-->|Masked classification only| G[Optional Gemini]
```

## Two-minute review

**Test login** · [Open the console](https://dellivery-ndr-rescue-5wrv.onrender.com/) and enter `1d4a21fd7yaorn11gi479on0vas521wqi97k9rzojx9r6d5e4fj6sydq7hwyi2mc4xgytiu6wp3ogt2c` in **Access token**. This is a shared public sandbox. Use synthetic messages only.

1. Filter **open**, search **COD_NOT_READY**, select an untouched sandbox row and click **Open chat**.
2. Send **pay online**, then **I want to pay cash**. The link proposal disappears. Send **next delivery date**, **morning**, then **evening**. Check the date, revised slot and COD before sending **yes**.
3. Watch the desk timeline. Look for `REATTEMPT_SCHEDULED`. If the write is uncertain, expect desk review. On another open row choose **Take over** and reply manually.

[Operator walkthrough and Hinglish code tour](docs/walkthrough.md) · [Design decisions](docs/decisions.md)

## Feature status

Statuses describe sandbox evidence. The [status table](docs/STATUS.md) lists gaps.

| Area | Implementation | Check | Status |
|---|---|---|---|
| M1 Discovery · 10 | [Scope](docs/discovery.md) | [Pack profile](scripts/profile.py) | Done |
| M2 TMS · 15 | [Client](src/tms.ts) | [Pagination, retries](tests/rescue.test.ts) | Done |
| M3 Agent · 20 | [Dialogue](src/agent.ts) | [Four languages](tests/dialogues.test.ts) | Partial |
| M4 Write-back · 15 | [Persist and reconcile](src/service.ts) | [Restart](scripts/restart.ts) | Done |
| M5 Ops · 15 | [Desk](web/index.tsx) | [Browser](scripts/browser.ts) | Done |
| M6 Safety · 10 | [Contact and consent](src/intent.ts) | [Negation](tests/negation.test.ts) | Done |
| Engineering · 15 | [HTTP](src/http.ts) | [CI](.github/workflows/check.yml) | Done |
| G1 Evaluation and cost | [Scorer](scripts/eval.ts) | [Results](docs/eval-report.md) | Partial |
| G2 Brand rules | [Policies](src/agent.ts) | [Overrides](tests/policy.test.ts) | Done |
| Bonus · webhook + polling | [Startup](src/main.ts) | [Duplicate events](tests/rescue.test.ts) | Partial |
| Bonus · PIN validation | [Address](src/address.ts) | [City conflicts](tests/address.test.ts) | Done |
| Bonus · Hindi and Tamil scripts | [Templates](src/copy.ts) | [Field cases](tests/field.test.ts) | Partial |
| Bonus · voice call | None | No call test | Not done |

## Run locally

Use Node 22.14+, npm and a separate MongoDB database. Copy [`.env.example`](.env.example) to `.env`. Set `MONGODB_URI`, `APP_SECRET`, `OPS_TOKEN` and `WEBHOOK_TOKEN` privately. Use independent random secrets and keep `APP_SECRET` stable. Supply `TMS_API_KEY` or allow sandbox tenant creation. `RENDER_API_KEY` is unnecessary locally. Optional settings include `PORT` (default 3000), `RENDER_EXTERNAL_URL` for callbacks, `BRAND_POLICIES`, `LLM_API_KEY`, `GEMINI_MODEL` and `GEMINI_RPM`.

```sh
npm ci
npm run build
npm start
```

## Evaluation hooks

Set `ENABLE_EVAL_HOOKS=true` before startup for sandbox testing only. In another terminal use Bash, curl and jq. Export `EVAL_KEY` and `AWB` privately for one open shipment in a [separate TMS tenant](https://d2fx6o52qv8n2b.cloudfront.net/). The desk key is rejected.

```sh
base=http://127.0.0.1:3000/api/eval/conversations
id=$(jq -n '{awb:env.AWB,tms_api_key:env.EVAL_KEY}' |
  curl -fsS --json @- "$base" | jq -er '.conversation_id')
curl -fsS --json '{"text":"next delivery date"}' "$base/$id/messages"
```

Both POSTs return `messages` containing text objects. The first also returns `conversation_id`. Keep it private. An empty array can mean silence after STOP.

## Results and limits

138 tests passed. Rules matched 300/300 tuned fixtures. A separate Gemini-enabled held run passed 57/60 with one language violation. [Reproduction, failures and costs](docs/eval-report.md). TMS errors can require manual review. A confirmed change does not establish delivery. Shared desk access, single-process rate limits and hosting sleep constrain rollout.

## AI usage log and credits

- **GPT and Codex** built the application, wrote tests and drafted documentation.
- **Claude** helped with prompts and review.
- **My contribution** was manual testing and reporting bugs.
- **Gemini 3.1 Flash-Lite** optionally classifies masked input at runtime. Code decides what to write.

Tools include TypeScript, Express, React, MongoDB, Zod, dotenv, fflate, tsx, esbuild, Playwright, Chromium, Python, GitHub Actions and Render. Data comes from the [India AI Open pilot pack](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797841775583-dellivery_pack_v1.1.zip), Dellivery sandbox, [synthetic dialogues](scripts/dialogues/freeze.mjs), and [GeoNames and india-pincode](docs/decisions.md#postal-data).
