# Walkthrough for an operator and engineer

## Field checks on the web desk

1. Sign in and search for an open sandbox AWB. Open its chat. The initial text is created in the web conversation. No phone notification is sent.
2. On a day when tomorrow is eligible, send **kal**. Check the weekday and date, then send **shaam**. Try **nahi, parso subah** before confirming. The summary should change if the new date is eligible. Sunday and dates outside today through day three are excluded. Confirm only the final proposal.
3. A change after booking goes to **Desk review**. Check the existing booking with dispatch before changing it. A repeated yes does nothing.
4. For an address issue follow the partial-address check below. Two negative checks transfer the chat to the desk. A lookup failure immediately goes to review without a coverage claim.
5. **No response** follows one reminder at 30 minutes and another 30 minutes of silence. A late customer reply resumes the flow. Click **Take over** or send a staff message to keep it paused. Check for **Desk took over**. STOP mutes the conversation permanently, including during desk handling. Closed chats have a STOP button.
6. Compare **Web chats created** with accepted address changes and reattempts under **Rescue actions**. **Payment pending** counts accepted link requests separately. The pilot does not verify payment or delivery.

## Check negations and handoffs

Use a fresh sandbox chat for each row. Compare the desk timeline with the shipment after each turn. Leave real customer opt-outs in place.

| Send in order | Expected result |
|---|---|
| **cancel my order** → **parcel wapas mat karo** | The return is discarded. The agent asks for a delivery time. No opt-out or return is recorded. |
| **pay online** → **cash on delivery** | The payment proposal disappears. COD is acknowledged and the agent asks for a delivery time. No link is sent. |
| **pay online** → **no** → **yes** | The cancellation is acknowledged. The stale yes cannot send a link. |
| **address change nahi karna** | Keep the address and ask for delivery timing. |
| On Saturday, **kal shaam** → **nahi, shaam ko nahi, subah** | Sunday is unavailable. The first reply keeps evening and offers Monday. The next reply keeps morning and asks only for the date. |
| **42 Lake Road, near School, Darbhanga, 110033** → **haa** | The agent flags Delhi and asks for a corrected city or PIN. No write is planned. Send **City: Delhi** and check the revised proposal before confirming. |
| **kya response h ab** twice after automatic review | One follow-up acknowledgement. After an operator takes over, neither turn receives an automated reply. |
| **message mat karo** → **kal shaam** | The second turn stays silent even if the TMS is unavailable. Compare the local mute with the TMS opt-out flag separately. |

For an unconfirmed address, inspect the HTTP status events, the current shipment address and the timeline. If only the delivery failure is visible, keep the case with the desk. Do not blindly repeat a write or promise that the change was accepted.

## Check a partial address

1. Start a fresh sandbox address issue. Send **PIN : 110033**. The reply should acknowledge 110033 and ask only for the remaining details.
2. Send **near City Library** and **42 Model Town Road** as separate turns. The directory supplies Delhi for this PIN when the TMS has no city. For an unlisted PIN with no TMS city, expect the agent to ask for the city. You can also use a label such as **City: Delhi** when a place name is ambiguous.
3. Check the complete summary for the street, **near City Library**, city and PIN before replying **yes**. A PIN correction invalidates the previous city. A changed summary needs a new confirmation.
4. Check the saved TMS address. A previously completed wrong-city update needs separate desk review. The new logic does not rewrite historical shipments.

## Check a polite closure

1. In an automated sandbox chat, request a delivery time and leave the proposal unconfirmed. Send an insult. The agent ends the chat politely and discards that proposal.
2. Send **yes**. The chat stays closed and no booking is made. Use **New delivery request** to send **kal shaam** when tomorrow is eligible. Check the new date and slot. Confirm only if the proposal is correct.
3. In a separate chat, send an insult and then **STOP**. The new-request field disappears. Sending a delivery request through the evaluation hook must also return an empty messages array.

## Talking to Ritu after a wrong reschedule

**Ritu** — The customer said Friday evening. Why is a courier going on Friday morning?

**Engineer** — I’ll take over this chat now and check the courier's current run before anyone rebooks it. I’ll compare the original message, the date and slot we showed, the reply we treated as confirmation and the TMS timeline. A successful API response alone tells us nothing about what the customer meant.

**Ritu** — Will another booking make this worse?

**Engineer** — It could. Please hold the disputed stop with dispatch. If Friday morning is already booked, the desk needs to correct that booking through the TMS owner. Our retry key prevents duplicates of the same request. It cannot cancel a different time. I’ll acknowledge the problem to the customer, verify the exact date and evening slot, then report back when dispatch confirms the change.

**Ritu** — How will we prevent it happening again?

**Engineer** — I’ll check for a missed correction or ambiguous confirmation, isolate similar cases, add a regression test and put that path on manual review until it passes. Tomorrow I’ll bring the number affected, who contacted them, and evidence from dispatch.

## Friday demo

1. Open the service. Use the OPS_TOKEN value from the private Render environment. Wait for the first poll. Filter by brand or reason and open a shipment.
2. Open its chat in another tab. Try a valid date and morning slot. Change it to evening. Verify the revised summary, then confirm. Compare the desk event list to the TMS record.
3. On another chat, take over before confirming. Send a desk reply. Confirm that the customer sees only the desk message. Try STOP on a fresh chat and inspect the opt-out event.
4. Show the metrics. A rescue action means an accepted change, not proof the parcel arrived. Show the held-out errors before discussing wider rollout.

## How to read the code

- Start at src/main.ts. It connects storage, recovers interrupted writes, starts Express, registers the webhook and polls as insurance.
- src/http.ts separates public evaluation, capability-based customer links and the staff token. A conversation ID links messages to a shipment.
- src/service.ts saves Mongo documents. Each revision acts like a ticket number. If the desk changes the ticket while a reply is being prepared, the old revision cannot replace it.
- src/understand.ts reads dates, slots and fields. Look at the vocabulary filter before the Gemini request. src/copy.ts holds approved replies.
- src/agent.ts decides what question to ask next. Compare a bare yes on a new chat with a yes following a summary. Only a pending decision can become a write, except a direct STOP.
- src/tms.ts checks the timeline if a write response disappears. A matching event and state finish it without another POST.
- web/index.tsx contains the desk and customer views. scripts/eval.ts scores offline conversations. scripts/live.ts checks the two HTTP endpoints against a separate tenant.

## Scope and week one

Prioritize one safe instruction per shipment, understandable corrections and a usable desk over voice, fancy analytics or a payment UI. On day one validate credentials, disable test hooks outside the sandbox, test opt-out and exercise an outage drill. On days two and three shadow the desk and audit language and PIN errors. Then sample a small randomized treatment and control cohort per brand, reason and attempt. Keep phone follow-up for both groups. Each day measure 30-minute coverage, reply rate, confirmed actions, unresolved age, manual workload, model spend and duplicate timeline events. Report week-one directional estimates with cohort sizes. Wait for terminal scans before claiming RTO savings.
