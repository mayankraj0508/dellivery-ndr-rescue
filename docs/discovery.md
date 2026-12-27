# Discovery and pilot scope

**Decision for the five-day placement.** Test whether the desk can turn a failed delivery into one correct courier instruction while there is still time to act. A four-week field pilot would then measure returns and successful deliveries.

## Evidence and users

Sources are the [v1.1 pack](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797841775583-dellivery_pack_v1.1.zip) client brief, kick-off transcript and event file. No additional interviews were conducted. The definitions and pilot design below are proposals where the pack is silent.

About 18% of cash-on-delivery (COD) shipments fail on the first attempt. The 40-person Gurugram desk calls from a spreadsheet and reaches about 35%, often after a return decision. A return to origin (RTO) costs the brand ₹150–200 in two-way freight.

- **Customer** needs a quick way to correct the problem in a familiar language or decline contact.
- **Desk and dispatch** need one history, control over the next message and a verified instruction for the courier. A duplicate trip can penalise the courier.
- **Ops and brands** need lower returns at a defensible cost. Legal needs opt-out enforcement and protection of contact and address details.

The 2,000 pack events cover 757 unreachable customers, 462 address issues, 270 later-delivery requests, 266 refusals and 245 COD issues. All are COD failures. There are no successful first attempts or terminal delivery scans from which to estimate portfolio outcomes.

## What the kick-off changed

| Tension | Pilot decision |
|---|---|
| Ops wants every customer reached in 30 minutes. The webhook drops events. | Poll open pages as well. Track chat creation separately from actual phone delivery and replies. Web chat cannot prove reach. |
| TMS asks for retries but a previous retry caused a duplicate run. | Persist one confirmed instruction. Check the shipment and timeline before replaying an uncertain write with the same key. |
| The desk needs an address. Legal excludes addresses and phone numbers from AI logs. | Parse address fields locally, validate PIN coverage, ask about city conflicts and restrict model input to masked context. |
| A denial could be a family order. The desk must also respect a refusal. | Ask for confirmation before RTO. Close abuse politely. STOP mutes the chat immediately. |
| Roman Hindi matters, yet none of the event preferences says Hinglish and 613 are missing. | Default to English for missing preferences. Adapt to each reply, including Hinglish, Devanagari and Tamil script. |
| A payment link may help, but the brand forbids incentives. | Let the TMS send the requested link. Count it as pending. Never offer discounts, refunds or free delivery. |

## Four-week scorecard

Use unique shipments, report cohort sizes and show pending outcomes separately. The brief supplies the numeric baselines and targets. Confirm the historical RTO denominator with Ops before comparing periods.

| Metric | Proposed formula | Baseline | Week 4 target |
|---|---|---|---|
| RTO rate | 100 × returned pilot-brand shipments / pilot-brand shipments with terminal outcomes | 31%, cohort unspecified | Below 24% |
| Re-attempt success | 100 × deliveries on the first re-attempt / completed first re-attempts | Not supplied | Above 70% |
| Resolution time | Median elapsed time from failed attempt to confirmed disposition | Not supplied | Under 2 hours |
| Timely outreach | 100 × NDRs with channel delivery receipt within 30 minutes / all eligible NDRs | Not supplied | 100% |

**Measurement assumptions.** Request four prior weeks of scans. Compare matched brands, reasons and attempt numbers against normal desk service. Measure cost per incremental avoided return. Ops wants an explanation above ₹10. The 35% phone reach baseline is a different measure from timely outreach. Neither dashboard timer includes the wait before chat creation.

## Scope and risk

Include one reminder, then desk handoff, four chat languages, slot changes, addresses, prepaid requests, RTO and opt-out. Exclude voice and phone messaging until provider access and consent are ready. Leave payment collection to the TMS and route changes to dispatch. No courier or delivery guarantees.

Missed corrections, late contact, duplicate bookings and privacy breaches are the main risks. Start in shadow mode and use the [week-one pause rules](walkthrough.md#week-one-rollout) before widening access.
