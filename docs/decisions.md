# Engineering decisions

| Question and options | Choice and reason | Cost or failure boundary |
|---|---|---|
| Rules alone, model alone or both? | [Gemini](../src/nlu.ts) classifies masked turns. [Code](../src/agent.ts) checks customer evidence, chooses templates and authorises actions. A wrong model prediction cannot independently create a payment request or booking. | Rules miss unfamiliar phrasing. A model call can add latency. Quota limits, timeouts, invalid JSON and provider errors fall back to rules. |
| Full transcript or limited context? | Send allowed words, state, pending action, offered dates, field-presence markers, selected scheduling fields and up to six masked recent turns. [Context builder](../src/context.ts) keeps raw addresses local. | Some meaning is lost. Local chat text still needs retention and access controls. Vocabulary filtering needs continued privacy review. |
| Act on intent or ask again? | Show the proposed change. Require a fresh affirmative reply and recheck the date or PIN before writing. STOP itself authorises opt-out and immediately mutes the chat. | One extra turn can lose a customer. A failed external opt-out needs manual reconciliation even though the chat is muted. |
| Webhook alone or reconciliation polling? | Register the callback when a public origin is configured. Also fetch open pages of 50. Wait three minutes after each scan. [Insert-only upserts](../src/service.ts) preserve prior turns on duplicate intake. | Polling costs requests. A rolling budget per key caps background traffic at 20 and total traffic at 30 per minute in one process. Multiple replicas would need a shared limiter. |
| Blind retry or read before retry? | Persist the write plan first. Derive the [idempotency key](../src/tms.ts) from shipment, NDR, attempt, action and sorted payload. Verify the normal response. After a lost response, server error or restart, compare current fields and the expected timeline event. Reuse the key only if retry is safe. | Extra reads and possible desk review. A different slot creates a different key. It cannot undo an accepted booking. |
| Trust the original address or validate the change? | Use TMS serviceability, then its city, the exact local PIN match or a customer-supplied city. A conflicting known city prompts clarification. A spatial phrase stays a landmark. | The index is incomplete. A PIN does not verify a street. Two rejected PINs or one lookup error trigger review. |
| Keep messaging or transfer control? | [One reminder](../src/agent.ts) after 30 idle minutes, then timeout after another 30. A late reply resumes. The third fallback sends the case to review. Automatic review allows one acknowledgement. A desk takeover silences automation. | The team owns unresolved cases. Revision checks suppress stale responses but cannot recall a request already accepted by the TMS. |
| WhatsApp or web chat? | Use [web chat and the desk](../web/index.tsx) for the sandbox. Both sides can inspect the same turn without a provider account. | No phone delivery, read receipt or voice call. Links grant access to individual chats. The desk uses a shared credential. |
| Local memory or durable state? | [MongoDB](../src/main.ts) stores replies, mute state and pending plans. Startup waits for the database and checks interrupted writes. | Database failure blocks startup. Keep the application secret stable or previously encrypted TMS credentials become unreadable. |

## Postal data

[The generator](../scripts/postal.py) joins the office table from [india-pincode 2.5.9](https://registry.npmjs.org/india-pincode/2.5.9) by Deepak Kumar (MIT) to Indian populated places of at least 100,000 people in [GeoNames cities15000](https://www.geonames.org/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). It checks division names against district, region or state and keeps unambiguous PIN matches. The [derived index](../src/postal.json) has 6,818 PINs and 188 distinct city names. Only the TMS decides coverage.

<details><summary>MIT license for india-pincode</summary>

Copyright (c) Deepak Kumar

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the “Software”), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

</details>
