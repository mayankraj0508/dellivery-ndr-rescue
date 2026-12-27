# Explaining the pilot

## A wrong reschedule

This is a hypothetical incident drill. The example assumes dispatch has confirmed one incorrect booking.

**Ops head** — The customer asked for evening. Why did we send the courier in the morning?

**Engineer** — The customer first chose morning and confirmed it. They changed to evening after the booking. The TMS still shows morning. We risk a wasted trip, a courier penalty and another failed delivery. We know about one shipment so far.

**Ops head** — What are you doing now?

**Engineer** — I’ll take over the chat and ask dispatch to hold that stop. I’ll compare the customer’s words, the last confirmed summary and the shipment timeline. I’ll tell the customer we’re checking the change. I won’t promise evening or create a second booking. Dispatch must verify the correction on the courier’s run before we confirm it to the customer.

**Ops head** — Why didn’t the retry protection fix it?

**Engineer** — In this drill the desk missed the review before dispatch. The original booking succeeded. A new slot changes the request key. Sending it again could create another instruction. The app hands post-booking changes to the desk. It cannot withdraw a stop from a courier’s route.

**Ops head** — What stops this happening again?

**Engineer** — Today I’ll check every post-booking correction since the last dispatch cut-off. I propose a named owner and a five-minute alert for each unresolved change, plus a dispatch check before departure. Keep this path manual until we can show a single corrected stop in a rehearsal. The alert is proposed work.

## What to show in two tabs

Use two different open sandbox shipments for the two checks. A confirmation can change a sandbox shipment.

1. **Before confirmation.** Choose **Open chat**. Send **pay online**, **I want to pay cash**, **next delivery date**, **morning**, then **evening**. The latest proposal should show evening and cash on delivery. The desk should have no payment-link event. Reply **yes** once. Check the recorded write outcome before reporting a booking.
2. **Desk control.** On a second open case choose **Take over**. Send a customer question, then answer from the desk. Check that the customer sees the desk reply. STOP remains available and mutes the chat. Use **No response** for chats that can resume automatically. **Desk took over** means an operator owns replies.

## Scope trade-offs

- A web chat makes corrections and desk review easy to inspect. It leaves the 30-minute phone reach target untested.
- Confirmation costs a turn. It gives the customer a chance to catch a wrong day, slot, address or return.
- Cash stays COD unless the customer requests a switch and confirms. The TMS sends the link. We cannot observe settlement here.
- One process keeps request budgets and turn ordering simple. Before adding replicas, coordinate rate limits and write ownership across processes.

## Week-one rollout

These are proposed operating gates, not observed results. A consented channel, dispatch contacts and access review are prerequisites. Keep the normal desk process available throughout.

| When | What the lead checks | When to pause |
|---|---|---|
| Days 1–2, shadow only | Compare 20 proposals per language to independent desk decisions. Exercise dropped responses, STOP and handoff. | Keep a language in shadow if fewer than 19/20 agree. Pause the affected flow on any wrong shipment, date or slot. |
| Days 3–4, limited traffic | Randomly assign eligible shipments within brand, reason and attempt to the pilot or usual desk service. Record channel receipts within 30 minutes / eligible NDRs, replies and pending age. | Investigate every missing receipt. Pause expansion below 95% timely receipts in the last 100 cases or if the daily median from failed attempt reaches two hours. |
| Daily, before dispatch | Reconcile every uncertain write and post-booking change with the courier run. Check desk queue age. | Hold the affected stop for any unresolved discrepancy. Stop automation for a duplicate booking, unconfirmed write applied, opt-out breach or private data disclosure. |
| Days 5–7 | Compare terminal outcomes by arm, show sample sizes and unresolved shipments, and calculate spend including staff time. | Pause expansion if treatment RTO exceeds control, re-attempt success is at or below 70%, or cost exceeds ₹10 per avoided return without finance review. Defer expansion if outcomes are too sparse to judge. |

The brief’s outreach goal remains 100%. A web opening cannot count as a receipt. Wait for mature four-week cohorts before claiming an RTO reduction. See [definitions](discovery.md).

## Code tour in Hinglish

**Example.** Customer ne pehle cash chuna hai. Aaj Sunday hai aur kal Monday. Ab message aata hai **kal shaam**.

1. [Web chat](../web/index.tsx) se message [HTTP route](../src/http.ts) par aata hai. Route chat ID se sahi conversation dhoondhta hai.
2. [Service.turn](../src/service.ts) ek chat ke messages ko ek-ek karke chalata hai. MongoDB se pehle ka sawaal, draft aur chat ki state milti hai.
3. [receive](../src/agent.ts) model ko sirf chhante hue shabd aur [masked context](../src/context.ts) deta hai. Model ka jawab na aaye toh bhi rules kaam karte hain.
4. [Date parser](../src/understand.ts) IST ke hisaab se **kal** ko Monday samajhta hai. [Slot parser](../src/intent.ts) **shaam** ko evening banata hai. Code check karta hai ki date allowed hai.
5. Ab customer ko Monday, shaam aur COD dikhte hain. Abhi booking nahi hui. Customer **nahi, subah** bole toh naya time dikha kar phir se poochhenge.
6. **Haan** aane par date dobara check hoti hai. Pehle plan MongoDB mein save hota hai. Phir [TMS client](../src/tms.ts) booking bhejta hai. Agar jawab raste mein kho gaya toh pehle shipment aur timeline check karte hain. Pakka saboot nahi mila toh desk dekhegi. Customer ko galat confirmation nahi bhejte.
